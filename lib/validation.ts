// Validation utilities for TypeTipes app

/**
 * Validate email format
 */
export const validateEmail = (email: string): boolean => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

/**
 * Validate password strength
 */
export const validatePassword = (password: string): { valid: boolean; message: string } => {
  if (!password) {
    return { valid: false, message: 'Password tidak boleh kosong' };
  }
  
  if (password.length < 6) {
    return { valid: false, message: 'Password minimal 6 karakter' };
  }
  
  if (password.length > 50) {
    return { valid: false, message: 'Password maksimal 50 karakter' };
  }
  
  // Check for common weak passwords
  const weakPasswords = ['123456', 'password', 'qwerty', '111111', 'abc123'];
  if (weakPasswords.includes(password.toLowerCase())) {
    return { valid: false, message: 'Password terlalu lemah, gunakan kombinasi yang lebih kuat' };
  }
  
  // Optional: Add more complexity requirements
  // Uncomment to require uppercase letters
  // if (!/[A-Z]/.test(password)) {
  //   return { valid: false, message: 'Password harus mengandung minimal 1 huruf besar' };
  // }
  
  // Uncomment to require numbers
  // if (!/[0-9]/.test(password)) {
  //   return { valid: false, message: 'Password harus mengandung minimal 1 angka' };
  // }
  
  // Uncomment to require special characters
  // if (!/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
  //   return { valid: false, message: 'Password harus mengandung minimal 1 karakter spesial' };
  // }
  
  return { valid: true, message: '' };
};

/**
 * Validate username
 */
export const validateUsername = (username: string): { valid: boolean; message: string } => {
  if (!username) {
    return { valid: false, message: 'Username tidak boleh kosong' };
  }
  
  if (username.length < 3) {
    return { valid: false, message: 'Username minimal 3 karakter' };
  }
  
  if (username.length > 20) {
    return { valid: false, message: 'Username maksimal 20 karakter' };
  }
  
  // Only allow alphanumeric and underscore
  if (!/^[a-zA-Z0-9_]+$/.test(username)) {
    return { valid: false, message: 'Username hanya boleh mengandung huruf, angka, dan underscore' };
  }
  
  // Check if username starts with a number
  if (/^[0-9]/.test(username)) {
    return { valid: false, message: 'Username tidak boleh diawali dengan angka' };
  }
  
  // Check for inappropriate words (optional)
  const bannedWords = ['admin', 'root', 'system', 'null', 'undefined'];
  if (bannedWords.some(word => username.toLowerCase().includes(word))) {
    return { valid: false, message: 'Username tidak valid' };
  }
  
  return { valid: true, message: '' };
};

/**
 * Sanitize text input
 */
export const sanitizeInput = (input: string): string => {
  return input.trim().replace(/[<>]/g, '');
};

/**
 * Calculate WPM (Words Per Minute)
 */
export const calculateWPM = (correctChars: number, timeInSeconds: number): number => {
  if (timeInSeconds <= 0) return 0;
  const minutes = timeInSeconds / 60;
  const words = correctChars / 5; // Standard: 5 characters = 1 word
  return Math.round(words / minutes);
};

/**
 * Calculate Accuracy
 */
export const calculateAccuracy = (correctChars: number, totalChars: number): number => {
  if (totalChars <= 0) return 100;
  return Math.round((correctChars / totalChars) * 100);
};

/**
 * Format timestamp to readable date
 */
