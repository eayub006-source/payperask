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
  ShieldCheck,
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
        <span className="chip chip-success">
          <span className="dot bg-signal-mint" />
          Confirmed on-chain · Devnet
        </span>
      );
    }
    if (tx.status === 'LIVE_FAILED') {
      return (
        <span className="chip chip-danger">
          <span className="dot bg-signal-crimson" />
          Settled on-chain · AI error
        </span>
      );
    }
    if (tx.status === 'DEMO_COMPLETED') {
      return (
        <span className="chip chip-demo">
          <span className="dot bg-signal-amber" />
          DEMO · simulated receipt
        </span>
      );
    }
    if (tx.status === 'DEMO_FAILED') {
      return (
        <span className="chip chip-danger">
          <span className="dot bg-signal-crimson" />
          DEMO · failed (0.00 USDC)
        </span>
      );
    }
    return (
      <span className="chip chip-demo">
        <span className="dot bg-signal-amber" />
        DEMO · pending
      </span>
    );
  };

  const FILTERS: { value: LedgerFilter; label: string }[] = [
    { value: 'ALL', label: 'All' },
    { value: 'LIVE', label: 'On-chain' },
    { value: 'DEMO', label: 'Simulated' },
    { value: 'FAILED', label: 'Failed' },
  ];

  return (
    <div className="relative">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-[72px] h-[480px] overflow-hidden"
      >
        <div className="glow absolute left-1/2 top-[-160px] h-[560px] w-[1100px] -translate-x-1/2 opacity-60" />
      </div>

      <div className="relative mx-auto max-w-5xl px-4 pb-20 pt-8 sm:px-6 sm:pt-12">
        {/* Header */}
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div>
            <span className="eyebrow">Ledger · Solana Devnet x402 &amp; demo</span>
            <h1 className="mt-4 font-display text-4xl font-light tracking-[-0.04em] text-ink-primary sm:text-5xl">
              Transaction ledger
            </h1>
            <p className="mt-3 max-w-lg text-sm text-ink-muted">
              Verifiable Solana Devnet USDC settlements, kept separate from local demo simulations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {transactions.length > 0 ? (
              <button type="button" onClick={clearTransactions} className="btn-secondary btn-sm hover:!border-signal-crimson/50 hover:!text-signal-crimson">
                <Trash2 className="h-3.5 w-3.5" />
                Clear log
              </button>
            ) : (
              <button type="button" onClick={restoreSeedTransactions} className="btn-secondary btn-sm">
                <RotateCcw className="h-3.5 w-3.5" />
                Restore samples
              </button>
            )}

            <Link to="/app" className="btn-primary btn-sm">
              Ask a question
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* Summary metrics */}
        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="surface rounded-2xl p-4">
            <p className="label">On-chain settled</p>
            <p className="mt-2 font-display text-2xl font-light tabular-nums text-ink-primary">
              {metrics.liveSettledCount}
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-accent">
              {formatUsdc(metrics.liveVolume)} real
            </p>
          </div>
          <div className="surface rounded-2xl p-4">
            <p className="label">Simulated runs</p>
            <p className="mt-2 font-display text-2xl font-light tabular-nums text-ink-primary">
              {metrics.demoSettledCount}
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-signal-amber">
              0.00 USDC real ({formatUsdc(metrics.demoVolume)} sim)
            </p>
          </div>
          <div className="surface rounded-2xl p-4">
            <p className="label">Browser entries</p>
            <p className="mt-2 font-display text-2xl font-light tabular-nums text-ink-primary">
              {metrics.totalCount}
            </p>
            <p className="mt-0.5 text-[11px] text-ink-muted">localStorage log</p>
          </div>
          <div className="surface rounded-2xl p-4">
            <p className="label">Audio generated</p>
            <p className="mt-2 font-display text-2xl font-light tabular-nums text-ink-primary">
              {formatDuration(metrics.totalAudioSec)}
            </p>
            <p className="mt-0.5 text-[11px] text-ink-muted">total length</p>
          </div>
        </div>

        {/* Provenance & localStorage notice */}
        <div className="mt-3 flex items-start gap-3 rounded-2xl border border-accent/15 bg-accent/[0.04] px-4 py-3.5 text-xs leading-relaxed text-ink-secondary">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <p>
            <strong className="text-ink-primary">Browser-local provenance log:</strong> This view is
            stored in your browser&apos;s <code className="font-mono text-ink-primary">localStorage</code>{' '}
            and is not an independent blockchain indexer. Entries marked{' '}
            <span className="font-medium text-signal-mint">Confirmed on-chain</span> link directly to
            Solana Explorer (<code className="font-mono">?cluster=devnet</code>) for independent
            verification, whereas <span className="font-medium text-signal-amber">DEMO</span> entries
            represent local simulations (<code className="font-mono">0.00 USDC</code> real charge, no
            on-chain transfer).
          </p>
        </div>

        {/* Search & filters */}
        <div className="mt-8 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="relative max-w-md flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search question, signature, wallet or request ID"
              aria-label="Search ledger"
              className="input rounded-full pl-10"
            />
          </div>

          <div role="group" aria-label="Filter ledger" className="segmented self-start overflow-x-auto sm:self-auto">
            {FILTERS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                aria-pressed={statusFilter === tab.value}
                onClick={() => setStatusFilter(tab.value)}
                className={`segmented-item ${statusFilter === tab.value ? 'segmented-item-active' : ''}`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Rows or empty state */}
        {filteredTransactions.length === 0 ? (
          <div className="surface mt-6 rounded-3xl px-6 py-16 text-center">
            <span className="icon-tile-muted mx-auto h-12 w-12">
              <Search className="h-5 w-5" />
            </span>
            <h2 className="mt-5 text-lg font-medium text-ink-primary">
              {transactions.length === 0 ? 'Your ledger is empty' : 'No matching entries'}
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-muted">
              {transactions.length === 0
                ? 'Ask a question in the studio to record a Solana Devnet x402 settlement or a simulated demo receipt.'
                : 'Nothing matches your search or filter.'}
            </p>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              {transactions.length === 0 ? (
                <>
                  <button type="button" onClick={restoreSeedTransactions} className="btn-secondary btn-sm">
                    Restore demo samples
                  </button>
                  <Link to="/app" className="btn-primary btn-sm">
                    Open the studio
                  </Link>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('ALL');
                  }}
                  className="btn-secondary btn-sm"
                >
                  Reset filters
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="surface mt-6 divide-y divide-white/[0.05] overflow-hidden rounded-3xl">
            {filteredTransactions.map((tx) => {
              const isExpanded = expandedId === tx.id;
              const isLiveOnChain =
                (tx.mode === 'LIVE' ||
                  tx.status === 'LIVE_COMPLETED' ||
                  tx.status === 'LIVE_FAILED') &&
                Boolean(tx.txSignature);
              const displayRef = tx.txSignature ?? tx.txHashPlaceholder;

              return (
                <div
                  key={tx.id}
                  className={`px-5 py-5 transition-colors sm:px-6 ${isExpanded ? 'bg-white/[0.02]' : ''}`}
                >
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div className="min-w-0 flex-1 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        {renderStatusPill(tx)}
                        <span className="text-xs text-ink-muted">{formatDateTime(tx.createdAt)}</span>
                        {tx.requestId && (
                          <span className="font-mono text-[10px] text-ink-muted">
                            req {truncateAddress(tx.requestId, 8, 4)}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : tx.id)}
                        aria-expanded={isExpanded}
                        className="group flex w-full items-start justify-between gap-3 text-left"
                      >
                        <span className="text-base leading-snug text-ink-primary transition-colors group-hover:text-accent">
                          {tx.question}
                        </span>
                        <ChevronDown
                          className={`mt-1 h-4 w-4 shrink-0 text-ink-muted transition-transform duration-300 ${
                            isExpanded ? 'rotate-180 text-accent' : ''
                          }`}
                        />
                      </button>
                    </div>

                    <div className="flex shrink-0 items-baseline justify-between gap-4 sm:flex-col sm:items-end sm:gap-1">
                      <span
                        className={`font-mono text-sm ${
                          isLiveOnChain ? 'text-ink-primary' : 'text-signal-amber'
                        }`}
                      >
                        {isLiveOnChain ? formatUsdc(tx.amountUsdc) : '0.00 USDC real'}
                      </span>
                      <span className="text-[11px] text-ink-muted">
                        {isLiveOnChain
                          ? 'On-chain Devnet USDC'
                          : `Simulated quote ${formatUsdc(tx.amountUsdc)}`}
                      </span>
                    </div>
                  </div>

                  {/* Meta & reference */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                    <div className="flex flex-wrap items-center gap-2">
                      <span>{formatNetworkLabel(tx.network)}</span>
                      <span className="text-white/15">•</span>
                      <span>
                        Voice <span className="text-ink-secondary">{tx.voiceName}</span>
                        {tx.durationSeconds > 0 ? ` · ${formatDuration(tx.durationSeconds)}` : ''}
                      </span>
                    </div>

                    <div className="flex min-w-0 items-center gap-2">
                      {isLiveOnChain ? (
                        <a
                          href={`https://explorer.solana.com/tx/${tx.txSignature}?cluster=devnet`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 truncate font-mono text-[11px] text-accent hover:underline"
                        >
                          <span>{truncateAddress(tx.txSignature!, 10, 6)}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      ) : (
                        <span className="truncate font-mono text-[11px] text-ink-secondary">
                          {truncateAddress(tx.txHashPlaceholder, 8, 5)}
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
                        className="icon-btn h-7 w-7"
                      >
                        {copiedTxId === displayRef ? (
                          <Check className="h-3 w-3 text-accent" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Expanded detail */}
                  {isExpanded && (
                    <div className="surface-inset mt-4 animate-reveal-up space-y-4 rounded-2xl p-4 sm:p-5">
                      {isLiveOnChain ? (
                        <dl className="grid gap-x-6 gap-y-2.5 text-xs sm:grid-cols-2">
                          {[
                            { k: 'Solana signature', v: tx.txSignature, accent: true, full: true },
                            {
                              k: 'Settlement status',
                              v:
                                tx.status === 'LIVE_FAILED'
                                  ? 'Confirmed on Solana Devnet · Post-settlement AI error'
                                  : 'Confirmed on Solana Devnet (x402 PAYMENT-RESPONSE)',
                            },
                            { k: 'Timestamp', v: formatDateTime(tx.createdAt) },
                            { k: 'Amount settled', v: `${formatUsdc(tx.amountUsdc)} (SPL USDC)` },
                            { k: 'Request ID', v: tx.requestId ?? '—' },
                            {
                              k: 'Payer wallet',
                              v: tx.payerWallet ? truncateAddress(tx.payerWallet, 10, 8) : '—',
                            },
                            {
                              k: 'Merchant recipient',
                              v: tx.merchantWallet ? truncateAddress(tx.merchantWallet, 10, 8) : '—',
                            },
                            {
                              k: 'USDC mint',
                              v: tx.tokenMint ? truncateAddress(tx.tokenMint, 10, 8) : '4zMMC9...ncDU',
                            },
                            {
                              k: 'Chain (CAIP-2)',
                              v: tx.caip2Network ?? 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1',
                            },
                          ].map((row) => (
                            <div key={row.k} className={row.full ? 'sm:col-span-2' : ''}>
                              <dt className="text-ink-muted">{row.k}</dt>
                              <dd
                                className={`mt-0.5 break-all font-mono text-[11px] ${
                                  row.accent ? 'text-accent' : 'text-ink-primary'
                                }`}
                              >
                                {row.v}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      ) : (
                        <dl className="grid gap-x-6 gap-y-2.5 text-xs sm:grid-cols-2">
                          {[
                            {
                              k: 'Simulated reference',
                              v: tx.txHashPlaceholder,
                              full: true,
                            },
                            {
                              k: 'Real charge',
                              v: `0.00 USDC (${formatUsdc(tx.amountUsdc)} simulated quote)`,
                              amber: true,
                            },
                            {
                              k: 'On-chain transfer',
                              v: 'None (simulated off-chain demo receipt)',
                            },
                            { k: 'Timestamp', v: formatDateTime(tx.createdAt) },
                            { k: 'Storage scope', v: 'Browser localStorage only' },
                          ].map((row) => (
                            <div key={row.k} className={row.full ? 'sm:col-span-2' : ''}>
                              <dt className="text-ink-muted">{row.k}</dt>
                              <dd
                                className={`mt-0.5 break-all font-mono text-[11px] ${
                                  row.amber ? 'text-signal-amber' : 'text-ink-primary'
                                }`}
                              >
                                {row.v}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      )}

                      <div className="space-y-3 border-t border-white/[0.05] pt-4">
                        <p className="text-sm leading-relaxed text-ink-primary">{tx.answerSummary}</p>
                        {tx.answerBody?.map((para, idx) => (
                          <p key={idx} className="text-sm leading-relaxed text-ink-muted">
                            {para}
                          </p>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => navigate('/app', { state: { prefillQuestion: tx.question } })}
                        className="inline-flex items-center gap-1 text-sm font-medium text-accent transition-colors hover:text-accent-hover"
                      >
                        Load this question in the studio
                        <ArrowUpRight className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
