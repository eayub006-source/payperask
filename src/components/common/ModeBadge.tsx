import React from 'react';
import { useApp } from '../../hooks/useAppContext';
import { RuntimeMode } from '../../types';

interface ModeBadgeProps {
  mode?: RuntimeMode;
  showDetail?: boolean;
}

export const ModeBadge: React.FC<ModeBadgeProps> = ({ mode, showDetail = false }) => {
  const { settings } = useApp();
  const effectivePaymentMode = mode ?? settings.paymentRailMode ?? settings.runtimeMode;
  const aiMode = settings.aiProviderMode;

  if (effectivePaymentMode === 'LIVE') {
    return (
      <span
        title="Solana Devnet x402 V2 LIVE payment rail active. AI & Voice run via Google Gemini + ElevenLabs on Cloudflare Workers."
        className="inline-flex items-center gap-2 border border-accent/50 bg-accent-muted px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.11em] text-accent"
      >
        <span className="h-1.5 w-1.5 bg-accent" />
        <span>AI: LIVE</span>
        <span className="text-ink-muted">·</span>
        <span>PAY: LIVE</span>
        <span className="hidden lg:inline text-ink-secondary">· SOLANA DEVNET</span>
      </span>
    );
  }

  if (aiMode === 'LIVE') {
    return (
      <span
        title="LIVE Gemini AI + ElevenLabs Neural TTS enabled via Cloudflare Worker secrets. Payment rail is set to DEMO (0.00 real USDC charged)."
        className="inline-flex items-center gap-2 border border-accent/50 bg-accent-muted px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.11em] text-accent"
      >
        <span className="h-1.5 w-1.5 bg-accent" />
        <span>AI: LIVE</span>
        <span className="text-ink-muted">·</span>
        <span className="text-signal-amber">PAY: DEMO</span>
        <span className="hidden lg:inline text-ink-secondary">· SOLANA DEVNET</span>
      </span>
    );
  }

  return (
    <span
      title="Simulation environment: local mock providers active on Solana Devnet. No real USDC settlement or external API calls are executed."
      className="inline-flex items-center gap-2 border border-border bg-canvas-elevated px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.11em] text-ink-secondary"
    >
      <span className="h-1.5 w-1.5 bg-signal-amber animate-pulse-subtle" />
      <span className="text-ink-primary">AI: DEMO</span>
      <span className="text-ink-muted">·</span>
      <span className="text-signal-amber">PAY: DEMO</span>
      {showDetail && <span className="hidden sm:inline text-ink-muted">· SOLANA DEVNET</span>}
    </span>
  );
};
