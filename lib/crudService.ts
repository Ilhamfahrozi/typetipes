// CRUD Service Layer for TypeTipes Application
// Includes User Management, Test Results, and Custom Text Drafts
// Provides complete Create, Read, Update, Delete operations with validation

import { 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  setDoc, 
  updateDoc, 
  deleteDoc, 
  query, 
  where, 
  orderBy, 
  limit, 
  startAfter,
  DocumentSnapshot,
  QueryConstraint,
  Timestamp,
  serverTimestamp,
  writeBatch,
  addDoc,
  increment
} from 'firebase/firestore';
import { db, auth } from './firebase';
import { 
  updateProfile, 
  updateEmail, 
  updatePassword, 
  deleteUser,
  EmailAuthProvider,
  reauthenticateWithCredential
} from 'firebase/auth';
import { COLLECTIONS } from './constants';
import { logError, retryOperation } from './errorHandler';
import { sanitizeInput } from './validation';

// ============================================================================
// TYPES & INTERFACES
// ============================================================================

export interface UserProfile {
  uid: string;
  username: string;
  displayName: string;
  email: string;
  createdAt: Timestamp | Date;
  lastLogin: Timestamp | Date;
  emailVerified: boolean;
  stats: UserStats;
  settings?: UserSettings;
  avatar?: string;
  photoURL?: string; // Base64 encoded profile photo
}

export interface UserStats {
  totalTests: number;
  bestWPM: number;
  bestAccuracy: number;
  averageWPM: number;
  totalWordsTyped: number;
  lastTestDate?: string;
}

export interface UserSettings {
  theme?: 'dark' | 'light';
  soundEnabled?: boolean;
  keyboardLayout?: 'qwerty' | 'dvorak' | 'colemak';
  testMode?: 'time' | 'words';
  defaultTimeLimit?: number;
  defaultWordLimit?: number;
}

export interface TestResult {
  id?: string;
  userId: string;
  email: string;
  displayName: string;
  photoURL?: string; // User photo for leaderboard display
  wpm: number;
  accuracy: number;
  correctChars: number;
  totalChars: number;
  timeElapsed: number;
  testMode: 'time' | 'words' | 'rank' | 'custom';
  testType?: 'ranked' | 'casual' | 'custom'; // ranked = leaderboard, casual = normal practice, custom = custom text
  timeLimit?: number | null;
  wordLimit?: number | null;
  timestamp: Date;
  createdAt: Timestamp | Date;
  draftId?: string; // For custom mode - reference to draft used
  isPublic?: boolean; // Should appear in public leaderboard? (only ranked/casual, NOT custom)
}

export interface PaginationOptions {
  pageSize?: number;
  lastDocument?: DocumentSnapshot;
}

export interface FilterOptions {
  userId?: string;
  minWPM?: number;
  maxWPM?: number;
  minAccuracy?: number;
  testMode?: 'time' | 'words';
  startDate?: Date;
  endDate?: Date;
}

export interface UpdateUserData {
  displayName?: string;
  username?: string;
  email?: string;
  settings?: Partial<UserSettings>;
  avatar?: string;
}

// ============================================================================
// USER CRUD OPERATIONS
// ============================================================================

/**
 * CREATE - Register new user (already handled in index.tsx, but here's the service)
 */
export const createUser = async (
  uid: string,
  userData: Omit<UserProfile, 'uid' | 'createdAt' | 'lastLogin'>
): Promise<void> => {
  try {
    await retryOperation(async () => {
      await setDoc(doc(db, COLLECTIONS.USERS, uid), {
        uid,
        ...userData,
        createdAt: serverTimestamp(),
        lastLogin: serverTimestamp(),
      });
    });
  } catch (error) {
    logError('createUser', error, { uid });
    throw error;
  }
};

/**
 * READ - Get user profile by UID
 */
