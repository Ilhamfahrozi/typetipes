// Application constants and configurations

/**
 * Test Mode Options
 */
export const TEST_MODES = {
  TIME: 'time',
  WORDS: 'words'
} as const;

export type TestMode = typeof TEST_MODES[keyof typeof TEST_MODES];

/**
 * Time Mode Options (in seconds)
 */
export const TIME_OPTIONS = [15, 30, 60, 120] as const;

/**
 * Words Mode Options
 */
export const WORD_OPTIONS = [10, 25, 50, 100] as const;

/**
 * Default Test Settings
 */
export const DEFAULT_SETTINGS = {
  mode: TEST_MODES.TIME,
  timeLimit: 30,
  wordCount: 25
};

/**
 * Firebase Collection Names
 */
export const COLLECTIONS = {
  USERS: 'users',
  RESULTS: 'results',
  LEADERBOARD: 'leaderboard'
} as const;

/**
 * Local Storage Keys
 */
export const STORAGE_KEYS = {
  THEME: 'typetipes_theme',
  LAST_MODE: 'typetipes_last_mode',
  LAST_TIME: 'typetipes_last_time',
  LAST_WORDS: 'typetipes_last_words',
  SOUND_ENABLED: 'typetipes_sound'
} as const;

/**
 * Validation Rules
 */
export const VALIDATION_RULES = {
  EMAIL: {
    REGEX: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    MAX_LENGTH: 100
  },
  PASSWORD: {
    MIN_LENGTH: 6,
    MAX_LENGTH: 50
  },
  USERNAME: {
    MIN_LENGTH: 3,
    MAX_LENGTH: 20,
    REGEX: /^[a-zA-Z0-9_]+$/,
    BANNED_WORDS: ['admin', 'root', 'system', 'null', 'undefined']
  }
} as const;

/**
 * Error Messages
 */
export const ERROR_MESSAGES = {
  // Authentication Errors
  'auth/email-already-in-use': 'Email sudah terdaftar! Gunakan email lain atau login.',
  'auth/invalid-email': 'Format email tidak valid!',
  'auth/weak-password': 'Password terlalu lemah! Gunakan minimal 6 karakter.',
  'auth/user-not-found': 'Akun tidak ditemukan! Periksa kembali email Anda.',
  'auth/wrong-password': 'Password salah! Coba lagi.',
  'auth/invalid-credential': 'Email atau password salah! Periksa kembali.',
  'auth/too-many-requests': 'Terlalu banyak percobaan login! Coba lagi nanti.',
  'auth/network-request-failed': 'Koneksi internet bermasalah! Periksa jaringan Anda.',
  'auth/operation-not-allowed': 'Metode login ini tidak diizinkan.',
  'auth/user-disabled': 'Akun Anda telah dinonaktifkan.',
  
  // Firestore Errors
  'permission-denied': 'Akses ditolak! Anda tidak memiliki izin.',
  'not-found': 'Data tidak ditemukan.',
  'already-exists': 'Data sudah ada.',
  'unavailable': 'Layanan tidak tersedia saat ini.',
  
  // Validation Errors
  EMPTY_EMAIL: 'Email tidak boleh kosong!',
  EMPTY_PASSWORD: 'Password tidak boleh kosong!',
  EMPTY_USERNAME: 'Username tidak boleh kosong!',
  PASSWORD_MISMATCH: 'Password dan konfirmasi password tidak cocok!',
  INVALID_EMAIL_FORMAT: 'Format email tidak valid!',
  WEAK_PASSWORD: 'Password terlalu lemah!',
  INVALID_USERNAME: 'Username tidak valid!',
  
  // Generic Errors
  UNKNOWN_ERROR: 'Terjadi kesalahan! Coba lagi.',
  NETWORK_ERROR: 'Koneksi internet bermasalah!',
  SERVER_ERROR: 'Server error! Coba lagi nanti.'
} as const;

/**
 * Success Messages
 */
export const SUCCESS_MESSAGES = {
  LOGIN: 'Login berhasil! Selamat datang kembali! 🎉',
  REGISTER: 'Registrasi berhasil! Akun Anda telah dibuat! 🎊',
  EMAIL_VERIFICATION_SENT: 'Email verifikasi telah dikirim! Periksa inbox Anda.',
  TEST_COMPLETED: 'Test selesai! Hasil Anda telah disimpan! ✅',
  PROFILE_UPDATED: 'Profil berhasil diperbarui! 👤',
  PASSWORD_RESET: 'Email reset password telah dikirim! 📧'
} as const;

/**
 * Performance Thresholds
 */
