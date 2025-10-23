import { useState, FormEvent, useEffect } from 'react';
import { useRouter } from 'next/router';
import { auth, db } from '@/lib/firebase';
import { 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword,
  UserCredential,
  onAuthStateChanged,
  sendEmailVerification,
  updateProfile,
  signOut
} from 'firebase/auth';
import { doc, setDoc, getDoc, serverTimestamp, collection, query, where, getDocs } from 'firebase/firestore';
import { validateEmail, validatePassword, validateUsername, sanitizeInput } from '@/lib/validation';
import { ERROR_MESSAGES, SUCCESS_MESSAGES, UI_CONFIG, COLLECTIONS } from '@/lib/constants';
import { handleFirebaseAuthError, retryOperation, logError } from '@/lib/errorHandler';

export default function Auth() {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [username, setUsername] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [validationErrors, setValidationErrors] = useState({
    email: '',
    password: '',
    username: '',
    confirmPassword: ''
  });
  const [usernameChecking, setUsernameChecking] = useState(false);
  const [usernameAvailable, setUsernameAvailable] = useState<boolean | null>(null);
  const router = useRouter();

  // Check if user is already logged in
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        // Redirect to typing test if already authenticated
        router.push('/typing-test');
      }
    });
    return () => unsubscribe();
  }, [router]);

  // Real-time validation
  useEffect(() => {
    const errors = { email: '', password: '', username: '', confirmPassword: '' };
    
    if (email && !validateEmail(email)) {
      errors.email = 'Format email tidak valid';
    }
    
    if (password) {
      const pwdValidation = validatePassword(password);
      if (!pwdValidation.valid) {
        errors.password = pwdValidation.message;
      }
    }
    
    if (!isLogin && username) {
      const usernameValidation = validateUsername(username);
      if (!usernameValidation.valid) {
        errors.username = usernameValidation.message;
      }
    }
    
    if (!isLogin && confirmPassword && password !== confirmPassword) {
      errors.confirmPassword = 'Password tidak cocok';
    }
    
    setValidationErrors(errors);
  }, [email, password, username, confirmPassword, isLogin]);

  // Check username availability in Firestore
  useEffect(() => {
    if (isLogin || !username || username.length < 3) {
      setUsernameAvailable(null);
      return;
    }

    const usernameValidation = validateUsername(username);
    if (!usernameValidation.valid) {
      setUsernameAvailable(null);
      return;
    }

    setUsernameChecking(true);
    const timeoutId = setTimeout(async () => {
      try {
        const q = query(collection(db, COLLECTIONS.USERS), where('username', '==', username.toLowerCase()));
        const snapshot = await getDocs(q);
        setUsernameAvailable(snapshot.empty);
      } catch (error) {
        console.error('Error checking username:', error);
        setUsernameAvailable(null);
      } finally {
        setUsernameChecking(false);
      }
    }, 300); // Debounce 300ms - lebih cepat!

    return () => clearTimeout(timeoutId);
  }, [username, isLogin]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      // Sanitize and trim inputs
      const trimmedEmail = sanitizeInput(email);
      const trimmedPassword = password.trim();
      const trimmedUsername = sanitizeInput(username);

      // Validate email
      if (!validateEmail(trimmedEmail)) {
        setError(ERROR_MESSAGES.INVALID_EMAIL_FORMAT);
        setLoading(false);
        return;
      }

      let userCredential: UserCredential;

      if (isLogin) {
        // ===== LOGIN LOGIC =====
        if (!trimmedEmail || !trimmedPassword) {
          setError(ERROR_MESSAGES.EMPTY_EMAIL);
          setLoading(false);
          return;
        }

        userCredential = await signInWithEmailAndPassword(auth, trimmedEmail, trimmedPassword);
        
        // Check if user data exists in Firestore
        const userDocRef = doc(db, COLLECTIONS.USERS, userCredential.user.uid);
        const userDoc = await getDoc(userDocRef);
        
        if (!userDoc.exists()) {
          // Create document for legacy users
          await setDoc(userDocRef, {
            email: trimmedEmail,
            displayName: userCredential.user.displayName || 'User',
            createdAt: serverTimestamp(),
            lastLogin: serverTimestamp(),
            stats: {
              totalTests: 0,
              bestWPM: 0,
              bestAccuracy: 0,
              averageWPM: 0,
              totalWordsTyped: 0,
            }
          });
        } else {
          // Update last login
          await setDoc(userDocRef, {
            lastLogin: serverTimestamp(),
          }, { merge: true });
        }

        setSuccess(SUCCESS_MESSAGES.LOGIN);
        setTimeout(() => {
          router.push('/typing-test');
        }, UI_CONFIG.AUTO_REDIRECT_DELAY);
        
      } else {
        // ===== REGISTER LOGIC =====
        
        // Validate all fields
        if (!trimmedUsername || !trimmedEmail || !trimmedPassword) {
          setError('Semua field harus diisi');
          setLoading(false);
          return;
        }

        // Validate username
        const usernameValidation = validateUsername(trimmedUsername);
        if (!usernameValidation.valid) {
          setError(usernameValidation.message);
          setLoading(false);
          return;
        }

        // Check if username already exists
        try {
          const usernameQuery = query(
            collection(db, COLLECTIONS.USERS), 
            where('username', '==', trimmedUsername.toLowerCase())
          );
          const usernameSnapshot = await getDocs(usernameQuery);
          
          if (!usernameSnapshot.empty) {
            setError('Username sudah digunakan, pilih username lain');
            setLoading(false);
            return;
          }
        } catch (checkError) {
          console.error('Error checking username:', checkError);
          // Continue anyway if check fails
        }

        // Validate password
        const passwordValidation = validatePassword(trimmedPassword);
        if (!passwordValidation.valid) {
          setError(passwordValidation.message);
          setLoading(false);
          return;
        }

        // Check password confirmation
        if (trimmedPassword !== confirmPassword) {
          setError(ERROR_MESSAGES.PASSWORD_MISMATCH);
          setLoading(false);
          return;
        }
        
        // Create user account
        userCredential = await createUserWithEmailAndPassword(auth, trimmedEmail, trimmedPassword);
        
        // Update user profile with display name
        await updateProfile(userCredential.user, {
          displayName: trimmedUsername
        });

        // Save user data to Firestore
        await setDoc(doc(db, COLLECTIONS.USERS, userCredential.user.uid), {
          uid: userCredential.user.uid,
          username: trimmedUsername.toLowerCase(), // Store lowercase for consistent queries
          displayName: trimmedUsername, // Keep original case for display
          email: trimmedEmail,
          createdAt: serverTimestamp(),
          lastLogin: serverTimestamp(),
          emailVerified: false,
          stats: {
            totalTests: 0,
            bestWPM: 0,
            bestAccuracy: 0,
            averageWPM: 0,
            totalWordsTyped: 0,
          }
        });

        // Send email verification
        try {
          await sendEmailVerification(userCredential.user);
          console.log('Verification email sent');
        } catch (verifyError) {
          console.error('Error sending verification email:', verifyError);
        }

        setSuccess('✅ Registrasi berhasil! Silakan login dengan akun Anda');
        
        // Sign out user after registration
        await signOut(auth);
        
        // Switch to login mode after delay
        setTimeout(() => {
          handleTabSwitch(true); // Switch to login tab
          setEmail(trimmedEmail); // Pre-fill email
        }, 2000);
      }
    } catch (err: any) {
      console.error('❌ Authentication Error:', {
        code: err.code,
        message: err.message,
        fullError: err
      });
      
      logError('Authentication', err, {
        isLogin,
        attemptedEmail: email,
      });
      
      // Handle Firebase authentication errors with friendly messages
      let errorMessage = handleFirebaseAuthError(err.code || err.message);
      
      // Special handling for Firebase configuration errors
      if (err.message?.includes('Firebase configuration')) {
        errorMessage = '⚠️ Firebase belum dikonfigurasi dengan benar. Periksa file .env.local';
      } else if (err.message?.includes('auth/configuration-not-found')) {
        errorMessage = '⚠️ Firebase Authentication belum diaktifkan. Enable Email/Password di Firebase Console';
      } else if (err.code === 'auth/invalid-api-key') {
        errorMessage = '⚠️ API Key Firebase tidak valid. Periksa konfigurasi Firebase';
      }
      
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  // Handle tab switch
  const handleTabSwitch = (isLoginMode: boolean) => {
    setIsLogin(isLoginMode);
    setError('');
    setSuccess('');
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    setUsername('');
    setValidationErrors({ email: '', password: '', username: '', confirmPassword: '' });
    setUsernameAvailable(null);
    setUsernameChecking(false);
  };

  return (
    <div className="min-h-screen gaming-bg flex items-center justify-center p-4 relative overflow-hidden">
      {/* Animated Background with Gaming Elements */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {/* Gradient Orbs */}
        <div className="absolute w-96 h-96 -top-48 -left-48 bg-yellow-500 rounded-full opacity-20 blur-3xl float"></div>
        <div className="absolute w-96 h-96 -bottom-48 -right-48 bg-orange-500 rounded-full opacity-20 blur-3xl float" style={{animationDelay: '1s'}}></div>
        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-gradient-to-r from-yellow-500/10 to-orange-500/10 rounded-full blur-3xl"></div>
        
        {/* Gaming Icons Pattern - Icons8 Style SVG */}
        <div className="absolute top-10 left-10 text-yellow-500/10 float">
          <svg className="w-20 h-20" viewBox="0 0 24 24" fill="currentColor">
            <path d="M6 2C4.89 2 4 2.9 4 4V12C4 13.1 4.89 14 6 14H7V20H17V14H18C19.11 14 20 13.1 20 12V4C20 2.9 19.11 2 18 2H6M11.5 4C11.78 4 12 4.22 12 4.5V5.5C12 5.78 11.78 6 11.5 6S11 5.78 11 5.5V4.5C11 4.22 11.22 4 11.5 4M16.5 9C16.78 9 17 9.22 17 9.5V10.5C17 10.78 16.78 11 16.5 11S16 10.78 16 10.5V9.5C16 9.22 16.22 9 16.5 9Z"/>
          </svg>
        </div>
        <div className="absolute top-20 right-20 text-orange-500/10 float" style={{animationDelay: '0.5s'}}>
          <svg className="w-16 h-16" viewBox="0 0 24 24" fill="currentColor">
            <path d="M19,20H5V4H7V7H17V4H19M12,2A1,1 0 0,1 13,3A1,1 0 0,1 12,4A1,1 0 0,1 11,3A1,1 0 0,1 12,2M19,2H14.82C14.4,0.84 13.3,0 12,0C10.7,0 9.6,0.84 9.18,2H5A2,2 0 0,0 3,4V20A2,2 0 0,0 5,22H19A2,2 0 0,0 21,20V4A2,2 0 0,0 19,2Z"/>
          </svg>
        </div>
        <div className="absolute bottom-20 left-20 text-yellow-500/10 float" style={{animationDelay: '1s'}}>
          <svg className="w-24 h-24" viewBox="0 0 24 24" fill="currentColor">
            <path d="M20.2,5.9L21.8,4.3L19.1,1.7L17.5,3.3C16.8,2.9 16,2.6 15.2,2.4L14.5,0H10.5L9.8,2.4C9,2.6 8.2,2.9 7.5,3.3L5.9,1.7L3.3,4.3L4.9,5.9C4.5,6.6 4.2,7.4 4,8.2L1.5,8.9V12.9L4,13.6C4.2,14.4 4.5,15.2 4.9,15.9L3.3,17.5L5.9,20.1L7.5,18.5C8.2,18.9 9,19.2 9.8,19.4L10.5,21.9H14.5L15.2,19.4C16,19.2 16.8,18.9 17.5,18.5L19.1,20.1L21.7,17.5L20.1,15.9C20.5,15.2 20.8,14.4 21,13.6L23.5,12.9V8.9L21,8.2C20.8,7.4 20.5,6.6 20.2,5.9M12.5,16.3C9.8,16.3 7.7,14.2 7.7,11.5C7.7,8.8 9.8,6.7 12.5,6.7C15.2,6.7 17.3,8.8 17.3,11.5C17.3,14.2 15.2,16.3 12.5,16.3Z"/>
          </svg>
        </div>
        <div className="absolute bottom-10 right-10 text-orange-500/10 float" style={{animationDelay: '1.5s'}}>
          <svg className="w-16 h-16" viewBox="0 0 24 24" fill="currentColor">
            <path d="M13 10V3L4 14h7v7l9-11h-7z"/>
          </svg>
        </div>
      </div>

      <div className="relative neon-card rounded-3xl shadow-2xl p-8 w-full max-w-md bounce-in">
        {/* Logo & Title */}
        <div className="text-center mb-8">
          <div className="inline-block mb-4 relative">
            {/* Logo Image */}
            <div className="relative">
              <div className="absolute inset-0 bg-gradient-to-r from-yellow-400 to-orange-500 rounded-2xl blur-xl opacity-50 pulse-glow"></div>
              <div className="relative bg-gradient-to-br from-gray-800 to-gray-900 p-5 rounded-2xl border-2 border-yellow-500/50 shadow-2xl">
                {/* Logo */}
                <img 
                  src="/Logo.png" 
                  alt="TypeTipes Logo" 
                  className="w-20 h-20 object-cover rounded-xl"
                />
                {/* Fallback: Gaming Keyboard SVG Icon */}
                <svg className="w-20 h-20 hidden" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
                  {/* Keyboard Base */}
                  <rect x="10" y="30" width="80" height="45" rx="6" fill="url(#keyboardGrad)" stroke="#FCD34D" strokeWidth="2"/>
                  
                  {/* WASD Keys (Gaming highlight) */}
                  <rect x="20" y="40" width="10" height="10" rx="2" fill="#FCD34D" opacity="0.9"/>
                  <rect x="20" y="52" width="10" height="10" rx="2" fill="#FCD34D" opacity="0.9"/>
                  <rect x="32" y="52" width="10" height="10" rx="2" fill="#FCD34D" opacity="0.9"/>
                  <rect x="44" y="52" width="10" height="10" rx="2" fill="#FCD34D" opacity="0.9"/>
                  
                  {/* Other Keys */}
                  <rect x="58" y="40" width="10" height="10" rx="2" fill="#4B5563" opacity="0.6"/>
                  <rect x="70" y="40" width="10" height="10" rx="2" fill="#4B5563" opacity="0.6"/>
                  <rect x="58" y="52" width="10" height="10" rx="2" fill="#4B5563" opacity="0.6"/>
                  <rect x="70" y="52" width="10" height="10" rx="2" fill="#4B5563" opacity="0.6"/>
                  
                  {/* Space Bar */}
                  <rect x="25" y="64" width="50" height="8" rx="2" fill="url(#spaceGrad)"/>
                  
                  {/* LED Indicators */}
                  <circle cx="15" cy="35" r="2" fill="#FCD34D" opacity="0.8">
                    <animate attributeName="opacity" values="0.8;1;0.8" dur="2s" repeatCount="indefinite"/>
                  </circle>
                  <circle cx="22" cy="35" r="2" fill="#F59E0B" opacity="0.8">
                    <animate attributeName="opacity" values="0.8;1;0.8" dur="2s" begin="0.5s" repeatCount="indefinite"/>
                  </circle>
                  <circle cx="29" cy="35" r="2" fill="#FCD34D" opacity="0.8">
                    <animate attributeName="opacity" values="0.8;1;0.8" dur="2s" begin="1s" repeatCount="indefinite"/>
                  </circle>
                  
                  {/* Gradients */}
                  <defs>
                    <linearGradient id="keyboardGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#1F2937" />
                      <stop offset="100%" stopColor="#111827" />
                    </linearGradient>
                    <linearGradient id="spaceGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#F59E0B" />
                      <stop offset="50%" stopColor="#FCD34D" />
                      <stop offset="100%" stopColor="#F59E0B" />
                    </linearGradient>
                  </defs>
                </svg>
              </div>
            </div>
            <h1 className="text-5xl font-bold text-yellow-400 mt-4 gaming-title neon-pulse">
              TYPETIPES
            </h1>
          </div>
          <p className="text-gray-300 text-sm font-medium tracking-wide flex items-center justify-center gap-2">
            <svg className="w-5 h-5 text-yellow-400" viewBox="0 0 24 24" fill="currentColor">
              <path d="M13 10V3L4 14h7v7l9-11h-7z"/>
            </svg>
            Level Up Your Typing Skills
            <svg className="w-5 h-5 text-yellow-400" viewBox="0 0 24 24" fill="currentColor">
              <path d="M13 10V3L4 14h7v7l9-11h-7z"/>
            </svg>
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="flex mb-6 bg-gray-900/80 rounded-xl p-1.5 border border-yellow-500/20">
          <button
            type="button"
            onClick={() => handleTabSwitch(true)}
            className={`flex-1 py-3 px-4 rounded-lg font-bold transition-all gaming-title text-sm flex items-center justify-center gap-2 ${
              isLogin
                ? 'bg-gradient-to-r from-yellow-500 to-orange-500 text-gray-900 shadow-lg shadow-yellow-500/50'
                : 'text-gray-400 hover:text-yellow-400'
            }`}
          >
            {isLogin && (
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                <path d="M6 2C4.89 2 4 2.9 4 4V12C4 13.1 4.89 14 6 14H7V20H17V14H18C19.11 14 20 13.1 20 12V4C20 2.9 19.11 2 18 2H6M11.5 4C11.78 4 12 4.22 12 4.5V5.5C12 5.78 11.78 6 11.5 6S11 5.78 11 5.5V4.5C11 4.22 11.22 4 11.5 4M16.5 9C16.78 9 17 9.22 17 9.5V10.5C17 10.78 16.78 11 16.5 11S16 10.78 16 10.5V9.5C16 9.22 16.22 9 16.5 9Z"/>
              </svg>
            )}
            LOGIN
          </button>
          <button
            type="button"
            onClick={() => handleTabSwitch(false)}
            className={`flex-1 py-3 px-4 rounded-lg font-bold transition-all gaming-title text-sm flex items-center justify-center gap-2 ${
              !isLogin
                ? 'bg-gradient-to-r from-yellow-500 to-orange-500 text-gray-900 shadow-lg shadow-yellow-500/50'
                : 'text-gray-400 hover:text-yellow-400'
            }`}
          >
            {!isLogin && (
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 3L1 9L12 15L21 10.09V17H23V9M5 13.18V17.18L12 21L19 17.18V13.18L12 17L5 13.18Z"/>
              </svg>
            )}
            REGISTER
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {!isLogin && (
            <div className="slide-in">
              <label className="block text-sm font-bold text-yellow-400 mb-2 gaming-title flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 4A4 4 0 1 0 16 8A4 4 0 0 0 12 4M12 6A2 2 0 1 1 10 8A2 2 0 0 1 12 6M12 13C9.33 13 4 14.33 4 17V20H20V17C20 14.33 14.67 13 12 13M12 14.9C14.97 14.9 18.1 16.36 18.1 17V18.1H5.9V17C5.9 16.36 9 14.9 12 14.9Z"/>
                  </svg>
                  USERNAME
                </span>
                {usernameChecking && (
                  <span className="text-blue-400 text-xs font-normal flex items-center gap-1">
                    <svg className="w-3 h-3 animate-spin" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M12,4V2A10,10 0 0,0 2,12H4A8,8 0 0,1 12,4Z"/>
                    </svg>
                    Checking...
                  </span>
                )}
                {!usernameChecking && usernameAvailable === true && (
                  <span className="text-green-400 text-xs font-normal flex items-center gap-1">
                    <svg className="w-3 h-3" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M21,7L9,19L3.5,13.5L4.91,12.09L9,16.17L19.59,5.59L21,7Z"/>
                    </svg>
                    Available
                  </span>
                )}
                {!usernameChecking && usernameAvailable === false && (
                  <span className="text-red-400 text-xs font-normal flex items-center gap-1">
                    <svg className="w-3 h-3" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z"/>
                    </svg>
                    Taken
                  </span>
                )}
                {validationErrors.username && !usernameChecking && (
                  <span className="text-red-400 text-xs font-normal flex items-center gap-1">
                    <svg className="w-3 h-3" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M13 13H11V7H13M13 17H11V15H13M12 2A10 10 0 0 0 2 12A10 10 0 0 0 12 22A10 10 0 0 0 22 12A10 10 0 0 0 12 2Z"/>
                    </svg>
                    {validationErrors.username}
                  </span>
                )}
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className={`w-full px-4 py-3.5 bg-gray-900/80 border-2 ${
                  validationErrors.username || (usernameAvailable === false && !validationErrors.username)
                    ? 'border-red-500 focus:border-red-400 focus:ring-red-500/30' 
                    : usernameAvailable === true && !validationErrors.username
                    ? 'border-green-500 focus:border-green-400 focus:ring-green-500/30'
                    : 'border-gray-700 focus:border-yellow-500 focus:ring-yellow-500/30'
                } text-white rounded-xl focus:ring-2 outline-none transition-all font-medium ${
                  loading ? 'opacity-50 cursor-not-allowed' : ''
                }`}
                placeholder="Enter your username (3-20 characters)"
                required={!isLogin}
                minLength={3}
                maxLength={20}
                disabled={loading}
              />
              {!validationErrors.username && (
                <p className="text-xs text-gray-500 mt-1.5 flex items-center">
                  <svg className="w-3 h-3 text-green-500 mr-1" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M21,7L9,19L3.5,13.5L4.91,12.09L9,16.17L19.59,5.59L21,7Z"/>
                  </svg>
                  Huruf, angka, dan underscore saja
                </p>
              )}
            </div>
          )}

          <div>
            <label className="block text-sm font-bold text-yellow-400 mb-2 gaming-title flex items-center justify-between">
              <span className="flex items-center gap-2">
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M22 6C22 4.9 21.1 4 20 4H4C2.9 4 2 4.9 2 6V18C2 19.1 2.9 20 4 20H20C21.1 20 22 19.1 22 18V6M20 6L12 11L4 6H20M20 18H4V8L12 13L20 8V18Z"/>
                </svg>
                EMAIL
              </span>
              {validationErrors.email && (
                <span className="text-red-400 text-xs font-normal flex items-center gap-1">
                  <svg className="w-3 h-3" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M13 13H11V7H13M13 17H11V15H13M12 2A10 10 0 0 0 2 12A10 10 0 0 0 12 22A10 10 0 0 0 22 12A10 10 0 0 0 12 2Z"/>
                  </svg>
                  {validationErrors.email}
                </span>
              )}
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={`w-full px-4 py-3.5 bg-gray-900/80 border-2 ${
                validationErrors.email 
                  ? 'border-red-500 focus:border-red-400 focus:ring-red-500/30' 
                  : 'border-gray-700 focus:border-yellow-500 focus:ring-yellow-500/30'
              } text-white rounded-xl focus:ring-2 outline-none transition-all font-medium ${
                loading ? 'opacity-50 cursor-not-allowed' : ''
              }`}
              placeholder="your@email.com"
              required
              disabled={loading}
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-yellow-400 mb-2 gaming-title flex items-center justify-between">
              <span className="flex items-center gap-2">
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12,17A2,2 0 0,0 14,15C14,13.89 13.1,13 12,13A2,2 0 0,0 10,15A2,2 0 0,0 12,17M18,8A2,2 0 0,1 20,10V20A2,2 0 0,1 18,22H6A2,2 0 0,1 4,20V10C4,8.89 4.9,8 6,8H7V6A5,5 0 0,1 12,1A5,5 0 0,1 17,6V8H18M12,3A3,3 0 0,0 9,6V8H15V6A3,3 0 0,0 12,3Z"/>
                </svg>
                PASSWORD
              </span>
              {validationErrors.password && (
                <span className="text-red-400 text-xs font-normal flex items-center gap-1">
                  <svg className="w-3 h-3" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M13 13H11V7H13M13 17H11V15H13M12 2A10 10 0 0 0 2 12A10 10 0 0 0 12 22A10 10 0 0 0 22 12A10 10 0 0 0 12 2Z"/>
                  </svg>
                  {validationErrors.password}
                </span>
              )}
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={`w-full px-4 py-3.5 pr-12 bg-gray-900/80 border-2 ${
                  validationErrors.password 
                    ? 'border-red-500 focus:border-red-400 focus:ring-red-500/30' 
                    : 'border-gray-700 focus:border-yellow-500 focus:ring-yellow-500/30'
                } text-white rounded-xl focus:ring-2 outline-none transition-all font-medium ${
                  loading ? 'opacity-50 cursor-not-allowed' : ''
                }`}
                placeholder="Minimum 6 characters"
                required
                minLength={6}
                maxLength={50}
                disabled={loading}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-yellow-400 transition-colors"
                disabled={loading}
                tabIndex={-1}
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                  {showPassword ? (
                    <path d="M12,9A3,3 0 0,1 15,12A3,3 0 0,1 12,15A3,3 0 0,1 9,12A3,3 0 0,1 12,9M12,4.5C17,4.5 21.27,7.61 23,12C21.27,16.39 17,19.5 12,19.5C7,19.5 2.73,16.39 1,12C2.73,7.61 7,4.5 12,4.5M3.18,12C4.83,15.36 8.24,17.5 12,17.5C15.76,17.5 19.17,15.36 20.82,12C19.17,8.64 15.76,6.5 12,6.5C8.24,6.5 4.83,8.64 3.18,12Z"/>
                  ) : (
                    <path d="M2,5.27L3.28,4L20,20.72L18.73,22L15.65,18.92C14.5,19.3 13.28,19.5 12,19.5C7,19.5 2.73,16.39 1,12C1.69,10.24 2.79,8.69 4.19,7.46L2,5.27M12,9A3,3 0 0,1 15,12C15,12.35 14.94,12.69 14.83,13L11,9.17C11.31,9.06 11.65,9 12,9M12,4.5C17,4.5 21.27,7.61 23,12C22.18,14.08 20.79,15.88 19,17.19L17.58,15.76C18.94,14.82 20.06,13.54 20.82,12C19.17,8.64 15.76,6.5 12,6.5C10.91,6.5 9.84,6.68 8.84,7L7.3,5.47C8.74,4.85 10.33,4.5 12,4.5M3.18,12C4.83,15.36 8.24,17.5 12,17.5C12.69,17.5 13.37,17.43 14,17.29L11.72,15C10.29,14.85 9.15,13.71 9,12.28L5.6,8.87C4.61,9.72 3.78,10.78 3.18,12Z"/>
                  )}
                </svg>
              </button>
            </div>
            {!isLogin && !validationErrors.password && (
              <p className="text-xs text-gray-500 mt-1.5 flex items-center">
                <svg className="w-3 h-3 text-green-500 mr-1" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M21,7L9,19L3.5,13.5L4.91,12.09L9,16.17L19.59,5.59L21,7Z"/>
                </svg>
                Minimal 6 karakter, maksimal 50
              </p>
            )}
          </div>

          {!isLogin && (
            <div className="slide-in">
              <label className="block text-sm font-bold text-yellow-400 mb-2 gaming-title flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12,17A2,2 0 0,0 14,15C14,13.89 13.1,13 12,13A2,2 0 0,0 10,15A2,2 0 0,0 12,17M18,8A2,2 0 0,1 20,10V20A2,2 0 0,1 18,22H6A2,2 0 0,1 4,20V10C4,8.89 4.9,8 6,8H7V6A5,5 0 0,1 12,1A5,5 0 0,1 17,6V8H18M12,3A3,3 0 0,0 9,6V8H15V6A3,3 0 0,0 12,3Z"/>
                  </svg>
                  CONFIRM PASSWORD
                </span>
                {validationErrors.confirmPassword && (
                  <span className="text-red-400 text-xs font-normal flex items-center gap-1">
                    <svg className="w-3 h-3" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M13 13H11V7H13M13 17H11V15H13M12 2A10 10 0 0 0 2 12A10 10 0 0 0 12 22A10 10 0 0 0 22 12A10 10 0 0 0 12 2Z"/>
                    </svg>
                    {validationErrors.confirmPassword}
                  </span>
                )}
              </label>
              <div className="relative">
                <input
                  type={showConfirmPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className={`w-full px-4 py-3.5 pr-12 bg-gray-900/80 border-2 ${
                    validationErrors.confirmPassword 
                      ? 'border-red-500 focus:border-red-400 focus:ring-red-500/30' 
                      : 'border-gray-700 focus:border-yellow-500 focus:ring-yellow-500/30'
                  } text-white rounded-xl focus:ring-2 outline-none transition-all font-medium ${
                    loading ? 'opacity-50 cursor-not-allowed' : ''
                  }`}
                  placeholder="Re-enter your password"
                  required={!isLogin}
                  minLength={6}
                  maxLength={50}
                  disabled={loading}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-yellow-400 transition-colors"
                  disabled={loading}
                  tabIndex={-1}
                >
                  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                    {showConfirmPassword ? (
                      <path d="M12,9A3,3 0 0,1 15,12A3,3 0 0,1 12,15A3,3 0 0,1 9,12A3,3 0 0,1 12,9M12,4.5C17,4.5 21.27,7.61 23,12C21.27,16.39 17,19.5 12,19.5C7,19.5 2.73,16.39 1,12C2.73,7.61 7,4.5 12,4.5M3.18,12C4.83,15.36 8.24,17.5 12,17.5C15.76,17.5 19.17,15.36 20.82,12C19.17,8.64 15.76,6.5 12,6.5C8.24,6.5 4.83,8.64 3.18,12Z"/>
                    ) : (
                      <path d="M2,5.27L3.28,4L20,20.72L18.73,22L15.65,18.92C14.5,19.3 13.28,19.5 12,19.5C7,19.5 2.73,16.39 1,12C1.69,10.24 2.79,8.69 4.19,7.46L2,5.27M12,9A3,3 0 0,1 15,12C15,12.35 14.94,12.69 14.83,13L11,9.17C11.31,9.06 11.65,9 12,9M12,4.5C17,4.5 21.27,7.61 23,12C22.18,14.08 20.79,15.88 19,17.19L17.58,15.76C18.94,14.82 20.06,13.54 20.82,12C19.17,8.64 15.76,6.5 12,6.5C10.91,6.5 9.84,6.68 8.84,7L7.3,5.47C8.74,4.85 10.33,4.5 12,4.5M3.18,12C4.83,15.36 8.24,17.5 12,17.5C12.69,17.5 13.37,17.43 14,17.29L11.72,15C10.29,14.85 9.15,13.71 9,12.28L5.6,8.87C4.61,9.72 3.78,10.78 3.18,12Z"/>
                    )}
                  </svg>
                </button>
              </div>
            </div>
          )}

          {success && (
            <div className="bg-green-900/50 border-2 border-green-500 text-green-200 px-4 py-3.5 rounded-xl text-sm font-medium fade-in flex items-center">
              <svg className="w-6 h-6 mr-2 flex-shrink-0" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2C6.5 2 2 6.5 2 12S6.5 22 12 22 22 17.5 22 12 17.5 2 12 2M10 17L5 12L6.41 10.59L10 14.17L17.59 6.58L19 8L10 17Z"/>
              </svg>
              <span>{success}</span>
            </div>
          )}

          {error && (
            <div className="bg-red-900/50 border-2 border-red-500 text-red-200 px-4 py-3.5 rounded-xl text-sm font-medium fade-in shake flex items-center">
              <svg className="w-6 h-6 mr-2 flex-shrink-0" viewBox="0 0 24 24" fill="currentColor">
                <path d="M13 13H11V7H13M13 17H11V15H13M12 2A10 10 0 0 0 2 12A10 10 0 0 0 12 22A10 10 0 0 0 22 12A10 10 0 0 0 12 2Z"/>
              </svg>
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={
              loading || 
              Object.values(validationErrors).some(err => err !== '') ||
              (!isLogin && usernameAvailable === false) ||
              (!isLogin && usernameChecking)
            }
            className="w-full bg-gradient-to-r from-yellow-500 to-orange-500 hover:from-yellow-400 hover:to-orange-400 text-gray-900 font-black py-4 px-4 rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed hover:shadow-xl hover:shadow-yellow-500/50 hover:scale-[1.02] active:scale-[0.98] gaming-btn gaming-title text-lg relative overflow-hidden group"
          >
            {/* Shimmer effect */}
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent translate-x-[-200%] group-hover:translate-x-[200%] transition-transform duration-700"></div>
            
            {loading ? (
              <span className="flex items-center justify-center relative z-10">
                <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-gray-900" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                LOADING...
              </span>
            ) : (
              <span className="relative z-10 flex items-center justify-center gap-2">
                {isLogin ? (
                  <>
                    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M10,17V14H3V10H10V7L15,12L10,17M10,2H19A2,2 0 0,1 21,4V20A2,2 0 0,1 19,22H10A2,2 0 0,1 8,20V18H10V20H19V4H10V6H8V4A2,2 0 0,1 10,2Z"/>
                    </svg>
                    SIGN IN NOW
                  </>
                ) : (
                  <>
                    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M15,14C12.33,14 7,15.33 7,18V20H23V18C23,15.33 17.67,14 15,14M6,10V7H4V10H1V12H4V15H6V12H9V10M15,12A4,4 0 0,0 19,8A4,4 0 0,0 15,4A4,4 0 0,0 11,8A4,4 0 0,0 15,12Z"/>
                    </svg>
                    CREATE ACCOUNT
                  </>
                )}
              </span>
            )}
          </button>
        </form>

        <p className="text-center text-sm text-gray-400 mt-6">
          {isLogin ? "Don't have an account?" : 'Already have an account?'}{' '}
          <button
            type="button"
            onClick={() => handleTabSwitch(!isLogin)}
            className="text-yellow-400 hover:text-yellow-300 font-bold transition-colors gaming-title hover:underline"
            disabled={loading}
          >
            {isLogin ? '✨ SIGN UP' : '🚀 SIGN IN'}
          </button>
        </p>

        {/* Features Info - Gaming Icons from Icons8 */}
        <div className="mt-8 pt-6 border-t border-gray-700/50">
          <div className="grid grid-cols-3 gap-4 text-center">
            <div className="fade-in neon-card rounded-xl p-3 hover:scale-110 transition-all duration-300 hover:shadow-lg hover:shadow-yellow-500/30 group cursor-pointer">
              {/* Lightning Bolt Icon - Icons8 Gaming Style */}
              <div className="mb-2 inline-block">
                <svg className="w-10 h-10 mx-auto text-yellow-400 group-hover:scale-125 transition-transform duration-300" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M35 8L15 32H28L24 56L52 24H38L35 8Z" fill="currentColor" stroke="#F59E0B" strokeWidth="2" strokeLinejoin="round">
                    <animate attributeName="opacity" values="1;0.7;1" dur="1.5s" repeatCount="indefinite"/>
                  </path>
                  <path d="M35 8L15 32H28L24 56L52 24H38L35 8Z" fill="url(#lightning)" opacity="0.8"/>
                  <defs>
                    <linearGradient id="lightning" x1="15" y1="8" x2="52" y2="56" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor="#FCD34D"/>
                      <stop offset="100%" stopColor="#F59E0B"/>
                    </linearGradient>
                  </defs>
                </svg>
              </div>
              <p className="text-xs text-yellow-400 font-bold gaming-title">FAST</p>
              <p className="text-[10px] text-gray-500 group-hover:text-gray-400 transition-colors">Lightning Speed</p>
            </div>
            <div className="fade-in neon-card rounded-xl p-3 hover:scale-110 transition-all duration-300 hover:shadow-lg hover:shadow-red-500/30 group cursor-pointer" style={{animationDelay: '0.1s'}}>
              {/* Target Icon - Icons8 Gaming Style */}
              <div className="mb-2 inline-block">
                <svg className="w-10 h-10 mx-auto text-red-400 group-hover:scale-125 group-hover:rotate-180 transition-all duration-500" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <circle cx="32" cy="32" r="28" stroke="#EF4444" strokeWidth="2" fill="none"/>
                  <circle cx="32" cy="32" r="20" stroke="#F87171" strokeWidth="2" fill="none">
                    <animate attributeName="r" values="20;22;20" dur="2s" repeatCount="indefinite"/>
                  </circle>
                  <circle cx="32" cy="32" r="12" stroke="#FCA5A5" strokeWidth="2" fill="none"/>
                  <circle cx="32" cy="32" r="6" fill="url(#targetGrad)">
                    <animate attributeName="r" values="6;8;6" dur="1.5s" repeatCount="indefinite"/>
                  </circle>
                  <defs>
                    <radialGradient id="targetGrad">
                      <stop offset="0%" stopColor="#FCA5A5"/>
                      <stop offset="100%" stopColor="#EF4444"/>
                    </radialGradient>
                  </defs>
                </svg>
              </div>
              <p className="text-xs text-red-400 font-bold gaming-title">ACCURATE</p>
              <p className="text-[10px] text-gray-500 group-hover:text-gray-400 transition-colors">Precision Typing</p>
            </div>
            <div className="fade-in neon-card rounded-xl p-3 hover:scale-110 transition-all duration-300 hover:shadow-lg hover:shadow-blue-500/30 group cursor-pointer" style={{animationDelay: '0.2s'}}>
              {/* Chart Icon - Icons8 Gaming Style */}
              <div className="mb-2 inline-block">
                <svg className="w-10 h-10 mx-auto text-blue-400 group-hover:scale-125 transition-transform duration-300" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <rect x="8" y="40" width="12" height="16" rx="2" fill="url(#bar1)">
                    <animate attributeName="height" values="16;20;16" dur="1.5s" repeatCount="indefinite"/>
                    <animate attributeName="y" values="40;36;40" dur="1.5s" repeatCount="indefinite"/>
                  </rect>
                  <rect x="26" y="28" width="12" height="28" rx="2" fill="url(#bar2)">
                    <animate attributeName="height" values="28;32;28" dur="1.5s" begin="0.3s" repeatCount="indefinite"/>
                    <animate attributeName="y" values="28;24;28" dur="1.5s" begin="0.3s" repeatCount="indefinite"/>
                  </rect>
                  <rect x="44" y="12" width="12" height="44" rx="2" fill="url(#bar3)">
                    <animate attributeName="height" values="44;48;44" dur="1.5s" begin="0.6s" repeatCount="indefinite"/>
                    <animate attributeName="y" values="12;8;12" dur="1.5s" begin="0.6s" repeatCount="indefinite"/>
                  </rect>
                  <defs>
                    <linearGradient id="bar1" x1="14" y1="40" x2="14" y2="56" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor="#93C5FD"/>
                      <stop offset="100%" stopColor="#3B82F6"/>
                    </linearGradient>
                    <linearGradient id="bar2" x1="32" y1="28" x2="32" y2="56" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor="#60A5FA"/>
                      <stop offset="100%" stopColor="#2563EB"/>
                    </linearGradient>
                    <linearGradient id="bar3" x1="50" y1="12" x2="50" y2="56" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor="#60A5FA"/>
                      <stop offset="100%" stopColor="#1D4ED8"/>
                    </linearGradient>
                  </defs>
                </svg>
              </div>
              <p className="text-xs text-blue-400 font-bold gaming-title">TRACK</p>
              <p className="text-[10px] text-gray-500 group-hover:text-gray-400 transition-colors">Monitor Progress</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
