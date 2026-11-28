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
  { name: 'Phantom', tag: 'Simulated' },
  { name: 'Solflare', tag: 'Simulated' },
  { name: 'Backpack', tag: 'Simulated' },
];

interface WalletConnectButtonProps {
  compact?: boolean;
}

export const WalletConnectButton: React.FC<WalletConnectButtonProps> = ({ compact = false }) => {
  const {
    wallet,
    phantomAvailable,
    backendCapabilities,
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
  const workerLiveSettlementEnabled =
    backendCapabilities?.config?.features.livePaymentsEnabled === true ||
    backendCapabilities?.health?.subsystemModes?.payments === 'LIVE';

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
  const triggerBase =
    'inline-flex h-9 items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 text-xs font-medium text-ink-primary transition-colors hover:border-white/20 hover:bg-white/[0.07] disabled:opacity-60';

  return (
    <div ref={containerRef} className="relative">
      {wallet.connected && wallet.address ? (
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          className={triggerBase}
        >
          <span
            className={`dot ${
              isLivePhantom
                ? 'bg-signal-mint shadow-[0_0_8px_rgba(140,184,255,0.85)]'
                : 'bg-signal-amber'
            }`}
          />
          <span className="font-mono text-[11px]">{truncateAddress(wallet.address)}</span>
          {!compact && (
            <span className="hidden border-l border-white/10 pl-2 font-mono text-[11px] text-accent lg:inline">
              {formatUsdc(wallet.usdcBalance)}
            </span>
          )}
          <ChevronDown
            className={`h-3.5 w-3.5 text-ink-muted transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </button>
      ) : (
        <button
          type="button"
          disabled={wallet.connecting}
          aria-expanded={open}
          onClick={() => {
            setLocalError(null);
            setOpen((prev) => !prev);
          }}
          className={triggerBase}
        >
          <Wallet className="h-3.5 w-3.5 shrink-0 text-accent" />
          <span className="whitespace-nowrap">
            {wallet.connecting ? (
              'Connecting…'
            ) : compact ? (
              'Wallet'
            ) : (
              <>
                <span className="sm:hidden">Wallet</span>
                <span className="hidden sm:inline">Connect wallet</span>
              </>
            )}
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 text-ink-muted transition-transform ${
              open ? 'rotate-180' : ''
            }`}
          />
        </button>
      )}

      {open && (
        <div className="surface absolute right-0 z-50 mt-2 w-[min(22rem,calc(100vw-1.5rem))] animate-reveal-up rounded-2xl p-3 !bg-canvas-elevated/95 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9)]">
          {wallet.connected && wallet.address ? (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3 px-1 pt-1">
                <div className="flex items-center gap-3">
                  <span className="icon-tile h-9 w-9 !rounded-xl">
                    <Wallet className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-ink-primary">
                        {wallet.providerName}
                      </span>
                      <span className={`chip ${isLivePhantom ? 'chip-success' : 'chip-demo'}`}>
                        {isLivePhantom ? 'Devnet' : 'Demo'}
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-ink-muted">
                      {truncateAddress(wallet.address, 6, 6)}
                    </p>
                  </div>
                </div>
                <span className="chip chip-neutral">{formatNetworkLabel(wallet.network)}</span>
              </div>

              {isLivePhantom ? (
                <div className="surface-inset space-y-2.5 rounded-xl p-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="label">Devnet USDC</p>
                      <p className="mt-0.5 font-mono text-lg text-ink-primary">
                        {formatUsdc(wallet.usdcBalance)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={wallet.balanceLoading}
                      onClick={() => void refreshDevnetBalances()}
                      title="Refresh on-chain Solana Devnet SOL & USDC balances"
                      className="btn-secondary btn-sm"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${wallet.balanceLoading ? 'animate-spin' : ''}`}
                      />
                      Refresh
                    </button>
                  </div>
                  <div className="flex items-center justify-between border-t border-white/[0.06] pt-2.5 text-xs">
                    <span className="text-ink-muted">Native SOL</span>
                    <span className="font-mono text-ink-primary">
                      {typeof wallet.solBalance === 'number'
                        ? `${wallet.solBalance.toFixed(4)} SOL`
                        : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-ink-muted">Genesis check</span>
                    <span className={wallet.genesisVerified ? 'text-signal-mint' : 'text-signal-amber'}>
                      {wallet.genesisVerified ? 'Devnet verified' : 'Unverified'}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="surface-inset flex items-center justify-between rounded-xl p-3">
                  <div>
                    <p className="label">Demo balance</p>
                    <p className="mt-0.5 font-mono text-lg text-ink-primary">
                      {formatUsdc(wallet.usdcBalance)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={resetDemoBalance}
                    title="Reset simulated Devnet USDC balance"
                    className="btn-secondary btn-sm"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Top up
                  </button>
                </div>
              )}

              {wallet.lastError && (
                <p className="flex items-start gap-2 rounded-xl border border-signal-crimson/30 bg-signal-crimson/[0.08] p-2.5 text-[11px] text-signal-crimson">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{wallet.lastError}</span>
                </p>
              )}

              <p className="flex items-start gap-2 px-1 text-[11px] leading-relaxed text-ink-muted">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                {isLivePhantom
                  ? 'Phantom Wallet Standard on Solana Devnet. Seed phrases and private keys are never requested or stored.'
                  : 'Simulated adapter. Private keys are never stored and no real funds move.'}
              </p>

              <button
                type="button"
                onClick={async () => {
                  setOpen(false);
                  await disconnectWallet();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/[0.08] px-3 py-2 text-xs font-medium text-ink-secondary transition-colors hover:border-signal-crimson/50 hover:text-signal-crimson"
              >
                <LogOut className="h-3.5 w-3.5" />
                Disconnect
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Real Phantom Devnet */}
              <div>
                <div className="flex items-center justify-between px-1 pb-2">
                  <p className="text-xs font-medium text-ink-primary">Phantom on Solana Devnet</p>
                  <span className={`chip ${phantomAvailable ? 'chip-success' : 'chip-neutral'}`}>
                    {phantomAvailable ? 'Detected' : 'Not detected'}
                  </span>
                </div>

                {phantomAvailable ? (
                  <button
                    type="button"
                    disabled={wallet.connecting}
                    onClick={handleConnectPhantomReal}
                    className="surface-glow flex w-full items-center justify-between rounded-xl px-3.5 py-3 text-left transition-transform hover:-translate-y-px disabled:opacity-60"
                  >
                    <span className="text-sm font-medium text-ink-primary">
                      Connect Phantom
                    </span>
                    <span className="font-mono text-[10px] text-accent">
                      {workerLiveSettlementEnabled
                        ? 'Devnet · x402 live'
                        : 'Devnet · RPC & quote'}
                    </span>
                  </button>
                ) : (
                  <div className="surface-inset space-y-1.5 rounded-xl p-3 text-xs text-ink-muted">
                    <p>Phantom browser extension not detected.</p>
                    <a
                      href="https://phantom.com/"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                    >
                      <span>Install Phantom</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                )}
              </div>

              {(localError || wallet.lastError) && (
                <p className="flex items-start gap-2 rounded-xl border border-signal-crimson/30 bg-signal-crimson/[0.08] p-2.5 text-[11px] text-signal-crimson">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{localError ?? wallet.lastError}</span>
                </p>
              )}

              {/* Simulated demo adapters */}
              <div className="border-t border-white/[0.06] pt-3">
                <p className="px-1 pb-2 text-xs text-ink-muted">Or try a demo wallet</p>
                <div className="space-y-1">
                  {DEMO_WALLET_OPTIONS.map((option) => (
                    <button
                      key={option.name}
                      type="button"
                      onClick={() => handleSelectDemoProvider(option.name)}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm transition-colors hover:bg-white/[0.05]"
                    >
                      <span className="flex items-center gap-2.5">
                        <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/[0.06] text-[11px] font-semibold text-ink-secondary">
                          {option.name[0]}
                        </span>
                        <span className="font-medium text-ink-primary">{option.name}</span>
                      </span>
                      <span className="text-[11px] text-ink-muted">{option.tag}</span>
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
