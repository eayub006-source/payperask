import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Search, Terminal, X } from 'lucide-react';
import { CURATED_PROMPTS } from '../../data/mockData';
import { formatUsdc, QUESTION_PRICE_USDC } from '../../utils/format';

interface QuickAskModalProps {
  open: boolean;
  onClose: () => void;
}

export const QuickAskModal: React.FC<QuickAskModalProps> = ({ open, onClose }) => {
  const navigate = useNavigate();
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setDraft('');
      const timer = window.setTimeout(() => inputRef.current?.focus(), 40);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const filteredPrompts = CURATED_PROMPTS.filter(
    (p) =>
      !draft.trim() ||
      p.label.toLowerCase().includes(draft.toLowerCase()) ||
      p.question.toLowerCase().includes(draft.toLowerCase()) ||
      p.category.toLowerCase().includes(draft.toLowerCase())
  ).slice(0, 5);

  const launchWithQuestion = (questionText: string) => {
    const trimmed = questionText.trim();
    onClose();
    if (trimmed) {
      navigate('/app', { state: { prefillQuestion: trimmed } });
    } else {
      navigate('/app');
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (draft.trim()) {
      launchWithQuestion(draft);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quick Ask Console"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 px-4 pt-[12vh] backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl border border-border-strong bg-canvas-elevated shadow-2xl animate-reveal-up">
        {/* Input bar */}
        <form onSubmit={handleFormSubmit} className="border-b border-border">
          <div className="flex items-center justify-between border-b border-border-subtle px-4 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
            <span className="inline-flex items-center gap-2">
              <Terminal className="h-3 w-3 text-accent" />
              QUICK ASK DISPATCH
            </span>
            <span className="text-accent">{formatUsdc(QUESTION_PRICE_USDC)} / QUERY</span>
          </div>

          <div className="flex items-center gap-3 px-4 py-3.5">
            <Search className="h-4 w-4 shrink-0 text-ink-muted" />
            <input
              ref={inputRef}
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Type any question or filter curated prompts..."
              className="w-full bg-transparent text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none"
            />
            {draft.trim() && (
              <button
                type="submit"
                className="inline-flex shrink-0 items-center gap-1.5 bg-accent px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-canvas transition-colors hover:bg-accent-hover"
              >
                Open
                <ArrowRight className="h-3 w-3" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Quick Ask"
              className="p-1 text-ink-muted hover:text-ink-primary"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </form>

        {/* Prompt suggestions */}
        <div className="divide-y divide-border-subtle">
          <div className="px-4 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
            Curated Briefings
          </div>
          {filteredPrompts.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => launchWithQuestion(item.question)}
              className="group flex w-full items-start justify-between gap-4 px-4 py-3 text-left transition-colors hover:bg-canvas-panel"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-accent">
                    {item.category}
                  </span>
                  <span className="text-xs font-medium text-ink-primary">{item.label}</span>
                </div>
                <p className="mt-1 truncate text-xs text-ink-secondary">{item.question}</p>
              </div>
              <ArrowRight className="mt-1 h-3.5 w-3.5 shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5 group-hover:text-accent" />
            </button>
          ))}
        </div>

        {/* Shortcut legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-canvas px-4 py-2.5 font-mono text-[10px] text-ink-muted">
          <div className="flex flex-wrap items-center gap-4">
            <span>
              <kbd className="border border-border px-1.5 py-0.5 text-ink-secondary">Enter</kbd> Load
              in Studio
            </span>
            <span>
              <kbd className="border border-border px-1.5 py-0.5 text-ink-secondary">Esc</kbd>{' '}
              Dismiss
            </span>
          </div>
          <div className="hidden sm:flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate('/history');
              }}
              className="hover:text-ink-primary"
            >
              Ledger →
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate('/settings');
              }}
              className="hover:text-ink-primary"
            >
              Settings →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
