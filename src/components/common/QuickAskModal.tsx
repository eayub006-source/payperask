import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CornerDownLeft, Search, X } from 'lucide-react';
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
      aria-label="Quick Ask"
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#05040a]/70 px-4 pt-[12vh] backdrop-blur-md"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="surface w-full max-w-2xl animate-reveal-up overflow-hidden rounded-3xl !bg-canvas-elevated/95 shadow-[0_40px_120px_-30px_rgba(124,58,237,0.45)]">
        {/* Input */}
        <form onSubmit={handleFormSubmit} className="border-b border-white/[0.06]">
          <div className="flex items-center gap-3 px-5 py-4">
            <Search className="h-5 w-5 shrink-0 text-ink-muted" />
            <input
              ref={inputRef}
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Ask anything, or search the prompt library…"
              className="w-full bg-transparent text-base text-ink-primary placeholder:text-ink-muted focus:outline-none"
            />
            {draft.trim() ? (
              <button type="submit" className="btn-primary btn-sm shrink-0">
                Open in studio
                <ArrowRight className="h-3 w-3" />
              </button>
            ) : (
              <span className="chip chip-neutral shrink-0 font-mono">
                {formatUsdc(QUESTION_PRICE_USDC)}
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Quick Ask"
              className="icon-btn h-7 w-7 border-transparent bg-transparent"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </form>

        {/* Suggestions */}
        <div className="p-2">
          <p className="px-3 pb-1.5 pt-2 text-xs text-ink-muted">Suggested questions</p>
          {filteredPrompts.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-ink-muted">
              No matching prompts. Press Enter to ask your own question.
            </p>
          ) : (
            filteredPrompts.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => launchWithQuestion(item.question)}
                className="group flex w-full items-start justify-between gap-4 rounded-2xl px-3 py-3 text-left transition-colors hover:bg-white/[0.05]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-ink-primary">{item.label}</span>
                    <span className="chip chip-neutral !py-0 text-[10px]">{item.category}</span>
                  </div>
                  <p className="mt-1 truncate text-xs text-ink-muted">{item.question}</p>
                </div>
                <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-ink-muted opacity-0 transition-all group-hover:translate-x-0.5 group-hover:text-accent group-hover:opacity-100" />
              </button>
            ))
          )}
        </div>

        {/* Footer legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] bg-black/20 px-5 py-3 text-[11px] text-ink-muted">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <kbd className="kbd">
                <CornerDownLeft className="h-2.5 w-2.5" />
              </kbd>
              Open in studio
            </span>
            <span className="inline-flex items-center gap-1.5">
              <kbd className="kbd">Esc</kbd>
              Close
            </span>
          </div>
          <div className="hidden items-center gap-1 sm:flex">
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate('/history');
              }}
              className="btn-ghost !px-2 !py-1 text-[11px]"
            >
              Ledger
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate('/settings');
              }}
              className="btn-ghost !px-2 !py-1 text-[11px]"
            >
              Settings
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
