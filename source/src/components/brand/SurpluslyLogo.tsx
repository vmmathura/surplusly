import type { ImgHTMLAttributes } from 'react';

interface LogoProps {
  className?: string;
  showSubtext?: boolean;
  showTagline?: boolean;
  size?: 'sm' | 'md' | 'lg';
  inverted?: boolean;
}

const sizeClasses: Record<NonNullable<LogoProps['size']>, string> = {
  sm: 'h-10 sm:h-11 w-auto rounded-xl',
  md: 'h-14 sm:h-16 w-auto rounded-2xl',
  lg: 'h-36 sm:h-44 w-auto rounded-2xl',
};

/**
 * Exact original uploaded Surplusly logo artwork (/surplusly-logo.jpg).
 * Resized strictly proportionally (`w-auto object-contain`) with zero redrawing,
 * stretching, or cropping.
 */
export function SurpluslyMark({
  size = 42,
  className = '',
  alt = 'Surplusly — Peer-to-Peer Exchange',
  ...props
}: Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> & { size?: number }) {
  return (
    <img
      src="/surplusly-logo.jpg"
      alt={alt}
      style={{ height: size, width: 'auto' }}
      className={`inline-block shrink-0 select-none rounded-xl object-contain ${className}`}
      {...props}
    />
  );
}

export function SurpluslyLogo({
  className = '',
  size = 'md',
}: LogoProps) {
  return (
    <div className={`inline-flex items-center select-none ${className}`}>
      <img
        src="/surplusly-logo.jpg"
        alt="Surplusly — Peer-to-Peer Exchange"
        className={`block shrink-0 bg-[#F2F7FA] object-contain ${sizeClasses[size]}`}
      />
    </div>
  );
}
