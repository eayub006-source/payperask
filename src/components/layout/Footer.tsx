import React from 'react';
import { Link } from 'react-router-dom';
import { BrandLogo } from '../common/BrandLogo';
import { ModeBadge } from '../common/ModeBadge';

export const Footer: React.FC = () => {
  return (
    <footer className="border-t border-border-subtle bg-canvas">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-8 md:grid-cols-12 md:items-start">
          <div className="space-y-3 md:col-span-6">
            <div className="flex flex-wrap items-center gap-3">
              <BrandLogo />
              <ModeBadge showDetail />
            </div>
            <p className="max-w-md text-xs leading-relaxed text-ink-muted">
              Pay-per-question voice briefings built around Solana x402 V2 micropayments, Google
              Gemini synthesis, and ElevenLabs voice generation. Currently running with local
              simulation providers—no real funds or API keys are active.
            </p>
          </div>

          <div className="flex flex-col justify-between gap-6 sm:flex-row md:col-span-6 md:justify-end md:gap-12">
            <div className="space-y-2">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                Application
              </p>
              <div className="flex flex-col gap-1.5 text-xs text-ink-secondary">
                <Link to="/app" className="transition-colors hover:text-ink-primary">
                  Audio Studio
                </Link>
                <Link to="/history" className="transition-colors hover:text-ink-primary">
                  Transaction Ledger
                </Link>
                <Link to="/settings" className="transition-colors hover:text-ink-primary">
                  System Settings
                </Link>
              </div>
            </div>

            <div className="space-y-2">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                Unit Rate
              </p>
              <p className="font-mono text-sm font-medium text-ink-primary">0.20 USDC</p>
              <p className="font-mono text-[11px] text-ink-muted">Solana Devnet · SPL</p>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
};
