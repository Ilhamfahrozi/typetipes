import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import { auth } from '@/lib/firebase';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import Link from 'next/link';
import { 
  getUserDrafts, 
  getPublicDrafts, 
  createCustomDraft, 
  updateCustomDraft, 
  deleteCustomDraft,
  CustomDraft 
} from '@/lib/crudService';

export default function DraftsPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [myDrafts, setMyDrafts] = useState<CustomDraft[]>([]);
  const [publicDrafts, setPublicDrafts] = useState<CustomDraft[]>([]);
  const [activeTab, setActiveTab] = useState<'my' | 'public'>('my');
  
  // Form states
  const [showForm, setShowForm] = useState(false);
  const [editingDraft, setEditingDraft] = useState<CustomDraft | null>(null);
  const [formData, setFormData] = useState({
    title: '',
    content: '',
    tags: [] as string[],
    isPublic: false
  });
  const [tagInput, setTagInput] = useState('');

  // Auth check
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
        await loadDrafts(currentUser.uid);
      } else {
        router.push('/');
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, [router]);

  const loadDrafts = async (userId: string) => {
    try {
      const [myDraftsData, publicDraftsData] = await Promise.all([
        getUserDrafts(userId),
        getPublicDrafts()
      ]);
      setMyDrafts(myDraftsData);
      setPublicDrafts(publicDraftsData.filter(d => d.userId !== userId)); // Exclude own drafts
    } catch (error) {
      console.error('Error loading drafts:', error);
    }
  };

  const handleLogout = () => {
    signOut(auth);
    router.push('/');
  };

  const openCreateForm = () => {
    setEditingDraft(null);
    setFormData({
      title: '',
      content: '',
      tags: [],
      isPublic: false
    });
    setTagInput('');
    setShowForm(true);
  };

  const openEditForm = (draft: CustomDraft) => {
    setEditingDraft(draft);
    setFormData({
      title: draft.title,
      content: draft.content,
      tags: draft.tags || [],
      isPublic: draft.isPublic || false
    });
    setTagInput('');
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingDraft(null);
    setFormData({ title: '', content: '', tags: [], isPublic: false });
    setTagInput('');
  };

  const addTag = () => {
    const tag = tagInput.trim().toLowerCase();
    if (tag && !formData.tags.includes(tag)) {
      setFormData(prev => ({ ...prev, tags: [...prev.tags, tag] }));
      setTagInput('');
    }
  };

  const removeTag = (tag: string) => {
    setFormData(prev => ({ ...prev, tags: prev.tags.filter(t => t !== tag) }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    // Validate minimum 10 words
    const wordCount = formData.content.trim().split(/\s+/).filter(w => w.length > 0).length;
    if (wordCount < 10) {
      alert(`Text too short! You need at least 10 words (currently: ${wordCount} words)`);
      return;
    }

    try {
      console.log('Saving draft with userId:', user.uid);
      console.log('Form data:', formData);
      
      if (editingDraft) {
        // Update existing draft
        console.log('Updating draft:', editingDraft.id);
        await updateCustomDraft(user.uid, editingDraft.id!, {
          title: formData.title,
          content: formData.content,
          tags: formData.tags,
          isPublic: formData.isPublic
        });
      } else {
        // Create new draft
        console.log('Creating new draft');
        const draftId = await createCustomDraft(user.uid, {
          title: formData.title,
          content: formData.content,
          tags: formData.tags,
          isPublic: formData.isPublic
        });
        console.log('Draft created with ID:', draftId);
      }
      
      await loadDrafts(user.uid);
      closeForm();
    } catch (error: any) {
      console.error('Detailed error saving draft:', error);
      console.error('Error code:', error.code);
      console.error('Error message:', error.message);
      
      let errorMessage = 'Failed to create custom draft\n\n';
      
      if (error.code === 'permission-denied') {
        errorMessage += '❌ Permission Denied!\n\nPlease ensure:\n';
        errorMessage += '1. You are logged in\n';
        errorMessage += '2. Firestore database is created\n';
        errorMessage += '3. Security rules are deployed:\n';
        errorMessage += '   firebase deploy --only firestore:rules\n\n';
        errorMessage += '4. Check firestore.rules file exists';
      } else if (error.code === 'unavailable') {
        errorMessage += '❌ Firebase Unavailable!\n\n';
        errorMessage += 'Please check:\n';
        errorMessage += '1. Internet connection\n';
        errorMessage += '2. Firebase project is active\n';
        errorMessage += '3. Firestore is enabled';
      } else {
        errorMessage += `Error: ${error.message}\n`;
        errorMessage += `Code: ${error.code || 'unknown'}`;
      }
      
      alert(errorMessage);
    }
  };

  const handleDelete = async (draftId: string) => {
    if (!confirm('Delete this draft?')) return;
    
    try {
      await deleteCustomDraft(user.uid, draftId);
      await loadDrafts(user.uid);
    } catch (error) {
      console.error('Error deleting draft:', error);
      alert('Failed to delete draft');
    }
  };

  const selectDraft = (draft: CustomDraft) => {
    // Store selected draft in localStorage and redirect to typing test
    localStorage.setItem('typetipes_selected_draft', JSON.stringify(draft));
    localStorage.setItem('typetipes_game_mode', 'custom');
    router.push('/typing-test');
  };

  if (loading) {
    return (
      <div className="min-h-screen gaming-bg flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block relative">
            <div className="absolute inset-0 bg-purple-500 rounded-full blur-2xl opacity-50 pulse-glow"></div>
            <svg className="relative animate-spin h-16 w-16 text-purple-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          </div>
          <p className="mt-4 text-xl text-purple-400 font-bold gaming-title">LOADING...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen gaming-bg text-gray-100">
      {/* Navbar */}
      <nav className="bg-gray-900/80 backdrop-blur-md border-b-2 border-purple-500/30">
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
          <div className="flex items-center justify-between mb-6">
            <h1 className="text-4xl font-black text-purple-400 gaming-title neon-pulse">
              📝 CUSTOM DRAFTS
            </h1>
            <button
              onClick={openCreateForm}
              className="px-8 py-4 bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 text-white rounded-xl transition-all font-black text-sm gaming-title shadow-lg hover:scale-110 active:scale-95 min-h-[52px] inline-flex items-center"
            >
              <svg className="w-5 h-5 mr-2" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <line x1="12" y1="5" x2="12" y2="19"/>
                <line x1="5" y1="12" x2="19" y2="12"/>
              </svg>
              CREATE DRAFT
            </button>
          </div>

          {/* Tabs */}
          <div className="flex gap-2 mb-6">
            <button
              onClick={() => setActiveTab('my')}
              className={`px-8 py-4 rounded-lg font-black transition-all text-sm gaming-title min-h-[52px] ${
                activeTab === 'my'
                  ? 'bg-gradient-to-r from-purple-500 to-pink-500 text-white shadow-lg shadow-purple-500/50'
                  : 'bg-gray-800 text-gray-400 hover:text-purple-400'
              }`}
            >
              MY DRAFTS ({myDrafts.length})
            </button>
            <button
              onClick={() => setActiveTab('public')}
              className={`px-8 py-4 rounded-lg font-black transition-all text-sm gaming-title min-h-[52px] ${
                activeTab === 'public'
                  ? 'bg-gradient-to-r from-purple-500 to-pink-500 text-white shadow-lg shadow-purple-500/50'
                  : 'bg-gray-800 text-gray-400 hover:text-purple-400'
              }`}
            >
              PUBLIC DRAFTS ({publicDrafts.length})
            </button>
          </div>

          {/* Draft List */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {activeTab === 'my' ? (
              myDrafts.length === 0 ? (
                <div className="col-span-full text-center py-12 text-gray-500">
                  No drafts yet. Create your first custom text!
                </div>
              ) : (
                myDrafts.map(draft => (
                  <div key={draft.id} className="bg-gray-800/50 rounded-xl p-4 border-2 border-gray-700 hover:border-purple-500/50 transition-all">
                    <div className="flex items-start justify-between mb-3">
                      <h3 className="text-lg font-bold text-purple-400 gaming-title">{draft.title}</h3>
                      {draft.isPublic && (
                        <span className="text-xs bg-green-900/50 text-green-400 px-2 py-1 rounded">PUBLIC</span>
                      )}
                    </div>
                    <p className="text-sm text-gray-400 mb-3 line-clamp-3">{draft.content}</p>
                    {draft.tags && draft.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1 mb-3">
                        {draft.tags.map(tag => (
                          <span key={tag} className="text-xs bg-gray-700 text-gray-300 px-2 py-1 rounded">
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="text-xs text-gray-500 mb-3">
                      Used {draft.usageCount || 0} times
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => selectDraft(draft)}
                        className="flex-1 px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg font-bold text-xs transition-all"
                      >
                        USE
                      </button>
                      <button
                        onClick={() => openEditForm(draft)}
                        className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-gray-300 rounded-lg font-bold text-xs transition-all"
                      >
                        EDIT
                      </button>
                      <button
                        onClick={() => handleDelete(draft.id!)}
                        className="px-4 py-2 bg-red-900/50 hover:bg-red-800 text-red-400 rounded-lg font-bold text-xs transition-all"
                      >
                        DEL
                      </button>
                    </div>
                  </div>
                ))
              )
            ) : (
              publicDrafts.length === 0 ? (
                <div className="col-span-full text-center py-12 text-gray-500">
                  No public drafts available yet.
                </div>
              ) : (
                publicDrafts.map(draft => (
                  <div key={draft.id} className="bg-gray-800/50 rounded-xl p-4 border-2 border-gray-700 hover:border-purple-500/50 transition-all">
                    <div className="flex items-start justify-between mb-2">
                      <h3 className="text-lg font-bold text-purple-400 gaming-title">{draft.title}</h3>
                      {draft.displayName && (
                        <span className="text-xs text-gray-500 bg-gray-900/50 px-2 py-1 rounded-full border border-gray-700">
                          by {draft.displayName}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-gray-400 mb-3 line-clamp-3">{draft.content}</p>
                    {draft.tags && draft.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1 mb-3">
                        {draft.tags.map(tag => (
                          <span key={tag} className="text-xs bg-gray-700 text-gray-300 px-2 py-1 rounded">
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="text-xs text-gray-500 mb-3">
                      Used {draft.usageCount || 0} times
                    </div>
                    <button
                      onClick={() => selectDraft(draft)}
                      className="w-full px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg font-bold text-xs transition-all"
                    >
                      USE THIS DRAFT
                    </button>
                  </div>
                ))
              )
            )}
          </div>
        </div>
      </div>

      {/* Create/Edit Form Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-gray-900 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto border-2 border-purple-500/50">
            <div className="p-8">
              <h2 className="text-3xl font-black text-purple-400 gaming-title mb-6">
                {editingDraft ? 'EDIT DRAFT' : 'CREATE DRAFT'}
              </h2>
              <form onSubmit={handleSubmit}>
                <div className="mb-4">
                  <label className="block text-sm font-bold text-gray-400 mb-2">TITLE</label>
                  <input
                    type="text"
                    value={formData.title}
                    onChange={(e) => setFormData(prev => ({ ...prev, title: e.target.value }))}
                    className="w-full px-4 py-3 bg-gray-800 border-2 border-gray-700 focus:border-purple-500 text-white rounded-lg gaming-title focus:outline-none"
                    required
                    maxLength={100}
                  />
                </div>
                <div className="mb-4">
                  <label className="block text-sm font-bold text-gray-400 mb-2">CONTENT (Text to type)</label>
                  <textarea
                    value={formData.content}
                    onChange={(e) => setFormData(prev => ({ ...prev, content: e.target.value }))}
                    className="w-full px-4 py-3 bg-gray-800 border-2 border-gray-700 focus:border-purple-500 text-white rounded-lg gaming-title focus:outline-none"
                    rows={6}
                    required
                  />
                  <div className="text-xs text-gray-500 mt-1">
                    {formData.content.trim().split(/\s+/).filter(w => w.length > 0).length} words 
                    (min 10 words required)
                  </div>
                </div>
                <div className="mb-4">
                  <label className="block text-sm font-bold text-gray-400 mb-2">TAGS (Optional)</label>
                  <div className="flex gap-2 mb-2">
                    <input
                      type="text"
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addTag();
                        }
                      }}
                      className="flex-1 px-4 py-2 bg-gray-800 border-2 border-gray-700 focus:border-purple-500 text-white rounded-lg text-sm focus:outline-none"
                      placeholder="Add tag and press Enter"
                    />
                    <button
                      type="button"
                      onClick={addTag}
                      className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg font-bold text-sm"
                    >
                      ADD
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {formData.tags.map(tag => (
                      <span key={tag} className="inline-flex items-center gap-1 bg-gray-700 text-gray-300 px-3 py-1 rounded-lg text-sm">
                        #{tag}
                        <button
                          type="button"
                          onClick={() => removeTag(tag)}
                          className="text-red-400 hover:text-red-300"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
                <div className="mb-6">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.isPublic}
                      onChange={(e) => setFormData(prev => ({ ...prev, isPublic: e.target.checked }))}
                      className="w-5 h-5 text-purple-600 bg-gray-800 border-gray-700 rounded focus:ring-purple-500"
                    />
                    <span className="text-sm font-bold text-gray-400">Make this draft public (Others can use it)</span>
                  </label>
                </div>
                <div className="flex gap-3">
                  <button
                    type="submit"
                    className="flex-1 px-6 py-3 bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 text-white rounded-xl font-black gaming-title transition-all"
                  >
                    {editingDraft ? 'UPDATE' : 'CREATE'}
                  </button>
                  <button
                    type="button"
                    onClick={closeForm}
                    className="px-6 py-3 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-xl font-bold gaming-title transition-all"
                  >
                    CANCEL
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
