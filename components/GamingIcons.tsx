// Gaming Icons Component - Icons8 Dusk Style
// Icons inspired by gaming and typing themes

interface IconProps {
  className?: string;
  size?: number;
}

export const KeyboardIcon = ({ className = '', size = 64 }: IconProps) => (
  <svg 
    className={className} 
    width={size} 
    height={size} 
    viewBox="0 0 64 64" 
    fill="none" 
    xmlns="http://www.w3.org/2000/svg"
  >
    <rect x="8" y="20" width="48" height="28" rx="4" stroke="currentColor" strokeWidth="3" fill="none"/>
    <rect x="12" y="26" width="6" height="6" rx="1" fill="currentColor"/>
    <rect x="21" y="26" width="6" height="6" rx="1" fill="currentColor"/>
    <rect x="30" y="26" width="6" height="6" rx="1" fill="currentColor"/>
    <rect x="39" y="26" width="6" height="6" rx="1" fill="currentColor"/>
    <rect x="48" y="26" width="6" height="6" rx="1" fill="currentColor"/>
    <rect x="12" y="36" width="6" height="6" rx="1" fill="currentColor"/>
    <rect x="21" y="36" width="22" height="6" rx="1" fill="currentColor"/>
    <rect x="48" y="36" width="6" height="6" rx="1" fill="currentColor"/>
  </svg>
);

export const TrophyIcon = ({ className = '', size = 64 }: IconProps) => (
  <svg 
    className={className} 
    width={size} 
    height={size} 
    viewBox="0 0 64 64" 
    fill="none" 
    xmlns="http://www.w3.org/2000/svg"
  >
    <path d="M20 12h24v12c0 6.627-5.373 12-12 12s-12-5.373-12-12V12z" stroke="currentColor" strokeWidth="3" fill="none"/>
    <path d="M32 36v8" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/>
    <path d="M24 44h16v4H24z" fill="currentColor"/>
    <path d="M20 12h-4c-2.21 0-4 1.79-4 4v4c0 3.314 2.686 6 6 6h2" stroke="currentColor" strokeWidth="3" fill="none"/>
    <path d="M44 12h4c2.21 0 4 1.79 4 4v4c0 3.314-2.686 6-6 6h-2" stroke="currentColor" strokeWidth="3" fill="none"/>
  </svg>
);

export const FireIcon = ({ className = '', size = 64 }: IconProps) => (
  <svg 
    className={className} 
    width={size} 
    height={size} 
    viewBox="0 0 64 64" 
    fill="none" 
    xmlns="http://www.w3.org/2000/svg"
  >
    <path d="M32 8c-4 8-8 12-8 20 0 4.418 3.582 8 8 8s8-3.582 8-8c0-8-4-12-8-20z" fill="currentColor" opacity="0.8"/>
    <path d="M32 16c-2 6-6 10-6 16 0 3.314 2.686 6 6 6s6-2.686 6-6c0-6-4-10-6-16z" fill="currentColor" opacity="0.9"/>
    <path d="M32 24c-1 4-3 6-3 10 0 1.657 1.343 3 3 3s3-1.343 3-3c0-4-2-6-3-10z" fill="currentColor"/>
  </svg>
);

export const TimerIcon = ({ className = '', size = 64 }: IconProps) => (
  <svg 
    className={className} 
    width={size} 
    height={size} 
    viewBox="0 0 64 64" 
    fill="none" 
    xmlns="http://www.w3.org/2000/svg"
  >
    <circle cx="32" cy="34" r="18" stroke="currentColor" strokeWidth="3" fill="none"/>
    <path d="M32 34V22" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/>
    <path d="M32 34l10 6" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/>
    <path d="M26 12h12" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/>
    <path d="M32 12v4" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/>
  </svg>
);

