import React from 'react';
import { Link } from 'react-router-dom';

interface BrandLogoProps {
  to?: string;
  compact?: boolean;
}

/** Brand mark: four voice bars inside a luminous violet tile. */
export const BrandMark: React.FC<{ className?: string }> = ({ className = 'h-8 w-8' }) => (
  <span className={`icon-tile !rounded-[10px] ${className}`}>
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5 14.5V9.5" stroke="white" strokeOpacity="0.75" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M9.67 18V6" stroke="white" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M14.33 20V4" stroke="white" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M19 15.5V8.5" stroke="white" strokeOpacity="0.75" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  </span>
);

export const BrandLogo: React.FC<BrandLogoProps> = ({ to = '/', compact = false }) => {
  return (
    <Link
      to={to}
      aria-label="PayPerAsk home"
      className="group inline-flex items-center gap-2.5 rounded-xl focus:outline-none"
    >
      <BrandMark className="h-8 w-8 transition-transform duration-300 group-hover:scale-105" />
      {!compact && (
        <span className="font-display text-[15px] font-semibold tracking-[-0.02em] text-ink-primary">
          PayPerAsk
        </span>
      )}
    </Link>
  );
};
