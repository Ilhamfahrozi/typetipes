import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/router';
import { auth, db } from '@/lib/firebase';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { collection, addDoc, query, where, orderBy, limit, getDocs } from 'firebase/firestore';

// Daftar kata random untuk typing test
const WORDS = [
  'the', 'be', 'to', 'of', 'and', 'a', 'in', 'that', 'have', 'i',
  'it', 'for', 'not', 'on', 'with', 'he', 'as', 'you', 'do', 'at',
  'this', 'but', 'his', 'by', 'from', 'they', 'we', 'say', 'her', 'she',
  'or', 'an', 'will', 'my', 'one', 'all', 'would', 'there', 'their', 'what',
  'so', 'up', 'out', 'if', 'about', 'who', 'get', 'which', 'go', 'me',
  'when', 'make', 'can', 'like', 'time', 'no', 'just', 'him', 'know', 'take',
  'people', 'into', 'year', 'your', 'good', 'some', 'could', 'them', 'see', 'other',
  'than', 'then', 'now', 'look', 'only', 'come', 'its', 'over', 'think', 'also',
  'back', 'after', 'use', 'two', 'how', 'our', 'work', 'first', 'well', 'way',
  'even', 'new', 'want', 'because', 'any', 'these', 'give', 'day', 'most', 'us'
];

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
  const [loading, setLoading] = useState(true);
  
  // Test mode states
  const [testMode, setTestMode] = useState<TestMode>('time');
  const [timeLimit, setTimeLimit] = useState<TimeOption>(60);
  const [wordLimit, setWordLimit] = useState<WordOption>(50);
  
  // Test states
  const [targetWPM, setTargetWPM] = useState(50);
  const [testStarted, setTestStarted] = useState(false);
  const [testFinished, setTestFinished] = useState(false);
  const [timeElapsed, setTimeElapsed] = useState(0);
  const [currentText, setCurrentText] = useState('');
  const [userInput, setUserInput] = useState('');
  const [correctChars, setCorrectChars] = useState(0);
  const [totalChars, setTotalChars] = useState(0);
  const [currentWPM, setCurrentWPM] = useState(0);
  const [currentAccuracy, setCurrentAccuracy] = useState(100);
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [bestScore, setBestScore] = useState<number | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  
  const inputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Auth check
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
        loadBestScore(currentUser.uid);
      } else {
        router.push('/');
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, [router]);

  // Load best score
  const loadBestScore = async (userId: string) => {
    try {
      const q = query(
        collection(db, 'results'),
        where('userId', '==', userId),
        orderBy('wpm', 'desc'),
        limit(1)
      );
      const snapshot = await getDocs(q);
      if (!snapshot.empty) {
        setBestScore(snapshot.docs[0].data().wpm);
      }
    } catch (error) {
      console.error('Error loading best score:', error);
    }
  };

  // Generate random text
  const generateText = () => {
    const wordCount = testMode === 'words' ? wordLimit : 100; // Generate enough words for time mode
    const randomWords = [];
    for (let i = 0; i < wordCount; i++) {
      randomWords.push(WORDS[Math.floor(Math.random() * WORDS.length)]);
    }
    return randomWords.join(' ');
  };

  // Start test
  const startTest = () => {
    setTestStarted(true);
    setTestFinished(false);
    setTimeElapsed(0);
    setUserInput('');
    setCorrectChars(0);
    setTotalChars(0);
    setCurrentWPM(0);
    setCurrentAccuracy(100);
    setTestResult(null);
    setCurrentText(generateText());
    
    // Start timer
    timerRef.current = setInterval(() => {
      setTimeElapsed(prev => {
        const newTime = prev + 1;
        // Check if time limit reached (for time mode)
        if (testMode === 'time' && newTime >= timeLimit) {
          // Auto finish test when time runs out
          setTimeout(() => {
            const input = inputRef.current?.value || '';
            finishTest(input);
          }, 0);
        }
        return newTime;
      });
    }, 1000);

    // Focus input
    setTimeout(() => inputRef.current?.focus(), 100);
  };

  // Handle input change
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!testStarted || testFinished) return;

    const value = e.target.value;
    setUserInput(value);
    setTotalChars(value.length);

    // Calculate correct characters
    let correct = 0;
    for (let i = 0; i < value.length; i++) {
      if (value[i] === currentText[i]) {
        correct++;
      }
    }
    setCorrectChars(correct);

    // Calculate accuracy
    const accuracy = value.length > 0 ? Math.round((correct / value.length) * 100) : 100;
    setCurrentAccuracy(accuracy);

    // Calculate WPM (words = characters / 5)
    if (timeElapsed > 0) {
      const minutes = timeElapsed / 60;
      const words = correct / 5;
      const wpm = Math.round(words / minutes);
      setCurrentWPM(wpm);
    }

    // Check if test is complete (time mode checks in timer, word mode checks here)
    if (testMode === 'words' && value.length >= currentText.length) {
      finishTest(value);
    }
  };

  // Finish test
  const finishTest = async (finalInput: string) => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
    }

    setTestFinished(true);

    // Calculate final stats
    let correct = 0;
    for (let i = 0; i < finalInput.length && i < currentText.length; i++) {
      if (finalInput[i] === currentText[i]) {
        correct++;
      }
    }

    const accuracy = Math.round((correct / currentText.length) * 100);
    const minutes = timeElapsed / 60;
    const words = correct / 5;
    const finalWPM = Math.round(words / minutes);

    const result: TestResult = {
      wpm: finalWPM,
      accuracy,
      correctChars: correct,
      totalChars: currentText.length,
      time: timeElapsed,
    };

    setTestResult(result);

    // Save to Firestore
    if (user) {
      try {
        await addDoc(collection(db, 'results'), {
          userId: user.uid,
          email: user.email,
          wpm: finalWPM,
          accuracy,
          correctChars: correct,
          totalChars: currentText.length,
          timeElapsed,
          targetWPM,
          timestamp: new Date().toISOString(),
        });

        // Update best score if needed
        if (bestScore === null || finalWPM > bestScore) {
          setBestScore(finalWPM);
        }
      } catch (error) {
        console.error('Error saving result:', error);
      }
    }
  };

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
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="text-2xl text-yellow-400 flex items-center gap-3">
          <svg className="animate-spin h-8 w-8" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          Loading...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100">
      {/* Navbar */}
      <nav className="bg-gray-800 border-b border-gray-700">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-4">
              <h1 className="text-2xl font-bold text-yellow-400">⌨️ TypeSpeed</h1>
              {bestScore !== null && (
                <div className="hidden sm:flex items-center gap-2 px-3 py-1 bg-gray-900 rounded-lg border border-gray-700">
                  <span className="text-xs text-gray-400">Best:</span>
                  <span className="text-sm font-bold text-yellow-400">{bestScore} WPM</span>
                </div>
              )}
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm text-gray-400 hidden sm:block">{user?.email}</span>
              <button
                onClick={handleLogout}
                className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-gray-200 rounded-lg transition-colors text-sm font-medium"
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      </nav>

        {/* Settings Panel */}
        {!testStarted && (
          <div className="bg-white rounded-2xl shadow-lg p-8 mb-6">
            <h2 className="text-2xl font-bold text-gray-800 mb-4">Pengaturan Test</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Target WPM (Words Per Minute)
                </label>
                <input
                  type="number"
                  value={targetWPM}
                  onChange={(e) => setTargetWPM(Number(e.target.value))}
                  min="10"
                  max="200"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none"
                />
                <p className="text-sm text-gray-500 mt-1">
                  Tentukan target kecepatan mengetik Anda (10-200 WPM)
                </p>
              </div>
              <button
                onClick={startTest}
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-4 px-6 rounded-lg text-xl transition-colors"
              >
                🚀 Mulai Test
              </button>
            </div>
          </div>
        )}

        {/* Test Area */}
        {testStarted && (
          <div className="bg-white rounded-2xl shadow-lg p-8">
            {/* Stats */}
            <div className="grid grid-cols-3 gap-4 mb-6">
              <div className="bg-blue-50 rounded-lg p-4 text-center">
                <p className="text-sm text-gray-600">Time</p>
                <p className="text-3xl font-bold text-blue-600">{timeElapsed}s</p>
              </div>
              <div className="bg-green-50 rounded-lg p-4 text-center">
                <p className="text-sm text-gray-600">WPM</p>
                <p className="text-3xl font-bold text-green-600">{currentWPM}</p>
              </div>
              <div className="bg-purple-50 rounded-lg p-4 text-center">
                <p className="text-sm text-gray-600">Target</p>
                <p className="text-3xl font-bold text-purple-600">{targetWPM}</p>
              </div>
            </div>

            {/* Text Display */}
            <div className="bg-gray-50 rounded-lg p-6 mb-6 font-mono text-lg leading-relaxed">
              {currentText.split('').map((char, index) => {
                let className = 'text-gray-400';
                if (index < userInput.length) {
                  className = userInput[index] === char ? 'text-green-600' : 'text-red-600 bg-red-100';
                }
                if (index === userInput.length) {
                  className += ' bg-blue-200';
                }
                return (
                  <span key={index} className={className}>
                    {char}
                  </span>
                );
              })}
            </div>

            {/* Input */}
            {!testFinished && (
              <input
                ref={inputRef}
                type="text"
                value={userInput}
                onChange={handleInputChange}
                className="w-full px-4 py-3 border-2 border-indigo-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none font-mono text-lg"
                placeholder="Mulai mengetik di sini..."
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck="false"
              />
            )}

            {/* Progress */}
            <div className="mt-4">
              <div className="flex justify-between text-sm text-gray-600 mb-2">
                <span>Progress</span>
                <span>{Math.round((userInput.length / currentText.length) * 100)}%</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className="bg-indigo-600 h-2 rounded-full transition-all"
                  style={{ width: `${(userInput.length / currentText.length) * 100}%` }}
                />
              </div>
            </div>

            {/* Result */}
            {testFinished && testResult && (
              <div className="mt-6 bg-gradient-to-r from-indigo-50 to-purple-50 rounded-lg p-6 border-2 border-indigo-200">
                <h3 className="text-2xl font-bold text-center text-indigo-600 mb-4">
                  🎉 Test Selesai!
                </h3>
                <div className="grid grid-cols-2 gap-4 mb-4">
                  <div className="text-center">
                    <p className="text-gray-600">Final WPM</p>
                    <p className="text-4xl font-bold text-indigo-600">{testResult.wpm}</p>
                  </div>
                  <div className="text-center">
                    <p className="text-gray-600">Accuracy</p>
                    <p className="text-4xl font-bold text-green-600">{testResult.accuracy}%</p>
                  </div>
                  <div className="text-center">
                    <p className="text-gray-600">Time</p>
                    <p className="text-2xl font-bold text-blue-600">{testResult.time}s</p>
                  </div>
                  <div className="text-center">
                    <p className="text-gray-600">Characters</p>
                    <p className="text-2xl font-bold text-purple-600">
                      {testResult.correctChars}/{testResult.totalChars}
                    </p>
                  </div>
                </div>
                
                {testResult.wpm >= targetWPM && (
                  <div className="bg-green-100 border border-green-300 text-green-700 px-4 py-3 rounded-lg text-center mb-4">
                    ✅ Selamat! Anda mencapai target WPM!
                  </div>
                )}
                
                {testResult.wpm < targetWPM && (
                  <div className="bg-yellow-100 border border-yellow-300 text-yellow-700 px-4 py-3 rounded-lg text-center mb-4">
                    💪 Hampir! Coba lagi untuk mencapai target {targetWPM} WPM
                  </div>
                )}

                <button
                  onClick={() => {
                    setTestStarted(false);
                    setTestFinished(false);
                  }}
                  className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 px-6 rounded-lg transition-colors"
                >
                  🔄 Test Lagi
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
