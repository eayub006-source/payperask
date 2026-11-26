import React from 'react';
import { FlaskConical, Radio } from 'lucide-react';
import { RuntimeMode } from '../../types';

interface ModeBadgeProps {
  mode?: RuntimeMode;
  showDetail?: boolean;
}

export const ModeBadge: React.FC<ModeBadgeProps> = ({ mode = 'DEMO', showDetail = false }) => {
  if (mode === 'LIVE') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent-muted px-2.5 py-0.5 text-[11px] font-medium tracking-wide text-accent">
        <Radio className="h-3 w-3" />
        LIVE
      </span>
    );
  }

  return (
    <span
      title="Simulated frontend mode: no real USDC transfers, AI API calls, or ElevenLabs voice credits are consumed."
      className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium tracking-wide text-amber-300"
    >
      <FlaskConical className="h-3 w-3" />
      <span>DEMO MODE</span>
      {showDetail && <span className="hidden sm:inline text-amber-300/75">· Simulated x402 & TTS</span>}
    </span>
  );
};