export const getUserProfile = async (uid: string): Promise<UserProfile | null> => {
  try {
    const userDoc = await retryOperation(async () => {
      return await getDoc(doc(db, COLLECTIONS.USERS, uid));
    });

    if (!userDoc.exists()) {
      console.warn(`User profile not found for uid: ${uid}, creating default profile`);
      
      // Auto-create profile if doesn't exist (for legacy users or after registration)
      const currentUser = auth.currentUser;
      if (currentUser && currentUser.uid === uid) {
        const defaultProfile: Partial<UserProfile> = {
          uid: currentUser.uid,
          username: currentUser.email?.split('@')[0] || 'user',
          displayName: currentUser.displayName || currentUser.email?.split('@')[0] || 'User',
          email: currentUser.email || '',
          createdAt: serverTimestamp() as any,
          lastLogin: serverTimestamp() as any,
          emailVerified: currentUser.emailVerified,
          stats: {
            totalTests: 0,
            bestWPM: 0,
            bestAccuracy: 0,
            averageWPM: 0,
            totalWordsTyped: 0,
          }
        };
        
        await setDoc(doc(db, COLLECTIONS.USERS, uid), defaultProfile);
        console.log(`Created default profile for uid: ${uid}`);
        return defaultProfile as UserProfile;
      }
      
      return null;
    }

    return userDoc.data() as UserProfile;
  } catch (error) {
    logError('getUserProfile', error, { uid });
    throw error;
  }
};

/**
 * READ - Get user profile by username
 */
export const getUserByUsername = async (username: string): Promise<UserProfile | null> => {
  try {
    const q = query(
      collection(db, COLLECTIONS.USERS),
      where('username', '==', username.toLowerCase()),
      limit(1)
    );

    const snapshot = await getDocs(q);

    if (snapshot.empty) {
      return null;
    }

    return snapshot.docs[0].data() as UserProfile;
  } catch (error) {
    logError('getUserByUsername', error, { username });
    throw error;
  }
};

/**
 * READ - Check if username is available
 */
export const isUsernameAvailable = async (username: string): Promise<boolean> => {
  try {
    const user = await getUserByUsername(username);
    return user === null;
  } catch (error) {
    logError('isUsernameAvailable', error, { username });
    return false; // Safe fallback
  }
};

/**
 * UPDATE - Update user profile
 */
export const updateUserProfile = async (
  uid: string,
  updates: UpdateUserData
): Promise<void> => {
  try {
    const currentUser = auth.currentUser;
    if (!currentUser || currentUser.uid !== uid) {
      throw new Error('Unauthorized: Can only update own profile');
    }

    // If username is being updated, check availability
    if (updates.username) {
      const currentProfile = await getUserProfile(uid);
      if (currentProfile && updates.username.toLowerCase() !== currentProfile.username) {
        const available = await isUsernameAvailable(updates.username);
        if (!available) {
          throw new Error('Username already taken');
        }
      }
      // Store lowercase for queries, keep original case in displayName
      updates.username = updates.username.toLowerCase();
    }

    // Update Firestore
    await retryOperation(async () => {
      await updateDoc(doc(db, COLLECTIONS.USERS, uid), {
        ...updates,
        lastLogin: serverTimestamp(),
      } as any);
    });

    // Update Firebase Auth profile if displayName changed
    if (updates.displayName && currentUser) {
      await updateProfile(currentUser, {
        displayName: updates.displayName,
      });
    }

    // Update Firebase Auth email if email changed
    if (updates.email && currentUser) {
      await updateEmail(currentUser, updates.email);
    }
  } catch (error) {
    logError('updateUserProfile', error, { uid, updates });
    throw error;
  }
};

/**
 * UPDATE - Update user settings only
 */
export const updateUserSettings = async (
  uid: string,
  settings: Partial<UserSettings>
): Promise<void> => {
  try {
    await retryOperation(async () => {
      await updateDoc(doc(db, COLLECTIONS.USERS, uid), {
        settings: settings,
      } as any);
    });
  } catch (error) {
    logError('updateUserSettings', error, { uid, settings });
    throw error;
  }
};

/**
 * UPDATE - Update user profile photo (Base64)
 */
