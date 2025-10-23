import { getPerformanceRating, getAccuracyRating, checkImprovement } from '@/lib/validation';

interface ResultModalProps {
  isOpen: boolean;
  onClose: () => void;
  result: {
    wpm: number;
    accuracy: number;
    correctChars: number;
    totalChars: number;
    time: number;
  };
  previousBestWPM: number | null;
  previousBestAccuracy: number | null;
  onRestart: () => void;
}

export default function ResultModal({
  isOpen,
  onClose,
  result,
  previousBestWPM,
  previousBestAccuracy,
  onRestart
}: ResultModalProps) {
  if (!isOpen) return null;

  const performanceRating = getPerformanceRating(result.wpm);
  const accuracyRating = getAccuracyRating(result.accuracy);
  const wpmImprovement = checkImprovement(result.wpm, previousBestWPM);
  const accuracyImprovement = checkImprovement(result.accuracy, previousBestAccuracy);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
      <div className="relative neon-card rounded-3xl shadow-2xl p-8 w-full max-w-2xl bounce-in">
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-gray-400 hover:text-yellow-400 transition-colors text-2xl"
        >
          ✕
        </button>

        {/* Title */}
        <div className="text-center mb-6">
          <div className="text-6xl mb-4 pulse-glow">{performanceRating.emoji}</div>
          <h2 className={`text-4xl font-black gaming-title mb-2 ${performanceRating.color}`}>
            {performanceRating.rating}
          </h2>
          <p className="text-gray-300 text-lg">{performanceRating.message}</p>
        </div>

        {/* Main Stats Grid */}
        <div className="grid grid-cols-2 gap-4 mb-6">
          {/* WPM */}
          <div className="stat-card p-6 rounded-2xl relative overflow-hidden">
            <div className="absolute top-0 right-0 text-6xl opacity-10">⚡</div>
            <div className="relative z-10">
              <div className="text-sm font-bold text-yellow-400 gaming-title mb-2">SPEED</div>
              <div className="text-5xl font-black text-white gaming-title mb-2">
                {result.wpm}
              </div>
              <div className="text-xs text-gray-400 uppercase tracking-wide">Words per Minute</div>
              
              {wpmImprovement.isNewBest && previousBestWPM !== null && (
                <div className="mt-3 bg-green-900/50 border border-green-500 rounded-lg px-3 py-2 text-xs font-bold text-green-200 flex items-center">
                  <span className="text-lg mr-2">🎯</span>
                  NEW PERSONAL BEST! +{wpmImprovement.difference} WPM
                </div>
              )}
            </div>
          </div>

          {/* Accuracy */}
          <div className="stat-card p-6 rounded-2xl relative overflow-hidden">
            <div className="absolute top-0 right-0 text-6xl opacity-10">{accuracyRating.emoji}</div>
            <div className="relative z-10">
              <div className="text-sm font-bold text-yellow-400 gaming-title mb-2">ACCURACY</div>
              <div className="text-5xl font-black text-white gaming-title mb-2">
                {result.accuracy}%
              </div>
              <div className="text-xs text-gray-400 uppercase tracking-wide">{accuracyRating.rating}</div>
              
              {accuracyImprovement.isNewBest && previousBestAccuracy !== null && (
                <div className="mt-3 bg-green-900/50 border border-green-500 rounded-lg px-3 py-2 text-xs font-bold text-green-200 flex items-center">
                  <span className="text-lg mr-2">✨</span>
                  BEST ACCURACY! +{accuracyImprovement.difference}%
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Detailed Stats */}
        <div className="grid grid-cols-3 gap-3 mb-6">
          <div className="bg-gray-900/60 border border-gray-700 rounded-xl p-4 text-center">
            <div className="text-2xl font-black text-yellow-400 gaming-title mb-1">
              {result.correctChars}
            </div>
            <div className="text-xs text-gray-400 uppercase">Correct Chars</div>
          </div>
          
          <div className="bg-gray-900/60 border border-gray-700 rounded-xl p-4 text-center">
            <div className="text-2xl font-black text-yellow-400 gaming-title mb-1">
              {result.totalChars}
            </div>
            <div className="text-xs text-gray-400 uppercase">Total Chars</div>
          </div>
          
          <div className="bg-gray-900/60 border border-gray-700 rounded-xl p-4 text-center">
            <div className="text-2xl font-black text-yellow-400 gaming-title mb-1">
              {result.time}s
            </div>
            <div className="text-xs text-gray-400 uppercase">Time Taken</div>
          </div>
        </div>

        {/* Performance Insights */}
        <div className="bg-gradient-to-r from-yellow-900/20 to-orange-900/20 border border-yellow-500/30 rounded-xl p-4 mb-6">
          <div className="flex items-start">
            <span className="text-2xl mr-3">💡</span>
            <div>
              <h3 className="text-sm font-bold text-yellow-400 gaming-title mb-1">PERFORMANCE INSIGHTS</h3>
              <p className="text-xs text-gray-300">
                {result.wpm < 40 && "Keep practicing! Consistency is key to improving your typing speed."}
                {result.wpm >= 40 && result.wpm < 60 && "Good progress! Try to maintain your accuracy while increasing speed."}
                {result.wpm >= 60 && result.wpm < 80 && "Great job! You're typing faster than average. Focus on maintaining this pace."}
                {result.wpm >= 80 && result.wpm < 100 && "Excellent! You're among the top typists. Keep pushing your limits!"}
                {result.wpm >= 100 && "Outstanding! You're a typing champion! Challenge yourself with harder texts."}
              </p>
              {result.accuracy < 95 && (
                <p className="text-xs text-orange-300 mt-2">
                  💭 Tip: Focus on accuracy over speed. Slow down slightly to improve precision.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-4">
          <button
            onClick={onRestart}
            className="bg-gradient-to-r from-yellow-500 to-orange-500 hover:from-yellow-400 hover:to-orange-400 text-gray-900 font-black py-4 px-6 rounded-xl transition-all hover:shadow-xl hover:shadow-yellow-500/50 hover:scale-[1.02] active:scale-[0.98] gaming-btn gaming-title"
          >
            🔄 TRY AGAIN
          </button>
          
          <button
            onClick={onClose}
            className="bg-gray-700 hover:bg-gray-600 text-white font-black py-4 px-6 rounded-xl transition-all hover:shadow-xl hover:scale-[1.02] active:scale-[0.98] gaming-title"
          >
            📊 VIEW STATS
          </button>
        </div>

        {/* Keyboard Shortcut Hint */}
        <p className="text-center text-xs text-gray-500 mt-4">
          Press <kbd className="px-2 py-1 bg-gray-800 rounded border border-gray-600">Tab</kbd> to restart quickly
        </p>
      </div>
    </div>
  );
}
