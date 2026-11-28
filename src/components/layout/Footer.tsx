import React from 'react';
import { Link } from 'react-router-dom';
import { BrandLogo } from '../common/BrandLogo';
import { ModeBadge } from '../common/ModeBadge';

export const Footer: React.FC = () => {
  return (
    <footer className="relative border-t border-white/[0.06] bg-canvas">
      <div aria-hidden="true" className="hairline-x absolute inset-x-0 top-0 h-px" />
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="space-y-4 md:col-span-6">
            <BrandLogo />
            <p className="max-w-sm text-sm leading-relaxed text-ink-muted">
              Pay-per-question voice briefings. Solana x402 micropayments, Google Gemini answers
              and ElevenLabs voices, with no account and no subscription.
            </p>
            <ModeBadge showDetail />
          </div>

          <div className="grid grid-cols-2 gap-8 md:col-span-6 md:justify-items-end">
            <div className="space-y-3">
              <p className="text-xs font-medium text-ink-primary">Product</p>
              <div className="flex flex-col gap-2 text-sm text-ink-muted">
                <Link to="/app" className="transition-colors hover:text-ink-primary">
                  Studio
                </Link>
                <Link to="/history" className="transition-colors hover:text-ink-primary">
                  Ledger
                </Link>
                <Link to="/settings" className="transition-colors hover:text-ink-primary">
                  Settings
                </Link>
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-xs font-medium text-ink-primary">Pricing</p>
              <p className="font-mono text-sm text-ink-primary">
                0.20 <span className="text-ink-muted">USDC</span>
              </p>
              <p className="text-sm text-ink-muted">per question · Solana Devnet</p>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col justify-between gap-2 border-t border-white/[0.06] pt-6 text-xs text-ink-muted sm:flex-row">
          <span>© {new Date().getFullYear()} PayPerAsk</span>
          <span>Private keys never leave your wallet. API keys stay on the server.</span>
        </div>
      </div>
    </footer>
  );
};