export const updateUserPhoto = async (
  uid: string,
  photoBase64: string
): Promise<void> => {
  try {
    const currentUser = auth.currentUser;
    if (!currentUser || currentUser.uid !== uid) {
      throw new Error('Unauthorized: Can only update own photo');
    }

    // Validate Base64 size (max 1MB in Firestore)
    const sizeKB = (photoBase64.length * 3) / 4 / 1024;
    if (sizeKB > 900) {
      throw new Error('Photo too large. Please use a smaller image (max ~900KB after compression)');
    }

    // Update Firestore ONLY (Base64 string)
    // Note: We don't update Firebase Auth photoURL because it doesn't support Base64 strings
    await retryOperation(async () => {
      await updateDoc(doc(db, COLLECTIONS.USERS, uid), {
        photoURL: photoBase64,
        lastLogin: serverTimestamp(),
      } as any);
    });
  } catch (error) {
    logError('updateUserPhoto', error, { uid });
    throw error;
  }
};

/**
 * DELETE - Remove user profile photo
 */
export const deleteUserPhoto = async (uid: string): Promise<void> => {
  try {
    const currentUser = auth.currentUser;
    if (!currentUser || currentUser.uid !== uid) {
      throw new Error('Unauthorized: Can only delete own photo');
    }

    // Remove from Firestore ONLY
    // Note: We don't touch Firebase Auth photoURL (not used for Base64 storage)
    await retryOperation(async () => {
      await updateDoc(doc(db, COLLECTIONS.USERS, uid), {
        photoURL: null,
        lastLogin: serverTimestamp(),
      } as any);
    });
  } catch (error) {
    logError('deleteUserPhoto', error, { uid });
    throw error;
  }
};

/**
 * UPDATE - Change user password
 */
export const changeUserPassword = async (
  currentPassword: string,
  newPassword: string
): Promise<void> => {
  try {
    const user = auth.currentUser;
    if (!user || !user.email) {
      throw new Error('No authenticated user');
    }

    // Re-authenticate user
    const credential = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, credential);

    // Update password
    await updatePassword(user, newPassword);
  } catch (error) {
    logError('changeUserPassword', error);
    throw error;
  }
};

/**
 * DELETE - Delete user account (soft delete - mark as deleted)
 */
export const softDeleteUser = async (uid: string): Promise<void> => {
  try {
    await retryOperation(async () => {
      await updateDoc(doc(db, COLLECTIONS.USERS, uid), {
        deleted: true,
        deletedAt: serverTimestamp(),
      } as any);
    });
  } catch (error) {
    logError('softDeleteUser', error, { uid });
    throw error;
  }
};

/**
 * DELETE - Permanently delete user account
 */
export const permanentDeleteUser = async (uid: string, password: string): Promise<void> => {
  try {
    const user = auth.currentUser;
    if (!user || user.uid !== uid || !user.email) {
      throw new Error('Unauthorized or no user');
    }

    // Re-authenticate for security
    const credential = EmailAuthProvider.credential(user.email, password);
    await reauthenticateWithCredential(user, credential);

    // Delete all user's test results
    const resultsQuery = query(
      collection(db, COLLECTIONS.RESULTS),
      where('userId', '==', uid)
    );
    const resultsSnapshot = await getDocs(resultsQuery);

    // Batch delete results
    const batch = writeBatch(db);
    resultsSnapshot.docs.forEach((doc) => {
      batch.delete(doc.ref);
    });

    // Delete user document
    batch.delete(doc(db, COLLECTIONS.USERS, uid));

    await batch.commit();

    // Delete Firebase Auth account
    await deleteUser(user);
  } catch (error) {
    logError('permanentDeleteUser', error, { uid });
    throw error;
  }
};

// ============================================================================
// TEST RESULTS CRUD OPERATIONS
// ============================================================================

/**
 * CREATE - Save test result
 */
export const createTestResult = async (
  result: Omit<TestResult, 'id' | 'createdAt'>
): Promise<string> => {
  try {
    const docRef = doc(collection(db, COLLECTIONS.RESULTS));
    
    await retryOperation(async () => {
      await setDoc(docRef, {
        ...result,
        createdAt: serverTimestamp(),
      });
    });

    return docRef.id;
  } catch (error) {
    logError('createTestResult', error, { result });
    throw error;
  }
};

/**
 * READ - Get single test result by ID
 */
