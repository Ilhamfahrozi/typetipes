import React from 'react';

interface AvatarProps {
  photoURL?: string | null;
  displayName?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  showBorder?: boolean;
  onClick?: () => void;
}

const Avatar: React.FC<AvatarProps> = ({
  photoURL,
  displayName = 'User',
  size = 'md',
  className = '',
  showBorder = true,
  onClick,
}) => {
  // Size classes
  const sizeClasses = {
    sm: 'w-10 h-10 text-sm',
    md: 'w-16 h-16 text-xl',
    lg: 'w-24 h-24 text-3xl',
    xl: 'w-32 h-32 text-4xl',
  };

  // Generate initials
  const getInitials = (name: string): string => {
    return name
      .split(' ')
      .map((word) => word[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  // Generate color from name
  const getColorFromName = (name: string): string => {
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    const hue = hash % 360;
    return `hsl(${hue}, 70%, 50%)`;
  };

  const baseClasses = `
    ${sizeClasses[size]}
    rounded-full
    flex
    items-center
    justify-center
    font-black
    gaming-title
    overflow-hidden
    ${showBorder ? 'ring-4 ring-yellow-500/30' : ''}
    ${onClick ? 'cursor-pointer hover:scale-110 transition-transform' : ''}
    ${className}
  `.trim().replace(/\s+/g, ' ');

  if (photoURL) {
    return (
      <div className={baseClasses} onClick={onClick}>
        <img
          src={photoURL}
          alt={displayName}
          className="w-full h-full object-cover"
          onError={(e) => {
            // Fallback to initials if image fails to load
            const target = e.target as HTMLImageElement;
            target.style.display = 'none';
          }}
        />
        {/* Fallback initials overlay (hidden unless image fails) */}
        <div
          className="absolute inset-0 flex items-center justify-center text-white"
          style={{
            background: `linear-gradient(135deg, ${getColorFromName(displayName)}, ${getColorFromName(displayName + '1')})`,
            display: photoURL ? 'none' : 'flex',
          }}
        >
          {getInitials(displayName)}
        </div>
      </div>
    );
  }

  // Default: Show initials with gradient background
  return (
    <div
      className={baseClasses}
      onClick={onClick}
      style={{
        background: `linear-gradient(135deg, ${getColorFromName(displayName)}, ${getColorFromName(displayName + '1')})`,
        color: 'white',
      }}
    >
      {getInitials(displayName)}
    </div>
  );
};

export default Avatar;
