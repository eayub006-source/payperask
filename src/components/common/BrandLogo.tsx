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
      className="group inline-flex items-center gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 rounded-lg"
    >
      <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-canvas-elevated transition-colors group-hover:border-accent/50">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="text-ink-primary"
        >
          <path d="M5 14V10" stroke="#10B981" strokeWidth="2" strokeLinecap="round" />
          <path d="M9.5 17V7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M14 19V5" stroke="#10B981" strokeWidth="2" strokeLinecap="round" />
          <path d="M18.5 15V9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </span>
      {!compact && (
        <span className="flex items-center gap-2">
          <span className="text-[15px] font-semibold tracking-tight text-ink-primary">
            PayPerAsk
          </span>
        </span>
      )}
    </Link>
  );
};
