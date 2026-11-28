import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { useApp } from '../hooks/useAppContext';
import { TransactionRecord } from '../types';
import {
  formatDateTime,
  formatDuration,
  formatNetworkLabel,
  formatUsdc,
  truncateAddress,
} from '../utils/format';

type LedgerFilter = 'ALL' | 'LIVE' | 'DEMO' | 'FAILED';

export const History: React.FC = () => {
  const navigate = useNavigate();
  const { transactions, clearTransactions, restoreSeedTransactions } = useApp();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<LedgerFilter>('ALL');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedTxId, setCopiedTxId] = useState<string | null>(null);

  const filteredTransactions = useMemo(() => {
    return transactions.filter((item) => {
      const isLiveRecord =
        item.mode === 'LIVE' ||
        item.status === 'LIVE_COMPLETED' ||
        item.status === 'LIVE_FAILED';
      const isFailed = item.status === 'DEMO_FAILED' || item.status === 'LIVE_FAILED';

      const matchesFilter =
        statusFilter === 'ALL' ||
        (statusFilter === 'LIVE' && isLiveRecord) ||
        (statusFilter === 'DEMO' && !isLiveRecord) ||
        (statusFilter === 'FAILED' && isFailed);

      const normalizedQuery = searchQuery.trim().toLowerCase();
      const sigOrPlaceholder = (item.txSignature ?? item.txHashPlaceholder).toLowerCase();
      const matchesQuery =
        !normalizedQuery ||
        item.question.toLowerCase().includes(normalizedQuery) ||
        sigOrPlaceholder.includes(normalizedQuery) ||
        (item.requestId ?? '').toLowerCase().includes(normalizedQuery) ||
        (item.payerWallet ?? '').toLowerCase().includes(normalizedQuery) ||
        item.voiceName.toLowerCase().includes(normalizedQuery);

      return matchesFilter && matchesQuery;
    });
  }, [transactions, statusFilter, searchQuery]);

  const metrics = useMemo(() => {
    const liveSettled = transactions.filter(
      (t) =>
        (t.status === 'LIVE_COMPLETED' || t.status === 'LIVE_FAILED') &&
        Boolean(t.txSignature)
    );
    const demoSettled = transactions.filter((t) => t.status === 'DEMO_COMPLETED');
    const liveVolume = liveSettled.reduce((sum, item) => sum + item.amountUsdc, 0);
    const demoVolume = demoSettled.reduce((sum, item) => sum + item.amountUsdc, 0);
    const totalAudioSec = [...liveSettled, ...demoSettled].reduce(
      (sum, item) => sum + item.durationSeconds,
      0
    );
    return {
      totalCount: transactions.length,
      liveSettledCount: liveSettled.length,
      demoSettledCount: demoSettled.length,
      liveVolume,
      demoVolume,
      totalAudioSec,
    };
  }, [transactions]);

  const handleCopyId = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedTxId(value);
      window.setTimeout(() => setCopiedTxId(null), 1600);
    } catch {
      // Ignore clipboard error
    }
  };

  const renderStatusPill = (tx: TransactionRecord) => {
    if (tx.status === 'LIVE_COMPLETED') {
      return (
        <span className="inline-flex items-center gap-1.5 border border-accent/60 bg-accent-muted px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-accent">
          <span className="h-1.5 w-1.5 bg-accent" />
          ON-CHAIN · CONFIRMED (DEVNET)
        </span>
      );
    }
    if (tx.status === 'LIVE_FAILED') {
      return (
        <span className="inline-flex items-center gap-1.5 border border-signal-crimson/50 bg-signal-crimson/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-signal-crimson">
          <span className="h-1.5 w-1.5 bg-signal-crimson" />
          ON-CHAIN SETTLED · AI ERROR
        </span>
      );
    }
    if (tx.status === 'DEMO_COMPLETED') {
      return (
        <span className="inline-flex items-center gap-1.5 border border-border bg-canvas-elevated px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-signal-amber">
          <span className="h-1.5 w-1.5 bg-signal-amber" />
          SIMULATED · DEMO RECEIPT
        </span>
      );
    }
    if (tx.status === 'DEMO_FAILED') {
      return (
        <span className="inline-flex items-center gap-1.5 border border-signal-crimson/40 bg-signal-crimson/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-signal-crimson">
          <span className="h-1.5 w-1.5 bg-signal-crimson" />
          DEMO · ABORTED
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 border border-signal-amber/40 bg-signal-amber/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-signal-amber">
        <span className="h-1.5 w-1.5 bg-signal-amber" />
        DEMO · PENDING
      </span>
    );
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      {/* Editorial Ledger Header */}
      <div className="border-b border-border pb-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.16em] text-accent">
              SOLANA DEVNET x402 V2 &amp; DEMO AUDIT STATEMENT
            </p>
            <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.025em] text-ink-primary sm:text-4xl">
              Transaction Ledger
            </h1>
            <p className="mt-1.5 text-xs text-ink-secondary">
              Separates verifiable Solana Devnet SPL USDC settlements from local DEMO simulations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {transactions.length > 0 ? (
              <button
                type="button"
                onClick={clearTransactions}
                className="inline-flex items-center gap-1.5 border border-border bg-canvas-elevated px-3 py-2 font-mono text-[11px] uppercase tracking-wider text-ink-secondary transition-colors hover:border-signal-crimson hover:text-signal-crimson"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear Log
              </button>
            ) : (
              <button
                type="button"
                onClick={restoreSeedTransactions}
                className="inline-flex items-center gap-1.5 border border-border bg-canvas-elevated px-3 py-2 font-mono text-[11px] uppercase tracking-wider text-ink-secondary transition-colors hover:border-border-strong hover:text-ink-primary"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restore Samples
              </button>
            )}

            <Link
              to="/app"
              className="inline-flex items-center gap-1.5 bg-accent px-4 py-2 font-display text-xs font-semibold uppercase tracking-wider text-canvas transition-colors hover:bg-accent-hover"
            >
              Ask Question
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* Summary Metrics Strip — Explicitly Separates Real Devnet Volume vs Simulated Volume */}
        <div className="mt-6 grid grid-cols-2 divide-x divide-border-subtle border border-border-subtle bg-canvas-elevated sm:grid-cols-4">
          <div className="px-4 py-3">
            <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
              On-Chain Settled
            </p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-accent">
              {metrics.liveSettledCount}{' '}
              <span className="text-[10px] font-normal text-ink-muted">
                ({formatUsdc(metrics.liveVolume)})
              </span>
            </p>
          </div>
          <div className="px-4 py-3">
            <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
              Simulated (Demo)
            </p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-signal-amber">
              {metrics.demoSettledCount}{' '}
              <span className="text-[10px] font-normal text-ink-muted">
                ({formatUsdc(metrics.demoVolume)})
              </span>
            </p>
          </div>
          <div className="border-t border-border-subtle px-4 py-3 sm:border-t-0">
            <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
              Total Entries
            </p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-ink-primary">
              {metrics.totalCount}
            </p>
          </div>
          <div className="border-t border-border-subtle px-4 py-3 sm:border-t-0">
            <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
              Synthesized Audio
            </p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-ink-primary">
              {formatDuration(metrics.totalAudioSec)}
            </p>
          </div>
        </div>
      </div>

      {/* Explicit Provenance Notice */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-l-2 border-accent bg-canvas-elevated px-4 py-3 font-mono text-xs text-ink-secondary">
        <span>
          <strong className="text-accent">LEDGER PROVENANCE //</strong> Entries marked{' '}
          <strong className="text-accent">ON-CHAIN · CONFIRMED (DEVNET)</strong> carry verifiable
          Solana Devnet transaction signatures, mint, payer, merchant, and request IDs. Entries
          marked <strong className="text-signal-amber">SIMULATED · DEMO RECEIPT</strong> are local
          non-blockchain simulations.
        </span>
      </div>

      {/* Search & Filter Controls */}
      <div className="mt-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search prompt, tx signature, payer wallet, or request ID..."
            className="w-full border border-border bg-canvas-elevated py-2 pl-9 pr-3 text-xs text-ink-primary placeholder:text-ink-muted focus:border-accent focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { value: 'ALL', label: 'All' },
              { value: 'LIVE', label: 'On-Chain (Devnet)' },
              { value: 'DEMO', label: 'Simulated (Demo)' },
              { value: 'FAILED', label: 'Failed / Aborted' },
            ] as { value: LedgerFilter; label: string }[]
          ).map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setStatusFilter(tab.value)}
              className={`px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider transition-colors ${
                statusFilter === tab.value
                  ? 'border border-accent bg-accent-muted text-accent'
                  : 'border border-border-subtle bg-canvas-elevated text-ink-muted hover:text-ink-primary'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Statement Rows or Empty State */}
      {filteredTransactions.length === 0 ? (
        <div className="mt-8 border border-border bg-canvas-elevated px-6 py-16 text-center">
          <p className="font-mono text-xs uppercase tracking-[0.16em] text-ink-muted">
            00 MATCHING ENTRIES
          </p>
          <h2 className="mt-2 font-display text-xl font-semibold text-ink-primary">
            {transactions.length === 0 ? 'Ledger is empty' : 'No matching ledger entries'}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-ink-secondary">
            {transactions.length === 0
              ? 'Dispatch a question in the Audio Studio to record a Solana Devnet x402 settlement or simulated DEMO receipt.'
              : 'No entries match your active search query or ledger filter.'}
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {transactions.length === 0 ? (
              <>
                <button
                  type="button"
                  onClick={restoreSeedTransactions}
                  className="border border-border bg-canvas px-4 py-2.5 font-mono text-xs uppercase tracking-wider text-ink-primary hover:border-border-strong"
                >
                  Restore Demo Samples
                </button>
                <Link
                  to="/app"
                  className="bg-accent px-4 py-2.5 font-display text-xs font-semibold uppercase tracking-wider text-canvas hover:bg-accent-hover"
                >
                  Open Studio
                </Link>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('ALL');
                }}
                className="border border-border bg-canvas px-4 py-2 font-mono text-xs uppercase tracking-wider text-ink-primary hover:border-accent"
              >
                Reset Filters
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-6 divide-y divide-border border-y border-border">
          {filteredTransactions.map((tx) => {
            const isExpanded = expandedId === tx.id;
            const isLiveOnChain =
              (tx.mode === 'LIVE' ||
                tx.status === 'LIVE_COMPLETED' ||
                tx.status === 'LIVE_FAILED') &&
              Boolean(tx.txSignature);
            const displayRef = tx.txSignature ?? tx.txHashPlaceholder;

            return (
              <div key={tx.id} className="py-5 transition-colors">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      {renderStatusPill(tx)}
                      <span className="font-mono text-[11px] text-ink-muted">
                        {formatDateTime(tx.createdAt)}
                      </span>
                      {tx.requestId && (
                        <span className="font-mono text-[10px] text-ink-muted">
                          REQ: {truncateAddress(tx.requestId, 8, 4)}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : tx.id)}
                      className="group flex w-full items-start justify-between gap-3 text-left"
                    >
                      <span className="font-display text-base font-medium leading-snug text-ink-primary transition-colors group-hover:text-accent">
                        {tx.question}
                      </span>
                      <ChevronDown
                        className={`mt-1 h-4 w-4 shrink-0 text-ink-muted transition-transform ${
                          isExpanded ? 'rotate-180 text-accent' : ''
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex shrink-0 items-baseline justify-between gap-4 sm:flex-col sm:items-end sm:gap-1">
                    <span className="font-mono text-sm font-semibold text-ink-primary">
                      {tx.status === 'DEMO_COMPLETED' ||
                      tx.status === 'LIVE_COMPLETED' ||
                      tx.status === 'LIVE_FAILED'
                        ? formatUsdc(tx.amountUsdc)
                        : '0.00 USDC'}
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                      {isLiveOnChain ? 'On-Chain SPL USDC' : `Sim Quote ${formatUsdc(tx.amountUsdc)}`}
                    </span>
                  </div>
                </div>

                {/* Metadata & Signature / Placeholder Reference Strip */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-ink-muted">
                  <div className="flex flex-wrap items-center gap-3">
                    <span>{formatNetworkLabel(tx.network)}</span>
                    <span>/</span>
                    <span>
                      Voice:{' '}
                      <strong className="font-normal text-ink-secondary">{tx.voiceName}</strong>
                      {tx.durationSeconds > 0 ? ` (${formatDuration(tx.durationSeconds)})` : ''}
                    </span>
                  </div>

                  <div className="flex min-w-0 items-center gap-2">
                    {isLiveOnChain ? (
                      <a
                        href={`https://explorer.solana.com/tx/${tx.txSignature}?cluster=devnet`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 truncate text-accent hover:underline"
                      >
                        <span>Solana TX: {truncateAddress(tx.txSignature!, 10, 6)}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    ) : (
                      <span className="truncate text-ink-secondary">
                        Sim Placeholder: {truncateAddress(tx.txHashPlaceholder, 8, 5)}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCopyId(displayRef)}
                      title={
                        isLiveOnChain
                          ? 'Copy verifiable Solana transaction signature'
                          : 'Copy simulated placeholder reference'
                      }
                      aria-label="Copy transaction reference"
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center border border-border bg-canvas-elevated text-ink-secondary hover:border-accent hover:text-ink-primary"
                    >
                      {copiedTxId === displayRef ? (
                        <Check className="h-3 w-3 text-accent" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Expandable On-Chain Metadata + Briefing Detail */}
                {isExpanded && (
                  <div className="mt-4 space-y-4 border-l-2 border-accent bg-canvas-elevated p-4 animate-reveal-up">
                    {isLiveOnChain && (
                      <div className="grid gap-2 border border-border-subtle bg-canvas p-3 font-mono text-[11px] sm:grid-cols-2">
                        <div>
                          <span className="text-ink-muted">Solana Signature:</span>{' '}
                          <span className="break-all text-accent">{tx.txSignature}</span>
                        </div>
                        <div>
                          <span className="text-ink-muted">Request ID:</span>{' '}
                          <span className="text-ink-primary">{tx.requestId ?? '—'}</span>
                        </div>
                        <div>
                          <span className="text-ink-muted">Payer Wallet:</span>{' '}
                          <span className="text-ink-primary">
                            {tx.payerWallet ? truncateAddress(tx.payerWallet, 10, 8) : '—'}
                          </span>
                        </div>
                        <div>
                          <span className="text-ink-muted">Merchant Wallet:</span>{' '}
                          <span className="text-ink-primary">
                            {tx.merchantWallet ? truncateAddress(tx.merchantWallet, 10, 8) : '—'}
                          </span>
                        </div>
                        <div>
                          <span className="text-ink-muted">USDC Mint:</span>{' '}
                          <span className="text-ink-primary">
                            {tx.tokenMint
                              ? truncateAddress(tx.tokenMint, 10, 8)
                              : '4zMMC9...ncDU'}
                          </span>
                        </div>
                        <div>
                          <span className="text-ink-muted">Chain (CAIP-2):</span>{' '}
                          <span className="text-ink-primary">
                            {tx.caip2Network ?? 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1'}
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="space-y-3">
                      <p className="text-xs font-medium leading-relaxed text-ink-primary">
                        {tx.answerSummary}
                      </p>
                      {tx.answerBody?.map((para, idx) => (
                        <p key={idx} className="text-xs leading-relaxed text-ink-secondary">
                          {para}
                        </p>
                      ))}
                    </div>

                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          navigate('/app', { state: { prefillQuestion: tx.question } })
                        }
                        className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-accent hover:text-accent-hover"
                      >
                        <span>Load Question in Studio</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
