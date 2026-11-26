import React from 'react';
import { RuntimeMode } from '../../types';

interface ModeBadgeProps {
  mode?: RuntimeMode;
  showDetail?: boolean;
}

export const ModeBadge: React.FC<ModeBadgeProps> = ({ mode = 'DEMO', showDetail = false }) => {
  if (mode === 'LIVE') {
    return (
      <span className="inline-flex items-center gap-2 border border-accent/40 bg-accent-muted px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-accent">
        <span className="h-1.5 w-1.5 bg-accent" />
        <span>LIVE · DEVNET</span>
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
