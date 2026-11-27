import React from 'react';
import {
  AlertCircle,
  Check,
  Loader2,
  Lock,
  ShieldAlert,
  Wallet,
  X,
} from 'lucide-react';
import {
  PaymentAuthorizationResult,
  PaymentPhase,
  PaymentQuote,
  RuntimeMode,
  WalletState,
} from '../../types';
import { formatNetworkLabel, formatUsdc, truncateAddress } from '../../utils/format';

interface PaymentStatusCardProps {
  phase: PaymentPhase;
  aiMode?: RuntimeMode;
  voiceMode?: RuntimeMode;
  question: string;
  quote: PaymentQuote | null;
  authorization: PaymentAuthorizationResult | null;
  wallet: WalletState;
  errorMessage: string | null;
  simulateFailure: boolean;
  onToggleSimulateFailure: (next: boolean) => void;
  onConnectWallet: () => void;
  onAuthorizePayment: (overrideSimulateFailure?: boolean) => void;
  onCancelReview: () => void;
}

export const PaymentStatusCard: React.FC<PaymentStatusCardProps> = ({
  phase,
  aiMode = 'DEMO',
  voiceMode = 'DEMO',
  question,
  quote,
  authorization,
  wallet,
  errorMessage,
  simulateFailure,
  onToggleSimulateFailure,
  onConnectWallet,
  onAuthorizePayment,
  onCancelReview,
}) => {
  if (phase === 'idle') {
    return null;
  }

  const isProcessing =
    phase === 'awaiting_signature' ||
    phase === 'settling_x402' ||
    phase === 'generating_answer' ||
    phase === 'synthesizing_voice';

  return (
    <section
      aria-label="x402 Payment Ticket"
      className="relative overflow-hidden border border-border-strong bg-canvas-elevated animate-reveal-up"
    >
      {/* Animated scanline bar when processing */}
      {isProcessing && (
        <div className="relative h-[2px] w-full overflow-hidden bg-border-subtle">
          <div className="h-full w-1/2 bg-accent animate-scanline" />
        </div>
      )}

      {/* Ticket Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="border border-border bg-canvas px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-accent">
            HTTP 402 · x402 V2
          </span>
          <span className="font-display text-xs font-semibold uppercase tracking-wider text-ink-primary">
            {phase === 'review_required' || phase === 'wallet_required'
              ? 'Payment Authorization Ticket (Simulated)'
              : phase === 'awaiting_signature'
              ? 'Awaiting Demo Wallet Signature'
              : phase === 'settling_x402'
              ? 'Verifying x402 Header Payload'
              : phase === 'generating_answer'
              ? aiMode === 'LIVE'
                ? 'Synthesizing Briefing + Voice (Google Gemini & ElevenLabs LIVE)'
                : 'Synthesizing Briefing (Gemini Demo)'
              : phase === 'synthesizing_voice'
              ? voiceMode === 'LIVE'
                ? 'Rendering Neural Audio (ElevenLabs LIVE)'
                : 'Rendering Audio Envelope (ElevenLabs Demo)'
              : phase === 'completed'
              ? aiMode === 'LIVE' && voiceMode === 'LIVE'
                ? 'LIVE Gemini + ElevenLabs Ready · Demo Payment Receipt'
                : aiMode === 'LIVE'
                ? 'Live Gemini Answer Ready · Demo Payment Receipt'
                : 'Settled · Demo Receipt Issued'
              : 'Execution Interrupted'}
          </span>
        </div>

        {(phase === 'review_required' || phase === 'wallet_required' || phase === 'failed') && (
          <button
            type="button"
            onClick={onCancelReview}
            aria-label="Dismiss payment ticket"
            className="inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-wider text-ink-muted transition-colors hover:text-ink-primary"
          >
            <X className="h-3.5 w-3.5" />
            Cancel
          </button>
        )}
      </div>

      {/* Review & Authorize Ticket */}
      {(phase === 'review_required' || phase === 'wallet_required') && quote && (
        <div className="p-5 space-y-5">
          <div className="border-l-2 border-accent bg-canvas px-4 py-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
              Query Payload
            </p>
            <p className="mt-1 text-sm leading-relaxed text-ink-primary">{question}</p>
          </div>

          {/* Structured ledger line-items */}
          <div className="grid divide-y divide-border-subtle border border-border-subtle bg-canvas sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="p-3.5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                Obligation
              </p>
              <p className="mt-1 font-mono text-base font-semibold text-accent">
                {formatUsdc(quote.amountUsdc)}
              </p>
            </div>
            <div className="p-3.5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                Settlement Rail
              </p>
              <p className="mt-1 font-mono text-xs text-ink-primary">
                {formatNetworkLabel(quote.network)}
              </p>
            </div>
            <div className="p-3.5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                Quote Nonce (Demo)
              </p>
              <p className="mt-1 font-mono text-xs text-ink-secondary">
                {truncateAddress(quote.questionId, 8, 4)}
              </p>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-4 border-t border-border-subtle pt-4 sm:flex-row sm:items-center">
            <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs text-ink-secondary select-none">
              <input
                type="checkbox"
                checked={simulateFailure}
                onChange={(e) => onToggleSimulateFailure(e.target.checked)}
                className="h-3.5 w-3.5 border-border bg-canvas accent-accent"
              />
              <span>Simulate rejected signature (test atomic failure)</span>
            </label>

            {!wallet.connected ? (
              <button
                type="button"
                onClick={onConnectWallet}
                disabled={wallet.connecting}
                className="inline-flex items-center justify-center gap-2 bg-accent px-5 py-2.5 font-display text-xs font-semibold uppercase tracking-wider text-canvas transition-colors hover:bg-accent-hover disabled:opacity-60"
              >
                <Wallet className="h-4 w-4" />
                {wallet.connecting ? 'Connecting Wallet...' : 'Connect Solana Wallet'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onAuthorizePayment()}
                className="inline-flex items-center justify-center gap-2 bg-accent px-5 py-2.5 font-display text-xs font-semibold uppercase tracking-wider text-canvas transition-colors hover:bg-accent-hover"
              >
                <Lock className="h-3.5 w-3.5" />
                Authorize {formatUsdc(quote.amountUsdc)} (Demo)
              </button>
            )}
          </div>
        </div>
      )}

      {/* Pipeline Execution Telemetry */}
      {isProcessing && (
        <div className="p-5 space-y-3">
          <div className="grid divide-y divide-border-subtle border border-border-subtle bg-canvas sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {[
              {
                key: 'payment',
                step: '01',
                label: 'x402 Settlement',
                done: phase === 'generating_answer' || phase === 'synthesizing_voice',
                active: phase === 'awaiting_signature' || phase === 'settling_x402',
              },
              {
                key: 'ai',
                step: '02',
                label: aiMode === 'LIVE' ? 'Gemini LIVE API' : 'Gemini Briefing (Demo)',
                done: phase === 'synthesizing_voice',
                active: phase === 'generating_answer',
              },
              {
                key: 'voice',
                step: '03',
                label:
                  aiMode === 'LIVE' ? 'ElevenLabs LIVE TTS' : 'Voice Mastering (Demo)',
                done: false,
                active: phase === 'synthesizing_voice',
              },
            ].map((item) => (
              <div
                key={item.key}
                className={`flex items-center justify-between p-3.5 font-mono text-xs ${
                  item.active
                    ? 'bg-accent-muted text-ink-primary'
                    : item.done
                    ? 'text-ink-secondary'
                    : 'text-ink-muted'
                }`}
              >
                <div>
                  <span className="block text-[10px] text-ink-muted">STEP {item.step}</span>
                  <span className="mt-0.5 block font-sans text-xs font-medium">{item.label}</span>
                </div>
                {item.done ? (
                  <Check className="h-4 w-4 text-accent" />
                ) : item.active ? (
                  <Loader2 className="h-4 w-4 animate-spin text-accent" />
                ) : (
                  <span className="h-2 w-2 bg-border-strong" />
                )}
              </div>
            ))}
          </div>
          <p className="font-mono text-[11px] text-ink-muted">
            {aiMode === 'LIVE'
              ? 'HYBRID PIPELINE // Real server-side Google Gemini + ElevenLabs TTS active. x402 payment remains simulated in DEMO mode (0.00 real USDC charged).'
              : 'DEMO PIPELINE // Simulated local execution—no on-chain funds or external API keys used.'}
          </p>
        </div>
      )}

      {/* Completed Receipt Strip */}
      {phase === 'completed' && authorization && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 font-mono text-xs">
          <div className="flex items-center gap-2 text-ink-secondary">
            <Check className="h-4 w-4 text-accent" />
            <span>PAYMENT (SIMULATED DEMO):</span>
            <strong className="text-accent">{formatUsdc(authorization.amountUsdc)}</strong>
            <span className="text-[11px] text-ink-muted">(0.00 real USDC charged)</span>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-ink-muted">
            <span>REF: {truncateAddress(authorization.transactionId, 10, 5)}</span>
            <span className="border border-border px-1.5 py-0.5 text-[10px] text-signal-amber">
              DEMO PLACEHOLDER
            </span>
          </div>
        </div>
      )}

      {/* Error & Atomic Guarantee State */}
      {phase === 'failed' && (
        <div className="p-5 space-y-4">
          <div className="flex items-start gap-3 border border-signal-crimson/40 bg-signal-crimson/10 p-4 text-xs text-ink-primary">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-signal-crimson" />
            <div className="space-y-1">
              <p className="font-display font-semibold uppercase tracking-wider text-signal-crimson">
                {authorization
                  ? 'Upstream AI Synthesis Failed'
                  : 'Authorization Rejected'}
              </p>
              <p className="text-ink-secondary">
                {errorMessage ?? 'The simulated signature request did not complete.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 font-mono text-[11px] text-ink-muted">
              <ShieldAlert className="h-3.5 w-3.5 text-accent" />
              Atomic x402 guarantee: 0.00 USDC deducted on failed or aborted requests.
            </span>

            <button
              type="button"
              onClick={() => {
                onToggleSimulateFailure(false);
                onAuthorizePayment(false);
              }}
              className="bg-accent px-4 py-2 font-display text-xs font-semibold uppercase tracking-wider text-canvas transition-colors hover:bg-accent-hover"
            >
              {authorization ? 'Retry Briefing' : 'Retry Settlement'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
