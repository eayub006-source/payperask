import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, LogOut, RefreshCw, ShieldCheck, Wallet } from 'lucide-react';
import { useApp } from '../../hooks/useAppContext';
import { WalletProviderName } from '../../types';
import { formatNetworkLabel, formatUsdc, truncateAddress } from '../../utils/format';

const WALLET_OPTIONS: { name: WalletProviderName; tag: string }[] = [
  { name: 'Phantom', tag: 'Solana SPL' },
  { name: 'Solflare', tag: 'x402 Ready' },
  { name: 'Backpack', tag: 'Devnet' },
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
          className="inline-flex items-center gap-2 rounded-lg border border-border bg-canvas-elevated px-3 py-1.5 text-xs font-medium text-ink-primary transition-colors hover:border-border-strong hover:bg-canvas-panel"
        >
          <span className="h-2 w-2 rounded-full bg-accent" />
          <span className="font-mono text-[12px]">{truncateAddress(wallet.address)}</span>
          {!compact && (
            <span className="hidden md:inline rounded bg-canvas-subtle px-1.5 py-0.5 font-mono text-[11px] text-ink-secondary">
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
          className="inline-flex items-center gap-1.5 sm:gap-2 rounded-lg border border-border bg-canvas-elevated px-2.5 sm:px-3 py-1.5 text-xs font-medium text-ink-primary transition-colors hover:border-accent/50 hover:bg-canvas-panel disabled:opacity-60"
        >
          <Wallet className="h-3.5 w-3.5 shrink-0 text-accent" />
          <span className="whitespace-nowrap">
            {wallet.connecting ? 'Connecting...' : compact ? 'Wallet' : 'Connect Wallet'}
          </span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
        </button>
      )}

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-[min(18rem,calc(100vw-1.5rem))] rounded-xl border border-border bg-canvas-elevated p-3 shadow-2xl">
          {wallet.connected && wallet.address ? (
            <div className="space-y-3">
              <div className="flex items-start justify-between border-b border-border-subtle pb-2.5">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-medium text-ink-primary">
                    <span>{wallet.providerName}</span>
                    <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                      DEMO
                    </span>
                  </div>
                  <p className="mt-0.5 font-mono text-[11px] text-ink-secondary">
                    {truncateAddress(wallet.address, 6, 6)}
                  </p>
                </div>
                <span className="rounded-md border border-border-subtle bg-canvas px-2 py-1 text-[11px] text-ink-secondary">
                  {formatNetworkLabel(wallet.network)}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-border-subtle bg-canvas px-3 py-2">
                <div>
                  <p className="text-[11px] text-ink-muted">Simulated Balance</p>
                  <p className="font-mono text-sm font-semibold text-ink-primary">
                    {formatUsdc(wallet.usdcBalance)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={resetDemoBalance}
                  title="Reset simulated Devnet USDC balance"
                  className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[11px] text-ink-secondary transition-colors hover:border-border-strong hover:text-ink-primary"
                >
                  <RefreshCw className="h-3 w-3" />
                  Top up
                </button>
              </div>

              <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-muted">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                Wallet adapter placeholder. No private keys are stored and no real funds move.
              </p>

              <button
                type="button"
                onClick={async () => {
                  setOpen(false);
                  await disconnectWallet();
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-border bg-canvas px-3 py-2 text-xs font-medium text-ink-secondary transition-colors hover:border-red-500/40 hover:text-red-300"
              >
                <LogOut className="h-3.5 w-3.5" />
                Disconnect Demo Wallet
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="border-b border-border-subtle pb-2">
                <p className="text-xs font-medium text-ink-primary">Connect Solana Wallet (Demo)</p>
                <p className="mt-0.5 text-[11px] text-ink-muted">
                  Simulates Solana Wallet Adapter on Devnet for x402 authorization.
                </p>
              </div>
              <div className="space-y-1">
                {WALLET_OPTIONS.map((option) => (
                  <button
                    key={option.name}
                    type="button"
                    onClick={() => handleSelectProvider(option.name)}
                    className="flex w-full items-center justify-between rounded-lg border border-transparent px-2.5 py-2 text-left text-xs transition-colors hover:border-border hover:bg-canvas-panel"
                  >
                    <span className="font-medium text-ink-primary">{option.name}</span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                      {option.tag}
                      <Check className="h-3 w-3 opacity-0" />
                    </span>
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
