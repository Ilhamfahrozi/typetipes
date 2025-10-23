/**
 * Image Utilities for Profile Photo
 * Compress, resize, and convert images to Base64 for Firestore storage
 */

/**
 * Compress and resize image to Base64
 * @param file - Image file from input
 * @param maxWidth - Maximum width (default: 300px)
 * @param maxHeight - Maximum height (default: 300px)
 * @param quality - JPEG quality 0-1 (default: 0.8)
 * @returns Base64 string
 */
export const compressImage = (
  file: File,
  maxWidth: number = 300,
  maxHeight: number = 300,
  quality: number = 0.8
): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    
    reader.onload = (e) => {
      const img = new Image();
      
      img.onload = () => {
        // Create canvas
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;
        
        // Calculate new dimensions (maintain aspect ratio)
        if (width > height) {
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
        } else {
          if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }
        
        canvas.width = width;
        canvas.height = height;
        
        // Draw image on canvas
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Failed to get canvas context'));
          return;
        }
        
        ctx.drawImage(img, 0, 0, width, height);
        
        // Convert to Base64
        const base64 = canvas.toDataURL('image/jpeg', quality);
        resolve(base64);
      };
      
      img.onerror = () => {
        reject(new Error('Failed to load image'));
      };
      
      img.src = e.target?.result as string;
    };
    
    reader.onerror = () => {
      reject(new Error('Failed to read file'));
    };
    
    reader.readAsDataURL(file);
  });
};

/**
 * Validate image file
 * @param file - File to validate
 * @returns Error message or null if valid
 */
export const validateImageFile = (file: File): string | null => {
  // Check file type
  const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
  if (!validTypes.includes(file.type)) {
    return 'Invalid file type. Please upload JPG, PNG, GIF, or WebP image.';
  }
  
  // Check file size (max 5MB before compression)
  const maxSize = 5 * 1024 * 1024; // 5MB
  if (file.size > maxSize) {
    return 'File too large. Maximum size is 5MB.';
  }
  
  return null;
};

/**
 * Get image dimensions
 * @param base64 - Base64 image string
 * @returns Promise with width and height
 */
export const getImageDimensions = (base64: string): Promise<{ width: number; height: number }> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    
    img.onload = () => {
      resolve({ width: img.width, height: img.height });
    };
    
    img.onerror = () => {
      reject(new Error('Failed to load image'));
    };
    
    img.src = base64;
  });
};

/**
 * Generate default avatar with initials
 * @param name - User's display name
 * @param size - Avatar size in pixels
 * @returns Base64 string of generated avatar
 */
export const generateDefaultAvatar = (name: string, size: number = 300): string => {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  
  // Generate color from name
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  
  const hue = hash % 360;
  const gradient = ctx.createLinearGradient(0, 0, size, size);
  gradient.addColorStop(0, `hsl(${hue}, 70%, 50%)`);
  gradient.addColorStop(1, `hsl(${(hue + 60) % 360}, 70%, 40%)`);
  
  // Draw background
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  
  // Draw initials
  const initials = name
    .split(' ')
    .map(word => word[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
  
  ctx.fillStyle = 'white';
  ctx.font = `bold ${size * 0.4}px 'Orbitron', sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initials, size / 2, size / 2);
  
  return canvas.toDataURL('image/png');
};

/**
 * Calculate Base64 string size in KB
 * @param base64 - Base64 string
 * @returns Size in KB
 */
export const getBase64Size = (base64: string): number => {
  const bytes = (base64.length * 3) / 4 - (base64.match(/=/g)?.length || 0);
  return Math.round(bytes / 1024);
};
