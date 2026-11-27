import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ExternalLink,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { useApp } from '../../hooks/useAppContext';
import { WalletProviderName } from '../../types';
import { formatNetworkLabel, formatUsdc, truncateAddress } from '../../utils/format';

const DEMO_WALLET_OPTIONS: { name: WalletProviderName; tag: string }[] = [
  { name: 'Phantom', tag: 'DEMO · SIM' },
  { name: 'Solflare', tag: 'DEMO · SIM' },
  { name: 'Backpack', tag: 'DEMO · SIM' },
];

interface WalletConnectButtonProps {
  compact?: boolean;
}

export const WalletConnectButton: React.FC<WalletConnectButtonProps> = ({ compact = false }) => {
  const {
    wallet,
    phantomAvailable,
    connectWallet,
    connectRealPhantomWallet,
    refreshDevnetBalances,
    disconnectWallet,
    resetDemoBalance,
    updateWalletAdapterMode,
  } = useApp();
  const [open, setOpen] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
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

  const handleSelectDemoProvider = async (provider: WalletProviderName) => {
    setLocalError(null);
    updateWalletAdapterMode('DEMO');
    try {
      await connectWallet(provider);
      setOpen(false);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Demo wallet connection failed.');
    }
  };

  const handleConnectPhantomReal = async () => {
    setLocalError(null);
    try {
      await connectRealPhantomWallet();
      setOpen(false);
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Phantom Wallet connection failed on Solana Devnet.'
      );
    }
  };

  const isLivePhantom = wallet.mode === 'LIVE';

  return (
    <div ref={containerRef} className="relative">
      {wallet.connected && wallet.address ? (
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="inline-flex items-center gap-2 border border-border bg-canvas-elevated px-2.5 sm:px-3 py-1.5 font-mono text-xs text-ink-primary transition-colors hover:border-border-strong hover:bg-canvas-panel"
        >
          <span
            className={`h-1.5 w-1.5 ${isLivePhantom ? 'bg-accent' : 'bg-signal-amber'}`}
          />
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
          onClick={() => {
            setLocalError(null);
            setOpen((prev) => !prev);
          }}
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
        <div className="absolute right-0 z-50 mt-2 w-[min(21rem,calc(100vw-1.5rem))] border border-border-strong bg-canvas-elevated p-4 shadow-2xl animate-reveal-up">
          {wallet.connected && wallet.address ? (
            <div className="space-y-3.5">
              <div className="flex items-start justify-between border-b border-border-subtle pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-display text-xs font-semibold text-ink-primary">
                      {wallet.providerName}
                    </span>
                    <span
                      className={`border px-1.5 py-0.5 font-mono text-[10px] ${
                        isLivePhantom
                          ? 'border-accent/50 bg-accent-muted text-accent'
                          : 'border-border text-signal-amber'
                      }`}
                    >
                      {isLivePhantom ? 'DEVNET WALLET' : 'DEMO'}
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

              {isLivePhantom ? (
                <div className="space-y-2 border border-border-subtle bg-canvas p-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                        Devnet USDC (SPL)
                      </p>
                      <p className="mt-0.5 font-mono text-sm font-semibold text-accent">
                        {formatUsdc(wallet.usdcBalance)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={wallet.balanceLoading}
                      onClick={() => void refreshDevnetBalances()}
                      title="Refresh on-chain Solana Devnet SOL & USDC balances"
                      className="inline-flex items-center gap-1.5 border border-border px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-ink-secondary transition-colors hover:border-accent hover:text-ink-primary disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${wallet.balanceLoading ? 'animate-spin' : ''}`}
                      />
                      Refresh
                    </button>
                  </div>
                  <div className="flex items-center justify-between border-t border-border-subtle pt-2 font-mono text-[11px]">
                    <span className="text-ink-muted">Native SOL (Network):</span>
                    <span className="text-ink-primary">
                      {typeof wallet.solBalance === 'number'
                        ? `${wallet.solBalance.toFixed(4)} SOL`
                        : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between font-mono text-[10px] text-ink-muted">
                    <span>Genesis Check:</span>
                    <span className={wallet.genesisVerified ? 'text-accent' : 'text-signal-amber'}>
                      {wallet.genesisVerified ? 'DEVNET VERIFIED' : 'UNVERIFIED'}
                    </span>
                  </div>
                </div>
              ) : (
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
              )}

              {wallet.lastError && (
                <p className="flex items-start gap-2 border border-signal-crimson/40 bg-signal-crimson/10 p-2 font-mono text-[10px] text-signal-crimson">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{wallet.lastError}</span>
                </p>
              )}

              <p className="flex items-start gap-2 text-[11px] leading-relaxed text-ink-muted">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                {isLivePhantom
                  ? 'Phantom Wallet Standard on Solana Devnet. Seed phrases & private keys are never requested or stored.'
                  : 'Simulated adapter. Private keys are never stored and no real funds move.'}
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
            <div className="space-y-3.5">
              {/* Real Phantom Devnet Section */}
              <div>
                <div className="flex items-center justify-between pb-2">
                  <p className="font-display text-xs font-semibold uppercase tracking-wider text-ink-primary">
                    Phantom · Solana Devnet
                  </p>
                  <span
                    className={`font-mono text-[10px] ${
                      phantomAvailable ? 'text-accent' : 'text-ink-muted'
                    }`}
                  >
                    {phantomAvailable ? 'DETECTED' : 'NOT DETECTED'}
                  </span>
                </div>

                {phantomAvailable ? (
                  <button
                    type="button"
                    disabled={wallet.connecting}
                    onClick={handleConnectPhantomReal}
                    className="flex w-full items-center justify-between border border-accent/60 bg-accent-muted px-3 py-2.5 text-left text-xs transition-colors hover:border-accent"
                  >
                    <span className="font-semibold text-ink-primary">
                      Connect Phantom (Devnet)
                    </span>
                    <span className="font-mono text-[10px] text-accent">x402 V2 · LIVE</span>
                  </button>
                ) : (
                  <div className="border border-border-subtle bg-canvas p-2.5 text-[11px] text-ink-muted space-y-1.5">
                    <p>Phantom browser extension not detected.</p>
                    <a
                      href="https://phantom.com/"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-accent hover:underline"
                    >
                      <span>Install Phantom</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                )}
              </div>

              {(localError || wallet.lastError) && (
                <p className="flex items-start gap-2 border border-signal-crimson/40 bg-signal-crimson/10 p-2 text-[11px] text-signal-crimson">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{localError ?? wallet.lastError}</span>
                </p>
              )}

              {/* Simulated Demo Adapters */}
              <div className="border-t border-border-subtle pt-3">
                <p className="pb-2 font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                  Or Connect Simulated Demo Wallet
                </p>
                <div className="divide-y divide-border-subtle border border-border-subtle bg-canvas">
                  {DEMO_WALLET_OPTIONS.map((option) => (
                    <button
                      key={option.name}
                      type="button"
                      onClick={() => handleSelectDemoProvider(option.name)}
                      className="flex w-full items-center justify-between px-3 py-2 text-left text-xs transition-colors hover:bg-canvas-panel"
                    >
                      <span className="font-medium text-ink-primary">{option.name}</span>
                      <span className="font-mono text-[10px] text-ink-muted">{option.tag}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