export const formatDate = (timestamp: any): string => {
  if (!timestamp) {
    return 'N/A';
  }

  let date: Date;

  // Handle Firestore Timestamp object
  if (timestamp?.toDate && typeof timestamp.toDate === 'function') {
    date = timestamp.toDate();
  } 
  // Handle Date object
  else if (timestamp instanceof Date) {
    date = timestamp;
  } 
  // Handle string timestamp
  else if (typeof timestamp === 'string') {
    date = new Date(timestamp);
  }
  // Handle Firestore Timestamp with seconds and nanoseconds
  else if (timestamp?.seconds) {
    date = new Date(timestamp.seconds * 1000);
  }
  // Handle milliseconds
  else if (typeof timestamp === 'number') {
    date = new Date(timestamp);
  }
  else {
    console.error('Unknown timestamp format:', timestamp);
    return 'Invalid Date';
  }

  // Check if date is valid
  if (isNaN(date.getTime())) {
    console.error('Invalid date from timestamp:', timestamp);
    return 'Invalid Date';
  }
  
  const now = new Date();
  const diffInMs = now.getTime() - date.getTime();
  const diffInHours = diffInMs / (1000 * 60 * 60);
  const diffInDays = diffInMs / (1000 * 60 * 60 * 24);
  
  // Less than 1 hour ago
  if (diffInHours < 1 && diffInHours >= 0) {
    const minutes = Math.floor(diffInMs / (1000 * 60));
    return `${minutes} menit yang lalu`;
  }
  
  // Less than 24 hours ago
  if (diffInHours < 24 && diffInHours >= 0) {
    const hours = Math.floor(diffInHours);
    return `${hours} jam yang lalu`;
  }
  
  // Less than 7 days ago
  if (diffInDays < 7 && diffInDays >= 0) {
    const days = Math.floor(diffInDays);
    return `${days} hari yang lalu`;
  }
  
  // Otherwise, show full date
  return date.toLocaleDateString('id-ID', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
};

/**
 * Get performance rating based on WPM
 */
export const getPerformanceRating = (wpm: number): {
  rating: string;
  emoji: string;
  color: string;
  message: string;
} => {
  if (wpm >= 100) {
    return {
      rating: 'LEGENDARY',
      emoji: '🏆',
      color: 'text-yellow-400',
      message: 'AMAZING! You type like a pro!'
    };
  } else if (wpm >= 80) {
    return {
      rating: 'EXCELLENT',
      emoji: '🔥',
      color: 'text-orange-400',
      message: 'EXCELLENT! Outstanding performance!'
    };
  } else if (wpm >= 60) {
    return {
      rating: 'GREAT',
      emoji: '⚡',
      color: 'text-green-400',
      message: 'GREAT! You\'re doing awesome!'
    };
  } else if (wpm >= 40) {
    return {
      rating: 'GOOD',
      emoji: '👍',
      color: 'text-blue-400',
      message: 'GOOD! Keep up the practice!'
    };
  } else if (wpm >= 20) {
    return {
      rating: 'AVERAGE',
      emoji: '📈',
      color: 'text-gray-400',
      message: 'AVERAGE. You can improve!'
    };
  } else {
    return {
      rating: 'BEGINNER',
      emoji: '💪',
      color: 'text-gray-500',
      message: 'BEGINNER. Practice more!'
    };
  }
};

/**
 * Get accuracy rating
 */
export const getAccuracyRating = (accuracy: number): {
  rating: string;
  emoji: string;
  color: string;
} => {
  if (accuracy >= 98) {
    return { rating: 'PERFECT', emoji: '✨', color: 'text-yellow-400' };
  } else if (accuracy >= 95) {
    return { rating: 'EXCELLENT', emoji: '🎯', color: 'text-green-400' };
  } else if (accuracy >= 90) {
    return { rating: 'GREAT', emoji: '👌', color: 'text-blue-400' };
  } else if (accuracy >= 85) {
    return { rating: 'GOOD', emoji: '👍', color: 'text-gray-400' };
  } else if (accuracy >= 75) {
    return { rating: 'FAIR', emoji: '📊', color: 'text-gray-500' };
  } else {
    return { rating: 'NEEDS WORK', emoji: '📈', color: 'text-gray-600' };
  }
};

/**
 * Check if user has improved
 */
export const checkImprovement = (currentScore: number, previousBest: number | null): {
  isImprovement: boolean;
  isNewBest: boolean;
  difference: number;
} => {
  if (previousBest === null) {
    return {
      isImprovement: true,
      isNewBest: true,
      difference: currentScore
    };
  }
  
  const difference = currentScore - previousBest;
  
  return {
    isImprovement: difference > 0,
    isNewBest: currentScore > previousBest,
    difference: Math.abs(difference)
  };
};
