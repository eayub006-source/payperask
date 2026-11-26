import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, LogOut, RefreshCw, ShieldCheck, Wallet } from 'lucide-react';
import { useApp } from '../../hooks/useAppContext';
import { WalletProviderName } from '../../types';
import { formatNetworkLabel, formatUsdc, truncateAddress } from '../../utils/format';

const WALLET_OPTIONS: { name: WalletProviderName; tag: string }[] = [
  { name: 'Phantom', tag: 'SPL · DEVNET' },
  { name: 'Solflare', tag: 'x402 V2' },
  { name: 'Backpack', tag: 'DEVNET' },
];

interface WalletConnectButtonProps {
  compact?: boolean;
}

export const WalletConnectButton: React.FC<WalletConnectButtonProps> = ({ compact = false }) => {
  const { wallet, connectWallet, disconnectWallet, resetDemoBalance } = useApp();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleSelectProvider = async (provider: WalletProviderName) => {
    setOpen(false);
    await connectWallet(provider);
  };

  return (
    <div ref={containerRef} className="relative">
      {wallet.connected && wallet.address ? (
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="inline-flex items-center gap-2 border border-border bg-canvas-elevated px-2.5 sm:px-3 py-1.5 font-mono text-xs text-ink-primary transition-colors hover:border-border-strong hover:bg-canvas-panel"
        >
          <span className="h-1.5 w-1.5 bg-accent" />
          <span className="text-[11px]">{truncateAddress(wallet.address)}</span>
          {!compact && (
            <span className="hidden lg:inline border-l border-border pl-2 text-[11px] text-accent">
              {formatUsdc(wallet.usdcBalance)}
            </span>
          )}
          <ChevronDown className="h-3.5 w-3.5 text-ink-muted" />
        </button>
      ) : (
        <button
          type="button"
          disabled={wallet.connecting}
          onClick={() => setOpen((prev) => !prev)}
          className="inline-flex items-center gap-1.5 sm:gap-2 border border-border bg-canvas-elevated px-2.5 sm:px-3 py-1.5 text-xs font-medium text-ink-primary transition-colors hover:border-accent hover:bg-canvas-panel disabled:opacity-60"
        >
          <Wallet className="h-3.5 w-3.5 shrink-0 text-accent" />
          <span className="whitespace-nowrap">
            {wallet.connecting ? 'Connecting...' : compact ? 'Wallet' : 'Connect Wallet'}
          </span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
        </button>
      )}

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-[min(19rem,calc(100vw-1.5rem))] border border-border-strong bg-canvas-elevated p-4 shadow-2xl animate-reveal-up">
          {wallet.connected && wallet.address ? (
            <div className="space-y-3.5">
              <div className="flex items-start justify-between border-b border-border-subtle pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-display text-xs font-semibold text-ink-primary">
                      {wallet.providerName}
                    </span>
                    <span className="border border-border px-1.5 py-0.5 font-mono text-[10px] text-signal-amber">
                      DEMO
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-ink-secondary">
                    {truncateAddress(wallet.address, 6, 6)}
                  </p>
                </div>
                <span className="border border-border-subtle bg-canvas px-2 py-1 font-mono text-[10px] text-ink-secondary">
                  {formatNetworkLabel(wallet.network)}
                </span>
              </div>

              <div className="flex items-center justify-between border border-border-subtle bg-canvas px-3 py-2.5">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                    Demo Balance
                  </p>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-accent">
                    {formatUsdc(wallet.usdcBalance)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={resetDemoBalance}
                  title="Reset simulated Devnet USDC balance"
                  className="inline-flex items-center gap-1.5 border border-border px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-ink-secondary transition-colors hover:border-accent hover:text-ink-primary"
                >
                  <RefreshCw className="h-3 w-3" />
                  Top Up
                </button>
              </div>

              <p className="flex items-start gap-2 text-[11px] leading-relaxed text-ink-muted">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                Simulated adapter. Private keys are never stored and no real funds move.
              </p>

              <button
                type="button"
                onClick={async () => {
                  setOpen(false);
                  await disconnectWallet();
                }}
                className="flex w-full items-center justify-center gap-2 border border-border bg-canvas px-3 py-2 font-mono text-[11px] uppercase tracking-wider text-ink-secondary transition-colors hover:border-signal-crimson hover:text-signal-crimson"
              >
                <LogOut className="h-3.5 w-3.5" />
                Disconnect
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="border-b border-border-subtle pb-2.5">
                <p className="font-display text-xs font-semibold uppercase tracking-wider text-ink-primary">
                  Select Solana Adapter
                </p>
                <p className="mt-1 text-[11px] text-ink-muted">
                  Simulated Devnet connection for x402 V2 quotes.
                </p>
              </div>
              <div className="divide-y divide-border-subtle border border-border-subtle bg-canvas">
                {WALLET_OPTIONS.map((option) => (
                  <button
                    key={option.name}
                    type="button"
                    onClick={() => handleSelectProvider(option.name)}
                    className="flex w-full items-center justify-between px-3 py-2.5 text-left text-xs transition-colors hover:bg-canvas-panel"
                  >
                    <span className="font-medium text-ink-primary">{option.name}</span>
                    <span className="font-mono text-[10px] text-ink-muted">{option.tag}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
