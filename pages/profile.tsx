import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import { auth } from '@/lib/firebase';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import Link from 'next/link';
import {
  getUserProfile,
  updateUserProfile,
  changeUserPassword,
  permanentDeleteUser,
  getUserStatsSummary,
  exportUserData,
  updateUserPhoto,
  deleteUserPhoto,
  UserProfile,
  UpdateUserData,
} from '@/lib/crudService';
import { validateUsername, validateEmail, validatePassword } from '@/lib/validation';
import { handleFirebaseAuthError, logError } from '@/lib/errorHandler';
import PhotoUpload from '@/components/PhotoUpload';
import Avatar from '@/components/Avatar';
import PhotoModal from '@/components/PhotoModal';

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [stats, setStats] = useState<any>(null);

  // Edit mode states
  const [editMode, setEditMode] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');

  // Password change states
  const [showPasswordChange, setShowPasswordChange] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Delete account states
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');

  // Photo modal state
  const [showPhotoModal, setShowPhotoModal] = useState(false);

  // UI states
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  // Auth check & load data
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
        await loadUserData(currentUser.uid);
      } else {
        router.push('/');
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, [router]);

  const loadUserData = async (uid: string) => {
    try {
      setError(''); // Clear previous errors
      console.log('Loading profile for uid:', uid);
      
      const [userProfile, userStats] = await Promise.all([
        getUserProfile(uid),
        getUserStatsSummary(uid),
      ]);

      console.log('Profile loaded:', userProfile);
      console.log('Stats loaded:', userStats);

      setProfile(userProfile);
      setStats(userStats);

      if (userProfile) {
        setDisplayName(userProfile.displayName);
        setUsername(userProfile.username);
        setEmail(userProfile.email);
      }
    } catch (error: any) {
      console.error('Error loading profile:', error);
      logError('loadUserData', error, { uid });
      
      // Better error messages
      if (error.code === 'permission-denied') {
        setError('⚠️ Akses ditolak. Enable Firestore di Firebase Console');
      } else if (error.code === 'unavailable') {
        setError('⚠️ Firestore belum tersedia. Create database di Firebase Console');
      } else {
        setError(`⚠️ Gagal memuat profil: ${error.message || 'Unknown error'}`);
      }
    }
  };

  const handleUpdateProfile = async () => {
    setError('');
    setSuccess('');
    setSaving(true);

    try {
      // Validate inputs
      if (username) {
        const usernameValidation = validateUsername(username);
        if (!usernameValidation.valid) {
          setError(usernameValidation.message);
          setSaving(false);
          return;
        }
      }

      if (email && !validateEmail(email)) {
        setError('Format email tidak valid');
        setSaving(false);
        return;
      }

      const updates: UpdateUserData = {};
      
      if (displayName !== profile?.displayName) {
        updates.displayName = displayName;
      }
      if (username !== profile?.username) {
        updates.username = username;
      }
      if (email !== profile?.email) {
        updates.email = email;
      }

      if (Object.keys(updates).length === 0) {
        setError('Tidak ada perubahan yang dilakukan');
        setSaving(false);
        return;
      }

      await updateUserProfile(user.uid, updates);

      setSuccess('Profil berhasil diperbarui!');
      setEditMode(false);
      await loadUserData(user.uid);
    } catch (err: any) {
      logError('handleUpdateProfile', err);
      setError(handleFirebaseAuthError(err.code) || err.message);
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoUpload = async (base64: string) => {
    setError('');
    setSuccess('');
    setSaving(true);

    try {
      await updateUserPhoto(user.uid, base64);
      setSuccess('Foto profil berhasil diperbarui!');
      await loadUserData(user.uid);
    } catch (err: any) {
      logError('handlePhotoUpload', err);
      setError('Gagal update foto profil: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoDelete = async () => {
    if (!confirm('Hapus foto profil?')) return;

    setError('');
    setSuccess('');
    setSaving(true);

    try {
      await deleteUserPhoto(user.uid);
      setSuccess('Foto profil berhasil dihapus!');
      await loadUserData(user.uid);
    } catch (err: any) {
      logError('handlePhotoDelete', err);
      setError('Gagal hapus foto profil: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async () => {
    setError('');
    setSuccess('');
    setSaving(true);

    try {
      if (!currentPassword || !newPassword || !confirmPassword) {
        setError('Semua field password harus diisi');
        setSaving(false);
        return;
      }

      const passwordValidation = validatePassword(newPassword);
      if (!passwordValidation.valid) {
        setError(passwordValidation.message);
        setSaving(false);
        return;
      }

      if (newPassword !== confirmPassword) {
        setError('Password baru tidak cocok');
        setSaving(false);
        return;
      }

      await changeUserPassword(currentPassword, newPassword);

      setSuccess('Password berhasil diubah!');
      setShowPasswordChange(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      logError('handleChangePassword', err);
      setError(handleFirebaseAuthError(err.code) || 'Password saat ini salah');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    setError('');
    setSaving(true);

    try {
      if (!deletePassword) {
        setError('Masukkan password untuk konfirmasi');
        setSaving(false);
        return;
      }

      await permanentDeleteUser(user.uid, deletePassword);

      alert('Akun berhasil dihapus. Anda akan dialihkan ke halaman login.');
      router.push('/');
    } catch (err: any) {
      logError('handleDeleteAccount', err);
      setError(handleFirebaseAuthError(err.code) || 'Password salah atau gagal menghapus akun');
    } finally {
      setSaving(false);
    }
  };

  const handleExportData = async () => {
    try {
      const data = await exportUserData(user.uid);
      
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: 'application/json',
      });
      
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `typetipes-data-${new Date().toISOString()}.json`;
      a.click();
      
      setSuccess('Data berhasil diekspor!');
    } catch (error) {
      logError('handleExportData', error);
      setError('Gagal mengekspor data');
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    router.push('/');
  };

  if (loading) {
    return (
      <div className="min-h-screen gaming-bg flex items-center justify-center">
        <div className="text-center">
          <div className="text-xl text-yellow-400 font-bold gaming-title">LOADING...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen gaming-bg text-gray-100">
      {/* Navbar */}
      <nav className="bg-gray-900/80 backdrop-blur-md border-b-2 border-yellow-500/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-20">
            <Link href="/typing-test">
              <div className="relative group cursor-pointer">
                <div className="absolute inset-0 bg-gradient-to-r from-yellow-400 to-orange-500 rounded-xl blur-md opacity-50 group-hover:opacity-75 transition-opacity"></div>
                <h1 className="relative text-3xl font-black text-yellow-400 gaming-title px-4 py-2">
                  ⚡ TYPETIPES
                </h1>
              </div>
            </Link>
            <div className="flex items-center gap-2">
              {/* Compact icon-only buttons on desktop, show text on larger screens */}
              <Link href="/typing-test">
                <span className="group relative gaming-btn px-4 py-3 bg-gray-800 hover:bg-gray-700 text-yellow-400 rounded-xl transition-all text-sm font-black cursor-pointer gaming-title shadow-lg hover:scale-110 active:scale-95 min-h-[48px] inline-flex items-center border-2 border-gray-700 hover:border-yellow-500/50" title="Typing Test">
                  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <rect x="2" y="4" width="20" height="16" rx="2"/>
                    <path d="M6 8h.01M10 8h.01M14 8h.01M6 12h.01M10 12h.01M14 12h.01M6 16h.01M10 16h.01M14 16h.01"/>
                  </svg>
                  <span className="ml-2 hidden lg:inline">TEST</span>
                </span>
              </Link>
              <Link href="/history">
                <span className="group relative gaming-btn px-4 py-3 bg-gray-800 hover:bg-gray-700 text-yellow-400 rounded-xl transition-all text-sm font-black cursor-pointer gaming-title shadow-lg hover:scale-110 active:scale-95 min-h-[48px] inline-flex items-center border-2 border-gray-700 hover:border-yellow-500/50" title="History">
                  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="M3 3v18h18"/>
                    <path d="M18 17V9"/>
                    <path d="M13 17V5"/>
                    <path d="M8 17v-3"/>
                  </svg>
                  <span className="ml-2 hidden lg:inline">HISTORY</span>
                </span>
              </Link>
              <Link href="/leaderboard">
                <span className="group relative gaming-btn px-4 py-3 bg-gray-800 hover:bg-gray-700 text-yellow-400 rounded-xl transition-all text-sm font-black cursor-pointer gaming-title shadow-lg hover:scale-110 active:scale-95 min-h-[48px] inline-flex items-center border-2 border-gray-700 hover:border-yellow-500/50" title="Leaderboard">
                  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="M12 15l-2 7h4l-2-7z"/>
                    <path d="M17 8l2-2 1 1-2 2z"/>
                    <path d="M7 8L5 6l-1 1 2 2z"/>
                    <circle cx="12" cy="11" r="5"/>
                    <circle cx="12" cy="11" r="2"/>
                  </svg>
                  <span className="ml-2 hidden lg:inline">BOARD</span>
                </span>
              </Link>
              <button
                onClick={handleLogout}
                className="px-6 py-3 bg-gray-800 hover:bg-gray-700 text-gray-200 rounded-xl transition-all text-sm font-bold gaming-title border-2 border-gray-700 hover:border-yellow-500/50 min-h-[48px] hover:scale-105 active:scale-95"
              >
                <svg className="w-4 h-4 inline-block mr-2" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
                  <polyline points="16 17 21 12 16 7"/>
                  <line x1="21" y1="12" x2="9" y2="12"/>
                </svg>
                LOGOUT
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <div className="max-w-5xl mx-auto px-4 py-8">
        <div className="neon-card rounded-3xl p-8 mb-8">
          <h1 className="text-4xl font-black text-yellow-400 mb-6 gaming-title neon-pulse">
            👤 USER PROFILE
          </h1>

          {/* Messages */}
          {success && (
            <div className="bg-green-900/50 border-2 border-green-500 text-green-200 px-4 py-3.5 rounded-xl mb-4 flex items-center">
              <svg className="w-6 h-6 mr-2" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2C6.5 2 2 6.5 2 12S6.5 22 12 22 22 17.5 22 12 17.5 2 12 2M10 17L5 12L6.41 10.59L10 14.17L17.59 6.58L19 8L10 17Z"/>
              </svg>
              {success}
            </div>
          )}

          {error && (
            <div className="bg-red-900/50 border-2 border-red-500 text-red-200 px-4 py-3.5 rounded-xl mb-4 flex items-center">
              <svg className="w-6 h-6 mr-2" viewBox="0 0 24 24" fill="currentColor">
                <path d="M13 13H11V7H13M13 17H11V15H13M12 2A10 10 0 0 0 2 12A10 10 0 0 0 12 22A10 10 0 0 0 22 12A10 10 0 0 0 12 2Z"/>
              </svg>
              {error}
            </div>
          )}

          {/* Profile Photo Section */}
          <div className="mb-8 flex justify-center">
            <PhotoUpload
              currentPhotoURL={profile?.photoURL}
              displayName={profile?.displayName || 'User'}
              onPhotoUpload={handlePhotoUpload}
              onPhotoDelete={handlePhotoDelete}
              onPhotoClick={() => profile?.photoURL && setShowPhotoModal(true)}
            />
          </div>

          {/* Profile Info */}
          <div className="grid md:grid-cols-2 gap-4 mb-6">
            <div className="stat-card rounded-xl p-5 hover:border-yellow-500/50 transition-all">
              <div className="text-xs text-gray-500 mb-1.5 gaming-title font-bold uppercase tracking-wider">DISPLAY NAME</div>
              {editMode ? (
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-900/50 border border-yellow-500/30 text-yellow-400 rounded-lg focus:border-yellow-500 focus:ring-2 focus:ring-yellow-500/20 outline-none gaming-title font-bold text-lg transition-all"
                  disabled={saving}
                  placeholder="Enter display name"
                />
              ) : (
                <div className="text-xl font-black text-yellow-400 gaming-title">
                  {profile?.displayName || 'Not set'}
                </div>
              )}
            </div>

            <div className="stat-card rounded-xl p-5 hover:border-green-500/50 transition-all">
              <div className="text-xs text-gray-500 mb-1.5 gaming-title font-bold uppercase tracking-wider">USERNAME</div>
              {editMode ? (
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-900/50 border border-green-500/30 text-green-400 rounded-lg focus:border-green-500 focus:ring-2 focus:ring-green-500/20 outline-none gaming-title font-bold text-lg transition-all"
                  disabled={saving}
                  placeholder="username"
                />
              ) : (
                <div className="text-xl font-black text-green-400 gaming-title">
                  @{profile?.username || 'Not set'}
                </div>
              )}
            </div>

            <div className="stat-card rounded-xl p-5 hover:border-blue-500/50 transition-all">
              <div className="text-xs text-gray-500 mb-1.5 gaming-title font-bold uppercase tracking-wider">EMAIL</div>
              {editMode ? (
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-900/50 border border-blue-500/30 text-blue-400 rounded-lg focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none text-base transition-all"
                  disabled={saving}
                  placeholder="email@example.com"
                />
              ) : (
                <div className="text-base font-bold text-blue-400 break-all">
                  {profile?.email || 'Not set'}
                </div>
              )}
            </div>

            <div className="stat-card rounded-xl p-5 hover:border-purple-500/50 transition-all">
              <div className="text-xs text-gray-500 mb-1.5 gaming-title font-bold uppercase tracking-wider">MEMBER SINCE</div>
              <div className="text-base font-bold text-purple-400">
                {profile?.createdAt
                  ? new Date(
                      profile.createdAt instanceof Date
                        ? profile.createdAt
                        : profile.createdAt.toDate()
                    ).toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' })
                  : 'Not set'}
              </div>
            </div>
          </div>

          {/* Action Buttons - GRID LAYOUT */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-6">
            {!editMode ? (
              <button
                onClick={() => setEditMode(true)}
                className="gaming-btn px-6 py-3.5 bg-gradient-to-r from-yellow-500 to-orange-500 hover:from-yellow-400 hover:to-orange-400 text-gray-900 font-black rounded-xl transition-all gaming-title text-sm hover:scale-105 active:scale-95 shadow-lg shadow-yellow-500/30"
              >
                <svg className="w-4 h-4 inline-block mr-2" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                </svg>
                EDIT PROFILE
              </button>
            ) : (
              <>
                <button
                  onClick={handleUpdateProfile}
                  disabled={saving}
                  className="gaming-btn px-6 py-3.5 bg-gradient-to-r from-yellow-500 to-orange-500 hover:from-yellow-400 hover:to-orange-400 text-gray-900 font-black rounded-xl transition-all gaming-title text-sm disabled:opacity-50 hover:scale-105 active:scale-95 shadow-lg shadow-yellow-500/30"
                >
                  <svg className="w-4 h-4 inline-block mr-2" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <polyline points="20 6 9 17 4 12"/>
                  </svg>
                  {saving ? 'SAVING...' : 'SAVE CHANGES'}
                </button>
                <button
                  onClick={() => {
                    setEditMode(false);
                    setDisplayName(profile?.displayName || '');
                    setUsername(profile?.username || '');
                    setEmail(profile?.email || '');
                    setError('');
                  }}
                  disabled={saving}
                  className="px-6 py-3.5 bg-gray-800 hover:bg-gray-700 text-gray-200 font-black rounded-xl transition-all gaming-title text-sm hover:scale-105 active:scale-95 border-2 border-gray-700"
                >
                  <svg className="w-4 h-4 inline-block mr-2" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <line x1="18" y1="6" x2="6" y2="18"/>
                    <line x1="6" y1="6" x2="18" y2="18"/>
                  </svg>
                  CANCEL
                </button>
              </>
            )}

            <button
              onClick={() => setShowPasswordChange(!showPasswordChange)}
              className="px-6 py-3.5 bg-gray-800 hover:bg-gray-700 text-yellow-400 font-black rounded-xl transition-all gaming-title text-sm hover:scale-105 active:scale-95 border-2 border-gray-700 hover:border-yellow-500/50"
            >
              <svg className="w-4 h-4 inline-block mr-2" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
              </svg>
              CHANGE PASSWORD
            </button>

            <button
              onClick={handleExportData}
              className="px-6 py-3.5 bg-gray-800 hover:bg-gray-700 text-yellow-400 font-black rounded-xl transition-all gaming-title text-sm hover:scale-105 active:scale-95 border-2 border-gray-700 hover:border-yellow-500/50"
            >
              <svg className="w-4 h-4 inline-block mr-2" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                <polyline points="7 10 12 15 17 10"/>
                <line x1="12" y1="15" x2="12" y2="3"/>
              </svg>
              EXPORT DATA
            </button>

            <button
              onClick={() => setShowDeleteConfirm(!showDeleteConfirm)}
              className="px-6 py-3.5 bg-gray-800 hover:bg-red-600 text-red-400 hover:text-white font-black rounded-xl transition-all gaming-title text-sm hover:scale-105 active:scale-95 border-2 border-red-500/50 hover:border-red-500"
            >
              <svg className="w-4 h-4 inline-block mr-2" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <polyline points="3 6 5 6 21 6"/>
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
              </svg>
              DELETE ACCOUNT
            </button>
          </div>
        </div>

        {/* Password Change Section */}
        {showPasswordChange && (
          <div className="neon-card rounded-3xl p-8 mb-8 border-2 border-blue-500/50">
            <h2 className="text-2xl font-black text-blue-400 mb-6 gaming-title">
              🔒 CHANGE PASSWORD
            </h2>

            <div className="space-y-4 max-w-md">
              <div>
                <label className="block text-sm font-bold text-gray-400 mb-2">Current Password</label>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full px-4 py-3 bg-gray-900 border-2 border-gray-700 text-white rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 outline-none"
                  disabled={saving}
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-gray-400 mb-2">New Password</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-4 py-3 bg-gray-900 border-2 border-gray-700 text-white rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 outline-none"
                  disabled={saving}
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-gray-400 mb-2">Confirm New Password</label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-4 py-3 bg-gray-900 border-2 border-gray-700 text-white rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 outline-none"
                  disabled={saving}
                />
              </div>

              <button
                onClick={handleChangePassword}
                disabled={saving}
                className="w-full gaming-btn px-8 py-4 bg-gradient-to-r from-yellow-500 to-orange-500 hover:from-yellow-400 hover:to-orange-400 text-gray-900 font-black rounded-xl transition-all gaming-title disabled:opacity-50 min-h-[52px] hover:scale-105 active:scale-95 shadow-lg shadow-yellow-500/30"
              >
                {saving ? 'SAVING...' : (
                  <>
                    <svg className="w-5 h-5 inline-block mr-2" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <polyline points="20 6 9 17 4 12"/>
                    </svg>
                    UPDATE PASSWORD
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Delete Account Section */}
        {showDeleteConfirm && (
          <div className="neon-card rounded-3xl p-8 border-2 border-red-500/50">
            <h2 className="text-2xl font-black text-red-400 mb-4 gaming-title">
              ⚠️ DELETE ACCOUNT
            </h2>

            <div className="bg-red-900/30 border border-red-500/50 rounded-xl p-4 mb-6">
              <p className="text-red-200 font-bold mb-2">WARNING: This action cannot be undone!</p>
              <ul className="text-red-300 text-sm space-y-1 ml-4">
                <li>• Your account will be permanently deleted</li>
                <li>• All your test results will be removed</li>
                <li>• You will lose your stats and progress</li>
                <li>• This cannot be reversed</li>
              </ul>
            </div>

            <div className="max-w-md space-y-4">
              <div>
                <label className="block text-sm font-bold text-gray-400 mb-2">
                  Enter your password to confirm
                </label>
                <input
                  type="password"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  className="w-full px-4 py-3 bg-gray-900 border-2 border-red-500/50 text-white rounded-xl focus:border-red-500 focus:ring-2 focus:ring-red-500/30 outline-none"
                  placeholder="Your password"
                  disabled={saving}
                />
              </div>

              <button
                onClick={handleDeleteAccount}
                disabled={saving}
                className="w-full gaming-btn px-8 py-4 bg-gradient-to-r from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-white font-black rounded-xl transition-all gaming-title disabled:opacity-50 min-h-[52px] hover:scale-105 active:scale-95 shadow-lg shadow-red-600/50"
              >
                {saving ? 'DELETING...' : (
                  <>
                    <svg className="w-5 h-5 inline-block mr-2" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <polyline points="3 6 5 6 21 6"/>
                      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                    </svg>
                    PERMANENTLY DELETE ACCOUNT
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Stats Summary */}
        {stats && (
          <div className="neon-card rounded-3xl p-8 mt-8">
            <h2 className="text-3xl font-black text-yellow-400 mb-6 gaming-title">
              📊 YOUR STATISTICS
            </h2>

            <div className="grid md:grid-cols-4 gap-6">
              <div className="stat-card rounded-xl p-6 text-center">
                <div className="text-sm text-gray-400 mb-2 gaming-title font-bold">TOTAL TESTS</div>
                <div className="text-4xl font-black text-yellow-400 gaming-title">
                  {stats.totalResults}
                </div>
              </div>

              <div className="stat-card rounded-xl p-6 text-center">
                <div className="text-sm text-gray-400 mb-2 gaming-title font-bold">AVG WPM</div>
                <div className="text-4xl font-black text-green-400 gaming-title">
                  {stats.averageWPM}
                </div>
              </div>

              <div className="stat-card rounded-xl p-6 text-center">
                <div className="text-sm text-gray-400 mb-2 gaming-title font-bold">AVG ACCURACY</div>
                <div className="text-4xl font-black text-blue-400 gaming-title">
                  {stats.averageAccuracy}%
                </div>
              </div>

              <div className="stat-card rounded-xl p-6 text-center">
                <div className="text-sm text-gray-400 mb-2 gaming-title font-bold">IMPROVEMENT</div>
                <div className={`text-4xl font-black gaming-title ${
                  stats.improvement.wpm > 0 ? 'text-green-400' : 'text-red-400'
                }`}>
                  {stats.improvement.wpm > 0 ? '+' : ''}{stats.improvement.wpm}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Photo Modal */}
      <PhotoModal
        isOpen={showPhotoModal}
        onClose={() => setShowPhotoModal(false)}
        photoURL={profile?.photoURL}
        displayName={profile?.displayName || user?.email?.split('@')[0] || 'User'}
      />
    </div>
  );
}
