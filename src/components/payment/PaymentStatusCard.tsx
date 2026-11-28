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
import {
  formatDateTime,
  formatNetworkLabel,
  formatUsdc,
  truncateAddress,
} from '../../utils/format';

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

const Field: React.FC<{ label: string; children: React.ReactNode; sub?: React.ReactNode }> = ({
  label,
  children,
  sub,
}) => (
  <div className="surface-inset min-w-0 rounded-2xl p-4">
    <p className="label">{label}</p>
    <div className="mt-1.5 truncate text-sm text-ink-primary">{children}</div>
    {sub && <p className="mt-1 truncate font-mono text-[10px] text-ink-muted">{sub}</p>}
  </div>
);

const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
    <span className="shrink-0 text-ink-muted">{label}</span>
    <span className="min-w-0 truncate text-right">{children}</span>
  </div>
);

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

  const isConfirmedOnChain = authorization?.status === 'LIVE_SETTLED';

  const paymentStatusLabel =
    phase === 'review_required'
      ? liveSettlementBlocked
        ? 'Quote ready · settlement disabled on Worker'
        : 'Quote ready · awaiting your review'
      : phase === 'wallet_required'
      ? 'Wallet connection required'
      : phase === 'awaiting_signature'
      ? isLivePayment
        ? 'Awaiting Phantom signature'
        : 'Awaiting simulated wallet signature'
      : phase === 'settling_x402'
      ? isLivePayment
        ? 'Facilitator verifying & settling on Devnet'
        : 'Validating simulated x402 token (no on-chain tx)'
      : phase === 'generating_answer' || phase === 'synthesizing_voice'
      ? isConfirmedOnChain
        ? 'Settlement confirmed · generating briefing'
        : 'Demo authorized (0.00 USDC) · generating briefing'
      : phase === 'completed'
      ? isConfirmedOnChain
        ? 'Settlement confirmed on Solana Devnet'
        : 'Simulated demo receipt (0.00 real USDC charged)'
      : isConfirmedOnChain
      ? 'Settled on Devnet · upstream AI error'
      : 'Failed · 0.00 USDC charged';

  const txStatusLabel =
    isConfirmedOnChain
      ? `Confirmed (${truncateAddress(authorization.transactionId, 8, 6)})`
      : authorization?.status === 'DEMO_SETTLED'
      ? `Simulated ref (${truncateAddress(authorization.transactionId, 8, 5)}) · no chain tx`
      : phase === 'awaiting_signature'
      ? isLivePayment
        ? 'Unsigned (Phantom prompt open)'
        : 'Simulated prompt (no wallet tx)'
      : phase === 'settling_x402'
      ? isLivePayment
        ? 'Submitted to x402 facilitator'
        : 'Simulated local check (no broadcast)'
      : phase === 'failed'
      ? 'Not settled (no on-chain transfer)'
      : 'Not signed yet';

  const ticketTitle =
    phase === 'review_required' || phase === 'wallet_required'
      ? isLivePayment
        ? liveSettlementBlocked
          ? 'Inspect live Devnet x402 quote (settlement locked)'
          : 'Review your Solana Devnet x402 payment'
        : 'Review your simulated x402 quote (Demo · 0.00 USDC)'
      : phase === 'awaiting_signature'
      ? isLivePayment
        ? 'Waiting for Phantom partial signature'
        : 'Simulating wallet authorization (no chain tx)'
      : phase === 'settling_x402'
      ? isLivePayment
        ? 'Verifying & settling via the x402 facilitator'
        : 'Validating simulated x402 authorization'
      : phase === 'generating_answer'
      ? aiMode === 'LIVE'
        ? 'Writing your briefing with Google Gemini (live)'
        : 'Writing your briefing (demo simulation)'
      : phase === 'synthesizing_voice'
      ? voiceMode === 'LIVE'
        ? 'Synthesizing neural audio with ElevenLabs (live)'
        : 'Rendering audio preview (demo simulation)'
      : phase === 'completed'
      ? isConfirmedOnChain
        ? 'Settlement confirmed on Solana Devnet'
        : aiMode === 'LIVE' && voiceMode === 'LIVE'
        ? 'Live Gemini + ElevenLabs ready · simulated demo payment'
        : aiMode === 'LIVE'
        ? 'Live Gemini answer ready · simulated demo payment'
        : 'Demo briefing complete · simulated receipt (0.00 USDC)'
      : isConfirmedOnChain
      ? 'On-chain settlement confirmed · AI step interrupted'
      : 'Request interrupted · no USDC charged';

  const lifecycleStages = [
    {
      id: 'submitted',
      label: '1. Question submitted',
      done: true,
      active: false,
    },
    {
      id: 'requirements',
      label: isLivePayment
        ? '2. HTTP 402 requirements built'
        : '2. Demo 402 requirements built',
      done: Boolean(quote || authorization),
      active: false,
    },
    {
      id: 'quote',
      label: isLivePayment ? '3. Facilitator quote received' : '3. Simulated quote received',
      done: Boolean(quote || authorization),
      active: false,
    },
    {
      id: 'wallet',
      label:
        phase === 'wallet_required'
          ? '4. Wallet connection required'
          : isLivePayment
          ? '4. Phantom Devnet connected'
          : '4. Demo wallet ready',
      done:
        phase !== 'wallet_required' &&
        (Boolean(authorization) ||
          (wallet.connected && (!isLivePayment || wallet.mode === 'LIVE'))),
      active: phase === 'wallet_required',
    },
    {
      id: 'signature',
      label: isLivePayment
        ? '5. Wallet signature requested'
        : '5. Simulated authorization',
      done:
        phase === 'settling_x402' ||
        phase === 'generating_answer' ||
        phase === 'synthesizing_voice' ||
        Boolean(authorization),
      active: phase === 'awaiting_signature' || phase === 'review_required',
    },
    {
      id: 'verify',
      label: isLivePayment
        ? '6. Ed25519 + facilitator verify'
        : '6. Demo header check (off-chain)',
      done:
        phase === 'generating_answer' ||
        phase === 'synthesizing_voice' ||
        Boolean(authorization),
      active: phase === 'settling_x402',
    },
    {
      id: 'settlement',
      label: isConfirmedOnChain
        ? '7. On-chain settlement confirmed'
        : isLivePayment
        ? liveSettlementBlocked
          ? '7. Settlement locked (DEMO)'
          : '7. Devnet USDC settlement'
        : '7. No on-chain tx (0.00 USDC)',
      done: Boolean(authorization),
      active: phase === 'settling_x402' && isLivePayment,
    },
    {
      id: 'ai',
      label:
        aiMode === 'LIVE' ? '8. Gemini answer generated' : '8. Demo answer generated',
      done: phase === 'synthesizing_voice' || phase === 'completed',
      active: phase === 'generating_answer',
    },
    {
      id: 'voice',
      label:
        voiceMode === 'LIVE' ? '9. ElevenLabs voice ready' : '9. Demo voice preview ready',
      done: phase === 'completed',
      active: phase === 'synthesizing_voice',
    },
  ];

  return (
    <section
      aria-label="x402 Payment Ticket"
      className="surface animate-reveal-up overflow-hidden rounded-3xl"
    >
      {/* Progress shimmer while processing */}
      {isProcessing && (
        <div className="relative h-[2px] w-full overflow-hidden bg-white/[0.04]">
          <div className="h-full w-1/2 animate-scanline bg-gradient-to-r from-transparent via-accent to-transparent" />
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4 sm:px-6">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <span className="chip chip-neutral font-mono">HTTP 402 · x402 v2</span>
          <h2 className="text-sm font-medium text-ink-primary">{ticketTitle}</h2>
        </div>

        {(phase === 'review_required' || phase === 'wallet_required' || phase === 'failed') && (
          <button
            type="button"
            onClick={onCancelReview}
            aria-label="Dismiss payment ticket"
            className="btn-ghost"
          >
            <X className="h-3.5 w-3.5" />
            Cancel
          </button>
        )}
      </div>

      {/* Review & authorize */}
      {(phase === 'review_required' || phase === 'wallet_required') && quote && (
        <div className="space-y-4 p-5 sm:p-6">
          <div className="rounded-2xl border border-accent/20 bg-accent/[0.05] px-4 py-3.5">
            <p className="text-xs font-medium text-accent">Question</p>
            <p className="mt-1 text-sm leading-relaxed text-ink-primary">{question}</p>
          </div>

          {/* Pre-signing review grid */}
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Amount" sub={`${quote.atomicAmount ?? '200000'} atomic units (6 dec)`}>
              <span className="font-mono text-lg text-ink-primary">
                {formatUsdc(quote.amountUsdc)}
              </span>
            </Field>

            <Field
              label="Network"
              sub={quote.caip2NetworkId ?? 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1'}
            >
              {formatNetworkLabel(quote.network)}
            </Field>

            <Field
              label="Your wallet"
              sub={
                <>
                  Balance{' '}
                  <span className="text-accent">
                    {wallet.connected ? formatUsdc(wallet.usdcBalance) : '—'}
                  </span>
                  {wallet.mode === 'LIVE' && typeof wallet.solBalance === 'number'
                    ? ` · ${wallet.solBalance.toFixed(3)} SOL`
                    : ''}
                </>
              }
            >
              <span className="font-mono text-xs">
                {wallet.connected && wallet.address
                  ? `${truncateAddress(wallet.address, 6, 6)} (${
                      wallet.mode === 'LIVE' ? 'Phantom' : 'Demo'
                    })`
                  : 'Not connected'}
              </span>
            </Field>

            <Field
              label="Recipient"
              sub={
                quote.merchantAssociatedTokenAccount
                  ? `ATA ${truncateAddress(quote.merchantAssociatedTokenAccount, 6, 4)}`
                  : `USDC mint ${truncateAddress(
                      quote.assetMint ?? '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU',
                      6,
                      4
                    )}`
              }
            >
              <span title={quote.recipientAddress} className="font-mono text-xs">
                {truncateAddress(quote.recipientAddress, 8, 6)}
              </span>
            </Field>
          </div>

          {/* Backend-driven x402 V2 Payment Details Panel */}
          <div className="surface-inset grid divide-y divide-white/[0.05] rounded-2xl sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            <div className="divide-y divide-white/[0.05]">
              <Row label="Protocol & scheme">
                <span className="font-mono text-ink-primary">x402 V2 · exact</span>
              </Row>
              <Row label="SPL USDC asset">
                <span
                  title={quote.assetMint ?? '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU'}
                  className="font-mono text-ink-primary"
                >
                  {truncateAddress(
                    quote.assetMint ?? '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU',
                    6,
                    6
                  )}{' '}
                  (6 dec)
                </span>
              </Row>
              <Row label="Facilitator status">
                <span className={isLivePayment ? 'text-signal-mint' : 'text-signal-amber'}>
                  {isLivePayment
                    ? quote.feePayer
                      ? `Verified · feePayer ${truncateAddress(quote.feePayer, 4, 4)}`
                      : 'Verified (/api/x402/quote)'
                    : 'Local demo simulation'}
                </span>
              </Row>
              <Row label="Quote expires">
                <span className="font-mono text-ink-primary">
                  {quote.expiresAt ? formatDateTime(quote.expiresAt) : '120s TTL'}
                </span>
              </Row>
            </div>
            <div className="divide-y divide-white/[0.05]">
              <Row label="Settlement availability">
                <span
                  className={
                    isLivePayment && !liveSettlementBlocked ? 'text-signal-mint' : 'text-signal-amber'
                  }
                >
                  {isLivePayment
                    ? liveSettlementBlocked
                      ? 'Disabled on Worker (DEMO lock)'
                      : 'Enabled · Solana Devnet'
                    : 'Simulated (0.00 real USDC)'}
                </span>
              </Row>
              <Row label="AI & voice engine">
                <span className={aiMode === 'LIVE' ? 'text-accent' : 'text-signal-amber'}>
                  {aiMode === 'LIVE' ? 'Live Gemini + ElevenLabs' : 'Demo simulation'}
                </span>
              </Row>
              <Row label="Lifecycle status">
                <span className="text-accent">{paymentStatusLabel}</span>
              </Row>
              <Row label="Transaction state">
                <span className="text-ink-primary">{txStatusLabel}</span>
              </Row>
            </div>
          </div>

          {/* Concise in-app x402 V2 protocol explanation */}
          <details className="group rounded-2xl border border-white/[0.06] bg-white/[0.02] px-4 py-3 text-xs">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-medium text-ink-secondary transition-colors hover:text-ink-primary">
              <span>How x402 V2 protects this paid endpoint</span>
              <span className="font-mono text-[10px] text-accent group-open:rotate-180 transition-transform">
                ▾
              </span>
            </summary>
            <div className="mt-2.5 space-y-1.5 border-t border-white/[0.06] pt-2.5 leading-relaxed text-ink-muted">
              <p>
                <strong className="text-ink-secondary">1. HTTP 402 Challenge:</strong> An unpaid request
                returns <code className="font-mono text-ink-secondary">402 Payment Required</code> with
                a Base64 <code className="font-mono text-ink-secondary">PAYMENT-REQUIRED</code> header
                specifying exact Devnet SPL USDC (<code className="font-mono">200000</code> atomic units),
                merchant ATA, and quote TTL.
              </p>
              <p>
                <strong className="text-ink-secondary">2. Scoped Signature &amp; Verification:</strong>{' '}
                In live settlement mode, your wallet partially signs an SPL{' '}
                <code className="font-mono text-ink-secondary">TransferChecked</code> instruction sent
                via <code className="font-mono text-ink-secondary">PAYMENT-SIGNATURE</code>. The
                Cloudflare Worker verifies Ed25519 signatures and transfer bounds before facilitator
                co-signing (<code className="font-mono text-ink-secondary">PAYMENT-RESPONSE</code>) and
                before invoking Gemini or ElevenLabs.
              </p>
            </div>
          </details>

          {isLivePayment && liveSettlementBlocked && (
            <div className="flex flex-col gap-3 rounded-2xl border border-signal-amber/25 bg-signal-amber/[0.05] p-4 text-xs">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-signal-amber" />
                <div className="space-y-1">
                  <p className="text-sm font-medium text-signal-amber">
                    Live settlement is disabled on this server
                  </p>
                  <p className="leading-relaxed text-ink-secondary">
                    This HTTP 402 quote was verified live against the Solana Devnet x402 V2
                    facilitator (<code className="font-mono">PAYMENT-REQUIRED</code> header
                    decoded).
                    {quote?.recipientConfigured
                      ? ' Your merchant wallet & Devnet USDC ATA are configured; live settlement remains disabled until '
                      : ' To execute live Devnet USDC settlement on this Worker deployment, provision X402_RECIPIENT_WALLET and set '}
                    <code className="font-mono">X402_LIVE_SETTLEMENT_ENABLED=true</code>.
                  </p>
                </div>
              </div>
              {onSwitchToDemoPayment && (
                <div className="pl-7">
                  <button
                    type="button"
                    onClick={onSwitchToDemoPayment}
                    className="btn-secondary btn-sm"
                  >
                    Switch to demo payment and run now
                  </button>
                </div>
              )}
            </div>
          )}

          {hasInsufficientDevnetUsdc && (
            <div className="rounded-2xl border border-signal-crimson/30 bg-signal-crimson/[0.06] p-4 text-xs leading-relaxed text-signal-crimson">
              Your Phantom wallet holds {formatUsdc(wallet.usdcBalance)} Devnet USDC (minimum{' '}
              {formatUsdc(quote.amountUsdc)} required). Fund Devnet USDC (mint{' '}
              <code className="font-mono">4zMMC9...ncDU</code>) from the Circle faucet before
              signing.
            </div>
          )}

          <div className="flex flex-col justify-between gap-4 border-t border-white/[0.06] pt-4 sm:flex-row sm:items-center">
            {!isLivePayment ? (
              <label className="inline-flex cursor-pointer select-none items-center gap-2.5 text-xs text-ink-secondary">
                <input
                  type="checkbox"
                  checked={simulateFailure}
                  onChange={(e) => onToggleSimulateFailure(e.target.checked)}
                  className="h-4 w-4 rounded border-white/20 bg-canvas accent-brand-500"
                />
                <span>Simulate a rejected signature</span>
              </label>
            ) : (
              <p className="text-xs text-ink-muted">
                Nothing is signed without your explicit confirmation.
              </p>
            )}

            {!wallet.connected || (isLivePayment && wallet.mode !== 'LIVE') ? (
              <button
                type="button"
                onClick={onConnectWallet}
                disabled={wallet.connecting}
                className="btn-primary"
              >
                <Wallet className="h-4 w-4" />
                {wallet.connecting
                  ? 'Connecting wallet…'
                  : isLivePayment
                  ? 'Connect Phantom (Devnet)'
                  : 'Connect Solana wallet'}
              </button>
            ) : (
              <button
                type="button"
                disabled={hasInsufficientDevnetUsdc || liveSettlementBlocked}
                onClick={() => onAuthorizePayment()}
                className="btn-primary"
              >
                <Lock className="h-3.5 w-3.5" />
                {isLivePayment
                  ? `Sign ${formatUsdc(quote.amountUsdc)} on Devnet`
                  : `Authorize ${formatUsdc(quote.amountUsdc)} (demo)`}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Distinct Payment & Execution Lifecycle */}
      <div className="border-t border-white/[0.06] bg-black/15 px-5 py-4 sm:px-6">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <p className="label">x402 &amp; briefing lifecycle</p>
          <span className="font-mono text-[11px] text-ink-muted">
            {isConfirmedOnChain
              ? 'On-chain Devnet settlement verified'
              : isLivePayment
              ? liveSettlementBlocked
                ? 'Live facilitator quote · settlement locked'
                : 'Solana Devnet x402 V2'
              : 'Simulated demo flow · 0.00 real USDC'}
          </span>
        </div>
        <ol className="grid gap-2 sm:grid-cols-3">
          {lifecycleStages.map((stage) => (
            <li
              key={stage.id}
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs transition-colors ${
                stage.active
                  ? 'border-accent/35 bg-accent/[0.08] text-ink-primary shadow-[0_6px_20px_-10px_rgba(124,58,237,0.6)]'
                  : stage.done
                  ? 'border-white/[0.07] bg-white/[0.025] text-ink-secondary'
                  : 'border-white/[0.04] bg-black/20 text-ink-muted'
              }`}
            >
              {stage.active && isProcessing ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-accent" />
              ) : stage.done ? (
                <Check className="h-3.5 w-3.5 shrink-0 text-accent" />
              ) : (
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-white/25" />
              )}
              <span className="truncate">{stage.label}</span>
            </li>
          ))}
        </ol>
        {isProcessing && (
          <p className="mt-3 text-xs leading-relaxed text-ink-muted">
            {isLivePayment
              ? 'Submitting PAYMENT-SIGNATURE to the Cloudflare Worker for Ed25519 + facilitator verification on Solana Devnet.'
              : aiMode === 'LIVE'
              ? 'Hybrid pipeline: real server-side Gemini and ElevenLabs TTS active. Payment remains simulated (0.00 real USDC charged).'
              : 'Demo pipeline: simulated locally with zero on-chain transfers or external API calls.'}
          </p>
        )}
      </div>

      {/* Completed receipt */}
      {phase === 'completed' && authorization && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-xs sm:px-6">
          {authorization.status === 'LIVE_SETTLED' ? (
            <>
              <div className="flex flex-wrap items-center gap-2.5 text-ink-secondary">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-signal-mint/15">
                  <Check className="h-3.5 w-3.5 text-signal-mint" />
                </span>
                <span>Settled on Solana Devnet</span>
                <strong className="font-mono font-medium text-ink-primary">
                  {formatUsdc(authorization.amountUsdc)}
                </strong>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={`https://explorer.solana.com/tx/${authorization.transactionId}?cluster=devnet`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-[11px] text-accent hover:underline"
                >
                  <span>{truncateAddress(authorization.transactionId, 10, 6)}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
                <span className="chip chip-success">Payment response confirmed</span>
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2.5 text-ink-secondary">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent/15">
                  <Check className="h-3.5 w-3.5 text-accent" />
                </span>
                <span>Simulated payment</span>
                <strong className="font-mono font-medium text-ink-primary">
                  {formatUsdc(authorization.amountUsdc)}
                </strong>
                <span className="text-ink-muted">(0.00 real USDC charged)</span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-ink-muted">
                <span className="font-mono">
                  Ref {truncateAddress(authorization.transactionId, 10, 5)}
                </span>
                <span className="chip chip-demo">Demo</span>
              </div>
            </>
          )}
        </div>
      )}

      {/* Error state */}
      {phase === 'failed' && (
        <div className="space-y-4 p-5 sm:p-6">
          <div className="flex items-start gap-3 rounded-2xl border border-signal-crimson/30 bg-signal-crimson/[0.06] p-4 text-xs">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-signal-crimson" />
            <div className="space-y-1">
              <p className="text-sm font-medium text-signal-crimson">
                {authorization ? 'The AI step failed' : 'Payment was not completed'}
              </p>
              <p className="leading-relaxed text-ink-secondary">
                {errorMessage ?? 'The signature or verification request did not complete.'}
              </p>
              {authorization?.status === 'LIVE_SETTLED' && (
                <p className="pt-1 text-[11px] text-accent">
                  Confirmed Devnet transaction saved in the ledger:{' '}
                  <a
                    href={`https://explorer.solana.com/tx/${authorization.transactionId}?cluster=devnet`}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono underline"
                  >
                    {truncateAddress(authorization.transactionId, 10, 8)}
                  </a>
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 text-xs text-ink-muted">
              <ShieldAlert className="h-3.5 w-3.5 text-accent" />
              {authorization?.status === 'LIVE_SETTLED'
                ? 'On-chain settlement is confirmed and saved in your ledger.'
                : 'Unverified or rejected requests never settle USDC.'}
            </span>

            <button
              type="button"
              onClick={() => {
                onToggleSimulateFailure(false);
                onAuthorizePayment(false);
              }}
              className="btn-primary btn-sm"
            >
              {authorization ? 'Retry briefing' : 'Try again'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
