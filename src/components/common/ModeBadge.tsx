import React from 'react';
import { useApp } from '../../hooks/useAppContext';
import { RuntimeMode } from '../../types';

interface ModeBadgeProps {
  mode?: RuntimeMode;
  showDetail?: boolean;
}

export const ModeBadge: React.FC<ModeBadgeProps> = ({ mode, showDetail = false }) => {
  const { settings } = useApp();
  const effectivePaymentMode = mode ?? settings.runtimeMode;
  const aiMode = settings.aiProviderMode;

  if (effectivePaymentMode === 'LIVE') {
    return (
      <span className="inline-flex items-center gap-2 border border-accent/40 bg-accent-muted px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-accent">
        <span className="h-1.5 w-1.5 bg-accent" />
        <span>LIVE · DEVNET</span>
      </span>
    );
  }

  if (aiMode === 'LIVE') {
    return (
      <span
        title="LIVE Gemini AI + ElevenLabs Neural TTS enabled via Cloudflare Worker secrets. x402 payment remains simulated in DEMO mode (0.00 real USDC charged)."
        className="inline-flex items-center gap-2 border border-accent/50 bg-accent-muted px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-accent"
      >
        <span className="h-1.5 w-1.5 bg-accent" />
        <span>LIVE AI + TTS</span>
        <span className="text-ink-secondary">· DEMO PAY</span>
      </span>
    );
  }

  return (
    <span
      title="Simulation environment: local mock providers active. No real USDC settlement or external API calls are executed."
      className="inline-flex items-center gap-2 border border-border bg-canvas-elevated px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-ink-secondary"
    >
      <span className="h-1.5 w-1.5 bg-signal-amber animate-pulse-subtle" />
      <span className="text-ink-primary">DEMO</span>
      {showDetail && <span className="hidden sm:inline text-ink-muted">/ SIMULATED x402</span>}
    </span>
  );
};
