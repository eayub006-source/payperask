import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  FlaskConical,
  Inbox,
  RotateCcw,
  Search,
  Trash2,
  XCircle,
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

  const totalDemoVolume = useMemo(() => {
    return transactions
      .filter((t) => t.status === 'DEMO_COMPLETED')
      .reduce((sum, item) => sum + item.amountUsdc, 0);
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

  const renderStatusBadge = (tx: TransactionRecord) => {
    if (tx.status === 'DEMO_COMPLETED') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md border border-accent/30 bg-accent-muted px-2 py-0.5 text-[11px] font-medium text-accent">
          <CheckCircle2 className="h-3 w-3" />
          DEMO · Settled
        </span>
      );
    }
    if (tx.status === 'DEMO_FAILED') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-[11px] font-medium text-red-300">
          <XCircle className="h-3 w-3" />
          DEMO · Not Settled
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-300">
        <AlertTriangle className="h-3 w-3" />
        DEMO · Pending
      </span>
    );
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      {/* Page header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-xs uppercase tracking-wider text-accent">
            Simulated x402 Ledger
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-primary sm:text-3xl">
            Transaction History
          </h1>
          <p className="mt-1.5 text-xs text-ink-secondary">
            Local audit log of simulated questions, payment quotes, and placeholder transaction IDs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {transactions.length > 0 ? (
            <button
              type="button"
              onClick={clearTransactions}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-canvas-elevated px-3 py-1.5 text-xs text-ink-secondary transition-colors hover:border-red-500/40 hover:text-red-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Demo Log
            </button>
          ) : (
            <button
              type="button"
              onClick={restoreSeedTransactions}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-canvas-elevated px-3 py-1.5 text-xs text-ink-secondary transition-colors hover:border-border-strong hover:text-ink-primary"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restore Sample Records
            </button>
          )}
          <Link
            to="/app"
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-1.5 text-xs font-semibold text-canvas transition-colors hover:bg-accent-hover"
          >
            Ask Question
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Explicit DEMO banner */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
        <div className="flex items-center gap-2.5">
          <FlaskConical className="h-4 w-4 shrink-0 text-amber-300" />
          <span>
            <strong>DEMO LEDGER:</strong> Every record below is a simulated local entry. Transaction
            IDs are placeholders—not on-chain Solana signatures.
          </span>
        </div>
        <span className="font-mono text-[11px] text-amber-300">
          Simulated Spend: {formatUsdc(totalDemoVolume)}
        </span>
      </div>

      {/* Filters */}
      <div className="mt-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by question, voice, or placeholder ID..."
            className="w-full rounded-lg border border-border bg-canvas-elevated py-2 pl-9 pr-3 text-xs text-ink-primary placeholder:text-ink-muted focus:border-border-strong focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { value: 'ALL', label: 'All' },
              { value: 'DEMO_COMPLETED', label: 'Settled (Demo)' },
              { value: 'DEMO_FAILED', label: 'Not Settled' },
            ] as { value: StatusFilter; label: string }[]
          ).map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setStatusFilter(tab.value)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                statusFilter === tab.value
                  ? 'border border-border bg-canvas-panel text-ink-primary'
                  : 'border border-transparent text-ink-muted hover:text-ink-secondary'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Records list or Empty State */}
      {filteredTransactions.length === 0 ? (
        <div className="mt-8 flex flex-col items-center justify-center rounded-2xl border border-border bg-canvas-elevated px-6 py-16 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-canvas text-ink-muted">
            <Inbox className="h-5 w-5" />
          </span>
          <h2 className="mt-4 text-sm font-semibold text-ink-primary">
            No demo transactions found
          </h2>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-ink-muted">
            {transactions.length === 0
              ? 'Your local demo ledger is empty. Submit a question in the workspace or restore the sample records.'
              : 'No simulated records match your current search or filter criteria.'}
          </p>
          <div className="mt-5 flex items-center gap-2.5">
            {transactions.length === 0 ? (
              <>
                <button
                  type="button"
                  onClick={restoreSeedTransactions}
                  className="rounded-lg border border-border bg-canvas px-3.5 py-2 text-xs font-medium text-ink-secondary hover:border-border-strong hover:text-ink-primary"
                >
                  Load Sample Demo Data
                </button>
                <Link
                  to="/app"
                  className="rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-canvas hover:bg-accent-hover"
                >
                  Ask a Question
                </Link>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('ALL');
                }}
                className="rounded-lg border border-border bg-canvas px-3.5 py-2 text-xs font-medium text-ink-secondary hover:text-ink-primary"
              >
                Reset Filters
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {filteredTransactions.map((tx) => {
            const isExpanded = expandedId === tx.id;
            return (
              <div
                key={tx.id}
                className="rounded-xl border border-border bg-canvas-elevated p-4 transition-colors hover:border-border-strong sm:p-5"
              >
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {renderStatusBadge(tx)}
                      <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
                        DEMO
                      </span>
                      <span className="text-xs text-ink-muted">
                        {formatDateTime(tx.createdAt)}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : tx.id)}
                      className="block text-left text-sm font-medium text-ink-primary hover:text-white"
                    >
                      {tx.question}
                    </button>
                  </div>

                  <div className="flex shrink-0 items-center gap-4 sm:flex-col sm:items-end sm:gap-1">
                    <span className="font-mono text-sm font-semibold text-ink-primary">
                      {tx.status === 'DEMO_COMPLETED' ? formatUsdc(tx.amountUsdc) : '0.00 USDC'}
                    </span>
                    <span className="text-[11px] text-ink-muted">
                      Quote: {formatUsdc(tx.amountUsdc)}
                    </span>
                  </div>
                </div>

                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3 text-[11px] text-ink-muted">
                  <div className="flex flex-wrap items-center gap-3">
                    <span>{formatNetworkLabel(tx.network)}</span>
                    <span>·</span>
                    <span>
                      Voice: <strong className="font-medium text-ink-secondary">{tx.voiceName}</strong>
                      {tx.durationSeconds > 0 ? ` (${formatDuration(tx.durationSeconds)})` : ''}
                    </span>
                  </div>

                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-mono text-ink-secondary">
                      Tx ID Placeholder: {truncateAddress(tx.txHashPlaceholder, 8, 5)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyId(tx.txHashPlaceholder)}
                      title="Copy placeholder ID"
                      aria-label="Copy transaction ID placeholder"
                      className="inline-flex h-6 w-6 items-center justify-center rounded border border-border bg-canvas text-ink-secondary hover:text-ink-primary"
                    >
                      {copiedTxId === tx.txHashPlaceholder ? (
                        <Check className="h-3 w-3 text-accent" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="mt-3.5 space-y-2 rounded-lg border border-border-subtle bg-canvas p-3.5 text-xs text-ink-secondary">
                    <p className="font-medium text-ink-primary">{tx.answerSummary}</p>
                    {tx.answerBody?.map((para, idx) => (
                      <p key={idx} className="leading-relaxed text-ink-muted">
                        {para}
                      </p>
                    ))}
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
