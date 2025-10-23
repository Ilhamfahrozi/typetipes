import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/router';
import { auth, db } from '@/lib/firebase';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { collection, addDoc, query, where, orderBy, limit, getDocs, doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import Link from 'next/link';
import { WORD_LISTS, COLLECTIONS, TEST_MODES, TIME_OPTIONS, WORD_OPTIONS, UI_CONFIG } from '@/lib/constants';
import { calculateWPM, calculateAccuracy, getPerformanceRating, getAccuracyRating, checkImprovement } from '@/lib/validation';
import { useCountdown, useLocalStorage } from '@/lib/hooks';
import { createTestResult, getUserProfile } from '@/lib/crudService';

// Use word list from constants
const WORDS = WORD_LISTS.ENGLISH_COMMON;

interface TestResult {
  wpm: number;
  accuracy: number;
  correctChars: number;
  totalChars: number;
  time: number;
}

type TestMode = 'time' | 'words';
type TimeOption = 15 | 30 | 60 | 120;
type WordOption = 10 | 25 | 50 | 100;

export default function TypingTest() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [displayName, setDisplayName] = useState<string>('');
  const [loading, setLoading] = useState(true);
  
  // Test mode states with localStorage persistence
  const [testMode, setTestMode] = useLocalStorage<TestMode>('typetipes_last_mode', 'time');
  const [timeLimit, setTimeLimit] = useLocalStorage<TimeOption>('typetipes_last_time', 60);
  const [wordLimit, setWordLimit] = useLocalStorage<WordOption>('typetipes_last_words', 50);
  
  // Game mode: ranked (normal, goes to leaderboard) vs custom (user-created text, no leaderboard)
  const [gameMode, setGameMode] = useLocalStorage<'ranked' | 'custom'>('typetipes_game_mode', 'ranked');
  const [selectedDraft, setSelectedDraft] = useState<any>(null);
  
  // Test states
  const [testStarted, setTestStarted] = useState(false);
  const [testFinished, setTestFinished] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [timeElapsed, setTimeElapsed] = useState(0);
  const [currentText, setCurrentText] = useState('');
  const [userInput, setUserInput] = useState('');
  const [correctChars, setCorrectChars] = useState(0);
  const [totalChars, setTotalChars] = useState(0);
  const [currentWPM, setCurrentWPM] = useState(0);
  const [currentAccuracy, setCurrentAccuracy] = useState(100);
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [bestWPM, setBestWPM] = useState<number | null>(null);
  const [bestAccuracy, setBestAccuracy] = useState<number | null>(null);
  const [userStats, setUserStats] = useState<any>(null);
  const [userPhotoURL, setUserPhotoURL] = useState<string | undefined>(undefined);
  
  // Auto-scroll text states
  const [textOffset, setTextOffset] = useState(0); // How many chars user has completed (scrolled past)
  const [allText, setAllText] = useState(''); // Full text buffer
  
  const inputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Auth check
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
        
        // Load user data from Firestore
        try {
          const userDocRef = doc(db, COLLECTIONS.USERS, currentUser.uid);
          const userDoc = await getDoc(userDocRef);
          
          if (userDoc.exists()) {
            const userData = userDoc.data();
            setUserStats(userData.stats || null);
            setBestWPM(userData.stats?.bestWPM || null);
            setBestAccuracy(userData.stats?.bestAccuracy || null);
            setDisplayName(userData.displayName || currentUser.displayName || currentUser.email?.split('@')[0] || 'User');
            setUserPhotoURL(userData.photoURL);
          } else {
            // Create user document if doesn't exist (legacy user)
            await setDoc(userDocRef, {
              uid: currentUser.uid,
              email: currentUser.email,
              displayName: currentUser.displayName || currentUser.email?.split('@')[0] || 'User',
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
            setDisplayName(currentUser.displayName || currentUser.email?.split('@')[0] || 'User');
          }
        } catch (error) {
          console.error('Error loading user data:', error);
          setDisplayName(currentUser.displayName || currentUser.email?.split('@')[0] || 'User');
        }
      } else {
        router.push('/');
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, [router]);

  // Load best score
  const loadBestWPM = async (userId: string) => {
    try {
      const q = query(
        collection(db, COLLECTIONS.RESULTS),
        where('userId', '==', userId),
        orderBy('wpm', 'desc'),
        limit(1)
      );
      const snapshot = await getDocs(q);
      if (!snapshot.empty) {
        const bestResult = snapshot.docs[0].data();
        setBestWPM(bestResult.wpm);
        setBestAccuracy(bestResult.accuracy);
      }
    } catch (error) {
      console.error('Error loading best score:', error);
    }
  };

  // Load selected custom draft on mount
  useEffect(() => {
    const draftJson = localStorage.getItem('typetipes_selected_draft');
    const savedGameMode = localStorage.getItem('typetipes_game_mode');
    
    if (draftJson) {
      try {
        const draft = JSON.parse(draftJson);
        setSelectedDraft(draft);
        setGameMode('custom'); // Set to custom mode
        localStorage.removeItem('typetipes_selected_draft'); // Clear after loading
      } catch (error) {
        console.error('Error loading draft:', error);
      }
    } else if (savedGameMode === 'custom') {
      // If custom mode but no draft, reset to ranked
      setGameMode('ranked');
    }
  }, []);

  // Generate random text - Rolling window of 25 words
  const generateText = () => {
    // If custom mode and draft selected, use draft content
    if (gameMode === 'custom' && selectedDraft) {
      return selectedDraft.content;
    }
    
    // Otherwise generate random words
    const wordCount = 100; // Generate large pool of words for scrolling
    const randomWords = [];
    for (let i = 0; i < wordCount; i++) {
      randomWords.push(WORDS[Math.floor(Math.random() * WORDS.length)]);
    }
    return randomWords.join(' ');
  };

  // Reset test
  const resetTest = useCallback(() => {
    setTestStarted(false);
    setTestFinished(false);
    setTimeElapsed(0);
    setUserInput('');
    setCorrectChars(0);
    setTotalChars(0);
    setCurrentWPM(0);
    setCurrentAccuracy(100);
    setTestResult(null);
    setCurrentText('');
    setAllText('');
    setTextOffset(0);
    
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  // Start test
  const startTest = () => {
    resetTest();
    const newText = generateText();
    setAllText(newText); // Store full text
    setCurrentText(newText); // Display text (will be sliced during scroll)
    setTestStarted(true);
    
    // Start timer immediately
    const startTime = Date.now();
    timerRef.current = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startTime) / 1000);
      setTimeElapsed(elapsed);
      
      // Auto finish for time mode
      if (testMode === 'time' && elapsed >= timeLimit) {
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
        finishTest(inputRef.current?.value || '');
      }
    }, 100); // Update every 100ms for smoother display

    // Focus input
    setTimeout(() => inputRef.current?.focus(), 100);
  };

  // Handle input change with auto-scroll
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!testStarted || testFinished) return;

    const value = e.target.value;
    const fullTextToCompare = allText.substring(textOffset); // Text from current offset
    
    // Calculate correct characters (compare with offset text)
    let correct = 0;
    let totalTypedFromStart = textOffset + value.length;
    
    for (let i = 0; i < Math.min(value.length, fullTextToCompare.length); i++) {
      if (value[i] === fullTextToCompare[i]) {
        correct++;
      }
    }
    
    const totalCorrectFromStart = textOffset + correct;
    setCorrectChars(totalCorrectFromStart);
    setTotalChars(totalTypedFromStart);
    setUserInput(value);

    // Calculate accuracy (based on what they've typed so far)
    const accuracy = value.length > 0 ? Math.round((correct / value.length) * 100) : 100;
    setCurrentAccuracy(accuracy);

    // Calculate WPM (only if at least 1 second has passed)
    if (timeElapsed >= 1) {
      const minutes = timeElapsed / 60;
      const words = totalCorrectFromStart / 5; // Standard: 5 chars = 1 word
      const wpm = Math.max(0, Math.round(words / minutes));
      setCurrentWPM(wpm);
    }

    // AUTO-SCROLL: Check if user completed a line (reached newline or ~50 chars)
    const CHARS_PER_LINE = 50; // Approximate chars per line
    
    if (value.length >= CHARS_PER_LINE && correct >= CHARS_PER_LINE) {
      // User finished a line! Scroll text up
      const newOffset = textOffset + CHARS_PER_LINE;
      setTextOffset(newOffset);
      setUserInput(''); // Clear input for next line
      
      // Update displayed text (show from new offset)
      const remainingText = allText.substring(newOffset);
      setCurrentText(remainingText);
      
      // If running low on text, generate more
      if (gameMode === 'ranked' && remainingText.length < 200) {
        const additionalWords = [];
        for (let i = 0; i < 100; i++) {
          additionalWords.push(WORDS[Math.floor(Math.random() * WORDS.length)]);
        }
        const newAllText = allText + ' ' + additionalWords.join(' ');
        setAllText(newAllText);
        setCurrentText(newAllText.substring(newOffset));
      }
    }

    // Auto finish for words mode when typed enough words
    if (testMode === 'words') {
      const totalWordsTyped = Math.floor(totalCorrectFromStart / 5);
      
      if (totalWordsTyped >= wordLimit) {
        setTimeout(() => finishTest(value), 100);
      }
    }
  };

  // Finish test
  const finishTest = async (finalInput: string) => {
    // Prevent double-finishing
    if (testFinished) return;
    
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    setTestFinished(true);

    // Use the accumulated correct chars and total chars from state
    // (which includes all scrolled text)
    const finalCorrectChars = correctChars;
    const finalTotalChars = totalChars;

    // Accuracy is based on correct chars vs total chars TYPED (not expected)
    const accuracy = finalTotalChars > 0 ? Math.round((finalCorrectChars / finalTotalChars) * 100) : 0;
    
    // WPM calculation - ensure we have at least 1 second elapsed
    const actualTime = Math.max(timeElapsed, 1);
    const minutes = actualTime / 60;
    const words = finalCorrectChars / 5; // Standard WPM calculation
    const finalWPM = Math.max(0, Math.round(words / minutes));

    const result: TestResult = {
      wpm: finalWPM,
      accuracy,
      correctChars: finalCorrectChars,
      totalChars: allText.length, // Total expected text
      time: actualTime,
    };

    setTestResult(result);
    setCurrentWPM(finalWPM);
    setCurrentAccuracy(accuracy);

    // Save to Firestore
    if (user) {
      try {
        // Use CRUD service to save result
        await createTestResult({
          userId: user.uid,
          email: user.email || '',
          displayName: displayName || user.displayName || user.email?.split('@')[0] || 'User',
          photoURL: userPhotoURL, // Include photo for leaderboard display
          wpm: finalWPM,
          accuracy,
          correctChars: finalCorrectChars,
          totalChars: currentText.length,
          timeElapsed: actualTime,
          testMode,
          timeLimit: testMode === 'time' ? timeLimit : null,
          wordLimit: testMode === 'words' ? wordLimit : null,
          testType: gameMode, // 'ranked' or 'custom'
          timestamp: new Date(),
        });

        // Update user stats
        const userRef = doc(db, COLLECTIONS.USERS, user.uid);
        const userDoc = await getDoc(userRef);
        
        if (userDoc.exists()) {
          const userData = userDoc.data();
          const currentStats = userData.stats || {
            totalTests: 0,
            bestWPM: 0,
            bestAccuracy: 0,
            averageWPM: 0,
            totalWordsTyped: 0,
          };

          const newTotalTests = currentStats.totalTests + 1;
          const newTotalWordsTyped = currentStats.totalWordsTyped + Math.round(words);
          const newAverageWPM = Math.round(
            ((currentStats.averageWPM * currentStats.totalTests) + finalWPM) / newTotalTests
          );
          const newBestWPM = Math.max(currentStats.bestWPM, finalWPM);
          const newBestAccuracy = Math.max(currentStats.bestAccuracy, accuracy);

          await setDoc(userRef, {
            stats: {
              totalTests: newTotalTests,
              bestWPM: newBestWPM,
              bestAccuracy: newBestAccuracy,
              averageWPM: newAverageWPM,
              totalWordsTyped: newTotalWordsTyped,
              lastTestDate: new Date().toISOString(),
            },
            lastLogin: serverTimestamp(),
          }, { merge: true });

          // Update state
          setBestWPM(newBestWPM);
          setBestAccuracy(newBestAccuracy);
          setUserStats({
            totalTests: newTotalTests,
            bestWPM: newBestWPM,
            bestAccuracy: newBestAccuracy,
            averageWPM: newAverageWPM,
            totalWordsTyped: newTotalWordsTyped,
          });
        }
      } catch (error) {
        console.error('Error saving result:', error);
        // Show error to user but don't block the UI
        alert('Failed to save test result. Please check your connection and try again.');
      }
    }
  };

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyPress = (e: KeyboardEvent) => {
      // Tab to restart anytime (except when typing)
      if (e.key === 'Tab') {
        e.preventDefault();
        resetTest();
      }
      // Escape to reset anytime
      if (e.key === 'Escape') {
        e.preventDefault();
        resetTest();
      }
    };

    window.addEventListener('keydown', handleKeyPress);
    return () => window.removeEventListener('keydown', handleKeyPress);
  }, [testStarted, testFinished, resetTest]);

  // Logout
  const handleLogout = async () => {
    try {
      await signOut(auth);
      router.push('/');
    } catch (error) {
      console.error('Error logging out:', error);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen gaming-bg flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block relative">
            <div className="absolute inset-0 bg-yellow-500 rounded-full blur-2xl opacity-50 pulse-glow"></div>
            <svg className="relative animate-spin h-16 w-16 text-yellow-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          </div>
          <p className="mt-4 text-xl text-yellow-400 font-bold gaming-title">LOADING...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen gaming-bg text-gray-100">
      {/* Navbar - Gaming Style */}
      <nav className="bg-gray-900/80 backdrop-blur-md border-b border-yellow-500/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-4">
              <div className="relative group flex items-center gap-2">
                <div className="absolute inset-0 bg-gradient-to-r from-yellow-400 to-orange-500 rounded-lg blur-md opacity-40 group-hover:opacity-60 transition-opacity"></div>
                <img 
                  src="/Logo.png" 
                  alt="TypeTipes Logo" 
                  className="relative w-10 h-10 rounded-lg object-cover border-2 border-yellow-400/50 shadow-lg"
                />
                <h1 className="relative text-2xl font-black text-yellow-400 gaming-title cursor-default">
                  TYPETIPES
                </h1>
              </div>
              {bestWPM !== null && (
                <div className="hidden sm:flex items-center gap-2 neon-card px-3 py-1.5 rounded-lg">
                  <div className="text-xs text-gray-400 gaming-title">BEST</div>
                  <div className="text-xl font-black text-yellow-400 gaming-title">{bestWPM}</div>
                  <div className="text-xs text-gray-400">WPM</div>
                  <div className="text-lg">🏆</div>
                </div>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Link href="/history">
                <span className="group relative gaming-btn px-3 py-2 bg-gray-800 hover:bg-gray-700 text-yellow-400 rounded-lg transition-all text-sm font-bold cursor-pointer gaming-title shadow-md hover:scale-105 active:scale-95 inline-flex items-center border border-gray-700 hover:border-yellow-500/50" title="History">
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="M3 3v18h18"/>
                    <path d="M18 17V9"/>
                    <path d="M13 17V5"/>
                    <path d="M8 17v-3"/>
                  </svg>
                  <span className="ml-1.5 hidden lg:inline">HISTORY</span>
                </span>
              </Link>
              <Link href="/profile">
                <span className="group relative gaming-btn px-3 py-2 bg-gray-800 hover:bg-gray-700 text-yellow-400 rounded-lg transition-all text-sm font-bold cursor-pointer gaming-title shadow-md hover:scale-105 active:scale-95 inline-flex items-center border border-gray-700 hover:border-yellow-500/50" title="Profile">
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                    <circle cx="12" cy="7" r="4"/>
                  </svg>
                  <span className="ml-1.5 hidden lg:inline">PROFILE</span>
                </span>
              </Link>
              <Link href="/leaderboard">
                <span className="group relative gaming-btn px-3 py-2 bg-gradient-to-r from-yellow-500 to-orange-500 hover:from-yellow-400 hover:to-orange-400 text-gray-900 rounded-lg transition-all text-sm font-bold cursor-pointer gaming-title shadow-md hover:shadow-yellow-500/30 hover:scale-105 active:scale-95 inline-flex items-center" title="Leaderboard">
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
              <span className="text-sm text-gray-400 hidden sm:flex items-center font-medium gap-2">
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                  <circle cx="12" cy="7" r="4"/>
                </svg>
                {displayName}
              </span>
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
      <div className="max-w-5xl mx-auto px-4 py-12">
        {/* Game Mode Selector - RANKED vs CUSTOM */}
        <div className="mb-8 fade-in">
          <div className="flex items-center justify-center gap-3">
            <button
              onClick={() => { resetTest(); setGameMode('ranked'); }}
              className={`px-6 py-3 rounded-xl font-bold transition-all text-sm gaming-title inline-flex items-center gap-2 ${
                gameMode === 'ranked'
                  ? 'bg-gradient-to-r from-yellow-500 to-orange-500 text-gray-900 shadow-lg shadow-yellow-500/30 hover:scale-105 active:scale-100 border-2 border-yellow-400'
                  : 'bg-gray-800/50 text-gray-400 hover:text-yellow-400 hover:bg-gray-800 hover:scale-105 active:scale-95 border-2 border-gray-700'
              }`}
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M12 15l-2 7h4l-2-7z"/>
                <path d="M17 8l2-2 1 1-2 2z"/>
                <path d="M7 8L5 6l-1 1 2 2z"/>
                <circle cx="12" cy="11" r="5"/>
                <circle cx="12" cy="11" r="2"/>
              </svg>
              RANKED MODE
            </button>
            <button
              onClick={() => { resetTest(); setGameMode('custom'); }}
              className={`px-6 py-3 rounded-xl font-bold transition-all text-sm gaming-title inline-flex items-center gap-2 ${
                gameMode === 'custom'
                  ? 'bg-gradient-to-r from-purple-500 to-pink-500 text-white shadow-lg shadow-purple-500/30 hover:scale-105 active:scale-100 border-2 border-purple-400'
                  : 'bg-gray-800/50 text-gray-400 hover:text-purple-400 hover:bg-gray-800 hover:scale-105 active:scale-95 border-2 border-gray-700'
              }`}
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M12 20h9"/>
                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>
              </svg>
              CUSTOM MODE
            </button>
          </div>
        </div>

        {/* Custom Mode Draft Selector */}
        {gameMode === 'custom' && (
          <div className="mb-8 fade-in">
            <div className="neon-card rounded-xl p-4 border-2 border-purple-500/20">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="flex-1 min-w-[200px]">
                  {selectedDraft ? (
                    <div>
                      <div className="text-xs text-purple-400 font-bold mb-0.5">SELECTED DRAFT:</div>
                      <div className="text-base font-bold text-white gaming-title">{selectedDraft.title}</div>
                      <div className="text-xs text-gray-500 mt-0.5">{selectedDraft.content.substring(0, 80)}...</div>
                    </div>
                  ) : (
                    <div>
                      <div className="text-xs text-gray-500 font-bold mb-0.5">NO DRAFT SELECTED</div>
                      <div className="text-sm text-gray-400 gaming-title">Select a custom text to practice</div>
                    </div>
                  )}
                </div>
                <div className="flex gap-2">
                  <Link href="/drafts">
                    <button className="px-5 py-2 bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 text-white rounded-lg font-bold text-sm gaming-title shadow-md hover:scale-105 active:scale-95 transition-all">
                      <svg className="w-4 h-4 inline-block mr-1.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                        <path d="M12 20h9"/>
                        <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>
                      </svg>
                      BROWSE DRAFTS
                    </button>
                  </Link>
                  {selectedDraft && (
                    <button 
                      onClick={() => setSelectedDraft(null)}
                      className="px-4 py-2 bg-gray-800 hover:bg-gray-700 text-gray-400 rounded-lg font-bold text-sm gaming-title hover:scale-105 active:scale-95 transition-all"
                    >
                      CLEAR
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Mode Selector - Always visible */}
        <div className="mb-12 fade-in">
          <div className="flex items-center justify-center gap-4 flex-wrap">
            {/* Test Mode Toggle - Only show for ranked mode */}
            {gameMode === 'ranked' && (
              <div className="flex gap-2 neon-card p-1.5 rounded-lg">
                <button
                  onClick={() => { resetTest(); setTestMode('time'); }}
                  className={`px-6 py-2.5 rounded-md font-bold transition-all text-sm gaming-title ${
                    testMode === 'time'
                      ? 'bg-gradient-to-r from-yellow-500 to-orange-500 text-gray-900 shadow-md shadow-yellow-500/30 hover:scale-105 active:scale-100'
                      : 'text-gray-400 hover:text-yellow-400 hover:bg-gray-800/50 hover:scale-105 active:scale-95'
                  }`}
                >
                  ⏱️ TIME
                </button>
                <button
                  onClick={() => { resetTest(); setTestMode('words'); }}
                  className={`px-6 py-2.5 rounded-md font-bold transition-all text-sm gaming-title ${
                    testMode === 'words'
                      ? 'bg-gradient-to-r from-yellow-500 to-orange-500 text-gray-900 shadow-md shadow-yellow-500/30 hover:scale-105 active:scale-100'
                      : 'text-gray-400 hover:text-yellow-400 hover:bg-gray-800/50 hover:scale-105 active:scale-95'
                  }`}
                >
                  📝 WORDS
                </button>
              </div>
            )}

            {/* Options based on mode - Only show for ranked mode */}
            {gameMode === 'ranked' && (
              <div className="flex gap-2 neon-card p-1.5 rounded-lg items-center flex-wrap">
                {testMode === 'time' ? (
                <>
                  {[15, 30, 60, 120].map((time) => (
                    <button
                      key={time}
                      onClick={() => { resetTest(); setTimeLimit(time as TimeOption); }}
                      className={`px-4 py-2 rounded-md font-bold transition-all text-sm gaming-title min-w-[48px] ${
                        timeLimit === time
                          ? 'bg-gray-800 text-yellow-400 border-2 border-yellow-500/50 shadow-md hover:scale-105 active:scale-95'
                          : 'text-gray-400 hover:text-yellow-400 hover:bg-gray-800/30 hover:scale-105 active:scale-95'
                      }`}
                    >
                      {time}s
                    </button>
                  ))}
                  {/* Custom Time Input */}
                  <div className="flex items-center gap-1.5 border-l border-gray-700 pl-2 ml-1">
                    <input
                      type="number"
                      min="5"
                      max="300"
                      value={timeLimit}
                      onChange={(e) => {
                        const value = parseInt(e.target.value) || 15;
                        const clampedValue = Math.max(5, Math.min(300, value)) as TimeOption;
                        resetTest();
                        setTimeLimit(clampedValue);
                      }}
                      className="w-14 px-2 py-1.5 bg-gray-800 border border-gray-700 focus:border-yellow-500 text-yellow-400 rounded text-center font-bold gaming-title text-sm focus:outline-none focus:ring-1 focus:ring-yellow-500/30"
                      placeholder="60"
                    />
                    <span className="text-xs text-gray-500 font-bold">s</span>
                  </div>
                </>
              ) : (
                <>
                  {[10, 25, 50, 100].map((words) => (
                    <button
                      key={words}
                      onClick={() => { resetTest(); setWordLimit(words as WordOption); }}
                      className={`px-4 py-2 rounded-md font-bold transition-all text-sm gaming-title min-w-[48px] ${
                        wordLimit === words
                          ? 'bg-gray-800 text-yellow-400 border-2 border-yellow-500/50 shadow-md hover:scale-105 active:scale-95'
                          : 'text-gray-400 hover:text-yellow-400 hover:bg-gray-800/30 hover:scale-105 active:scale-95'
                      }`}
                    >
                      {words}w
                    </button>
                  ))}
                  {/* Custom Words Input */}
                  <div className="flex items-center gap-1.5 border-l border-gray-700 pl-2 ml-1">
                    <input
                      type="number"
                      min="5"
                      max="200"
                      value={wordLimit}
                      onChange={(e) => {
                        const value = parseInt(e.target.value) || 25;
                        const clampedValue = Math.max(5, Math.min(200, value)) as WordOption;
                        resetTest();
                        setWordLimit(clampedValue);
                      }}
                      className="w-14 px-2 py-1.5 bg-gray-800 border border-gray-700 focus:border-yellow-500 text-yellow-400 rounded text-center font-bold gaming-title text-sm focus:outline-none focus:ring-1 focus:ring-yellow-500/30"
                      placeholder="50"
                    />
                    <span className="text-xs text-gray-500 font-bold">w</span>
                  </div>
                </>
              )}
              </div>
            )}
          </div>
        </div>

        {/* Test Area */}
        {!testStarted && !testFinished && (
          <div className="text-center py-16 fade-in">
            <div className="mb-6">
              <div className="relative inline-block">
                <div className="absolute inset-0 bg-gradient-to-r from-yellow-400 to-orange-500 rounded-full blur-xl opacity-40 pulse-glow"></div>
                <div className="relative text-6xl mb-4 float">⌨️</div>
              </div>
              <h2 className="text-3xl font-black text-yellow-400 mb-3 gaming-title neon-pulse">READY TO START?</h2>
              <p className="text-gray-400 text-base font-medium">
                {testMode === 'time' 
                  ? `⏱️ Type as many words as you can in ${timeLimit} seconds`
                  : `📝 Type ${wordLimit} words as fast as possible`}
              </p>
            </div>
            <button
              onClick={startTest}
              disabled={gameMode === 'custom' && !selectedDraft}
              className={`gaming-btn px-10 py-4 font-black rounded-xl text-lg transition-all shadow-xl gaming-title ${
                gameMode === 'custom' && !selectedDraft
                  ? 'bg-gray-700 text-gray-500 cursor-not-allowed opacity-50'
                  : 'bg-gradient-to-r from-yellow-500 to-orange-500 hover:from-yellow-400 hover:to-orange-400 text-gray-900 hover:scale-105 active:scale-95 shadow-yellow-500/30'
              }`}
            >
              <svg className="w-6 h-6 inline-block mr-2" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <polygon points="5 3 19 12 5 21 5 3"/>
              </svg>
              {gameMode === 'custom' && !selectedDraft ? 'SELECT A DRAFT FIRST' : 'START TEST'}
            </button>
            <div className="mt-8 flex items-center justify-center gap-4 text-sm text-gray-500">
              <div className="neon-card px-3 py-1.5 rounded-lg flex items-center gap-2">
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="23 4 23 10 17 10"/>
                  <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>
                </svg>
                Press <kbd className="px-2 py-1 bg-gray-800 rounded border border-gray-700 text-xs">Tab</kbd> or <kbd className="px-2 py-1 bg-gray-800 rounded border border-gray-700 text-xs">Esc</kbd> to restart
              </div>
            </div>
          </div>
        )}

        {/* Active Test */}
        {testStarted && !testFinished && (
          <div className="space-y-6 fade-in">
            {/* Live Stats */}
            <div className="grid grid-cols-3 gap-4">
              <div className="stat-card rounded-xl p-4 text-center">
                <div className="text-xs text-yellow-400 mb-1 gaming-title font-bold">
                  {testMode === 'time' ? '⏱️ TIME LEFT' : '⏱️ TIME'}
                </div>
                <div className="text-4xl font-black text-yellow-400 gaming-title">
                  {testMode === 'time' ? Math.max(0, timeLimit - timeElapsed) : timeElapsed}
                </div>
                <div className="text-xs text-gray-500 mt-0.5">SECONDS</div>
              </div>
              <div className="stat-card rounded-xl p-4 text-center">
                <div className="text-xs text-green-400 mb-1 gaming-title font-bold">⚡ WPM</div>
                <div className="text-4xl font-black text-green-400 gaming-title">{currentWPM}</div>
                <div className="text-xs text-gray-500 mt-0.5">WORDS PER MINUTE</div>
              </div>
              <div className="stat-card rounded-xl p-4 text-center">
                <div className="text-xs text-blue-400 mb-1 gaming-title font-bold">🎯 ACCURACY</div>
                <div className="text-4xl font-black text-blue-400 gaming-title">{currentAccuracy}%</div>
                <div className="text-xs text-gray-500 mt-0.5">PRECISION</div>
              </div>
            </div>

            {/* Text Display */}
            <div className="neon-card rounded-xl p-8">
              {/* Lines completed indicator */}
              {textOffset > 0 && (
                <div className="text-center mb-3 text-xs text-green-400/70 font-bold gaming-title">
                  ✓ {Math.floor(textOffset / 50)} LINES COMPLETED
                </div>
              )}
              
              <div className="typing-text text-3xl leading-relaxed text-center mb-8 select-none break-words px-4 max-w-full transition-all duration-300 overflow-hidden">
                {(() => {
                  // ONLY SHOW 2 LINES MAXIMUM (100 chars)
                  const CHARS_PER_LINE = 50;
                  const MAX_VISIBLE_CHARS = CHARS_PER_LINE * 2; // 2 lines
                  const visibleText = currentText.substring(0, MAX_VISIBLE_CHARS);
                  
                  return visibleText.split('').map((char, index) => {
                    let className = 'text-gray-600 transition-all duration-100 inline-block';
                    if (index < userInput.length) {
                      className = userInput[index] === char 
                        ? 'text-gray-100 font-bold inline-block' 
                        : 'text-red-500 bg-red-900/30 rounded px-0.5 font-bold shake inline-block';
                    }
                    if (index === userInput.length) {
                      className += ' bg-yellow-500/30 border-b-4 border-yellow-500 animate-pulse';
                    }
                    return (
                      <span key={index} className={className}>
                        {char === ' ' ? '\u00A0' : char}
                      </span>
                    );
                  });
                })()}
              </div>

              {/* Input */}
              <input
                ref={inputRef}
                type="text"
                value={userInput}
                onChange={handleInputChange}
                className="w-full px-6 py-5 bg-gray-900/80 border-3 border-yellow-500/30 text-gray-200 rounded-2xl focus:border-yellow-500 focus:ring-4 focus:ring-yellow-500/30 outline-none text-2xl typing-text font-bold glow-border"
                placeholder="Start typing here..."
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck="false"
              />

              {/* Progress Bar */}
              <div className="mt-6">
                <div className="flex justify-between text-sm text-gray-400 mb-3 gaming-title">
                  <span className="font-bold">PROGRESS</span>
                  <span className="font-black text-yellow-400">
                    {testMode === 'time' 
                      ? `${Math.round((totalChars / (allText.length || 1)) * 100)}%`
                      : `${Math.floor(totalChars / 5)} / ${wordLimit} words`
                    }
                  </span>
                </div>
                <div className="relative w-full bg-gray-900 rounded-full h-4 overflow-hidden border-2 border-gray-800">
                  <div
                    className="absolute inset-0 bg-gradient-to-r from-yellow-500 via-orange-500 to-yellow-500 h-full rounded-full transition-all duration-300 shadow-lg shadow-yellow-500/50"
                    style={{ 
                      width: testMode === 'time'
                        ? `${Math.min(100, (totalChars / (allText.length || 1)) * 100)}%`
                        : `${Math.min(100, (totalChars / 5 / wordLimit) * 100)}%`,
                      backgroundSize: '200% 100%',
                      animation: 'shimmer 2s linear infinite'
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Results */}
        {testFinished && testResult && (
          <div className="max-w-3xl mx-auto bounce-in">
            <div className="neon-card rounded-3xl p-10">
              <div className="text-center mb-10">
                <div className="relative inline-block mb-6">
                  <div className="absolute inset-0 bg-gradient-to-r from-yellow-400 to-orange-500 rounded-full blur-3xl opacity-50 pulse-glow"></div>
                  <div className="relative text-9xl float">
                    {testResult.wpm >= 80 ? '🏆' : testResult.wpm >= 60 ? '🎉' : testResult.wpm >= 40 ? '👍' : '💪'}
                  </div>
                </div>
                <h2 className="text-5xl font-black text-yellow-400 mb-3 gaming-title neon-pulse">
                  TEST COMPLETE!
                </h2>
                <p className="text-gray-400 text-lg font-medium">
                  {testResult.wpm >= 80 ? '🔥 LEGENDARY PERFORMANCE!' : 
                   testResult.wpm >= 60 ? '⚡ AMAZING JOB!' :
                   testResult.wpm >= 40 ? '👏 GREAT WORK!' : 
                   '💪 KEEP PRACTICING!'}
                </p>
              </div>

              {/* Main Results */}
              <div className="grid grid-cols-2 gap-8 mb-8">
                <div className="stat-card rounded-2xl p-8 text-center group hover:scale-105 transition-transform">
                  <div className="text-sm text-yellow-400 mb-3 gaming-title font-bold">WORDS PER MINUTE</div>
                  <div className="text-7xl font-black text-yellow-400 mb-3 gaming-title">{testResult.wpm}</div>
                  <div className="text-xs text-gray-500 gaming-title font-bold">
                    {testResult.wpm >= 80 ? '⚡ EXCELLENT!' : 
                     testResult.wpm >= 60 ? '🔥 GREAT!' :
                     testResult.wpm >= 40 ? '👍 GOOD!' : 
                     '💪 PRACTICE MORE!'}
                  </div>
                </div>
                <div className="stat-card rounded-2xl p-8 text-center group hover:scale-105 transition-transform">
                  <div className="text-sm text-green-400 mb-3 gaming-title font-bold">ACCURACY</div>
                  <div className="text-7xl font-black text-green-400 mb-3 gaming-title">{testResult.accuracy}%</div>
                  <div className="text-xs text-gray-500 gaming-title font-bold">
                    {testResult.accuracy >= 95 ? '✨ PERFECT!' : 
                     testResult.accuracy >= 85 ? '🎯 EXCELLENT!' :
                     testResult.accuracy >= 75 ? '👌 GOOD!' : 
                     '📈 IMPROVE!'}
                  </div>
                </div>
              </div>

              {/* Secondary Stats */}
              <div className="grid grid-cols-2 gap-6 mb-8">
                <div className="neon-card rounded-xl p-6 text-center hover:scale-105 transition-transform">
                  <div className="text-xs text-blue-400 mb-2 gaming-title font-bold">⏱️ TIME TAKEN</div>
                  <div className="text-3xl font-black text-blue-400 gaming-title">{testResult.time}s</div>
                </div>
                <div className="neon-card rounded-xl p-6 text-center hover:scale-105 transition-transform">
                  <div className="text-xs text-purple-400 mb-2 gaming-title font-bold">📝 CHARACTERS</div>
                  <div className="text-3xl font-black text-purple-400 gaming-title">
                    {testResult.correctChars}/{testResult.totalChars}
                  </div>
                </div>
              </div>

              {/* New Best Score Badge */}
              {bestWPM && testResult.wpm >= bestWPM && (
                <div className="relative overflow-hidden bg-gradient-to-r from-yellow-500/30 to-orange-500/30 border-3 border-yellow-500 rounded-2xl p-6 mb-8 text-center bounce-in">
                  <div className="absolute inset-0 bg-gradient-to-r from-yellow-500/10 to-orange-500/10 animate-pulse"></div>
                  <div className="relative">
                    <div className="text-5xl mb-3 float">🎊</div>
                    <div className="text-yellow-400 font-black text-2xl gaming-title mb-2">NEW PERSONAL BEST!</div>
                    <div className="text-sm text-gray-300 font-medium">You've achieved your highest WPM score! 🚀</div>
                  </div>
                </div>
              )}

              {/* Actions */}
              <div className="flex justify-center">
                <button
                  onClick={() => resetTest()}
                  className="gaming-btn px-16 py-6 bg-gradient-to-r from-yellow-500 to-orange-500 hover:from-yellow-400 hover:to-orange-400 text-gray-900 font-black rounded-2xl transition-all hover:scale-105 active:scale-95 shadow-xl shadow-yellow-500/50 gaming-title text-xl"
                >
                  <svg className="w-6 h-6 inline-block mr-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <polyline points="23 4 23 10 17 10"/>
                    <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>
                  </svg>
                  TRY AGAIN
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

    </div>
  );
}
