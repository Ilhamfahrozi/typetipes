import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import { auth, db } from '@/lib/firebase';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { collection, query, where, orderBy, limit, getDocs } from 'firebase/firestore';
import Link from 'next/link';
import Avatar from '@/components/Avatar';
import PhotoModal from '@/components/PhotoModal';

interface LeaderboardEntry {
  id: string;
  userId: string;
  email: string;
  displayName?: string;
  photoURL?: string;
  wpm: number;
  accuracy: number;
  timestamp: any; // Can be string, Date, or Firestore Timestamp
  createdAt?: any; // Fallback timestamp field
  testMode: string;
}

export default function Leaderboard() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [timeFilter, setTimeFilter] = useState<'today' | 'week' | 'month' | 'all'>('all');
  const [modeFilter, setModeFilter] = useState<'time' | 'words' | 'all'>('all');
  
  // Photo modal state
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [selectedPhoto, setSelectedPhoto] = useState<{ url?: string; name?: string }>({});

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
        loadLeaderboard();
      } else {
        router.push('/');
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, [router]);

  const loadLeaderboard = async () => {
    try {
      // ONLY show RANKED mode results in leaderboard
      // Custom mode (user-created text) is NOT shown in leaderboard
      const q = query(
        collection(db, 'results'),
        where('testType', '==', 'ranked'), // ONLY ranked mode
        orderBy('wpm', 'desc'),
        limit(100)
      );
      
      const snapshot = await getDocs(q);
      let data: LeaderboardEntry[] = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data() as Omit<LeaderboardEntry, 'id'>
      }));
      
      // Fetch missing photoURLs from user profiles
      const userPhotoCache = new Map<string, string>();
      for (const entry of data) {
        if (!entry.photoURL && entry.userId) {
          // Check cache first
          if (!userPhotoCache.has(entry.userId)) {
            try {
              const userDoc = await getDocs(query(collection(db, 'users'), where('__name__', '==', entry.userId), limit(1)));
              if (!userDoc.empty) {
                const userData = userDoc.docs[0].data();
                userPhotoCache.set(entry.userId, userData.photoURL || '');
              }
            } catch (err) {
              console.error('Error fetching user photo:', err);
            }
          }
          // Update entry with cached photo
          if (userPhotoCache.has(entry.userId)) {
            entry.photoURL = userPhotoCache.get(entry.userId);
          }
        }
      }
      
      setLeaderboard(data);
    } catch (error) {
      console.error('Error loading leaderboard:', error);
      // Fallback: try without testType filter (for old data without testType field)
      try {
        const fallbackQ = query(
          collection(db, 'results'),
          orderBy('wpm', 'desc'),
          limit(100)
        );
        const snapshot = await getDocs(fallbackQ);
        // Filter out any custom mode results
        const data: LeaderboardEntry[] = snapshot.docs
          .map(doc => ({
            id: doc.id,
            ...doc.data() as Omit<LeaderboardEntry, 'id'>
          }))
          .filter((entry: any) => entry.testType !== 'custom'); // Exclude custom mode
        
        setLeaderboard(data);
      } catch (fallbackError) {
        console.error('Fallback leaderboard load failed:', fallbackError);
      }
    }
  };

  const getFilteredLeaderboard = () => {
    let filtered = leaderboard;
    
    // Filter by test mode (time vs words)
    if (modeFilter !== 'all') {
      filtered = filtered.filter(entry => entry.testMode === modeFilter);
    }
    
    // Filter by time period
    if (timeFilter !== 'all') {
      const now = new Date();
      let filterDate = new Date();
      
      switch (timeFilter) {
        case 'today':
          filterDate.setHours(0, 0, 0, 0);
          break;
        case 'week':
          filterDate.setDate(now.getDate() - 7);
          break;
        case 'month':
          filterDate.setMonth(now.getMonth() - 1);
          break;
      }
      
      filtered = filtered.filter(entry => {
        try {
          let entryDate: Date;
          
          // Handle Firestore Timestamp
          if (entry.timestamp && typeof entry.timestamp === 'object' && 'toDate' in entry.timestamp) {
            entryDate = entry.timestamp.toDate();
          } 
          // Handle ISO string
          else if (typeof entry.timestamp === 'string') {
            entryDate = new Date(entry.timestamp);
          }
          // Handle Date object
          else if (entry.timestamp instanceof Date) {
            entryDate = entry.timestamp;
          }
          // Handle createdAt fallback
          else if (entry.createdAt) {
            if (typeof entry.createdAt === 'object' && 'toDate' in entry.createdAt) {
              entryDate = entry.createdAt.toDate();
            } else {
              entryDate = new Date(entry.createdAt);
            }
          }
          else {
            return false; // Skip entries without valid timestamp
          }
          
          return entryDate >= filterDate;
        } catch (error) {
          console.error('Error parsing timestamp:', entry.timestamp, error);
          return false;
        }
      });
    }
    
    // 🎯 DEDUPLICATE: Keep only best WPM per user (1 user = 1 entry)
    const userBestMap = new Map<string, LeaderboardEntry>();
    
    filtered.forEach(entry => {
      const existing = userBestMap.get(entry.email);
      if (!existing || entry.wpm > existing.wpm) {
        userBestMap.set(entry.email, entry);
      }
    });
    
    // Convert back to array and sort by WPM descending
    const deduplicated = Array.from(userBestMap.values()).sort((a, b) => b.wpm - a.wpm);
    
    return deduplicated;
  };

  const filteredData = getFilteredLeaderboard();
  const userRank = filteredData.findIndex(entry => entry.email === user?.email) + 1;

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
              <Link href="/profile">
                <span className="group relative gaming-btn px-4 py-3 bg-gray-800 hover:bg-gray-700 text-yellow-400 rounded-xl transition-all text-sm font-black cursor-pointer gaming-title shadow-lg hover:scale-110 active:scale-95 min-h-[48px] inline-flex items-center border-2 border-gray-700 hover:border-yellow-500/50" title="Profile">
                  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                    <circle cx="12" cy="7" r="4"/>
                  </svg>
                  <span className="ml-2 hidden lg:inline">PROFILE</span>
                </span>
              </Link>
              <button
                onClick={() => {
                  signOut(auth);
                  router.push('/');
                }}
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
      <div className="max-w-6xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="text-center mb-10 fade-in">
          <div className="relative inline-block mb-6">
            <div className="absolute inset-0 bg-gradient-to-r from-yellow-400 to-orange-500 rounded-full blur-3xl opacity-50 pulse-glow"></div>
            <div className="relative text-8xl float">🏆</div>
          </div>
          <h1 className="text-6xl font-black text-yellow-400 mb-4 gaming-title neon-pulse">LEADERBOARD</h1>
          <p className="text-gray-300 text-lg font-medium">Compete with the best typists in the world! 🌍</p>
        </div>

        {/* User Stats Card (if ranked) */}
        {userRank > 0 && (
          <div className="relative overflow-hidden bg-gradient-to-r from-yellow-500/30 to-orange-500/30 border-3 border-yellow-500 rounded-2xl p-8 mb-8 bounce-in">
            <div className="absolute inset-0 bg-gradient-to-r from-yellow-500/10 to-orange-500/10 animate-pulse"></div>
            <div className="relative flex items-center justify-between">
              <div>
                <div className="text-sm text-yellow-400 mb-2 gaming-title font-bold">🎯 YOUR RANK</div>
                <div className="text-6xl font-black text-yellow-400 gaming-title">#{userRank}</div>
              </div>
              <div className="text-right">
                <div className="text-sm text-green-400 mb-2 gaming-title font-bold">⚡ BEST SCORE</div>
                <div className="text-6xl font-black text-green-400 gaming-title">
                  {filteredData.find(e => e.email === user?.email)?.wpm || 0}
                </div>
                <div className="text-sm text-gray-400 gaming-title">WPM</div>
              </div>
            </div>
          </div>
        )}

        {/* Mode Filter - TIME vs WORDS */}
        <div className="flex justify-center gap-3 mb-6 flex-wrap">
          <button
            onClick={() => setModeFilter('all')}
            className={`px-8 py-4 rounded-xl font-black transition-all text-sm gaming-title min-h-[52px] ${
              modeFilter === 'all'
                ? 'bg-gradient-to-r from-purple-500 to-pink-500 text-white shadow-lg shadow-purple-500/50 scale-105 hover:scale-110 active:scale-100'
                : 'neon-card text-gray-400 hover:text-purple-400 hover:scale-105 active:scale-95'
            }`}
          >
            🎯 ALL MODES
          </button>
          <button
            onClick={() => setModeFilter('time')}
            className={`px-8 py-4 rounded-xl font-black transition-all text-sm gaming-title min-h-[52px] ${
              modeFilter === 'time'
                ? 'bg-gradient-to-r from-yellow-500 to-orange-500 text-gray-900 shadow-lg shadow-yellow-500/50 scale-105 hover:scale-110 active:scale-100'
                : 'neon-card text-gray-400 hover:text-yellow-400 hover:scale-105 active:scale-95'
            }`}
          >
            ⏱️ TIME MODE
          </button>
          <button
            onClick={() => setModeFilter('words')}
            className={`px-8 py-4 rounded-xl font-black transition-all text-sm gaming-title min-h-[52px] ${
              modeFilter === 'words'
                ? 'bg-gradient-to-r from-blue-500 to-cyan-500 text-white shadow-lg shadow-blue-500/50 scale-105 hover:scale-110 active:scale-100'
                : 'neon-card text-gray-400 hover:text-blue-400 hover:scale-105 active:scale-95'
            }`}
          >
            📝 WORDS MODE
          </button>
        </div>

        {/* Time Filter */}
        <div className="flex justify-center gap-3 mb-8 flex-wrap">
          {(['all', 'month', 'week', 'today'] as const).map((filter) => (
            <button
              key={filter}
              onClick={() => setTimeFilter(filter)}
              className={`px-6 py-3 rounded-xl font-black transition-all text-xs gaming-title min-h-[44px] ${
                timeFilter === filter
                  ? 'bg-gray-800 text-yellow-400 border-2 border-yellow-500/50 scale-105 hover:scale-110 active:scale-100'
                  : 'neon-card text-gray-500 hover:text-yellow-400 hover:scale-105 active:scale-95 border-2 border-gray-700'
              }`}
            >
              {filter === 'all' ? 'ALL TIME' : 
               filter === 'month' ? 'MONTH' :
               filter === 'week' ? 'WEEK' : 
               'TODAY'}
            </button>
          ))}
        </div>

        {/* Leaderboard Table */}
        <div className="neon-card rounded-2xl overflow-hidden fade-in">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-900/90">
                <tr>
                  <th className="px-6 py-5 text-left text-xs font-black text-yellow-400 uppercase tracking-wider gaming-title">
                    RANK
                  </th>
                  <th className="px-6 py-5 text-left text-xs font-black text-yellow-400 uppercase tracking-wider gaming-title">
                    PLAYER
                  </th>
                  <th className="px-6 py-5 text-left text-xs font-black text-yellow-400 uppercase tracking-wider gaming-title">
                    WPM
                  </th>
                  <th className="px-6 py-5 text-left text-xs font-black text-yellow-400 uppercase tracking-wider gaming-title">
                    ACCURACY
                  </th>
                  <th className="px-6 py-5 text-left text-xs font-black text-yellow-400 uppercase tracking-wider gaming-title">
                    MODE
                  </th>
                  <th className="px-6 py-5 text-left text-xs font-black text-yellow-400 uppercase tracking-wider gaming-title">
                    DATE
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800">{filteredData.slice(0, 50).map((entry, index) => {
                  const isCurrentUser = entry.email === user?.email;
                  const rankEmoji = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : '';
                  
                  return (
                    <tr
                      key={entry.id}
                      className={`transition-all ${
                        isCurrentUser
                          ? 'bg-yellow-500/20 border-l-4 border-l-yellow-500 hover:bg-yellow-500/30'
                          : 'hover:bg-gray-800/50'
                      }`}
                    >
                      <td className="px-6 py-5 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          {rankEmoji && <span className="text-3xl">{rankEmoji}</span>}
                          <span className={`text-lg font-black gaming-title ${
                            isCurrentUser ? 'text-yellow-400' : 
                            index < 3 ? 'text-yellow-400' : 'text-gray-300'
                          }`}>
                            #{index + 1}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-5 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          {/* Avatar - clickable to view photo */}
                          <div 
                            onClick={(e) => {
                              if (entry.photoURL) {
                                e.preventDefault();
                                e.stopPropagation();
                                setSelectedPhoto({ url: entry.photoURL, name: entry.displayName });
                                setShowPhotoModal(true);
                              }
                            }}
                          >
                            <Avatar 
                              photoURL={entry.photoURL}
                              displayName={entry.displayName}
                              size="sm"
                              onClick={entry.photoURL ? () => {} : undefined}
                            />
                          </div>
                          
                          {/* Name - clickable to view profile */}
                          <Link href={isCurrentUser ? '/profile' : `/user/${entry.userId}`}>
                            <div className="cursor-pointer hover:opacity-80 transition-opacity">
                              <div className={`text-sm font-bold ${
                                isCurrentUser ? 'text-yellow-400 gaming-title' : 'text-gray-300'
                              }`}>
                                {entry.displayName || entry.email?.split('@')[0] || 'User'}
                                {isCurrentUser && (
                                  <span className="ml-3 text-xs bg-yellow-500/30 text-yellow-400 px-3 py-1 rounded-full gaming-title border border-yellow-500/50">
                                    YOU
                                  </span>
                                )}
                              </div>
                              {!isCurrentUser && entry.email && (
                                <div className="text-xs text-gray-500 mt-0.5">{entry.email}</div>
                              )}
                            </div>
                          </Link>
                        </div>
                      </td>
                      <td className="px-6 py-5 whitespace-nowrap">
                        <div className="text-2xl font-black text-green-400 gaming-title">{entry.wpm}</div>
                      </td>
                      <td className="px-6 py-5 whitespace-nowrap">
                        <div className="text-lg font-bold text-blue-400 gaming-title">{entry.accuracy}%</div>
                      </td>
                      <td className="px-6 py-5 whitespace-nowrap">
                        <span className="text-xs bg-gray-900 text-gray-400 px-3 py-2 rounded-lg gaming-title font-bold border border-gray-700">
                          {entry.testMode || 'time'}
                        </span>
                      </td>
                      <td className="px-6 py-5 whitespace-nowrap">
                        <div className="text-xs text-gray-500 font-medium">
                          {(() => {
                            try {
                              let date: Date;
                              if (entry.timestamp?.toDate) {
                                date = entry.timestamp.toDate();
                              } else if (entry.timestamp?.seconds) {
                                date = new Date(entry.timestamp.seconds * 1000);
                              } else {
                                date = new Date(entry.timestamp);
                              }
                              return date.toLocaleDateString('id-ID');
                            } catch (e) {
                              return 'N/A';
                            }
                          })()}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Empty State */}
        {filteredData.length === 0 && (
          <div className="text-center py-16 bounce-in">
            <div className="relative inline-block mb-6">
              <div className="absolute inset-0 bg-yellow-500 rounded-full blur-2xl opacity-30"></div>
              <div className="relative text-8xl">📊</div>
            </div>
            <h3 className="text-3xl font-black text-gray-400 mb-3 gaming-title">NO RESULTS YET</h3>
            <p className="text-gray-500 mb-8 text-lg">Be the first to set a legendary record! 🏆</p>
            <Link href="/typing-test">
              <button className="gaming-btn px-8 py-4 bg-gradient-to-r from-yellow-500 to-orange-500 hover:from-yellow-400 hover:to-orange-400 text-gray-900 font-black rounded-xl transition-all hover:scale-110 gaming-title shadow-xl shadow-yellow-500/50">
                🚀 TAKE A TEST
              </button>
            </Link>
          </div>
        )}

        {/* Back Button */}
        <div className="text-center mt-10">
          <Link href="/typing-test">
            <button className="gaming-btn px-8 py-4 bg-gray-800 hover:bg-gray-700 text-gray-200 font-black rounded-xl transition-all hover:scale-105 border-2 border-gray-700 hover:border-yellow-500/50 gaming-title">
              ← BACK TO TEST
            </button>
          </Link>
        </div>
      </div>

      {/* Photo Modal */}
      <PhotoModal
        isOpen={showPhotoModal}
        onClose={() => {
          setShowPhotoModal(false);
          setSelectedPhoto({});
        }}
        photoURL={selectedPhoto.url}
        displayName={selectedPhoto.name || 'User'}
      />
    </div>
  );
}
