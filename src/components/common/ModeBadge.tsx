import React from 'react';
import { useApp } from '../../hooks/useAppContext';
import { RuntimeMode } from '../../types';

interface ModeBadgeProps {
  mode?: RuntimeMode;
  showDetail?: boolean;
}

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

  // Never display PAY: LIVE unless the Worker explicitly confirms X402_LIVE_SETTLEMENT_ENABLED=true
  const isTrulyLivePayment =
    requestedPaymentMode === 'LIVE' && backendLiveSettlementEnabled;
  const isQuoteOnlyLiveRail =
    requestedPaymentMode === 'LIVE' && !backendLiveSettlementEnabled;

  if (isTrulyLivePayment) {
    return (
      <span
        title="Solana Devnet x402 V2 LIVE settlement enabled on Cloudflare Worker (X402_LIVE_SETTLEMENT_ENABLED=true)."
        className="inline-flex items-center gap-2 border border-accent/50 bg-accent-muted px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.11em] text-accent"
      >
        <span className="h-1.5 w-1.5 bg-accent" />
        <span className={effectiveAiMode === 'LIVE' ? 'text-accent' : 'text-signal-amber'}>
          AI: {effectiveAiMode}
        </span>
        <span className="text-ink-muted">·</span>
        <span>PAY: LIVE</span>
        <span className="hidden lg:inline text-ink-secondary">· SOLANA DEVNET</span>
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
        className="inline-flex items-center gap-2 border border-signal-amber/50 bg-canvas-elevated px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.11em] text-ink-primary"
      >
        <span className="h-1.5 w-1.5 bg-signal-amber" />
        <span className={effectiveAiMode === 'LIVE' ? 'text-accent' : 'text-ink-primary'}>
          AI: {effectiveAiMode}
        </span>
        <span className="text-ink-muted">·</span>
        <span className="text-signal-amber">
          {backendReachable ? 'PAY: QUOTE ONLY (DEMO)' : 'PAY: QUOTE ONLY'}
        </span>
        <span className="hidden lg:inline text-ink-secondary">· SOLANA DEVNET</span>
      </span>
    );
  }

  if (effectiveAiMode === 'LIVE') {
    return (
      <span
        title="LIVE Gemini AI + ElevenLabs Neural TTS enabled via Cloudflare Worker secrets. Payment rail is operating in DEMO mode (0.00 real USDC charged)."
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
