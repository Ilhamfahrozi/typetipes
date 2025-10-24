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
  const [wordsCompleted, setWordsCompleted] = useState(0); // For display
  const [currentWPM, setCurrentWPM] = useState(0);
  const [currentAccuracy, setCurrentAccuracy] = useState(100);
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [bestWPM, setBestWPM] = useState<number | null>(null);
  const [bestAccuracy, setBestAccuracy] = useState<number | null>(null);
  const [userStats, setUserStats] = useState<any>(null);
  const [userPhotoURL, setUserPhotoURL] = useState<string | undefined>(undefined);
  
  // Save notification state
  const [saveStatus, setSaveStatus] = useState<'saving' | 'saved' | 'error' | null>(null);
  
  // Auto-scroll text states
  const [textOffset, setTextOffset] = useState(0); // How many chars user has completed (scrolled past)
  const [allText, setAllText] = useState(''); // Full text buffer
  
  const inputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  
  // CRITICAL: Use refs to track real-time stats (not affected by async setState)
  const correctCharsRef = useRef(0);
  const totalCharsRef = useRef(0);
  
  // Track actual WORD COUNT by tracking previous input length
  const wordsCompletedRef = useRef(0);
  const previousInputLengthRef = useRef(0);
  
  // Timer control: Track if timer has started (starts on first keypress, not immediately)
  const [timerStarted, setTimerStarted] = useState(false);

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
    setWordsCompleted(0);
    setCurrentWPM(0);
    setCurrentAccuracy(100);
    setTestResult(null);
    setCurrentText('');
    setAllText('');
    setTextOffset(0);
    setTimerStarted(false); // Reset timer started flag
    
    // Reset refs
    correctCharsRef.current = 0;
    totalCharsRef.current = 0;
    wordsCompletedRef.current = 0;
    previousInputLengthRef.current = 0;
    
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  // Start test
  const startTest = () => {
    console.log('🚀 Starting test...', {
      testMode,
      gameMode,
      timeLimit: testMode === 'time' ? timeLimit : null,
      wordLimit: testMode === 'words' ? wordLimit : null,
    });
    
    // Validate time limit for time mode
    if (testMode === 'time') {
      console.log(`⏰ Time mode configured: ${timeLimit} seconds`);
    }
    
    resetTest();
    const newText = generateText();
    console.log(`📝 Generated text length: ${newText.length} characters`);
    console.log(`📝 First 100 chars: "${newText.substring(0, 100)}"`);
    
    setAllText(newText); // Store full text
    setCurrentText(newText); // Display text (will be sliced during scroll)
    setTestStarted(true);
    
    // Capture current test settings in closure to prevent state changes mid-test
    const currentTestMode = testMode;
    const currentTimeLimit = timeLimit;
    const currentGameMode = gameMode;
    
    console.log(`🔒 Closure captured:`, {
      currentTestMode,
      currentTimeLimit,
      currentGameMode,
    });
    
    console.log('⏸️ Timer ready but NOT started - will start on first keypress');
    
    // Focus input
    setTimeout(() => inputRef.current?.focus(), 100);
  };

  // Handle input change with auto-scroll
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!testStarted || testFinished) return;

    // START TIMER ON FIRST KEYPRESS (not immediately when test starts)
    if (!timerStarted && e.target.value.length === 1) {
      console.log('⏱️ First character typed! Starting timer NOW...');
      setTimerStarted(true);
      
      // CRITICAL: Set timeElapsed to 0 IMMEDIATELY on first keypress
      // This prevents the "lag" where user can type a lot before timer updates
      setTimeElapsed(0);
      
      // Capture current test settings in closure
      const currentTestMode = testMode;
      const currentTimeLimit = timeLimit;
      const currentGameMode = gameMode;
      
      // Start timer - store start time
      const startTime = Date.now();
      
      timerRef.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - startTime) / 1000);
        setTimeElapsed(elapsed);
        
        // CRITICAL: Custom mode NEVER auto-finishes by time
        // Only TIME mode in RANKED game mode has auto-finish by timer
        if (currentGameMode === 'ranked' && currentTestMode === 'time') {
          // Log every second in the last 5 seconds
          if (currentTimeLimit - elapsed <= 5) {
            console.log(`⏰ ${currentTimeLimit - elapsed}s remaining (elapsed: ${elapsed}/${currentTimeLimit}s)`);
          } else {
            // Log every 5 seconds for shorter tests, every 10 for longer
            const logInterval = currentTimeLimit <= 30 ? 5 : 10;
            if (elapsed % logInterval === 0 && elapsed > 0) {
              console.log(`⏱️ Time mode progress: ${elapsed}s / ${currentTimeLimit}s (${Math.round((elapsed/currentTimeLimit)*100)}%)`);
            }
          }
          
          // Auto finish when time limit reached
          if (elapsed >= currentTimeLimit) {
            console.log(`🚨 TIME LIMIT REACHED! Elapsed: ${elapsed}s >= Limit: ${currentTimeLimit}s`);
            console.log(`🚨 User typed: ${correctCharsRef.current} correct / ${totalCharsRef.current} total`);
            console.log(`🚨 Stopping timer and calling finishTest() NOW...`);
            
            setTimeElapsed(elapsed);
            
            if (timerRef.current) {
              clearInterval(timerRef.current);
              timerRef.current = null;
            }
            
            // Pass ref values directly
            setTimeout(() => {
              finishTest(
                inputRef.current?.value || '', 
                elapsed,
                correctCharsRef.current,
                totalCharsRef.current
              );
            }, 50);
            return;
          }
        }
        
        // For custom mode, log elapsed time every 10 seconds
        if (currentGameMode === 'custom' && elapsed % 10 === 0 && elapsed > 0) {
          console.log(`⏱️ Custom mode elapsed: ${elapsed}s (NO TIME LIMIT - waiting for text completion)`);
        }
      }, 100);
    }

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
    
    // CRITICAL: Update refs immediately (not async like setState)
    correctCharsRef.current = totalCorrectFromStart;
    totalCharsRef.current = totalTypedFromStart;
    
    // Detect ACTUAL space keypress by user!
    // Compare current input with previous input to see if user just typed a space
    const currentLength = value.length;
    const previousLength = previousInputLengthRef.current;
    
    // If input got longer by 1 char AND that char is a space → user typed space!
    if (currentLength > previousLength) {
      const newChar = value[currentLength - 1];
      if (newChar === ' ') {
        wordsCompletedRef.current++;
        setWordsCompleted(wordsCompletedRef.current); // Update state for UI
        console.log(`🔤 SPACE typed! Words completed: ${wordsCompletedRef.current}`);
      }
    }
    
    // Update previous length for next comparison
    previousInputLengthRef.current = currentLength;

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
    
    // Count actual words typed (for word mode completion check)
    // Use the word count from ref (counted by spaces)
    const actualWordsTyped = wordsCompletedRef.current;

    // AUTO-SCROLL: Check if user completed a line (reached newline or ~50 chars)
    const CHARS_PER_LINE = 50; // Approximate chars per line
    
    if (gameMode === 'ranked' && value.length >= CHARS_PER_LINE && correct >= CHARS_PER_LINE) {
      // User finished a line! Scroll text up
      const newOffset = textOffset + CHARS_PER_LINE;
      setTextOffset(newOffset);
      setUserInput(''); // Clear input for next line
      
      // CRITICAL: Reset previous input length after scroll (since input is cleared)
      previousInputLengthRef.current = 0;
      
      // Update displayed text (show from new offset)
      const remainingText = allText.substring(newOffset);
      setCurrentText(remainingText);
      
      // If running low on text, generate more
      if (remainingText.length < 200) {
        const additionalWords = [];
        for (let i = 0; i < 100; i++) {
          additionalWords.push(WORDS[Math.floor(Math.random() * WORDS.length)]);
        }
        const newAllText = allText + ' ' + additionalWords.join(' ');
        setAllText(newAllText);
        setCurrentText(newAllText.substring(newOffset));
      }
      
      // REMOVED: Dead code - gameMode can never be 'custom' here since we're inside ranked block
      // For CUSTOM mode, check if text is finished after scrolling
      /* if (gameMode === 'custom') {
        const remainingChars = allText.length - newOffset;
        
        console.log(`� Custom mode scroll: offset ${newOffset}/${allText.length}, ${remainingChars} chars remaining`);
        
        // Finish if very little text remaining (less than 10 chars or less than 1 line)
        if (remainingText.length <= 10 || remainingChars <= 10) {
          console.log('✅ Custom text almost done (scroll detection)! Finishing test...');
          if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
          }
          finishTest(value);
          return;
        }
      } */
    }
    
    // Check if user reached the end of ALL text (for custom mode ONLY)
    // Custom mode finishes when ALL text is typed, NOT by timer
    if (gameMode === 'custom') {
      // Count total words typed (including wrong ones!)
      const typedWords = value.trim().split(/\s+/).filter(w => w.length > 0).length;
      const totalWordsInText = allText.trim().split(/\s+/).length;
      const charsRemaining = allText.length - totalTypedFromStart;
      
      // Log progress for debugging
      if (totalTypedFromStart % 20 === 0 || charsRemaining <= 10) {
        console.log(`📝 Custom mode: ${totalTypedFromStart}/${allText.length} chars typed (${charsRemaining} remaining)`);
      }
      
      // Finish when user has typed enough characters (total text length)
      // Don't care if they made mistakes - just count total typed!
      const shouldFinish = totalTypedFromStart >= allText.length;
      
      if (shouldFinish) {
        console.log(`🎉 ========================================`);
        console.log(`🎉 CUSTOM MODE COMPLETED!`);
        console.log(`🎉 You typed ${totalTypedFromStart} characters (text length: ${allText.length})!`);
        console.log(`🎉 ========================================`);
        
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
        
        setTimeout(() => {
          finishTest(value);
        }, 50);
        return;
      }
    }

    // Auto finish for words mode when typed enough words (RANKED mode)
    if (testMode === 'words' && gameMode === 'ranked') {
      // Count ACTUAL words by counting SPACES user has typed!
      // 1 space = 1 word completed!
      
      // Log progress every 2 words for debugging
      if (actualWordsTyped % 2 === 0 || actualWordsTyped >= wordLimit - 1) {
        console.log('📊 Word mode progress:', {
          spacesTyped: actualWordsTyped,
          wordLimit,
          shouldFinish: actualWordsTyped >= wordLimit
        });
      }
      
      if (actualWordsTyped >= wordLimit) {
        console.log(`✅ Word limit reached! You typed ${actualWordsTyped} spaces = ${actualWordsTyped} words completed!`);
        // Clear timer before finishing
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
        // Use setTimeout to ensure state updates complete
        setTimeout(() => finishTest(value), 50);
        return; // Prevent further input processing
      }
    }
  };

  // Finish test
  const finishTest = async (
    finalInput: string, 
    actualElapsed?: number,
    actualCorrectChars?: number,
    actualTotalChars?: number
  ) => {
    // Use provided values or fallback to state (for non-timer finishes)
    const finalTimeElapsed = actualElapsed !== undefined ? actualElapsed : timeElapsed;
    const finalCorrectChars = actualCorrectChars !== undefined ? actualCorrectChars : correctChars;
    const finalTotalChars = actualTotalChars !== undefined ? actualTotalChars : totalChars;
    
    console.log('🔍 finishTest called with:', {
      testFinished,
      testMode,
      gameMode,
      timeElapsed: finalTimeElapsed,
      timeElapsedFromState: timeElapsed,
      actualElapsedParam: actualElapsed,
      correctChars: finalCorrectChars,
      correctCharsFromState: correctChars,
      actualCorrectCharsParam: actualCorrectChars,
      totalChars: finalTotalChars,
      totalCharsFromState: totalChars,
      actualTotalCharsParam: actualTotalChars,
      timeLimit: testMode === 'time' ? timeLimit : 'N/A',
      wordLimit: testMode === 'words' ? wordLimit : 'N/A',
      allTextLength: allText.length,
    });
    
    // Prevent double-finishing
    if (testFinished) {
      console.log('⚠️ Test already finished, skipping');
      return;
    }
    
    // CRITICAL: If finalTimeElapsed is 0, log warning
    if (finalTimeElapsed === 0 && testMode === 'time') {
      console.warn('⚠️ WARNING: finalTimeElapsed is 0 for time mode!');
      console.warn('⚠️ This might indicate the timer state was reset prematurely');
    }
    
    // NO GUARDS FOR TIME MODE!
    // Timer already ensures elapsed >= timeLimit before calling finishTest
    // State updates are async, so timeElapsed state might lag behind actual elapsed time
    
    // Validate and log completion reason
    if (gameMode === 'custom') {
      console.log(`✅ Custom mode finishing (text completion): ${finalCorrectChars}/${allText.length} chars`);
    } else if (testMode === 'time') {
      console.log(`✅ Time mode completing at: ${finalTimeElapsed}s (limit was: ${timeLimit}s)`);
      console.log(`✅ Final stats: ${finalCorrectChars} correct / ${finalTotalChars} total chars`);
    } else if (testMode === 'words') {
      console.log(`✅ Words mode completing: ${Math.floor(finalCorrectChars / 5)} words typed`);
    }
    
    console.log('🏁 Finishing test NOW...', {
      testMode,
      gameMode,
      finalTimeElapsed,
      finalCorrectChars,
      finalTotalChars,
    });
    
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    setTestFinished(true);

    // Use the provided values (from refs) or state values
    // Refs contain the REAL current values, not affected by async setState

    console.log('🔢 Raw stats before calculation:', {
      correctChars: finalCorrectChars,
      totalChars: finalTotalChars,
      finalTimeElapsed,
      testMode,
      gameMode,
    });

    // Accuracy is based on correct chars vs total chars TYPED (not expected)
    const accuracy = finalTotalChars > 0 ? Math.round((finalCorrectChars / finalTotalChars) * 100) : 0;
    
    // WPM calculation - ALWAYS use at least 1 second to prevent division by zero
    // This prevents NaN when test finishes at 0 seconds
    const actualTime = Math.max(finalTimeElapsed, 1);
    const minutes = actualTime / 60;
    const words = finalCorrectChars / 5; // Standard WPM calculation (5 chars = 1 word)
    const rawWPM = minutes > 0 ? words / minutes : 0;
    const finalWPM = Math.max(0, Math.round(isNaN(rawWPM) ? 0 : rawWPM));
    const finalAccuracy = isNaN(accuracy) ? 0 : Math.max(0, Math.min(100, accuracy));

    console.log('📊 Test calculation:', {
      finalCorrectChars,
      finalTotalChars,
      finalTimeElapsed,
      actualTime: `${actualTime}s (minimum 1s enforced)`,
      minutes: minutes.toFixed(2),
      words: words.toFixed(2),
      rawWPM: rawWPM.toFixed(2),
      finalWPM,
      accuracy: finalAccuracy,
    });

    // CRITICAL: Show correct chars / total chars TYPED (not total text available)
    // This shows actual accuracy: e.g., 67/70 if typed 70 chars with 3 errors
    const resultTotalChars = finalTotalChars; // Always show chars typed by user

    const result: TestResult = {
      wpm: finalWPM,
      accuracy: finalAccuracy,
      correctChars: finalCorrectChars,
      totalChars: resultTotalChars,
      time: actualTime,
    };

    setTestResult(result);
    setCurrentWPM(finalWPM);
    setCurrentAccuracy(accuracy);

    // Save to Firestore - PENTING: Hanya simpan mode RANKED!
    if (!user) {
      console.error('❌ User not authenticated, cannot save result');
      setSaveStatus('error');
      return;
    }

    // HANYA simpan jika mode RANKED (bukan custom)
    if (gameMode !== 'ranked') {
      console.log('ℹ️ Custom mode - result not saved to leaderboard');
      setSaveStatus(null); // No save status for custom mode
      return;
    }

    try {
      setSaveStatus('saving');
      console.log('💾 Saving test result...', {
        wpm: finalWPM,
        accuracy,
        testMode,
        gameMode,
        timeElapsed: actualTime
      });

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

          // Guard against NaN values from database
          const safeBestWPM = isNaN(currentStats.bestWPM) ? 0 : currentStats.bestWPM;
          const safeBestAccuracy = isNaN(currentStats.bestAccuracy) ? 0 : currentStats.bestAccuracy;
          const safeAverageWPM = isNaN(currentStats.averageWPM) ? 0 : currentStats.averageWPM;
          const safeTotalTests = isNaN(currentStats.totalTests) ? 0 : currentStats.totalTests;
          const safeTotalWordsTyped = isNaN(currentStats.totalWordsTyped) ? 0 : currentStats.totalWordsTyped;

          const newTotalTests = safeTotalTests + 1;
          const newTotalWordsTyped = safeTotalWordsTyped + Math.round(words);
          const rawAverageWPM = ((safeAverageWPM * safeTotalTests) + finalWPM) / newTotalTests;
          const newAverageWPM = Math.round(isNaN(rawAverageWPM) ? 0 : rawAverageWPM);
          const newBestWPM = Math.max(safeBestWPM, finalWPM);
          const newBestAccuracy = Math.max(safeBestAccuracy, finalAccuracy);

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
        
        console.log('✅ Test result saved successfully!');
        setSaveStatus('saved');
        
        // Hide saved status after 3 seconds
        setTimeout(() => setSaveStatus(null), 3000);
      } catch (error) {
        console.error('❌ Error saving result:', error);
        setSaveStatus('error');
        // Show error to user but don't block the UI
        alert('⚠️ Gagal menyimpan hasil test. Silakan cek koneksi internet Anda dan coba lagi.');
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
              {bestWPM !== null && !isNaN(bestWPM) && bestWPM > 0 && (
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
                      <div className="text-xs text-green-400 mt-1 font-bold">
                        ⏱️ No time limit - Complete all text at your own pace
                      </div>
                    </div>
                  ) : (
                    <div>
                      <div className="text-xs text-gray-500 font-bold mb-0.5">NO DRAFT SELECTED</div>
                      <div className="text-sm text-gray-400 gaming-title">Select a custom text to practice</div>
                      <div className="text-xs text-green-400 mt-1 font-bold">
                        ⏱️ Custom mode: No time limit
                      </div>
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
                  {/* Custom mode: show ELAPSED time, not countdown */}
                  {gameMode === 'custom' ? '⏱️ TIME ELAPSED' : testMode === 'time' ? '⏱️ TIME LEFT' : '⏱️ TIME'}
                </div>
                <div className="text-4xl font-black text-yellow-400 gaming-title">
                  {/* Custom mode: always show elapsed time (no countdown) */}
                  {gameMode === 'custom' 
                    ? timeElapsed 
                    : testMode === 'time' 
                      ? Math.max(0, timeLimit - timeElapsed) 
                      : timeElapsed
                  }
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
                      : `${wordsCompleted} / ${wordLimit} words`
                    }
                  </span>
                </div>
                <div className="relative w-full bg-gray-900 rounded-full h-4 overflow-hidden border-2 border-gray-800">
                  <div
                    className="absolute inset-0 bg-gradient-to-r from-yellow-500 via-orange-500 to-yellow-500 h-full rounded-full transition-all duration-300 shadow-lg shadow-yellow-500/50"
                    style={{ 
                      width: testMode === 'time'
                        ? `${Math.min(100, (totalChars / (allText.length || 1)) * 100)}%`
                        : `${Math.min(100, (wordsCompleted / wordLimit) * 100)}%`,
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
              
              {/* Save Status Indicator */}
              {gameMode === 'ranked' && (
                <div className="mb-8 text-center">
                  {saveStatus === 'saving' && (
                    <div className="inline-flex items-center gap-2 bg-blue-900/50 border-2 border-blue-500 text-blue-200 px-6 py-3 rounded-xl text-sm font-bold fade-in">
                      <svg className="w-5 h-5 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                        <path d="M12 2v4m0 12v4M4.93 4.93l2.83 2.83m8.48 8.48l2.83 2.83M2 12h4m12 0h4M4.93 19.07l2.83-2.83m8.48-8.48l2.83-2.83"/>
                      </svg>
                      <span>Menyimpan hasil test...</span>
                    </div>
                  )}
                  {saveStatus === 'saved' && (
                    <div className="inline-flex items-center gap-2 bg-green-900/50 border-2 border-green-500 text-green-200 px-6 py-3 rounded-xl text-sm font-bold bounce-in">
                      <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M12 2C6.5 2 2 6.5 2 12S6.5 22 12 22 22 17.5 22 12 17.5 2 12 2M10 17L5 12L6.41 10.59L10 14.17L17.59 6.58L19 8L10 17Z"/>
                      </svg>
                      <span>✅ Hasil tersimpan di leaderboard!</span>
                    </div>
                  )}
                  {saveStatus === 'error' && (
                    <div className="inline-flex items-center gap-2 bg-red-900/50 border-2 border-red-500 text-red-200 px-6 py-3 rounded-xl text-sm font-bold shake">
                      <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M13 13H11V7H13M13 17H11V15H13M12 2A10 10 0 0 0 2 12A10 10 0 0 0 12 22A10 10 0 0 0 22 12A10 10 0 0 0 12 2Z"/>
                      </svg>
                      <span>❌ Gagal menyimpan hasil</span>
                    </div>
                  )}
                </div>
              )}
              
              {gameMode === 'custom' && (
                <div className="mb-8 text-center">
                  <div className="inline-flex items-center gap-2 bg-purple-900/50 border-2 border-purple-500 text-purple-200 px-6 py-3 rounded-xl text-sm font-bold">
                    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M13 13H11V7H13M13 17H11V15H13M12 2A10 10 0 0 0 2 12A10 10 0 0 0 12 22A10 10 0 0 0 22 12A10 10 0 0 0 12 2Z"/>
                    </svg>
                    <span>ℹ️ Custom Mode - No time limit (finished by text completion)</span>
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
