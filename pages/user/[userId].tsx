import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import { auth } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import Link from 'next/link';
import Avatar from '@/components/Avatar';
import PhotoModal from '@/components/PhotoModal';
import { getUserProfile, getUserTestResults, TestResult } from '@/lib/crudService';

interface UserProfile {
  userId: string;
  email: string;
  displayName?: string;
  username?: string;
  photoURL?: string;
  stats?: {
    totalTests: number;
    bestWPM: number;
    averageWPM: number;
    bestAccuracy: number;
  };
  createdAt: any;
}

export default function PublicProfile() {
  const router = useRouter();
  const { userId } = router.query;
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [results, setResults] = useState<TestResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'stats' | 'history'>('stats');
  const [showPhotoModal, setShowPhotoModal] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        setCurrentUser(user);
      } else {
        router.push('/');
      }
    });

    return () => unsubscribe();
  }, [router]);

  useEffect(() => {
    if (userId && typeof userId === 'string') {
      loadUserProfile(userId);
      loadUserHistory(userId);
    }
  }, [userId]);

  const loadUserProfile = async (uid: string) => {
    try {
      const userProfile = await getUserProfile(uid);
      if (userProfile) {
        setProfile({
          userId: uid,
          email: userProfile.email,
          displayName: userProfile.displayName,
          username: userProfile.username,
          photoURL: userProfile.photoURL,
          stats: userProfile.stats,
          createdAt: userProfile.createdAt
        });
      }
    } catch (error) {
      console.error('Error loading profile:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadUserHistory = async (uid: string) => {
    try {
      const response = await getUserTestResults(uid, { limitNum: 10 } as any);
      setResults(response.results || []);
    } catch (error) {
      console.error('Error loading history:', error);
    }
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

  if (!profile) {
    return (
      <div className="min-h-screen gaming-bg flex items-center justify-center">
        <div className="text-center">
          <div className="text-xl text-red-400 font-bold gaming-title">USER NOT FOUND</div>
          <Link href="/leaderboard">
            <button className="mt-4 px-6 py-3 bg-yellow-500 text-gray-900 rounded-xl font-bold">
              BACK TO LEADERBOARD
            </button>
          </Link>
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
            <Link href="/leaderboard">
              <button className="px-6 py-3 bg-gray-800 hover:bg-gray-700 text-yellow-400 rounded-xl font-bold gaming-title">
                ← BACK TO LEADERBOARD
              </button>
            </Link>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <div className="max-w-4xl mx-auto px-4 py-8">
        {/* Profile Header */}
        <div className="neon-card rounded-3xl p-8 mb-6">
          <div className="flex items-center gap-6 mb-6">
            <div onClick={() => profile.photoURL && setShowPhotoModal(true)}>
              <Avatar 
                photoURL={profile.photoURL} 
                displayName={profile.displayName}
                size="xl"
                onClick={profile.photoURL ? () => {} : undefined}
              />
            </div>
            <div>
              <h1 className="text-4xl font-black text-yellow-400 gaming-title mb-2">
                {profile.displayName || 'Anonymous'}
              </h1>
              <p className="text-xl text-green-400 gaming-title mb-1">
                @{profile.username || 'user'}
              </p>
              <p className="text-gray-400 text-sm">
                Member since {profile.createdAt
                  ? new Date(
                      profile.createdAt instanceof Date
                        ? profile.createdAt
                        : profile.createdAt.toDate()
                    ).toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' })
                  : 'Unknown'}
              </p>
            </div>
          </div>

          {/* Stats Grid */}
          {profile.stats && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="stat-card rounded-xl p-4 text-center">
                <div className="text-xs text-gray-500 mb-1 gaming-title font-bold uppercase">Total Tests</div>
                <div className="text-2xl font-black text-yellow-400 gaming-title">
                  {profile.stats.totalTests || 0}
                </div>
              </div>
              <div className="stat-card rounded-xl p-4 text-center">
                <div className="text-xs text-gray-500 mb-1 gaming-title font-bold uppercase">Best WPM</div>
                <div className="text-2xl font-black text-green-400 gaming-title">
                  {profile.stats.bestWPM || 0}
                </div>
              </div>
              <div className="stat-card rounded-xl p-4 text-center">
                <div className="text-xs text-gray-500 mb-1 gaming-title font-bold uppercase">Avg WPM</div>
                <div className="text-2xl font-black text-blue-400 gaming-title">
                  {profile.stats.averageWPM || 0}
                </div>
              </div>
              <div className="stat-card rounded-xl p-4 text-center">
                <div className="text-xs text-gray-500 mb-1 gaming-title font-bold uppercase">Best Accuracy</div>
                <div className="text-2xl font-black text-purple-400 gaming-title">
                  {profile.stats.bestAccuracy || 0}%
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Tabs */}
        <div className="flex gap-2 mb-4">
          <button
            onClick={() => setActiveTab('stats')}
            className={`px-6 py-3 rounded-xl font-bold gaming-title transition-all ${
              activeTab === 'stats'
                ? 'bg-yellow-500 text-gray-900'
                : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
            }`}
          >
            📊 STATISTICS
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`px-6 py-3 rounded-xl font-bold gaming-title transition-all ${
              activeTab === 'history'
                ? 'bg-yellow-500 text-gray-900'
                : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
            }`}
          >
            📈 RECENT TESTS
          </button>
        </div>

        {/* Content */}
        {activeTab === 'stats' && (
          <div className="neon-card rounded-3xl p-6">
            <h2 className="text-2xl font-black text-yellow-400 gaming-title mb-4">
              📊 PERFORMANCE STATS
            </h2>
            {profile.stats ? (
              <div className="space-y-4">
                <div className="stat-card rounded-xl p-4">
                  <div className="flex justify-between items-center">
                    <span className="text-gray-400">Total Tests Completed</span>
                    <span className="text-2xl font-black text-yellow-400 gaming-title">
                      {profile.stats.totalTests}
                    </span>
                  </div>
                </div>
                <div className="stat-card rounded-xl p-4">
                  <div className="flex justify-between items-center">
                    <span className="text-gray-400">Highest Speed (WPM)</span>
                    <span className="text-2xl font-black text-green-400 gaming-title">
                      {profile.stats.bestWPM}
                    </span>
                  </div>
                </div>
                <div className="stat-card rounded-xl p-4">
                  <div className="flex justify-between items-center">
                    <span className="text-gray-400">Average Speed (WPM)</span>
                    <span className="text-2xl font-black text-blue-400 gaming-title">
                      {profile.stats.averageWPM}
                    </span>
                  </div>
                </div>
                <div className="stat-card rounded-xl p-4">
                  <div className="flex justify-between items-center">
                    <span className="text-gray-400">Best Accuracy</span>
                    <span className="text-2xl font-black text-purple-400 gaming-title">
                      {profile.stats.bestAccuracy}%
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center text-gray-500 py-8">
                No statistics available
              </div>
            )}
          </div>
        )}

        {activeTab === 'history' && (
          <div className="neon-card rounded-3xl p-6">
            <h2 className="text-2xl font-black text-yellow-400 gaming-title mb-4">
              📈 RECENT TEST RESULTS
            </h2>
            {results.length > 0 ? (
              <div className="space-y-3">
                {results.map((result, index) => (
                  <div key={result.id || index} className="stat-card rounded-xl p-4 hover:border-yellow-500/50 transition-all">
                    <div className="flex justify-between items-center">
                      <div>
                        <div className="flex items-center gap-3">
                          <span className="text-2xl font-black text-yellow-400 gaming-title">
                            {result.wpm} WPM
                          </span>
                          <span className="text-lg font-bold text-green-400">
                            {result.accuracy}%
                          </span>
                        </div>
                        <div className="text-sm text-gray-500 mt-1">
                          {result.testMode === 'time' ? `${result.timeLimit}s` : `${result.wordLimit} words`}
                          {' • '}
                          {result.timestamp
                            ? new Date(
                                typeof result.timestamp === 'string'
                                  ? result.timestamp
                                  : (result.timestamp as any).toDate
                                  ? (result.timestamp as any).toDate()
                                  : result.timestamp
                              ).toLocaleDateString('id-ID')
                            : 'Unknown date'}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs text-gray-500 uppercase">
                          {result.testType === 'ranked' ? '🏆 Ranked' : '✏️ Custom'}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center text-gray-500 py-8">
                No test results yet
              </div>
            )}
          </div>
        )}
      </div>

      {/* Photo Modal */}
      <PhotoModal
        isOpen={showPhotoModal}
        onClose={() => setShowPhotoModal(false)}
        photoURL={profile?.photoURL}
        displayName={profile?.displayName || 'User'}
      />
    </div>
  );
}