export const getTestResult = async (resultId: string): Promise<TestResult | null> => {
  try {
    const resultDoc = await getDoc(doc(db, COLLECTIONS.RESULTS, resultId));

    if (!resultDoc.exists()) {
      return null;
    }

    return {
      id: resultDoc.id,
      ...resultDoc.data(),
    } as TestResult;
  } catch (error) {
    logError('getTestResult', error, { resultId });
    throw error;
  }
};

/**
 * READ - Get user's test results with pagination and filtering
 */
export const getUserTestResults = async (
  userId: string,
  filters?: FilterOptions,
  pagination?: PaginationOptions
): Promise<{ results: TestResult[]; lastDoc: DocumentSnapshot | null }> => {
  try {
    const constraints: QueryConstraint[] = [
      where('userId', '==', userId),
    ];

    // Apply filters
    if (filters?.minWPM) {
      constraints.push(where('wpm', '>=', filters.minWPM));
    }
    if (filters?.maxWPM) {
      constraints.push(where('wpm', '<=', filters.maxWPM));
    }
    if (filters?.minAccuracy) {
      constraints.push(where('accuracy', '>=', filters.minAccuracy));
    }
    if (filters?.testMode) {
      constraints.push(where('testMode', '==', filters.testMode));
    }
    if (filters?.startDate) {
      constraints.push(where('timestamp', '>=', filters.startDate));
    }
    if (filters?.endDate) {
      constraints.push(where('timestamp', '<=', filters.endDate));
    }

    // Order by timestamp descending (newest first)
    constraints.push(orderBy('timestamp', 'desc'));

    // Pagination
    const pageSize = pagination?.pageSize || 10;
    constraints.push(limit(pageSize));

    if (pagination?.lastDocument) {
      constraints.push(startAfter(pagination.lastDocument));
    }

    const q = query(collection(db, COLLECTIONS.RESULTS), ...constraints);
    const snapshot = await getDocs(q);

    const results = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as TestResult[];

    const lastDoc = snapshot.docs[snapshot.docs.length - 1] || null;

    return { results, lastDoc };
  } catch (error) {
    logError('getUserTestResults', error, { userId, filters, pagination });
    throw error;
  }
};

/**
 * READ - Get top results (leaderboard)
 */
export const getTopResults = async (
  limitCount: number = 10,
  testMode?: 'time' | 'words'
): Promise<TestResult[]> => {
  try {
    const constraints: QueryConstraint[] = [];

    if (testMode) {
      constraints.push(where('testMode', '==', testMode));
    }

    constraints.push(orderBy('wpm', 'desc'));
    constraints.push(limit(limitCount));

    const q = query(collection(db, COLLECTIONS.RESULTS), ...constraints);
    const snapshot = await getDocs(q);

    return snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as TestResult[];
  } catch (error) {
    logError('getTopResults', error, { limitCount, testMode });
    throw error;
  }
};

/**
 * UPDATE - Update test result (rarely needed, but available)
 */
export const updateTestResult = async (
  resultId: string,
  updates: Partial<TestResult>
): Promise<void> => {
  try {
    await retryOperation(async () => {
      await updateDoc(doc(db, COLLECTIONS.RESULTS, resultId), updates as any);
    });
  } catch (error) {
    logError('updateTestResult', error, { resultId, updates });
    throw error;
  }
};

/**
 * DELETE - Delete single test result
 */
export const deleteTestResult = async (
  resultId: string,
  userId: string
): Promise<void> => {
  try {
    // Verify ownership
    const result = await getTestResult(resultId);
    if (!result || result.userId !== userId) {
      throw new Error('Unauthorized: Can only delete own results');
    }

    await retryOperation(async () => {
      await deleteDoc(doc(db, COLLECTIONS.RESULTS, resultId));
    });
  } catch (error) {
    logError('deleteTestResult', error, { resultId, userId });
    throw error;
  }
};

/**
 * DELETE - Delete multiple test results (batch)
 */
