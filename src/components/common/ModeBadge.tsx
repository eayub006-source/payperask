import React from 'react';
import { useApp } from '../../hooks/useAppContext';
import { RuntimeMode } from '../../types';

interface ModeBadgeProps {
  mode?: RuntimeMode;
  showDetail?: boolean;
}

const label = (mode: RuntimeMode) => (mode === 'LIVE' ? 'Live' : 'Demo');

const Divider = () => <span className="h-3 w-px bg-white/15" aria-hidden="true" />;

export const ModeBadge: React.FC<ModeBadgeProps> = ({ mode, showDetail = false }) => {
  const { settings, backendCapabilities } = useApp();
  const requestedPaymentMode = mode ?? settings.paymentRailMode ?? settings.runtimeMode;
  const requestedAiMode = settings.aiProviderMode;

  const backendReachable = Boolean(backendCapabilities?.reachable);
  const backendLiveSettlementEnabled =
    backendReachable &&
    (backendCapabilities?.config?.features.livePaymentsEnabled === true ||
      backendCapabilities?.health?.subsystemModes?.payments === 'LIVE');

  const backendLiveAiAvailable =
    !backendReachable ||
    backendCapabilities?.config?.liveGeminiAvailable === true ||
    backendCapabilities?.health?.subsystemModes?.gemini === 'LIVE';

  const effectiveAiMode: RuntimeMode =
    requestedAiMode === 'LIVE' && backendLiveAiAvailable ? 'LIVE' : 'DEMO';

  // Never display "Pay: Live" unless the Worker explicitly confirms X402_LIVE_SETTLEMENT_ENABLED=true
  const isTrulyLivePayment =
    requestedPaymentMode === 'LIVE' && backendLiveSettlementEnabled;
  const isQuoteOnlyLiveRail =
    requestedPaymentMode === 'LIVE' && !backendLiveSettlementEnabled;

  const base =
    'inline-flex items-center gap-2 whitespace-nowrap rounded-full border px-3 py-1 text-[11px] font-medium backdrop-blur-md';

  if (isTrulyLivePayment) {
    return (
      <span
        title="Solana Devnet x402 V2 LIVE settlement enabled on Cloudflare Worker (X402_LIVE_SETTLEMENT_ENABLED=true)."
        className={`${base} border-accent/30 bg-accent/10 text-accent`}
      >
        <span className="dot bg-signal-mint shadow-[0_0_8px_rgba(140,184,255,0.85)]" />
        <span className={effectiveAiMode === 'LIVE' ? 'text-accent' : 'text-signal-amber'}>
          AI {label(effectiveAiMode)}
        </span>
        <Divider />
        <span>Pay Live</span>
        <span className="hidden text-ink-muted lg:inline">Devnet</span>
      </span>
    );
  }

  if (isQuoteOnlyLiveRail) {
    return (
      <span
        title={
          backendReachable
            ? 'Devnet x402 V2 quote review selected, but Worker X402_LIVE_SETTLEMENT_ENABLED is false — live settlement is locked (no real USDC can be settled).'
            : 'Verifying Cloudflare Worker x402 settlement state (/api/config)...'
        }
        className={`${base} border-signal-amber/25 bg-signal-amber/[0.06] text-ink-primary`}
      >
        <span className="dot bg-signal-amber" />
        <span className={effectiveAiMode === 'LIVE' ? 'text-accent' : 'text-ink-primary'}>
          AI {label(effectiveAiMode)}
        </span>
        <Divider />
        <span className="text-signal-amber">
          {backendReachable ? 'Pay quote only' : 'Checking pay rail'}
        </span>
        <span className="hidden text-ink-muted lg:inline">Devnet</span>
      </span>
    );
  }

  if (effectiveAiMode === 'LIVE') {
    return (
      <span
        title="LIVE Gemini AI + ElevenLabs Neural TTS enabled via Cloudflare Worker secrets. Payment rail is operating in DEMO mode (0.00 real USDC charged)."
        className={`${base} border-accent/25 bg-accent/[0.07] text-accent`}
      >
        <span className="dot bg-accent shadow-[0_0_8px_rgba(185,164,255,0.9)]" />
        <span>AI Live</span>
        <Divider />
        <span className="text-signal-amber">Pay Demo</span>
        <span className="hidden text-ink-muted lg:inline">Devnet</span>
      </span>
    );
  }

  return (
    <span
      title="Simulation environment: local mock providers active on Solana Devnet. No real USDC settlement or external API calls are executed."
      className={`${base} border-white/10 bg-white/[0.03] text-ink-secondary`}
    >
      <span className="dot bg-signal-amber animate-pulse-subtle" />
      <span className="text-ink-primary">Demo mode</span>
      {showDetail && (
        <>
          <Divider />
          <span className="text-ink-muted">Solana Devnet</span>
        </>
      )}
    </span>
  );
};