export const PERFORMANCE = {
  WPM: {
    LEGENDARY: 100,
    EXCELLENT: 80,
    GREAT: 60,
    GOOD: 40,
    AVERAGE: 20
  },
  ACCURACY: {
    PERFECT: 98,
    EXCELLENT: 95,
    GREAT: 90,
    GOOD: 85,
    FAIR: 75
  }
} as const;

/**
 * Word Lists for Typing Test
 */
export const WORD_LISTS = {
  ENGLISH_COMMON: [
    'the', 'be', 'to', 'of', 'and', 'a', 'in', 'that', 'have', 'it',
    'for', 'not', 'on', 'with', 'as', 'you', 'do', 'at', 'this', 'but',
    'his', 'by', 'from', 'they', 'we', 'say', 'her', 'she', 'or', 'an',
    'will', 'my', 'one', 'all', 'would', 'there', 'their', 'what', 'so',
    'up', 'out', 'if', 'about', 'who', 'get', 'which', 'go', 'me', 'when',
    'make', 'can', 'like', 'time', 'no', 'just', 'him', 'know', 'take',
    'people', 'into', 'year', 'your', 'good', 'some', 'could', 'them',
    'see', 'other', 'than', 'then', 'now', 'look', 'only', 'come', 'its',
    'over', 'think', 'also', 'back', 'after', 'use', 'two', 'how', 'our',
    'work', 'first', 'well', 'way', 'even', 'new', 'want', 'because',
    'any', 'these', 'give', 'day', 'most', 'us', 'is', 'was', 'are', 'been',
    'has', 'had', 'were', 'said', 'did', 'having', 'may', 'should', 'does'
  ],
  PROGRAMMING: [
    'function', 'const', 'let', 'var', 'class', 'interface', 'type', 'return',
    'import', 'export', 'default', 'async', 'await', 'promise', 'try', 'catch',
    'throw', 'error', 'console', 'log', 'debug', 'info', 'warn', 'data',
    'string', 'number', 'boolean', 'array', 'object', 'null', 'undefined',
    'true', 'false', 'if', 'else', 'switch', 'case', 'for', 'while', 'do',
    'break', 'continue', 'map', 'filter', 'reduce', 'forEach', 'push', 'pop',
    'shift', 'unshift', 'slice', 'splice', 'sort', 'reverse', 'join', 'split',
    'includes', 'indexOf', 'find', 'some', 'every', 'length', 'value', 'key',
    'props', 'state', 'component', 'render', 'update', 'mount', 'effect',
    'hook', 'context', 'provider', 'consumer', 'ref', 'memo', 'callback'
  ]
} as const;

/**
 * UI Configuration
 */
export const UI_CONFIG = {
  ANIMATIONS: {
    FADE_IN_DURATION: 300,
    SLIDE_DURATION: 400,
    BOUNCE_DURATION: 600
  },
  DEBOUNCE: {
    SEARCH: 300,
    RESIZE: 200
  },
  AUTO_REDIRECT_DELAY: 500, // ms after successful login/register
  RESULT_DISPLAY_DELAY: 1000 // ms before showing results
} as const;

/**
 * Leaderboard Configuration
 */
export const LEADERBOARD_CONFIG = {
  PAGE_SIZE: 50,
  REFRESH_INTERVAL: 30000, // 30 seconds
  TOP_RANKS_HIGHLIGHT: 3 // Highlight top 3
} as const;

/**
 * Keyboard Shortcuts
 */
export const KEYBOARD_SHORTCUTS = {
  RESTART: 'Tab',
  FOCUS_INPUT: 'Escape',
  TOGGLE_MODE: 'Ctrl+M',
  CHANGE_TIME: 'Ctrl+T',
  CHANGE_WORDS: 'Ctrl+W'
} as const;

/**
 * Feature Flags
 */
export const FEATURES = {
  EMAIL_VERIFICATION: true,
  LEADERBOARD: true,
  STATS_TRACKING: true,
  SOUND_EFFECTS: false, // Not implemented yet
  DARK_MODE_ONLY: true,
  MULTIPLAYER: false // Future feature
} as const;

/**
 * API Endpoints (if needed in future)
 */
export const API_ENDPOINTS = {
  HEALTH: '/api/health',
  STATS: '/api/stats',
  LEADERBOARD: '/api/leaderboard'
} as const;

/**
 * Social Links
 */
export const SOCIAL_LINKS = {
  GITHUB: 'https://github.com',
  TWITTER: 'https://twitter.com',
  DISCORD: 'https://discord.com'
} as const;

/**
 * App Metadata
 */
export const APP_METADATA = {
  NAME: 'TypeTipes',
  DESCRIPTION: 'A minimalistic typing speed test inspired by MonkeyType',
  VERSION: '1.0.0',
  AUTHOR: 'TypeTipes Team',
  KEYWORDS: ['typing', 'speed test', 'WPM', 'accuracy', 'practice']
} as const;