export const deleteMultipleTestResults = async (
  resultIds: string[],
  userId: string
): Promise<void> => {
  try {
    // Verify ownership for all results
    const verifyPromises = resultIds.map((id) => getTestResult(id));
    const results = await Promise.all(verifyPromises);

    const unauthorized = results.some(
      (result) => !result || result.userId !== userId
    );

    if (unauthorized) {
      throw new Error('Unauthorized: Can only delete own results');
    }

    // Batch delete
    const batch = writeBatch(db);
    resultIds.forEach((id) => {
      batch.delete(doc(db, COLLECTIONS.RESULTS, id));
    });

    await batch.commit();
  } catch (error) {
    logError('deleteMultipleTestResults', error, { resultIds, userId });
    throw error;
  }
};

/**
 * DELETE - Delete all user test results
 */
export const deleteAllUserResults = async (userId: string): Promise<number> => {
  try {
    const q = query(
      collection(db, COLLECTIONS.RESULTS),
      where('userId', '==', userId)
    );

    const snapshot = await getDocs(q);
    const batch = writeBatch(db);

    snapshot.docs.forEach((doc) => {
      batch.delete(doc.ref);
    });

    await batch.commit();

    return snapshot.size;
  } catch (error) {
    logError('deleteAllUserResults', error, { userId });
    throw error;
  }
};

// ============================================================================
// STATISTICS & ANALYTICS
// ============================================================================

/**
 * Get user statistics summary
 */
export const getUserStatsSummary = async (userId: string): Promise<{
  profile: UserProfile | null;
  recentResults: TestResult[];
  totalResults: number;
  averageWPM: number;
  averageAccuracy: number;
  improvement: {
    wpm: number;
    accuracy: number;
  };
}> => {
  try {
    // Get profile
    const profile = await getUserProfile(userId);

    // Get all results
    const { results } = await getUserTestResults(userId, {}, { pageSize: 100 });

    // Calculate statistics
    const totalResults = results.length;
    const averageWPM = totalResults > 0
      ? Math.round(results.reduce((sum, r) => sum + r.wpm, 0) / totalResults)
      : 0;
    const averageAccuracy = totalResults > 0
      ? Math.round(results.reduce((sum, r) => sum + r.accuracy, 0) / totalResults)
      : 0;

    // Calculate improvement (last 5 vs previous 5)
    const recent5 = results.slice(0, 5);
    const previous5 = results.slice(5, 10);

    const recentAvgWPM = recent5.length > 0
      ? Math.round(recent5.reduce((sum, r) => sum + r.wpm, 0) / recent5.length)
      : 0;
    const previousAvgWPM = previous5.length > 0
      ? Math.round(previous5.reduce((sum, r) => sum + r.wpm, 0) / previous5.length)
      : 0;

    const recentAvgAccuracy = recent5.length > 0
      ? Math.round(recent5.reduce((sum, r) => sum + r.accuracy, 0) / recent5.length)
      : 0;
    const previousAvgAccuracy = previous5.length > 0
      ? Math.round(previous5.reduce((sum, r) => sum + r.accuracy, 0) / previous5.length)
      : 0;

    return {
      profile,
      recentResults: results.slice(0, 10),
      totalResults,
      averageWPM,
      averageAccuracy,
      improvement: {
        wpm: recentAvgWPM - previousAvgWPM,
        accuracy: recentAvgAccuracy - previousAvgAccuracy,
      },
    };
  } catch (error) {
    logError('getUserStatsSummary', error, { userId });
    throw error;
  }
};

/**
 * Export user data (GDPR compliance)
 */
export const exportUserData = async (userId: string): Promise<{
  profile: UserProfile | null;
  results: TestResult[];
}> => {
  try {
    const profile = await getUserProfile(userId);
    const { results } = await getUserTestResults(userId, {}, { pageSize: 1000 });

    return {
      profile,
      results,
    };
  } catch (error) {
    logError('exportUserData', error, { userId });
    throw error;
  }
};

// =====================================================
// CUSTOM TEXT DRAFTS CRUD OPERATIONS
// =====================================================

export interface CustomDraft {
  id?: string;
  userId: string;
  title: string;
  content: string;
  description?: string;
  tags?: string[];
  createdAt: any;
  updatedAt: any;
  isPublic?: boolean;
  usageCount?: number;
  displayName?: string; // Creator's display name
  email?: string; // Creator's email
}

/**
 * Create a new custom text draft
 */
