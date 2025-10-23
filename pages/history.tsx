import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import { auth } from '@/lib/firebase';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import Link from 'next/link';
import {
  getUserTestResults,
  deleteTestResult,
  deleteMultipleTestResults,
  deleteAllUserResults,
  TestResult,
  FilterOptions,
} from '@/lib/crudService';
import { formatDate } from '@/lib/validation';
import { logError } from '@/lib/errorHandler';

export default function HistoryPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [results, setResults] = useState<TestResult[]>([]);
  const [filteredResults, setFilteredResults] = useState<TestResult[]>([]);
  const [selectedResults, setSelectedResults] = useState<Set<string>>(new Set());
  
  // Filter states
  const [searchTerm, setSearchTerm] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'time' | 'words'>('all');
  const [sortBy, setSortBy] = useState<'date' | 'wpm' | 'accuracy'>('date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  
  // UI states
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);

  // Auth check
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
        await loadTestResults(currentUser.uid);
      } else {
        router.push('/');
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, [router]);

  // Load test results
  const loadTestResults = async (uid: string) => {
    try {
      setError(''); // Clear previous errors
      const { results: testResults } = await getUserTestResults(
        uid,
        {},
        { pageSize: 100 }
      );
      
      console.log('Loaded test results:', testResults);
      setResults(testResults);
      setFilteredResults(testResults);
      
      if (testResults.length === 0) {
        setError('Belum ada riwayat test. Mulai test untuk melihat riwayat!');
      }
    } catch (err: any) {
      console.error('Error loading test results:', err);
      logError('loadTestResults', err, { uid });
      
      // Better error messages
      if (err.code === 'permission-denied') {
        setError('⚠️ Akses ditolak. Enable Firestore di Firebase Console');
      } else if (err.code === 'unavailable') {
        setError('⚠️ Firestore belum tersedia. Create database di Firebase Console');
      } else {
        setError(`⚠️ Gagal memuat riwayat: ${err.message || 'Unknown error'}`);
      }
    }
  };

  // Apply filters and sorting
  useEffect(() => {
    let filtered = [...results];

    // Filter by mode
    if (filterMode !== 'all') {
      filtered = filtered.filter((r) => r.testMode === filterMode);
    }

    // Search
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(
        (r) =>
          r.displayName.toLowerCase().includes(term) ||
          r.email.toLowerCase().includes(term)
      );
    }

    // Sort
    filtered.sort((a, b) => {
      let comparison = 0;

      switch (sortBy) {
        case 'date':
          comparison =
            new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
          break;
        case 'wpm':
          comparison = a.wpm - b.wpm;
          break;
        case 'accuracy':
          comparison = a.accuracy - b.accuracy;
          break;
      }

      return sortOrder === 'asc' ? comparison : -comparison;
    });

    setFilteredResults(filtered);
  }, [results, filterMode, searchTerm, sortBy, sortOrder]);

  // Toggle result selection
  const toggleSelect = (id: string) => {
    const newSelected = new Set(selectedResults);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedResults(newSelected);
  };

  // Select all
  const toggleSelectAll = () => {
    if (selectedResults.size === filteredResults.length) {
      setSelectedResults(new Set());
    } else {
      setSelectedResults(new Set(filteredResults.map((r) => r.id!)));
    }
  };

  // Delete single result
  const handleDeleteSingle = async (resultId: string) => {
    if (!confirm('Yakin ingin menghapus test result ini?')) return;

    setDeleting(true);
    setError('');
    setSuccess('');

    try {
      await deleteTestResult(resultId, user.uid);
      await loadTestResults(user.uid);
      setSuccess('Test result berhasil dihapus!');
    } catch (err) {
      logError('handleDeleteSingle', err, { resultId });
      setError('Gagal menghapus test result');
    } finally {
      setDeleting(false);
    }
  };

  // Delete selected results
  const handleDeleteSelected = async () => {
    if (selectedResults.size === 0) {
      setError('Pilih test result yang ingin dihapus');
      return;
    }

    if (!confirm(`Yakin ingin menghapus ${selectedResults.size} test result?`)) {
      return;
    }

    setDeleting(true);
    setError('');
    setSuccess('');

    try {
      await deleteMultipleTestResults(Array.from(selectedResults), user.uid);
      await loadTestResults(user.uid);
      setSelectedResults(new Set());
      setSuccess(`${selectedResults.size} test result berhasil dihapus!`);
    } catch (err) {
      logError('handleDeleteSelected', err);
      setError('Gagal menghapus test result');
    } finally {
      setDeleting(false);
    }
  };

  // Delete all results
  const handleDeleteAll = async () => {
    if (
      !confirm(
        'PERINGATAN: Ini akan menghapus SEMUA riwayat test Anda!\n\nApakah Anda yakin?'
      )
    ) {
      return;
    }

    if (
      !confirm(
        'Terakhir kali konfirmasi: Semua data akan hilang PERMANEN!'
      )
    ) {
      return;
    }

    setDeleting(true);
    setError('');
    setSuccess('');

    try {
      const count = await deleteAllUserResults(user.uid);
      await loadTestResults(user.uid);
      setSuccess(`${count} test result berhasil dihapus!`);
    } catch (err) {
      logError('handleDeleteAll', err);
      setError('Gagal menghapus semua test result');
    } finally {
      setDeleting(false);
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
              <Link href="/typing-test">
                <span className="group relative gaming-btn px-4 py-3 bg-gray-800 hover:bg-gray-700 text-yellow-400 rounded-xl transition-all text-sm font-black cursor-pointer gaming-title shadow-lg hover:scale-110 active:scale-95 min-h-[48px] inline-flex items-center border-2 border-gray-700 hover:border-yellow-500/50" title="Typing Test">
                  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <rect x="2" y="4" width="20" height="16" rx="2"/>
                    <path d="M6 8h.01M10 8h.01M14 8h.01M6 12h.01M10 12h.01M14 12h.01M6 16h.01M10 16h.01M14 16h.01"/>
                  </svg>
                  <span className="ml-2 hidden lg:inline">TEST</span>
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
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="neon-card rounded-3xl p-8">
          <h1 className="text-4xl font-black text-yellow-400 mb-6 gaming-title neon-pulse">
            📊 TEST HISTORY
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

          {/* Filters & Search */}
          <div className="grid md:grid-cols-4 gap-4 mb-6">
            <input
              type="text"
              placeholder="🔍 Search by name or email..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="px-4 py-3 bg-gray-900 border-2 border-gray-700 text-white rounded-xl focus:border-yellow-500 focus:ring-2 focus:ring-yellow-500/30 outline-none"
            />

            <select
              value={filterMode}
              onChange={(e) => setFilterMode(e.target.value as any)}
              className="px-4 py-3 bg-gray-900 border-2 border-gray-700 text-white rounded-xl focus:border-yellow-500 focus:ring-2 focus:ring-yellow-500/30 outline-none gaming-title font-bold"
            >
              <option value="all">ALL MODES</option>
              <option value="time">⏱️ TIME MODE</option>
              <option value="words">📝 WORDS MODE</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="px-4 py-3 bg-gray-900 border-2 border-gray-700 text-white rounded-xl focus:border-yellow-500 focus:ring-2 focus:ring-yellow-500/30 outline-none gaming-title font-bold"
            >
              <option value="date">SORT: DATE</option>
              <option value="wpm">SORT: WPM</option>
              <option value="accuracy">SORT: ACCURACY</option>
            </select>

            <button
              onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
              className="px-6 py-4 bg-gray-800 hover:bg-gray-700 text-yellow-400 rounded-xl transition-all gaming-title font-bold border-2 border-gray-700 hover:border-yellow-500/50 min-h-[52px] hover:scale-105 active:scale-95"
            >
              {sortOrder === 'asc' ? '⬆️ ASCENDING' : '⬇️ DESCENDING'}
            </button>
          </div>

          {/* Bulk Actions */}
          {selectedResults.size > 0 && (
            <div className="bg-yellow-900/30 border-2 border-yellow-500/50 rounded-xl p-4 mb-6 flex items-center justify-between">
              <div className="text-yellow-400 font-bold gaming-title">
                {selectedResults.size} item(s) selected
              </div>
              <button
                onClick={handleDeleteSelected}
                disabled={deleting}
                className="px-8 py-4 bg-gradient-to-r from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-white font-black rounded-xl transition-all gaming-title disabled:opacity-50 min-h-[52px] hover:scale-105 active:scale-95 shadow-lg shadow-red-600/50"
              >
                <svg className="w-5 h-5 inline-block mr-2" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <polyline points="3 6 5 6 21 6"/>
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                </svg>
                DELETE SELECTED
              </button>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap gap-3 mb-6">
            <button
              onClick={toggleSelectAll}
              className="px-8 py-4 bg-gray-800 hover:bg-gray-700 text-yellow-400 font-black rounded-xl transition-all gaming-title min-h-[52px] hover:scale-105 active:scale-95 border-2 border-gray-700 hover:border-yellow-500/50"
            >
              <svg className="w-5 h-5 inline-block mr-2" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                {selectedResults.size === filteredResults.length ? (
                  <>
                    <line x1="18" y1="6" x2="6" y2="18"/>
                    <line x1="6" y1="6" x2="18" y2="18"/>
                  </>
                ) : (
                  <>
                    <polyline points="20 6 9 17 4 12"/>
                    <polyline points="20 6 9 17 4 12" transform="translate(0, 6)"/>
                  </>
                )}
              </svg>
              {selectedResults.size === filteredResults.length
                ? 'DESELECT ALL'
                : 'SELECT ALL'}
            </button>

            <button
              onClick={handleDeleteAll}
              disabled={deleting || results.length === 0}
              className="px-8 py-4 bg-gray-800 hover:bg-red-600 text-red-400 hover:text-white font-black rounded-xl transition-all gaming-title disabled:opacity-50 min-h-[52px] hover:scale-105 active:scale-95 border-2 border-red-500/50 hover:border-red-500"
            >
              <svg className="w-5 h-5 inline-block mr-2" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <polyline points="3 6 5 6 21 6"/>
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
              </svg>
              DELETE ALL HISTORY
            </button>
          </div>

          {/* Results Table */}
          {filteredResults.length === 0 ? (
            <div className="text-center py-20">
              <div className="text-8xl mb-4">📊</div>
              <div className="text-2xl text-gray-400 font-bold gaming-title">
                NO TEST RESULTS FOUND
              </div>
              <p className="text-gray-500 mt-2">
                {searchTerm || filterMode !== 'all'
                  ? 'Try adjusting your filters'
                  : 'Start taking tests to see your history here'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b-2 border-gray-700">
                    <th className="px-4 py-3 text-left">
                      <input
                        type="checkbox"
                        checked={
                          selectedResults.size === filteredResults.length &&
                          filteredResults.length > 0
                        }
                        onChange={toggleSelectAll}
                        className="w-5 h-5 rounded border-gray-700 bg-gray-800 text-yellow-500 focus:ring-yellow-500"
                      />
                    </th>
                    <th className="px-4 py-3 text-left gaming-title text-yellow-400">
                      DATE
                    </th>
                    <th className="px-4 py-3 text-left gaming-title text-yellow-400">
                      MODE
                    </th>
                    <th className="px-4 py-3 text-left gaming-title text-yellow-400">
                      WPM
                    </th>
                    <th className="px-4 py-3 text-left gaming-title text-yellow-400">
                      ACCURACY
                    </th>
                    <th className="px-4 py-3 text-left gaming-title text-yellow-400">
                      CHARS
                    </th>
                    <th className="px-4 py-3 text-left gaming-title text-yellow-400">
                      TIME
                    </th>
                    <th className="px-4 py-3 text-center gaming-title text-yellow-400">
                      ACTIONS
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredResults.map((result) => (
                    <tr
                      key={result.id}
                      className="border-b border-gray-800 hover:bg-gray-800/50 transition-colors"
                    >
                      <td className="px-4 py-4">
                        <input
                          type="checkbox"
                          checked={selectedResults.has(result.id!)}
                          onChange={() => toggleSelect(result.id!)}
                          className="w-5 h-5 rounded border-gray-700 bg-gray-800 text-yellow-500 focus:ring-yellow-500"
                        />
                      </td>
                      <td className="px-4 py-4 text-sm text-gray-300">
                        {formatDate(result.timestamp)}
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={`px-3 py-1 rounded-lg text-xs font-black gaming-title ${
                            result.testMode === 'time'
                              ? 'bg-blue-900/50 text-blue-300'
                              : 'bg-purple-900/50 text-purple-300'
                          }`}
                        >
                          {result.testMode === 'time' ? '⏱️ TIME' : '📝 WORDS'}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <span className="text-xl font-black text-green-400 gaming-title">
                          {result.wpm}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <span className="text-xl font-black text-blue-400 gaming-title">
                          {result.accuracy}%
                        </span>
                      </td>
                      <td className="px-4 py-4 text-sm text-gray-400">
                        {result.correctChars}/{result.totalChars}
                      </td>
                      <td className="px-4 py-4 text-sm text-gray-400">
                        {result.timeElapsed}s
                      </td>
                      <td className="px-4 py-4 text-center">
                        <button
                          onClick={() => handleDeleteSingle(result.id!)}
                          disabled={deleting}
                          className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white text-xs font-bold rounded-lg transition-all disabled:opacity-50"
                        >
                          🗑️
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Summary Stats */}
          {filteredResults.length > 0 && (
            <div className="mt-8 grid md:grid-cols-4 gap-6">
              <div className="stat-card rounded-xl p-6 text-center">
                <div className="text-sm text-gray-400 mb-2 gaming-title font-bold">
                  TOTAL TESTS
                </div>
                <div className="text-3xl font-black text-yellow-400 gaming-title">
                  {filteredResults.length}
                </div>
              </div>

              <div className="stat-card rounded-xl p-6 text-center">
                <div className="text-sm text-gray-400 mb-2 gaming-title font-bold">
                  AVG WPM
                </div>
                <div className="text-3xl font-black text-green-400 gaming-title">
                  {Math.round(
                    filteredResults.reduce((sum, r) => sum + r.wpm, 0) /
                      filteredResults.length
                  )}
                </div>
              </div>

              <div className="stat-card rounded-xl p-6 text-center">
                <div className="text-sm text-gray-400 mb-2 gaming-title font-bold">
                  AVG ACCURACY
                </div>
                <div className="text-3xl font-black text-blue-400 gaming-title">
                  {Math.round(
                    filteredResults.reduce((sum, r) => sum + r.accuracy, 0) /
                      filteredResults.length
                  )}
                  %
                </div>
              </div>

              <div className="stat-card rounded-xl p-6 text-center">
                <div className="text-sm text-gray-400 mb-2 gaming-title font-bold">
                  BEST WPM
                </div>
                <div className="text-3xl font-black text-orange-400 gaming-title">
                  {Math.max(...filteredResults.map((r) => r.wpm))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
