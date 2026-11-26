import React from 'react';
import { Link } from 'react-router-dom';
import { BrandLogo } from '../common/BrandLogo';
import { ModeBadge } from '../common/ModeBadge';

export const Footer: React.FC = () => {
  return (
    <footer className="border-t border-border-subtle bg-canvas">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="flex flex-col justify-between gap-8 md:flex-row md:items-center">
          <div className="space-y-2.5">
            <div className="flex items-center gap-3">
              <BrandLogo />
              <ModeBadge />
            </div>
            <p className="max-w-md text-xs leading-relaxed text-ink-muted">
              Frontend foundation for metered AI voice intelligence using Google Gemini, ElevenLabs
              Text-to-Speech, and Solana x402 micropayments. Currently operating with simulated
              providers—no real funds or external API keys are active.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs text-ink-secondary">
            <Link to="/app" className="transition-colors hover:text-ink-primary">
              Workspace
            </Link>
            <Link to="/history" className="transition-colors hover:text-ink-primary">
              Demo Ledger
            </Link>
            <Link to="/settings" className="transition-colors hover:text-ink-primary">
              Settings
            </Link>
            <span className="font-mono text-[11px] text-ink-muted">0.20 USDC / query</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
