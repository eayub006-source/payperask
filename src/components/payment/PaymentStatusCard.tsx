import React from 'react';
import {
  AlertCircle,
  Check,
  ExternalLink,
  Loader2,
  Lock,
  ShieldAlert,
  ShieldCheck,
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
import { isFacilitatorBackedX402Quote } from '../../services/payments/x402ClientService';
import { formatNetworkLabel, formatUsdc, truncateAddress } from '../../utils/format';

interface PaymentStatusCardProps {
  phase: PaymentPhase;
  paymentRailMode?: RuntimeMode;
  backendLiveSettlementEnabled?: boolean;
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
  onSwitchToDemoPayment?: () => void;
  onCancelReview: () => void;
}

export const PaymentStatusCard: React.FC<PaymentStatusCardProps> = ({
  phase,
  paymentRailMode = 'DEMO',
  backendLiveSettlementEnabled,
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
  onSwitchToDemoPayment,
  onCancelReview,
}) => {
  if (phase === 'idle') {
    return null;
  }

  const isLivePayment = isFacilitatorBackedX402Quote(quote, paymentRailMode);
  const isProcessing =
    phase === 'awaiting_signature' ||
    phase === 'settling_x402' ||
    phase === 'generating_answer' ||
    phase === 'synthesizing_voice';

  const hasInsufficientDevnetUsdc =
    isLivePayment &&
    wallet.connected &&
    wallet.mode === 'LIVE' &&
    wallet.usdcBalance < (quote?.amountUsdc ?? 0.2);

  const liveSettlementBlocked =
    isLivePayment &&
    (quote?.liveSettlementEnabled === false ||
      quote?.settlementMode === 'DISABLED' ||
      (quote?.liveSettlementEnabled === undefined &&
        backendLiveSettlementEnabled === false));

  const paymentStatusLabel =
    phase === 'review_required'
      ? liveSettlementBlocked
        ? 'QUOTE READY · SETTLEMENT DISABLED ON WORKER'
        : 'QUOTE READY · AWAITING USER REVIEW'
      : phase === 'wallet_required'
      ? 'WALLET CONNECTION REQUIRED'
      : phase === 'awaiting_signature'
      ? isLivePayment
        ? 'AWAITING PHANTOM SIGNATURE'
        : 'AWAITING DEMO SIGNATURE'
      : phase === 'settling_x402'
      ? isLivePayment
        ? 'VERIFYING & SETTLING ON SOLANA DEVNET'
        : 'VERIFYING SIMULATED x402 HEADER'
      : phase === 'generating_answer' || phase === 'synthesizing_voice'
      ? authorization?.status === 'LIVE_SETTLED'
        ? 'CONFIRMED · GENERATING BRIEFING'
        : 'DEMO AUTHORIZED · GENERATING BRIEFING'
      : phase === 'completed'
      ? authorization?.status === 'LIVE_SETTLED'
        ? 'SETTLED ON SOLANA DEVNET'
        : 'SIMULATED DEMO RECEIPT'
      : 'FAILED / NOT CHARGED';

  const txStatusLabel =
    authorization?.status === 'LIVE_SETTLED'
      ? `CONFIRMED (${truncateAddress(authorization.transactionId, 8, 6)})`
      : authorization?.status === 'DEMO_SETTLED'
      ? `DEMO_SETTLED (${truncateAddress(authorization.transactionId, 8, 5)})`
      : phase === 'awaiting_signature'
      ? 'UNSIGNED (USER PROMPT OPEN)'
      : phase === 'settling_x402'
      ? 'SUBMITTED TO FACILITATOR'
      : phase === 'failed'
      ? 'NOT SETTLED'
      : 'NOT SIGNED YET';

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
            HTTP 402 · x402 V2 · EXACT
          </span>
          <span className="font-display text-xs font-semibold uppercase tracking-wider text-ink-primary">
            {phase === 'review_required' || phase === 'wallet_required'
              ? isLivePayment
                ? 'Solana Devnet x402 V2 Payment Quote & Review'
                : 'Payment Authorization Ticket (Simulated)'
              : phase === 'awaiting_signature'
              ? isLivePayment
                ? 'Awaiting Phantom Wallet Signature (Devnet)'
                : 'Awaiting Demo Wallet Signature'
              : phase === 'settling_x402'
              ? isLivePayment
                ? 'Verifying & Settling PAYMENT-SIGNATURE via x402 Facilitator'
                : 'Verifying x402 Header Payload'
              : phase === 'generating_answer'
              ? aiMode === 'LIVE'
                ? 'Synthesizing Briefing + Voice (Google Gemini & ElevenLabs LIVE)'
                : 'Synthesizing Briefing (Gemini Demo)'
              : phase === 'synthesizing_voice'
              ? voiceMode === 'LIVE'
                ? 'Rendering Neural Audio (ElevenLabs LIVE)'
                : 'Rendering Audio Envelope (ElevenLabs Demo)'
              : phase === 'completed'
              ? authorization?.status === 'LIVE_SETTLED'
                ? 'Confirmed Solana Devnet x402 Settlement'
                : aiMode === 'LIVE' && voiceMode === 'LIVE'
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

          {/* Explicit 7-field x402 V2 Pre-Signing Review Grid */}
          <div className="grid divide-y divide-border-subtle border border-border-subtle bg-canvas sm:grid-cols-2 lg:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="p-3.5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                Requested Payment
              </p>
              <p className="mt-1 font-mono text-base font-semibold text-accent">
                {formatUsdc(quote.amountUsdc)}
              </p>
              <p className="mt-0.5 font-mono text-[10px] text-ink-muted">
                {quote.atomicAmount ?? '200000'} atomic units (6 dec)
              </p>
            </div>

            <div className="p-3.5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                Network Label
              </p>
              <p className="mt-1 font-mono text-xs font-semibold text-ink-primary">
                {formatNetworkLabel(quote.network)}
              </p>
              <p className="mt-0.5 font-mono text-[10px] text-ink-muted">
                {quote.caip2NetworkId ?? 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1'}
              </p>
            </div>

            <div className="p-3.5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                Connected Wallet
              </p>
              <p className="mt-1 font-mono text-xs text-ink-primary">
                {wallet.connected && wallet.address
                  ? `${truncateAddress(wallet.address, 6, 6)} (${
                      wallet.mode === 'LIVE' ? 'Phantom' : 'Demo'
                    })`
                  : 'Not connected'}
              </p>
              <p className="mt-0.5 font-mono text-[10px] text-ink-muted">
                Current Balance:{' '}
                <span className="text-accent font-semibold">
                  {wallet.connected ? formatUsdc(wallet.usdcBalance) : '—'}
                </span>
                {wallet.mode === 'LIVE' && typeof wallet.solBalance === 'number'
                  ? ` · ${wallet.solBalance.toFixed(3)} SOL`
                  : ''}
              </p>
            </div>

            <div className="p-3.5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                Recipient / PayTo
              </p>
              <p
                title={quote.recipientAddress}
                className="mt-1 font-mono text-xs text-ink-primary"
              >
                {truncateAddress(quote.recipientAddress, 8, 6)}
              </p>
              <p className="mt-0.5 font-mono text-[10px] text-ink-muted">
                USDC Mint: {truncateAddress(quote.assetMint ?? '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU', 6, 4)}
              </p>
            </div>
          </div>

          {/* Explicit Mode & Status Telemetry Strip */}
          <div className="grid divide-y divide-border-subtle border border-border-subtle bg-canvas font-mono text-[10px] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="flex items-center justify-between px-3.5 py-2">
              <span className="uppercase tracking-wider text-ink-muted">AI Provider</span>
              <span className={aiMode === 'LIVE' ? 'font-semibold text-accent' : 'text-signal-amber'}>
                {aiMode}
              </span>
            </div>
            <div className="flex items-center justify-between px-3.5 py-2">
              <span className="uppercase tracking-wider text-ink-muted">Network</span>
              <span className="font-semibold text-ink-primary">SOLANA DEVNET</span>
            </div>
            <div className="flex items-center justify-between px-3.5 py-2">
              <span className="uppercase tracking-wider text-ink-muted">Payment</span>
              <span
                className={
                  isLivePayment && !liveSettlementBlocked
                    ? 'font-semibold text-accent'
                    : 'text-signal-amber'
                }
              >
                {isLivePayment
                  ? liveSettlementBlocked
                    ? 'QUOTE ONLY (DEMO LOCKED)'
                    : 'LIVE'
                  : 'DEMO'}
              </span>
            </div>
          </div>

          {/* Explicit Payment Status & Transaction Status Strip */}
          <div className="grid divide-y divide-border-subtle border border-border-subtle bg-canvas font-mono text-[11px] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            <div className="flex items-center justify-between px-3.5 py-2.5">
              <span className="uppercase tracking-wider text-ink-muted">Payment Status</span>
              <span className="text-accent">{paymentStatusLabel}</span>
            </div>
            <div className="flex items-center justify-between px-3.5 py-2.5">
              <span className="uppercase tracking-wider text-ink-muted">Transaction Status</span>
              <span className="text-ink-primary">{txStatusLabel}</span>
            </div>
          </div>

          {isLivePayment && liveSettlementBlocked && (
            <div className="flex flex-col gap-2 border border-signal-amber/40 bg-signal-amber/10 p-3.5 text-xs text-ink-primary">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-signal-amber" />
                <div className="space-y-1">
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-signal-amber">
                    Server Live Settlement Disabled in Current Environment
                  </p>
                  <p className="text-ink-secondary">
                    This authentic HTTP 402 quote was verified live against the Solana Devnet x402 V2
                    facilitator (<code className="font-mono">PAYMENT-REQUIRED</code> header decoded).
                    {quote?.recipientConfigured
                      ? ' Your merchant wallet & Devnet USDC ATA are configured; live settlement remains disabled until '
                      : ' To execute live Devnet USDC settlement on this Worker deployment, provision X402_RECIPIENT_WALLET and set '}
                    <code className="font-mono">X402_LIVE_SETTLEMENT_ENABLED=true</code>.
                  </p>
                </div>
              </div>
              {onSwitchToDemoPayment && (
                <div>
                  <button
                    type="button"
                    onClick={onSwitchToDemoPayment}
                    className="border border-border bg-canvas px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-accent hover:border-accent"
                  >
                    Switch Payment Rail to DEMO Mode to Run Briefing Now
                  </button>
                </div>
              )}
            </div>
          )}

          {hasInsufficientDevnetUsdc && (
            <div className="border border-signal-crimson/40 bg-signal-crimson/10 p-3 font-mono text-[11px] text-signal-crimson">
              Connected Phantom wallet holds {formatUsdc(wallet.usdcBalance)} Devnet USDC (minimum{' '}
              {formatUsdc(quote.amountUsdc)} required). Fund Devnet USDC (mint{' '}
              <code className="font-mono">4zMMC9...ncDU</code>) at Circle Faucet before signing.
            </div>
          )}

          <div className="flex flex-col justify-between gap-4 border-t border-border-subtle pt-4 sm:flex-row sm:items-center">
            {!isLivePayment ? (
              <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs text-ink-secondary select-none">
                <input
                  type="checkbox"
                  checked={simulateFailure}
                  onChange={(e) => onToggleSimulateFailure(e.target.checked)}
                  className="h-3.5 w-3.5 border-border bg-canvas accent-accent"
                />
                <span>Simulate rejected signature (test atomic failure)</span>
              </label>
            ) : (
              <p className="font-mono text-[11px] text-ink-muted">
                Explicit confirmation required — no transaction is ever signed silently.
              </p>
            )}

            {!wallet.connected || (isLivePayment && wallet.mode !== 'LIVE') ? (
              <button
                type="button"
                onClick={onConnectWallet}
                disabled={wallet.connecting}
                className="inline-flex items-center justify-center gap-2 bg-accent px-5 py-2.5 font-display text-xs font-semibold uppercase tracking-wider text-canvas transition-colors hover:bg-accent-hover disabled:opacity-60"
              >
                <Wallet className="h-4 w-4" />
                {wallet.connecting
                  ? 'Connecting Wallet...'
                  : isLivePayment
                  ? 'Connect Phantom (Devnet)'
                  : 'Connect Solana Wallet'}
              </button>
            ) : (
              <button
                type="button"
                disabled={hasInsufficientDevnetUsdc || liveSettlementBlocked}
                onClick={() => onAuthorizePayment()}
                className="inline-flex items-center justify-center gap-2 bg-accent px-5 py-2.5 font-display text-xs font-semibold uppercase tracking-wider text-canvas transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Lock className="h-3.5 w-3.5" />
                {isLivePayment
                  ? `Review Complete · Sign ${formatUsdc(quote.amountUsdc)} (Devnet)`
                  : `Authorize ${formatUsdc(quote.amountUsdc)} (Demo)`}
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
                label: isLivePayment ? 'x402 Devnet Settlement' : 'x402 Settlement (Demo)',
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
            {isLivePayment
              ? 'SOLANA DEVNET x402 V2 // Submitting PAYMENT-SIGNATURE header to Worker facilitator gate.'
              : aiMode === 'LIVE'
              ? 'HYBRID PIPELINE // Real server-side Google Gemini + ElevenLabs TTS active. x402 payment remains simulated in DEMO mode (0.00 real USDC charged).'
              : 'DEMO PIPELINE // Simulated local execution—no on-chain funds or external API keys used.'}
          </p>
        </div>
      )}

      {/* Completed Receipt Strip */}
      {phase === 'completed' && authorization && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 font-mono text-xs">
          {authorization.status === 'LIVE_SETTLED' ? (
            <>
              <div className="flex items-center gap-2 text-ink-secondary">
                <Check className="h-4 w-4 text-accent" />
                <span>SOLANA DEVNET x402 SETTLED:</span>
                <strong className="text-accent">{formatUsdc(authorization.amountUsdc)}</strong>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-ink-muted">
                <a
                  href={`https://explorer.solana.com/tx/${authorization.transactionId}?cluster=devnet`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-accent hover:underline"
                >
                  <span>TX: {truncateAddress(authorization.transactionId, 10, 6)}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
                <span className="border border-accent/50 bg-accent-muted px-1.5 py-0.5 text-[10px] text-accent">
                  PAYMENT-RESPONSE CONFIRMED
                </span>
              </div>
            </>
          ) : (
            <>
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
            </>
          )}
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
                  : 'Payment / Authorization Not Completed'}
              </p>
              <p className="text-ink-secondary">
                {errorMessage ?? 'The signature or verification request did not complete.'}
              </p>
              {authorization?.status === 'LIVE_SETTLED' && (
                <p className="pt-1 font-mono text-[11px] text-accent">
                  Confirmed Devnet TX recorded in Ledger:{' '}
                  <a
                    href={`https://explorer.solana.com/tx/${authorization.transactionId}?cluster=devnet`}
                    target="_blank"
                    rel="noreferrer"
                    className="underline"
                  >
                    {truncateAddress(authorization.transactionId, 10, 8)}
                  </a>
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 font-mono text-[11px] text-ink-muted">
              <ShieldAlert className="h-3.5 w-3.5 text-accent" />
              {authorization?.status === 'LIVE_SETTLED'
                ? 'On-chain settlement confirmed & preserved in your Transaction Ledger.'
                : 'Atomic x402 guarantee: unverified or rejected requests never settle USDC.'}
            </span>

            <button
              type="button"
              onClick={() => {
                onToggleSimulateFailure(false);
                onAuthorizePayment(false);
              }}
              className="bg-accent px-4 py-2 font-display text-xs font-semibold uppercase tracking-wider text-canvas transition-colors hover:bg-accent-hover"
            >
              {authorization ? 'Retry Briefing' : 'Retry Review'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
