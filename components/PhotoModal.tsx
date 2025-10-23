import { useState, useEffect } from 'react';
import Image from 'next/image';

interface PhotoModalProps {
  isOpen: boolean;
  onClose: () => void;
  photoURL?: string;
  displayName?: string;
}

export default function PhotoModal({ isOpen, onClose, photoURL, displayName }: PhotoModalProps) {
  const [scale, setScale] = useState(1);
  const [isDragging, setIsDragging] = useState(false);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  // Reset zoom and position when modal opens/closes
  useEffect(() => {
    if (isOpen) {
      setScale(1);
      setPosition({ x: 0, y: 0 });
    }
  }, [isOpen]);

  // Close on Escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose]);

  // Prevent body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleZoomIn = () => {
    setScale(prev => Math.min(prev + 0.5, 4)); // Max 4x zoom
  };

  const handleZoomOut = () => {
    setScale(prev => Math.max(prev - 0.5, 0.5)); // Min 0.5x zoom
  };

  const handleResetZoom = () => {
    setScale(1);
    setPosition({ x: 0, y: 0 });
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.1 : 0.1;
    setScale(prev => Math.max(0.5, Math.min(4, prev + delta)));
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (scale > 1) {
      setIsDragging(true);
      setDragStart({ x: e.clientX - position.x, y: e.clientY - position.y });
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDragging && scale > 1) {
      setPosition({
        x: e.clientX - dragStart.x,
        y: e.clientY - dragStart.y
      });
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  return (
    <div 
      className="fixed inset-0 z-[9999] bg-black/95 backdrop-blur-md flex items-center justify-center animate-fadeIn"
      onClick={handleBackdropClick}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
    >
      {/* Header */}
      <div className="absolute top-0 left-0 right-0 z-10 p-6 bg-gradient-to-b from-black/80 to-transparent">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="text-white">
            <h3 className="text-2xl font-black gaming-title text-yellow-400">{displayName || 'User'}</h3>
            <p className="text-sm text-gray-400 mt-1">Profile Photo</p>
          </div>
          <button
            onClick={onClose}
            className="w-12 h-12 rounded-full bg-gray-900/80 hover:bg-red-600/80 text-white flex items-center justify-center transition-all hover:scale-110 active:scale-95 border-2 border-gray-700 hover:border-red-500"
            title="Close (Esc)"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>

      {/* Photo Container */}
      <div 
        className="relative flex items-center justify-center w-full h-full overflow-hidden"
        onWheel={handleWheel}
      >
        {photoURL ? (
          <div
            className={`relative transition-transform ${isDragging ? 'cursor-grabbing' : scale > 1 ? 'cursor-grab' : 'cursor-default'}`}
            style={{
              transform: `scale(${scale}) translate(${position.x / scale}px, ${position.y / scale}px)`,
              transformOrigin: 'center center',
              transition: isDragging ? 'none' : 'transform 0.2s ease-out'
            }}
            onMouseDown={handleMouseDown}
          >
            <img
              src={photoURL}
              alt={displayName || 'Profile Photo'}
              className="max-w-[90vw] max-h-[90vh] object-contain rounded-lg shadow-2xl select-none"
              draggable={false}
            />
          </div>
        ) : (
          <div className="w-96 h-96 rounded-full bg-gradient-to-br from-yellow-400 to-orange-500 flex items-center justify-center">
            <span className="text-white text-9xl font-black gaming-title">
              {displayName?.[0]?.toUpperCase() || '?'}
            </span>
          </div>
        )}
      </div>

      {/* Zoom Controls */}
      <div className="absolute bottom-0 left-0 right-0 z-10 p-6 bg-gradient-to-t from-black/80 to-transparent">
        <div className="max-w-7xl mx-auto flex items-center justify-center gap-4">
          {/* Zoom Out */}
          <button
            onClick={handleZoomOut}
            disabled={scale <= 0.5}
            className="w-14 h-14 rounded-full bg-gray-900/80 hover:bg-yellow-500/80 text-white flex items-center justify-center transition-all hover:scale-110 active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed border-2 border-gray-700 hover:border-yellow-500"
            title="Zoom Out"
          >
            <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM13 10H7" />
            </svg>
          </button>

          {/* Zoom Level */}
          <div className="px-8 py-3 rounded-full bg-gray-900/80 border-2 border-gray-700">
            <span className="text-yellow-400 font-black gaming-title text-xl">
              {Math.round(scale * 100)}%
            </span>
          </div>

          {/* Zoom In */}
          <button
            onClick={handleZoomIn}
            disabled={scale >= 4}
            className="w-14 h-14 rounded-full bg-gray-900/80 hover:bg-yellow-500/80 text-white flex items-center justify-center transition-all hover:scale-110 active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed border-2 border-gray-700 hover:border-yellow-500"
            title="Zoom In"
          >
            <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v6m3-3H7" />
            </svg>
          </button>

          {/* Reset */}
          <button
            onClick={handleResetZoom}
            className="w-14 h-14 rounded-full bg-gray-900/80 hover:bg-blue-500/80 text-white flex items-center justify-center transition-all hover:scale-110 active:scale-95 border-2 border-gray-700 hover:border-blue-500 ml-2"
            title="Reset Zoom"
          >
            <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </button>
        </div>

        {/* Help Text */}
        <div className="text-center mt-4 text-gray-400 text-sm">
          <span className="inline-flex items-center gap-2">
            <kbd className="px-2 py-1 bg-gray-900/80 rounded border border-gray-700 text-xs">Scroll</kbd> to zoom
            <span className="mx-2">•</span>
            <kbd className="px-2 py-1 bg-gray-900/80 rounded border border-gray-700 text-xs">Drag</kbd> to pan (when zoomed)
            <span className="mx-2">•</span>
            <kbd className="px-2 py-1 bg-gray-900/80 rounded border border-gray-700 text-xs">Esc</kbd> to close
          </span>
        </div>
      </div>

      {/* CSS for animations */}
      <style jsx>{`
        @keyframes fadeIn {
          from {
            opacity: 0;
          }
          to {
            opacity: 1;
          }
        }

        .animate-fadeIn {
          animation: fadeIn 0.2s ease-out;
        }
      `}</style>
    </div>
  );
}