export const TargetIcon = ({ className = '', size = 64 }: IconProps) => (
  <svg 
    className={className} 
    width={size} 
    height={size} 
    viewBox="0 0 64 64" 
    fill="none" 
    xmlns="http://www.w3.org/2000/svg"
  >
    <circle cx="32" cy="32" r="24" stroke="currentColor" strokeWidth="2" fill="none"/>
    <circle cx="32" cy="32" r="18" stroke="currentColor" strokeWidth="2" fill="none"/>
    <circle cx="32" cy="32" r="12" stroke="currentColor" strokeWidth="2" fill="none"/>
    <circle cx="32" cy="32" r="6" fill="currentColor"/>
  </svg>
);

export const BoltIcon = ({ className = '', size = 64 }: IconProps) => (
  <svg 
    className={className} 
    width={size} 
    height={size} 
    viewBox="0 0 64 64" 
    fill="none" 
    xmlns="http://www.w3.org/2000/svg"
  >
    <path d="M36 8L20 32h12l-8 24 24-28H36l8-20z" fill="currentColor"/>
  </svg>
);

export const ChartIcon = ({ className = '', size = 64 }: IconProps) => (
  <svg 
    className={className} 
    width={size} 
    height={size} 
    viewBox="0 0 64 64" 
    fill="none" 
    xmlns="http://www.w3.org/2000/svg"
  >
    <rect x="12" y="36" width="8" height="16" rx="2" fill="currentColor"/>
    <rect x="24" y="28" width="8" height="24" rx="2" fill="currentColor"/>
    <rect x="36" y="20" width="8" height="32" rx="2" fill="currentColor"/>
    <rect x="48" y="12" width="8" height="40" rx="2" fill="currentColor"/>
  </svg>
);

export const StarIcon = ({ className = '', size = 64 }: IconProps) => (
  <svg 
    className={className} 
    width={size} 
    height={size} 
    viewBox="0 0 64 64" 
    fill="none" 
    xmlns="http://www.w3.org/2000/svg"
  >
    <path d="M32 8l6.18 12.54L52 22.36l-10 9.76L44.36 56 32 49.27 19.64 56 22 32.12l-10-9.76 13.82-1.82L32 8z" 
          fill="currentColor"/>
  </svg>
);

export const CrownIcon = ({ className = '', size = 64 }: IconProps) => (
  <svg 
    className={className} 
    width={size} 
    height={size} 
    viewBox="0 0 64 64" 
    fill="none" 
    xmlns="http://www.w3.org/2000/svg"
  >
    <path d="M12 24l8 8 12-12 12 12 8-8v20H12V24z" fill="currentColor"/>
    <circle cx="12" cy="24" r="3" fill="currentColor"/>
    <circle cx="32" cy="12" r="3" fill="currentColor"/>
    <circle cx="52" cy="24" r="3" fill="currentColor"/>
    <rect x="12" y="44" width="40" height="4" fill="currentColor"/>
  </svg>
);

export const RocketIcon = ({ className = '', size = 64 }: IconProps) => (
  <svg 
    className={className} 
    width={size} 
    height={size} 
    viewBox="0 0 64 64" 
    fill="none" 
    xmlns="http://www.w3.org/2000/svg"
  >
    <path d="M32 8c8 0 16 8 16 20v8L40 48l-8 8-8-8-8-12v-8c0-12 8-20 16-20z" fill="currentColor" opacity="0.9"/>
    <circle cx="32" cy="20" r="4" fill="currentColor" opacity="0.5"/>
    <path d="M24 36l-8 4v8l8-4z" fill="currentColor" opacity="0.7"/>
    <path d="M40 36l8 4v8l-8-4z" fill="currentColor" opacity="0.7"/>
  </svg>
);

export const GamepadIcon = ({ className = '', size = 64 }: IconProps) => (
  <svg 
    className={className} 
    width={size} 
    height={size} 
    viewBox="0 0 64 64" 
    fill="none" 
    xmlns="http://www.w3.org/2000/svg"
  >
    <rect x="8" y="24" width="48" height="20" rx="10" stroke="currentColor" strokeWidth="3" fill="none"/>
    <path d="M20 32h-4m2-2v4" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
    <circle cx="44" cy="30" r="2" fill="currentColor"/>
    <circle cx="48" cy="34" r="2" fill="currentColor"/>
  </svg>
);