export const createCustomDraft = async (
  userId: string,
  data: {
    title: string;
    content: string;
    description?: string;
    tags?: string[];
    isPublic?: boolean;
  }
): Promise<string> => {
  try {
    // Get user profile to include displayName
    const userProfile = await getUserProfile(userId);
    
    const draftData: Omit<CustomDraft, 'id'> = {
      userId,
      title: sanitizeInput(data.title),
      content: sanitizeInput(data.content),
      description: data.description ? sanitizeInput(data.description) : '',
      tags: data.tags || [],
      isPublic: data.isPublic || false,
      usageCount: 0,
      displayName: userProfile?.displayName || '',
      email: userProfile?.email || '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const docRef = await addDoc(collection(db, 'drafts'), draftData);
    return docRef.id;
  } catch (error) {
    logError('createCustomDraft', error, { userId, title: data.title });
    throw new Error('Failed to create custom draft');
  }
};

/**
 * Get a single draft by ID
 */
export const getCustomDraft = async (draftId: string): Promise<CustomDraft | null> => {
  try {
    const docRef = doc(db, 'drafts', draftId);
    const docSnap = await getDoc(docRef);

    if (docSnap.exists()) {
      return {
        id: docSnap.id,
        ...docSnap.data(),
      } as CustomDraft;
    }
    return null;
  } catch (error) {
    logError('getCustomDraft', error, { draftId });
    return null;
  }
};

/**
 * Get all drafts for a user
 */
export const getUserDrafts = async (userId: string): Promise<CustomDraft[]> => {
  try {
    const q = query(
      collection(db, 'drafts'),
      where('userId', '==', userId),
      orderBy('updatedAt', 'desc')
    );

    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
    } as CustomDraft));
  } catch (error) {
    logError('getUserDrafts', error, { userId });
    return [];
  }
};

/**
 * Get public drafts (for sharing/community)
 */
export const getPublicDrafts = async (limitCount: number = 20): Promise<CustomDraft[]> => {
  try {
    const q = query(
      collection(db, 'drafts'),
      where('isPublic', '==', true),
      orderBy('usageCount', 'desc'),
      limit(limitCount)
    );

    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
    } as CustomDraft));
  } catch (error) {
    logError('getPublicDrafts', error);
    return [];
  }
};

/**
 * Update a custom draft
 */
export const updateCustomDraft = async (
  draftId: string,
  userId: string,
  updates: Partial<Pick<CustomDraft, 'title' | 'content' | 'description' | 'tags' | 'isPublic'>>
): Promise<void> => {
  try {
    const docRef = doc(db, 'drafts', draftId);
    const docSnap = await getDoc(docRef);

    if (!docSnap.exists() || docSnap.data().userId !== userId) {
      throw new Error('Unauthorized or draft not found');
    }

    const updateData: any = {
      updatedAt: serverTimestamp(),
    };

    if (updates.title) updateData.title = sanitizeInput(updates.title);
    if (updates.content) updateData.content = sanitizeInput(updates.content);
    if (updates.description !== undefined) updateData.description = sanitizeInput(updates.description);
    if (updates.tags) updateData.tags = updates.tags;
    if (updates.isPublic !== undefined) updateData.isPublic = updates.isPublic;

    await updateDoc(docRef, updateData);
  } catch (error) {
    logError('updateCustomDraft', error, { draftId, userId });
    throw error;
  }
};

/**
 * Delete a custom draft
 */
export const deleteCustomDraft = async (draftId: string, userId: string): Promise<void> => {
  try {
    const docRef = doc(db, 'drafts', draftId);
    const docSnap = await getDoc(docRef);

    if (!docSnap.exists() || docSnap.data().userId !== userId) {
      throw new Error('Unauthorized or draft not found');
    }

    await deleteDoc(docRef);
  } catch (error) {
    logError('deleteCustomDraft', error, { draftId, userId });
    throw error;
  }
};

/**
 * Increment usage count for a draft
 */
export const incrementDraftUsage = async (draftId: string): Promise<void> => {
  try {
    const docRef = doc(db, 'drafts', draftId);
    await updateDoc(docRef, {
      usageCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    logError('incrementDraftUsage', error, { draftId });
    // Don't throw - usage count is not critical
  }
};
