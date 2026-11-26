import React from 'react';
import { Link } from 'react-router-dom';

interface BrandLogoProps {
  to?: string;
  compact?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ to = '/', compact = false }) => {
  return (
    <Link
      to={to}
      className="group inline-flex items-center gap-2.5 focus:outline-none focus-visible:ring-1 focus-visible:ring-accent"
    >
      <span className="flex h-8 w-8 items-center justify-center rounded-[4px] border border-border bg-canvas-elevated transition-colors duration-200 group-hover:border-accent">
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="text-ink-primary"
        >
          <path d="M5 15V9" stroke="#D4FF33" strokeWidth="2.2" strokeLinecap="square" />
          <path d="M9.6 18V6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" />
          <path d="M14.3 20V4" stroke="#D4FF33" strokeWidth="2.2" strokeLinecap="square" />
          <path d="M19 15.5V8.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" />
        </svg>
      </span>
      {!compact && (
        <span className="font-display text-[15px] font-semibold tracking-[-0.02em] text-ink-primary">
          PayPerAsk
        </span>
      )}
    </Link>
  );
};
