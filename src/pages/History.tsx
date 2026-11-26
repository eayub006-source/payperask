import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Copy,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { useApp } from '../hooks/useAppContext';
import { TransactionRecord, TransactionStatus } from '../types';
import {
  formatDateTime,
  formatDuration,
  formatNetworkLabel,
  formatUsdc,
  truncateAddress,
} from '../utils/format';

type StatusFilter = 'ALL' | TransactionStatus;

export const History: React.FC = () => {
  const navigate = useNavigate();
  const { transactions, clearTransactions, restoreSeedTransactions } = useApp();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedTxId, setCopiedTxId] = useState<string | null>(null);

  const filteredTransactions = useMemo(() => {
    return transactions.filter((item) => {
      const matchesStatus = statusFilter === 'ALL' || item.status === statusFilter;
      const normalizedQuery = searchQuery.trim().toLowerCase();
      const matchesQuery =
        !normalizedQuery ||
        item.question.toLowerCase().includes(normalizedQuery) ||
        item.txHashPlaceholder.toLowerCase().includes(normalizedQuery) ||
        item.voiceName.toLowerCase().includes(normalizedQuery);

      return matchesStatus && matchesQuery;
    });
  }, [transactions, statusFilter, searchQuery]);

  const metrics = useMemo(() => {
    const settled = transactions.filter((t) => t.status === 'DEMO_COMPLETED');
    const volume = settled.reduce((sum, item) => sum + item.amountUsdc, 0);
    const totalAudioSec = settled.reduce((sum, item) => sum + item.durationSeconds, 0);
    return {
      totalCount: transactions.length,
      settledCount: settled.length,
      volume,
      totalAudioSec,
    };
  }, [transactions]);

  const handleCopyId = async (txPlaceholder: string) => {
    try {
      await navigator.clipboard.writeText(txPlaceholder);
      setCopiedTxId(txPlaceholder);
      window.setTimeout(() => setCopiedTxId(null), 1600);
    } catch {
      // Ignore clipboard error
    }
  };

  const renderStatusPill = (tx: TransactionRecord) => {
    if (tx.status === 'DEMO_COMPLETED') {
      return (
        <span className="inline-flex items-center gap-1.5 border border-accent/40 bg-accent-muted px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-accent">
          <span className="h-1.5 w-1.5 bg-accent" />
          DEMO · SETTLED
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
              SIMULATED x402 STATEMENT
            </p>
            <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.025em] text-ink-primary sm:text-4xl">
              Transaction Ledger
            </h1>
            <p className="mt-1.5 text-xs text-ink-secondary">
              Local audit statement of simulated questions, 0.20 USDC quotes, and placeholder
              settlement references.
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

        {/* Summary Metrics Strip */}
        <div className="mt-6 grid grid-cols-2 divide-x divide-border-subtle border border-border-subtle bg-canvas-elevated sm:grid-cols-4">
          <div className="px-4 py-3">
            <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
              Total Entries
            </p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-ink-primary">
              {metrics.totalCount}
            </p>
          </div>
          <div className="px-4 py-3">
            <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
              Settled (Demo)
            </p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-ink-primary">
              {metrics.settledCount}
            </p>
          </div>
          <div className="border-t border-border-subtle px-4 py-3 sm:border-t-0">
            <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
              Simulated Volume
            </p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-accent">
              {formatUsdc(metrics.volume)}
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

      {/* Explicit DEMO Notice */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-l-2 border-signal-amber bg-canvas-elevated px-4 py-3 font-mono text-xs text-ink-secondary">
        <span>
          <strong className="text-signal-amber">DEMO LEDGER //</strong> Every entry below is a
          local simulation. Reference IDs are non-verifiable placeholders—not on-chain Solana
          signatures.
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
            placeholder="Search prompt, voice channel, or reference ID..."
            className="w-full border border-border bg-canvas-elevated py-2 pl-9 pr-3 text-xs text-ink-primary placeholder:text-ink-muted focus:border-accent focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { value: 'ALL', label: 'All' },
              { value: 'DEMO_COMPLETED', label: 'Settled (Demo)' },
              { value: 'DEMO_FAILED', label: 'Aborted' },
            ] as { value: StatusFilter; label: string }[]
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
            {transactions.length === 0 ? 'Demo ledger is empty' : 'No matching ledger entries'}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-ink-secondary">
            {transactions.length === 0
              ? 'Dispatch a question in the Audio Studio to record a simulated x402 settlement, or restore the sample transactions.'
              : 'No simulated entries match your active search query or status filter.'}
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {transactions.length === 0 ? (
              <>
                <button
                  type="button"
                  onClick={restoreSeedTransactions}
                  className="border border-border bg-canvas px-4 py-2.5 font-mono text-xs uppercase tracking-wider text-ink-primary hover:border-border-strong"
                >
                  Restore Sample Records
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
            return (
              <div key={tx.id} className="py-5 transition-colors">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      {renderStatusPill(tx)}
                      <span className="font-mono text-[11px] text-ink-muted">
                        {formatDateTime(tx.createdAt)}
                      </span>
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
                      {tx.status === 'DEMO_COMPLETED' ? formatUsdc(tx.amountUsdc) : '0.00 USDC'}
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                      Quote {formatUsdc(tx.amountUsdc)}
                    </span>
                  </div>
                </div>

                {/* Metadata & Placeholder Reference Strip */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-ink-muted">
                  <div className="flex flex-wrap items-center gap-3">
                    <span>{formatNetworkLabel(tx.network)}</span>
                    <span>/</span>
                    <span>
                      Voice: <strong className="font-normal text-ink-secondary">{tx.voiceName}</strong>
                      {tx.durationSeconds > 0 ? ` (${formatDuration(tx.durationSeconds)})` : ''}
                    </span>
                  </div>

                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-ink-secondary">
                      Placeholder ID: {truncateAddress(tx.txHashPlaceholder, 8, 5)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyId(tx.txHashPlaceholder)}
                      title="Copy placeholder transaction reference"
                      aria-label="Copy transaction ID placeholder"
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center border border-border bg-canvas-elevated text-ink-secondary hover:border-accent hover:text-ink-primary"
                    >
                      {copiedTxId === tx.txHashPlaceholder ? (
                        <Check className="h-3 w-3 text-accent" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Expandable Briefing Detail */}
                {isExpanded && (
                  <div className="mt-4 space-y-3 border-l-2 border-accent bg-canvas-elevated p-4 animate-reveal-up">
                    <p className="text-xs font-medium leading-relaxed text-ink-primary">
                      {tx.answerSummary}
                    </p>
                    {tx.answerBody?.map((para, idx) => (
                      <p key={idx} className="text-xs leading-relaxed text-ink-secondary">
                        {para}
                      </p>
                    ))}
                    <div className="pt-2">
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
