import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Lock,
  ShieldAlert,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import {
  PaymentAuthorizationResult,
  PaymentPhase,
  PaymentQuote,
  WalletState,
} from '../../types';
import { formatNetworkLabel, formatUsdc, truncateAddress } from '../../utils/format';

interface PaymentStatusCardProps {
  phase: PaymentPhase;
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
      aria-label="x402 Payment Status"
      className="rounded-xl border border-border bg-canvas-elevated p-5 transition-all"
    >
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-6 items-center rounded border border-border bg-canvas px-2 font-mono text-[11px] text-ink-secondary">
            HTTP 402 · x402 V2
          </span>
          <span className="text-xs font-medium text-ink-primary">
            {phase === 'review_required' || phase === 'wallet_required'
              ? 'Payment Authorization Required (Simulated)'
              : phase === 'awaiting_signature'
              ? 'Requesting Demo Wallet Signature...'
              : phase === 'settling_x402'
              ? 'Simulating x402 Payload Verification...'
              : phase === 'generating_answer'
              ? 'Generating Simulated Gemini Response...'
              : phase === 'synthesizing_voice'
              ? 'Preparing Simulated Voice Waveform...'
              : phase === 'completed'
              ? 'Demo Settlement & Response Complete'
              : 'Authorization Interrupted'}
          </span>
        </div>

        {(phase === 'review_required' || phase === 'wallet_required' || phase === 'failed') && (
          <button
            type="button"
            onClick={onCancelReview}
            aria-label="Dismiss payment review"
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-ink-muted hover:bg-canvas hover:text-ink-primary"
          >
            <X className="h-3.5 w-3.5" />
            Cancel
          </button>
        )}
      </div>

      {/* Review & Authorize state */}
      {(phase === 'review_required' || phase === 'wallet_required') && quote && (
        <div className="mt-4 space-y-4">
          <div className="rounded-lg border border-border-subtle bg-canvas p-3.5">
            <p className="text-[11px] uppercase tracking-wider text-ink-muted">Question to submit</p>
            <p className="mt-1 text-sm text-ink-primary">{question}</p>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-border-subtle bg-canvas p-3">
              <p className="text-[11px] text-ink-muted">Amount due</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-accent">
                {formatUsdc(quote.amountUsdc)}
              </p>
            </div>
            <div className="rounded-lg border border-border-subtle bg-canvas p-3">
              <p className="text-[11px] text-ink-muted">Target network</p>
              <p className="mt-0.5 text-xs font-medium text-ink-primary">
                {formatNetworkLabel(quote.network)}
              </p>
            </div>
            <div className="rounded-lg border border-border-subtle bg-canvas p-3">
              <p className="text-[11px] text-ink-muted">Quote ID (Demo)</p>
              <p className="mt-0.5 font-mono text-xs text-ink-secondary">
                {truncateAddress(quote.questionId, 8, 4)}
              </p>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-4 border-t border-border-subtle pt-4 sm:flex-row sm:items-center">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-ink-muted select-none">
              <input
                type="checkbox"
                checked={simulateFailure}
                onChange={(e) => onToggleSimulateFailure(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-border bg-canvas text-accent focus:ring-accent/40"
              />
              <span>Simulate rejected signature (test error state)</span>
            </label>

            {!wallet.connected ? (
              <button
                type="button"
                onClick={onConnectWallet}
                disabled={wallet.connecting}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-xs font-semibold text-canvas transition-colors hover:bg-accent-hover disabled:opacity-60"
              >
                <Wallet className="h-4 w-4" />
                {wallet.connecting ? 'Connecting Demo Wallet...' : 'Connect Solana Wallet to Continue'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onAuthorizePayment()}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-xs font-semibold text-canvas transition-colors hover:bg-accent-hover"
              >
                <Lock className="h-3.5 w-3.5" />
                Authorize {formatUsdc(quote.amountUsdc)} (Demo)
              </button>
            )}
          </div>
        </div>
      )}

      {/* Pipeline progress stepper */}
      {isProcessing && (
        <div className="mt-4 space-y-3">
          <div className="grid gap-2 sm:grid-cols-3">
            {[
              {
                key: 'payment',
                label: '1. x402 Authorization',
                done: phase === 'generating_answer' || phase === 'synthesizing_voice',
                active: phase === 'awaiting_signature' || phase === 'settling_x402',
              },
              {
                key: 'ai',
                label: '2. Gemini Synthesis',
                done: phase === 'synthesizing_voice',
                active: phase === 'generating_answer',
              },
              {
                key: 'voice',
                label: '3. ElevenLabs Voice',
                done: false,
                active: phase === 'synthesizing_voice',
              },
            ].map((step) => (
              <div
                key={step.key}
                className={`flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-xs ${
                  step.active
                    ? 'border-accent/50 bg-accent-muted text-ink-primary'
                    : step.done
                    ? 'border-border bg-canvas text-ink-secondary'
                    : 'border-border-subtle bg-canvas/50 text-ink-muted'
                }`}
              >
                {step.done ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-accent" />
                ) : step.active ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-accent" />
                ) : (
                  <Sparkles className="h-4 w-4 shrink-0 opacity-40" />
                )}
                <span className="font-medium">{step.label}</span>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-ink-muted">
            Running simulated pipeline locally—no real blockchain settlement or external API calls are executed.
          </p>
        </div>
      )}

      {/* Completed compact receipt */}
      {phase === 'completed' && authorization && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-accent" />
            <span>
              Simulated payment recorded:{' '}
              <strong className="font-mono text-ink-primary">
                {formatUsdc(authorization.amountUsdc)}
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px] text-ink-muted">
            <span>Receipt placeholder: {truncateAddress(authorization.transactionId, 9, 5)}</span>
            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-sans font-medium text-amber-300">
              DEMO
            </span>
          </div>
        </div>
      )}

      {/* Error state */}
      {phase === 'failed' && (
        <div className="mt-4 space-y-3">
          <div className="flex items-start gap-2.5 rounded-lg border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <div className="space-y-1">
              <p className="font-medium">Payment authorization did not complete</p>
              <p className="text-red-200/80">
                {errorMessage ?? 'The simulated signature request failed or was rejected.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-ink-muted">
              <ShieldAlert className="h-3.5 w-3.5 text-accent" />
              Atomic x402 guarantee: unpaid queries never deduct balance.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onToggleSimulateFailure(false);
                  onAuthorizePayment(false);
                }}
                className="rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-canvas transition-colors hover:bg-accent-hover"
              >
                Retry Without Error
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
