// Error handling utilities for TypeTipes app

/**
 * Firebase Auth error handler
 */
export const handleFirebaseAuthError = (errorCode: string): string => {
  const errorMessages: Record<string, string> = {
    // Authentication errors
    'auth/email-already-in-use': 'Email sudah terdaftar, gunakan email lain',
    'auth/invalid-email': 'Format email tidak valid',
    'auth/operation-not-allowed': 'Operasi tidak diizinkan',
    'auth/weak-password': 'Password terlalu lemah, minimal 6 karakter',
    'auth/user-disabled': 'Akun ini telah dinonaktifkan',
    'auth/user-not-found': 'Email tidak terdaftar',
    'auth/wrong-password': 'Password salah',
    'auth/invalid-credential': 'Email atau password salah',
    'auth/too-many-requests': 'Terlalu banyak percobaan login, coba lagi nanti',
    'auth/network-request-failed': 'Koneksi internet bermasalah',
    'auth/requires-recent-login': 'Silakan login ulang untuk melanjutkan',
    'auth/popup-closed-by-user': 'Login dibatalkan',
    'auth/cancelled-popup-request': 'Login dibatalkan',
    'auth/account-exists-with-different-credential': 'Akun sudah terdaftar dengan metode login lain',
    
    // Firestore errors
    'permission-denied': 'Akses ditolak, periksa izin akun Anda',
    'unavailable': 'Layanan tidak tersedia, coba lagi nanti',
    'unauthenticated': 'Silakan login terlebih dahulu',
    'not-found': 'Data tidak ditemukan',
    'already-exists': 'Data sudah ada',
    'resource-exhausted': 'Kuota terlampaui, coba lagi nanti',
    'failed-precondition': 'Operasi gagal, kondisi tidak terpenuhi',
    'aborted': 'Operasi dibatalkan',
    'out-of-range': 'Nilai di luar jangkauan yang valid',
    'data-loss': 'Kehilangan data tidak dapat dipulihkan',
    
    // Network errors
    'network-error': 'Koneksi internet bermasalah',
    'timeout': 'Koneksi timeout, coba lagi',
  };

  return errorMessages[errorCode] || 'Terjadi kesalahan, silakan coba lagi';
};

/**
 * Retry operation with exponential backoff
 */
export const retryOperation = async <T>(
  operation: () => Promise<T>,
  maxRetries: number = 3,
  initialDelay: number = 1000
): Promise<T> => {
  let lastError: Error | null = null;
  
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await operation();
    } catch (error: any) {
      lastError = error;
      
      // Don't retry on certain errors
      const nonRetryableErrors = [
        'auth/email-already-in-use',
        'auth/invalid-email',
        'auth/user-not-found',
        'auth/wrong-password',
        'permission-denied',
        'unauthenticated',
        'invalid-argument',
      ];
      
      if (nonRetryableErrors.includes(error.code)) {
        throw error;
      }
      
      // Wait before retrying (exponential backoff)
      if (i < maxRetries - 1) {
        const delay = initialDelay * Math.pow(2, i);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }
  
  throw lastError;
};

/**
 * Check if error is network-related
 */
export const isNetworkError = (error: any): boolean => {
  const networkErrorCodes = [
    'auth/network-request-failed',
    'unavailable',
    'network-error',
    'timeout',
  ];
  
  return networkErrorCodes.includes(error?.code) || 
         error?.message?.toLowerCase().includes('network') ||
         error?.message?.toLowerCase().includes('connection');
};

/**
 * Log error with context
 */
export const logError = (
  context: string,
  error: any,
  additionalData?: Record<string, any>
): void => {
  const errorInfo = {
    context,
    timestamp: new Date().toISOString(),
    errorCode: error?.code || 'unknown',
    errorMessage: error?.message || 'No error message',
    ...additionalData,
  };
  
  console.error('Error Log:', errorInfo);
  
  // In production, you could send this to an error tracking service
  // e.g., Sentry, LogRocket, etc.
};

/**
 * Safe async operation wrapper
 */
export const safeAsync = async <T>(
  operation: () => Promise<T>,
  fallbackValue: T,
  errorContext: string = 'Unknown operation'
): Promise<T> => {
  try {
    return await operation();
  } catch (error) {
    logError(errorContext, error);
    return fallbackValue;
  }
};

/**
 * Validate network connectivity
 */
export const checkNetworkConnectivity = (): boolean => {
  if (typeof window === 'undefined') return true;
  return window.navigator.onLine;
};

/**
 * Wait for network connection
 */
export const waitForNetwork = (timeout: number = 10000): Promise<boolean> => {
  return new Promise((resolve) => {
    if (checkNetworkConnectivity()) {
      resolve(true);
      return;
    }
    
    const timeoutId = setTimeout(() => {
      window.removeEventListener('online', onlineHandler);
      resolve(false);
    }, timeout);
    
    const onlineHandler = () => {
      clearTimeout(timeoutId);
      window.removeEventListener('online', onlineHandler);
      resolve(true);
    };
    
    window.addEventListener('online', onlineHandler);
  });
};
