import React, { useState, useRef } from 'react';
import Avatar from './Avatar';
import { compressImage, validateImageFile, getBase64Size } from '@/lib/imageUtils';

interface PhotoUploadProps {
  currentPhotoURL?: string | null;
  displayName: string;
  onPhotoUpload: (base64: string) => Promise<void>;
  onPhotoDelete: () => Promise<void>;
  onPhotoClick?: () => void;
}

const PhotoUpload: React.FC<PhotoUploadProps> = ({
  currentPhotoURL,
  displayName,
  onPhotoUpload,
  onPhotoDelete,
  onPhotoClick,
}) => {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError('');

    // Validate file
    const validationError = validateImageFile(file);
    if (validationError) {
      setError(validationError);
      return;
    }

    try {
      setUploading(true);

      // Compress image to Base64
      const compressed = await compressImage(file, 300, 300, 0.8);
      
      // Check size after compression
      const sizeKB = getBase64Size(compressed);
      if (sizeKB > 900) {
        setError(`Image still too large after compression (${sizeKB}KB). Please use a smaller image.`);
        setUploading(false);
        return;
      }

      // Show preview
      setPreview(compressed);

      // Upload
      await onPhotoUpload(compressed);
      
      setPreview(null);
      setUploading(false);

      // Reset input
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    } catch (err: any) {
      console.error('Upload error:', err);
      setError(err.message || 'Failed to upload photo');
      setUploading(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm('Delete profile photo?')) return;

    try {
      setUploading(true);
      await onPhotoDelete();
      setPreview(null);
      setUploading(false);
    } catch (err: any) {
      setError(err.message || 'Failed to delete photo');
      setUploading(false);
    }
  };

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  return (
    <div className="flex flex-col items-center gap-4">
      {/* Avatar Display */}
      <div className="relative group">
        <div onClick={onPhotoClick} className={onPhotoClick ? 'cursor-pointer' : ''}>
          <Avatar
            photoURL={preview || currentPhotoURL}
            displayName={displayName}
            size="xl"
            showBorder={true}
          />
        </div>
        
        {/* Overlay on hover - for upload */}
        <div className="absolute inset-0 rounded-full bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3" style={{ pointerEvents: 'none' }}>
          {currentPhotoURL && onPhotoClick && (
            <div 
              className="bg-blue-600/90 hover:bg-blue-500 p-2 rounded-full cursor-pointer transition-all hover:scale-110 active:scale-95"
              onClick={(e) => {
                e.stopPropagation();
                onPhotoClick();
              }}
              style={{ pointerEvents: 'auto' }}
              title="View full photo"
            >
              <svg className="w-5 h-5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                <circle cx="12" cy="12" r="3"/>
              </svg>
            </div>
          )}
          <div 
            className="bg-yellow-600/90 hover:bg-yellow-500 p-2 rounded-full cursor-pointer transition-all hover:scale-110 active:scale-95"
            onClick={(e) => {
              e.stopPropagation();
              triggerFileInput();
            }}
            style={{ pointerEvents: 'auto' }}
            title="Upload/Change photo"
          >
            <svg className="w-5 h-5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
              <circle cx="12" cy="13" r="4"/>
            </svg>
          </div>
        </div>

        {uploading && (
          <div className="absolute inset-0 rounded-full bg-black/80 flex items-center justify-center">
            <div className="animate-spin rounded-full h-8 w-8 border-4 border-yellow-400 border-t-transparent"></div>
          </div>
        )}
      </div>

      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/jpg,image/png,image/gif,image/webp"
        onChange={handleFileSelect}
        className="hidden"
        disabled={uploading}
      />

      {/* Action Buttons */}
      <div className="flex gap-2">
        <button
          onClick={triggerFileInput}
          disabled={uploading}
          className="px-4 py-2 bg-gradient-to-r from-yellow-500 to-orange-500 hover:from-yellow-400 hover:to-orange-400 text-gray-900 font-bold rounded-lg text-xs transition-all hover:scale-105 active:scale-95 disabled:opacity-50 gaming-title"
        >
          <svg className="w-4 h-4 inline-block mr-1.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
            <circle cx="12" cy="13" r="4"/>
          </svg>
          {currentPhotoURL ? 'CHANGE' : 'UPLOAD'}
        </button>

        {currentPhotoURL && (
          <button
            onClick={handleDelete}
            disabled={uploading}
            className="px-4 py-2 bg-gray-800 hover:bg-red-600 text-red-400 hover:text-white font-bold rounded-lg text-xs transition-all hover:scale-105 active:scale-95 border-2 border-red-500/50 disabled:opacity-50 gaming-title"
          >
            <svg className="w-4 h-4 inline-block mr-1.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <polyline points="3 6 5 6 21 6"/>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
            </svg>
            DELETE
          </button>
        )}
      </div>

      {/* Info Text */}
      <p className="text-xs text-gray-500 text-center max-w-xs">
        Max 5MB. JPG, PNG, GIF, WebP. Will be compressed to 300x300px.
      </p>

      {/* Error Message */}
      {error && (
        <div className="bg-red-900/30 border border-red-500/50 text-red-300 px-3 py-2 rounded-lg text-xs max-w-xs text-center">
          {error}
        </div>
      )}
    </div>
  );
};

export default PhotoUpload;
