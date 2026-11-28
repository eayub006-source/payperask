import React, { useEffect, useState } from 'react';
import { Check, Loader2, Lock, Play, RefreshCw, Square } from 'lucide-react';
import { useApp } from '../hooks/useAppContext';
import { useVoiceAudition } from '../hooks/useVoiceAudition';
import { services } from '../services';
import {
  fetchX402SupportedCapabilities,
  type X402FacilitatorSupportedSummary,
} from '../services/payments/x402ClientService';
import { PlaybackSettings, WalletProviderName } from '../types';
import { formatNetworkLabel, formatUsdc, truncateAddress } from '../utils/format';

const WALLET_PROVIDERS: WalletProviderName[] = ['Phantom', 'Solflare', 'Backpack'];
const PLAYBACK_SPEEDS: PlaybackSettings['playbackSpeed'][] = [0.9, 1.0, 1.15, 1.25];

const SETTINGS_SECTIONS = [
  { id: 'environment', label: '01 · Environment' },
  { id: 'wallet', label: '02 · Wallet & Rail' },
  { id: 'voices', label: '03 · Voice Profiles' },
  { id: 'playback', label: '04 · Audio Output' },
];

export const Settings: React.FC = () => {
  const {
    settings,
    wallet,
    phantomAvailable,
    backendCapabilities: backendStatus,
    refreshBackendCapabilities,
    connectWallet,
    connectRealPhantomWallet,
    refreshDevnetBalances,
    disconnectWallet,
    resetDemoBalance,
    updateAiProviderMode,
    updateWalletAdapterMode,
    updatePaymentRailMode,
    updateNetwork,
    updateDefaultVoice,
    updatePreferredWallet,
    updatePlaybackSettings,
  } = useApp();

  const voices = services.voice.listVoices();
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [probingBackend, setProbingBackend] = useState(false);
  const [facilitatorStatus, setFacilitatorStatus] =
    useState<X402FacilitatorSupportedSummary | null>(null);
  const [probingFacilitator, setProbingFacilitator] = useState(false);
  const [walletActionError, setWalletActionError] = useState<string | null>(null);
  const {
    loadingVoiceId,
    playingVoiceId,
    auditionError,
    toggleAudition,
  } = useVoiceAudition({
    volume: settings.playback.volume,
    playbackSpeed: settings.playback.playbackSpeed,
  });

  const refreshBackendStatus = async () => {
    setProbingBackend(true);
    await refreshBackendCapabilities();
    setProbingBackend(false);
  };

  const verifyFacilitatorLive = async () => {
    setProbingFacilitator(true);
    try {
      const cap = await fetchX402SupportedCapabilities();
      setFacilitatorStatus(cap);
    } catch {
      setFacilitatorStatus(null);
    } finally {
      setProbingFacilitator(false);
    }
  };

  useEffect(() => {
    let active = true;
    void refreshBackendCapabilities();
    fetchX402SupportedCapabilities()
      .then((cap) => {
        if (active) setFacilitatorStatus(cap);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [refreshBackendCapabilities]);

  const notifySaved = (label: string) => {
    setSavedBanner(label);
    window.setTimeout(() => {
      setSavedBanner((prev) => (prev === label ? null : prev));
    }, 1800);
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.16em] text-accent">
            SYSTEM CONFIGURATION
          </p>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.025em] text-ink-primary sm:text-4xl">
            Settings & Readiness
          </h1>
          <p className="mt-1.5 text-xs text-ink-secondary">
            Configure Solana Devnet wallet adapters, x402 V2 payment rail preferences, ElevenLabs
            voice channels, and studio output parameters.
          </p>
        </div>

        {savedBanner && (
          <span className="inline-flex items-center gap-2 border border-accent bg-accent-muted px-3 py-1.5 font-mono text-xs text-accent animate-reveal-up">
            <Check className="h-3.5 w-3.5" />
            {savedBanner}
          </span>
        )}
      </div>

      {/* Two-Column Editorial Settings Layout */}
      <div className="mt-8 grid gap-10 lg:grid-cols-12">
        {/* Left Sticky Section Index */}
        <aside className="lg:col-span-3">
          <nav
            aria-label="Settings sections"
            className="flex gap-2 overflow-x-auto pb-2 lg:sticky lg:top-24 lg:flex-col lg:gap-1 lg:pb-0"
          >
            {SETTINGS_SECTIONS.map((sec) => (
              <a
                key={sec.id}
                href={`#${sec.id}`}
                className="shrink-0 border border-border-subtle bg-canvas-elevated px-3 py-2 font-mono text-[11px] uppercase tracking-wider text-ink-secondary transition-colors hover:border-accent hover:text-ink-primary lg:border-0 lg:border-l-2 lg:bg-transparent"
              >
                {sec.label}
              </a>
            ))}
          </nav>
        </aside>

        {/* Right Configuration Panels */}
        <div className="space-y-10 lg:col-span-9">
          {/* 01. Execution Environment */}
          <section id="environment" className="border border-border bg-canvas-elevated p-5 sm:p-6">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-accent">
              01 // EXECUTION ENVIRONMENT, AI &amp; VOICE ENGINE
            </p>
            <h2 className="mt-1 font-display text-lg font-semibold text-ink-primary">
              DEMO vs. LIVE Gemini + ElevenLabs Selection
            </h2>
            <p className="mt-1 text-xs text-ink-secondary">
              Explicitly choose between deterministic local simulation and genuine server-side
              Google Gemini + ElevenLabs neural speech. Configure your Solana Devnet wallet &amp;
              x402 V2 payment rail in Section 02 below.
            </p>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  updateAiProviderMode('DEMO');
                  notifySaved('AI & voice engine set to DEMO');
                }}
                className={`border p-4 text-left transition-colors ${
                  settings.aiProviderMode === 'DEMO'
                    ? 'border-accent bg-accent-muted'
                    : 'border-border bg-canvas hover:border-border-strong'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 font-mono text-xs font-semibold text-ink-primary">
                    <span className="h-2 w-2 bg-signal-amber" />
                    DEMO ENGINE
                  </span>
                  <span className="border border-border px-2 py-0.5 font-mono text-[10px] text-ink-secondary">
                    {settings.aiProviderMode === 'DEMO' ? 'ACTIVE' : 'SELECT'}
                  </span>
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-ink-secondary">
                  Uses deterministic local mock providers for x402 quotes, Gemini synthesis, and
                  ElevenLabs waveforms. Zero external API calls and zero real funds transferred.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  updateAiProviderMode('LIVE');
                  notifySaved('Engine set to LIVE Google Gemini + ElevenLabs TTS');
                }}
                className={`border p-4 text-left transition-colors ${
                  settings.aiProviderMode === 'LIVE'
                    ? 'border-accent bg-accent-muted'
                    : 'border-border bg-canvas hover:border-border-strong'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 font-mono text-xs font-semibold text-ink-primary">
                    <span className="h-2 w-2 bg-accent" />
                    LIVE GEMINI + ELEVENLABS
                  </span>
                  <span className="border border-accent/40 bg-canvas px-2 py-0.5 font-mono text-[10px] text-accent">
                    {settings.aiProviderMode === 'LIVE' ? 'ACTIVE' : 'SELECT'}
                  </span>
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-ink-secondary">
                  Calls server-side Google Gemini &amp; ElevenLabs TTS via Cloudflare Worker secrets{' '}
                  <code className="font-mono">GEMINI_API_KEY</code> and{' '}
                  <code className="font-mono">ELEVENLABS_API_KEY</code>. Pairs with either DEMO
                  payment (<code className="font-mono">0.00 USDC</code>) or verified Solana Devnet
                  x402 settlement when enabled on the Worker.
                </p>
              </button>
            </div>

            <div className="mt-3 flex items-center justify-between border border-border-subtle bg-canvas px-4 py-2.5 opacity-90">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-ink-secondary">
                <Lock className="h-3.5 w-3.5 text-ink-muted" />
                Server-Side Solana Devnet x402 V2 Settlement Gate (<code className="font-mono">X402_LIVE_SETTLEMENT_ENABLED</code>)
              </span>
              <span
                className={`border px-2 py-0.5 font-mono text-[10px] ${
                  backendStatus?.config?.features.livePaymentsEnabled
                    ? 'border-accent/50 bg-accent-muted text-accent'
                    : 'border-border text-signal-amber'
                }`}
              >
                {backendStatus === null
                  ? 'CHECKING WORKER...'
                  : backendStatus.config?.features.livePaymentsEnabled
                    ? 'ENABLED (SOLANA DEVNET)'
                    : 'DISABLED ON WORKER (DEMO SAFE)'}
              </span>
            </div>

            {/* Cloudflare Worker API Telemetry (graceful fallback if running Vite-only) */}
            <div className="mt-4 border border-border-subtle bg-canvas p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-mono text-xs">
                  <span
                    className={`h-2 w-2 ${
                      backendStatus?.reachable ? 'bg-accent' : 'bg-ink-muted'
                    }`}
                  />
                  <span className="font-semibold text-ink-primary">
                    Cloudflare Worker API (/api/health)
                  </span>
                  <span className="border border-border px-2 py-0.5 text-[10px] uppercase text-ink-secondary">
                    {backendStatus === null
                      ? 'Checking...'
                      : backendStatus.reachable
                      ? `Online · ${backendStatus.health?.environment ?? 'worker'}`
                      : 'Standalone Frontend Fallback'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={refreshBackendStatus}
                  disabled={probingBackend}
                  className="inline-flex items-center gap-1.5 border border-border bg-canvas-elevated px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-ink-secondary hover:border-accent hover:text-ink-primary disabled:opacity-50"
                >
                  <RefreshCw className={`h-3 w-3 ${probingBackend ? 'animate-spin' : ''}`} />
                  Probe API
                </button>
              </div>

              {backendStatus?.reachable && backendStatus.health && backendStatus.config ? (
                <div className="mt-3 grid gap-2 border-t border-border-subtle pt-3 font-mono text-[11px] text-ink-secondary sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <span className="text-ink-muted">Gemini:</span>{' '}
                    <span className="text-ink-primary">
                      {backendStatus.health.integrations.gemini.enabled
                        ? `LIVE (${backendStatus.config.geminiModel})`
                        : 'DEMO'}
                    </span>
                  </div>
                  <div>
                    <span className="text-ink-muted">ElevenLabs:</span>{' '}
                    <span className="text-ink-primary">
                      {backendStatus.health.integrations.elevenlabs.enabled
                        ? `LIVE (${backendStatus.config.elevenLabsModel ?? 'eleven_flash_v2_5'})`
                        : 'DEMO'}
                    </span>
                  </div>
                  <div>
                    <span className="text-ink-muted">Payments:</span>{' '}
                    <span
                      className={
                        backendStatus.config.features.livePaymentsEnabled
                          ? 'text-accent font-semibold'
                          : 'text-signal-amber'
                      }
                    >
                      {backendStatus.config.features.livePaymentsEnabled
                        ? 'LIVE (Solana Devnet x402)'
                        : 'DEMO (Live Settlement Disabled)'}
                    </span>
                  </div>
                  <div>
                    <span className="text-ink-muted">x402 Rail:</span>{' '}
                    <span className="text-ink-primary">
                      {formatUsdc(backendStatus.config.payment.amountUsdc)} ·{' '}
                      {backendStatus.config.payment.scheme}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="mt-2 text-xs text-ink-muted">
                  Local DEMO mode runs self-contained even when the Worker API is offline. Run{' '}
                  <code className="font-mono">npm run dev:worker</code> to serve static assets and{' '}
                  <code className="font-mono">/api/*</code> together locally.
                </p>
              )}
            </div>
          </section>

          {/* 02. Wallet & Network Rail */}
          <section id="wallet" className="border border-border bg-canvas-elevated p-5 sm:p-6 space-y-6">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-accent">
                  02 // PHANTOM DEVNET WALLET &amp; x402 V2 RAIL
                </p>
                <span
                  className={`border px-2 py-0.5 font-mono text-[10px] ${
                    wallet.mode === 'LIVE'
                      ? 'border-accent/50 bg-accent-muted text-accent'
                      : 'border-border text-signal-amber'
                  }`}
                >
                  {wallet.mode === 'LIVE' ? 'PHANTOM WALLET STANDARD · DEVNET' : 'DEMO ADAPTER'}
                </span>
              </div>
              <h2 className="mt-1 font-display text-lg font-semibold text-ink-primary">
                Solana Devnet Wallet &amp; Facilitator Capabilities
              </h2>
              <p className="mt-1 text-xs text-ink-secondary">
                Connect Phantom on Solana Devnet (<code className="font-mono">solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1</code>)
                or keep the deterministic DEMO wallet active. Seed phrases and private keys are never
                requested or stored.
              </p>
            </div>

            {/* Adapter Mode Switcher */}
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setWalletActionError(null);
                  updateWalletAdapterMode('DEMO');
                  notifySaved('Wallet & payment rail set to DEMO');
                }}
                className={`border p-3.5 text-left transition-colors ${
                  settings.walletAdapterMode !== 'PHANTOM_DEVNET'
                    ? 'border-accent bg-accent-muted'
                    : 'border-border bg-canvas hover:border-border-strong'
                }`}
              >
                <div className="flex items-center justify-between font-mono text-xs">
                  <span className="font-semibold text-ink-primary">DEMO Wallet &amp; Pay</span>
                  <span className="text-[10px] text-signal-amber">
                    {settings.walletAdapterMode !== 'PHANTOM_DEVNET' ? 'ACTIVE' : 'SELECT'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-ink-secondary">
                  Simulated 25.00 USDC Devnet wallet for instant local x402 testing.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setWalletActionError(null);
                  updateWalletAdapterMode('PHANTOM_DEVNET');
                  updatePaymentRailMode('LIVE');
                  notifySaved('Phantom Devnet + x402 V2 quote mode selected');
                }}
                className={`border p-3.5 text-left transition-colors ${
                  settings.walletAdapterMode === 'PHANTOM_DEVNET'
                    ? 'border-accent bg-accent-muted'
                    : 'border-border bg-canvas hover:border-border-strong'
                }`}
              >
                <div className="flex items-center justify-between font-mono text-xs">
                  <span className="font-semibold text-ink-primary">
                    Phantom · Solana Devnet (x402 V2)
                  </span>
                  <span className="text-[10px] text-accent">
                    {phantomAvailable ? 'EXTENSION DETECTED' : 'NOT INSTALLED'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-ink-secondary">
                  Real Phantom connection, genesis-verified RPC, and SPL USDC balance check.
                </p>
              </button>
            </div>

            <div className="flex flex-col justify-between gap-4 border border-border-subtle bg-canvas p-4 sm:flex-row sm:items-center">
              {wallet.connected && wallet.address ? (
                <div className="space-y-1">
                  <div className="flex items-center gap-2 font-display text-sm font-semibold text-ink-primary">
                    <span className="h-2 w-2 bg-accent" />
                    <span>
                      {wallet.providerName} Connected ({wallet.mode === 'LIVE' ? 'Solana Devnet' : 'Demo'})
                    </span>
                  </div>
                  <p className="font-mono text-xs text-ink-secondary">
                    {truncateAddress(wallet.address, 8, 8)} · USDC (SPL):{' '}
                    <span className="text-accent font-semibold">
                      {formatUsdc(wallet.usdcBalance)}
                    </span>
                    {wallet.mode === 'LIVE' && typeof wallet.solBalance === 'number' && (
                      <>
                        {' '}
                        · Native SOL:{' '}
                        <span className="text-ink-primary">{wallet.solBalance.toFixed(4)} SOL</span>
                      </>
                    )}
                  </p>
                  <p className="font-mono text-[11px] text-ink-muted">
                    Rail: {formatNetworkLabel(wallet.network)}
                    {wallet.mode === 'LIVE' &&
                      ` · Genesis: ${wallet.genesisVerified ? 'EtWTRABZ...rZBG Verified' : 'Pending'}`}
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <p className="font-display text-sm font-semibold text-ink-primary">
                    No Solana wallet connected
                  </p>
                  <p className="text-xs text-ink-muted">
                    {settings.walletAdapterMode === 'PHANTOM_DEVNET'
                      ? phantomAvailable
                        ? 'Connect Phantom Wallet on Solana Devnet to inspect real SPL USDC & SOL balances.'
                        : 'Phantom extension not detected in this browser. Install Phantom or switch back to DEMO Wallet.'
                      : 'Connect a simulated Devnet wallet to test 0.20 USDC x402 authorizations.'}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                {wallet.connected ? (
                  <>
                    {wallet.mode === 'LIVE' ? (
                      <button
                        type="button"
                        disabled={wallet.balanceLoading}
                        onClick={() => void refreshDevnetBalances()}
                        className="inline-flex items-center gap-1.5 border border-border bg-canvas-elevated px-3 py-2 font-mono text-[11px] uppercase tracking-wider text-ink-secondary hover:border-accent hover:text-ink-primary disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${wallet.balanceLoading ? 'animate-spin' : ''}`}
                        />
                        Refresh RPC
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          resetDemoBalance();
                          notifySaved('Demo balance reset to 25.00 USDC');
                        }}
                        className="inline-flex items-center gap-1.5 border border-border bg-canvas-elevated px-3 py-2 font-mono text-[11px] uppercase tracking-wider text-ink-secondary hover:border-accent hover:text-ink-primary"
                      >
                        <RefreshCw className="h-3 w-3" />
                        Reset Balance
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={disconnectWallet}
                      className="border border-border bg-canvas-elevated px-3 py-2 font-mono text-[11px] uppercase tracking-wider text-signal-crimson hover:border-signal-crimson"
                    >
                      Disconnect
                    </button>
                  </>
                ) : settings.walletAdapterMode === 'PHANTOM_DEVNET' ? (
                  <button
                    type="button"
                    disabled={wallet.connecting}
                    onClick={async () => {
                      setWalletActionError(null);
                      try {
                        await connectRealPhantomWallet();
                        notifySaved('Phantom connected on Solana Devnet');
                      } catch (err) {
                        setWalletActionError(
                          err instanceof Error ? err.message : 'Phantom connection failed.'
                        );
                      }
                    }}
                    className="bg-accent px-4 py-2 font-display text-xs font-semibold uppercase tracking-wider text-canvas hover:bg-accent-hover disabled:opacity-60"
                  >
                    {wallet.connecting ? 'Connecting Phantom...' : 'Connect Phantom (Devnet)'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => connectWallet(settings.preferredWallet)}
                    className="bg-accent px-4 py-2 font-display text-xs font-semibold uppercase tracking-wider text-canvas hover:bg-accent-hover"
                  >
                    Connect {settings.preferredWallet} (Demo)
                  </button>
                )}
              </div>
            </div>

            {(walletActionError || wallet.lastError) && (
              <div className="border border-signal-crimson/40 bg-signal-crimson/10 p-3 font-mono text-xs text-signal-crimson">
                {walletActionError ?? wallet.lastError}
              </div>
            )}

            {/* Live x402 V2 Facilitator Capability Verification Card */}
            <div className="border border-border-subtle bg-canvas p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                  x402 V2 FACILITATOR CAPABILITY CHECK (/api/x402/supported)
                </span>
                <button
                  type="button"
                  disabled={probingFacilitator}
                  onClick={() => void verifyFacilitatorLive()}
                  className="inline-flex items-center gap-1 border border-border px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-ink-secondary hover:border-accent hover:text-ink-primary disabled:opacity-50"
                >
                  {probingFacilitator ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3 w-3" />
                  )}
                  Verify /supported
                </button>
              </div>
              {facilitatorStatus ? (
                <div className="grid gap-2 font-mono text-[11px] sm:grid-cols-2">
                  <div>
                    <span className="text-ink-muted">Protocol / Scheme:</span>{' '}
                    <span className="text-accent">
                      x402 V2 · {facilitatorStatus.supportsExactDevnet ? 'exact (Verified)' : 'Unsupported'}
                    </span>
                  </div>
                  <div>
                    <span className="text-ink-muted">CAIP-2 Network:</span>{' '}
                    <span className="text-ink-primary">
                      {truncateAddress(facilitatorStatus.network, 14, 6)}
                    </span>
                  </div>
                  <div>
                    <span className="text-ink-muted">Verified USDC Mint:</span>{' '}
                    <span className="text-ink-primary">
                      {truncateAddress(facilitatorStatus.acceptedAsset, 8, 6)} (
                      {facilitatorStatus.acceptedAssetDecimals} dec)
                    </span>
                  </div>
                  <div>
                    <span className="text-ink-muted">Fee Payer Sponsor:</span>{' '}
                    <span className="text-ink-primary">
                      {facilitatorStatus.feePayer
                        ? truncateAddress(facilitatorStatus.feePayer, 8, 6)
                        : '—'}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="font-mono text-[11px] text-ink-muted">
                  Click Verify /supported when running with the Cloudflare Worker to inspect live
                  facilitator capabilities.
                </p>
              )}
            </div>

            {/* Preferred Demo Adapter */}
            {settings.walletAdapterMode !== 'PHANTOM_DEVNET' && (
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                  Preferred Demo Adapter
                </label>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {WALLET_PROVIDERS.map((provider) => (
                    <button
                      key={provider}
                      type="button"
                      onClick={() => {
                        updatePreferredWallet(provider);
                        notifySaved(`Preferred adapter set to ${provider}`);
                      }}
                      className={`border px-4 py-2 font-mono text-xs transition-colors ${
                        settings.preferredWallet === provider
                          ? 'border-accent bg-accent-muted text-accent font-semibold'
                          : 'border-border bg-canvas text-ink-secondary hover:border-border-strong hover:text-ink-primary'
                      }`}
                    >
                      {provider}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Solana Network Selector */}
            <div className="border-t border-border-subtle pt-5">
              <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                Target Cluster
              </label>
              <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    updateNetwork('solana-devnet');
                    notifySaved('Target cluster set to Solana Devnet');
                  }}
                  className={`border p-4 text-left transition-colors ${
                    settings.network === 'solana-devnet'
                      ? 'border-accent bg-accent-muted'
                      : 'border-border bg-canvas hover:border-border-strong'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono text-xs">
                    <span className="font-semibold text-ink-primary">Solana Devnet</span>
                    <span className="text-[10px] text-accent">ACTIVE</span>
                  </div>
                  <p className="mt-1.5 text-xs text-ink-secondary">
                    Default cluster for x402 V2 development and SPL USDC simulation.
                  </p>
                </button>

                <div className="border border-border-subtle bg-canvas p-4 opacity-60">
                  <div className="flex items-center justify-between font-mono text-xs">
                    <span className="text-ink-secondary">Solana Mainnet-Beta</span>
                    <span className="inline-flex items-center gap-1 text-[10px] text-ink-muted">
                      <Lock className="h-3 w-3" />
                      LOCKED
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-ink-muted">
                    Real-value USDC settlement is intentionally disabled in DEMO mode.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* 03. Default Voice Channel */}
          <section id="voices" className="border border-border bg-canvas-elevated p-5 sm:p-6">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-accent">
              03 // VOICE SYNTHESIS CHANNELS
            </p>
            <h2 className="mt-1 font-display text-lg font-semibold text-ink-primary">
              Default ElevenLabs Voice Profile
            </h2>
            <p className="mt-1 text-xs text-ink-secondary">
              Select the default voice channel pre-loaded in the Audio Studio. Click Audition to
              play a short real ElevenLabs spoken sample (cached locally so replays cost zero credits).
            </p>

            {auditionError && (
              <p
                role="alert"
                className="mt-3 border-l-2 border-signal-amber pl-3 font-mono text-[11px] text-signal-amber"
              >
                VOICE AUDITION NOTICE // {auditionError}
              </p>
            )}

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {voices.map((voice) => {
                const selected = settings.defaultVoiceId === voice.id;
                const isLoadingSample = loadingVoiceId === voice.id;
                const isPlayingSample = playingVoiceId === voice.id;
                return (
                  <div
                    key={voice.id}
                    className={`flex flex-col justify-between border p-4 transition-colors ${
                      selected
                        ? 'border-accent bg-accent-muted'
                        : 'border-border bg-canvas hover:border-border-strong'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-display text-sm font-semibold text-ink-primary">
                          {voice.name}
                        </span>
                        <span className="font-mono text-[10px] text-ink-muted">{voice.accent}</span>
                      </div>
                      <p className="mt-1 text-xs text-ink-secondary">{voice.descriptor}</p>
                      <p className="mt-1.5 font-mono text-[10px] text-ink-muted">{voice.tone}</p>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-3">
                      <button
                        type="button"
                        onClick={() => {
                          void toggleAudition(voice.id);
                        }}
                        className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-ink-secondary hover:text-accent"
                      >
                        {isLoadingSample ? (
                          <Loader2 className="h-3 w-3 animate-spin text-accent" />
                        ) : isPlayingSample ? (
                          <Square className="h-2.5 w-2.5 fill-current text-accent" />
                        ) : (
                          <Play className="h-3 w-3 fill-current text-accent" />
                        )}
                        {isLoadingSample ? 'Loading...' : isPlayingSample ? 'Stop' : 'Audition'}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          updateDefaultVoice(voice.id);
                          notifySaved(`Default voice set to ${voice.name}`);
                        }}
                        className={`px-3 py-1 font-mono text-[11px] uppercase tracking-wider ${
                          selected
                            ? 'bg-accent font-semibold text-canvas'
                            : 'border border-border bg-canvas-elevated text-ink-primary hover:border-accent'
                        }`}
                      >
                        {selected ? 'Default' : 'Set Default'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 04. Studio Audio Output */}
          <section id="playback" className="border border-border bg-canvas-elevated p-5 sm:p-6">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-accent">
              04 // STUDIO OUTPUT
            </p>
            <h2 className="mt-1 font-display text-lg font-semibold text-ink-primary">
              Audio Playback Preferences
            </h2>

            <div className="mt-5 space-y-5">
              {/* Auto-play */}
              <div className="flex items-center justify-between gap-4 border-b border-border-subtle pb-4">
                <div>
                  <p className="text-xs font-medium text-ink-primary">
                    Auto-play briefings upon completion
                  </p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    Start waveform playback automatically as soon as synthesis finishes.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.playback.autoPlayResponses}
                  onClick={() => {
                    updatePlaybackSettings({
                      autoPlayResponses: !settings.playback.autoPlayResponses,
                    });
                    notifySaved('Auto-play updated');
                  }}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center border transition-colors ${
                    settings.playback.autoPlayResponses
                      ? 'border-accent bg-accent'
                      : 'border-border bg-canvas'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform transition-transform ${
                      settings.playback.autoPlayResponses
                        ? 'translate-x-5 bg-canvas'
                        : 'translate-x-1 bg-ink-secondary'
                    }`}
                  />
                </button>
              </div>

              {/* Web Audio cadence */}
              <div className="flex items-center justify-between gap-4 border-b border-border-subtle pb-4">
                <div>
                  <p className="text-xs font-medium text-ink-primary">
                    Web Audio harmonic cadence (Demo)
                  </p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    Emit soft harmonic pulses synced to waveform envelopes during simulated
                    playback.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.playback.subtleSoundEffects}
                  onClick={() => {
                    updatePlaybackSettings({
                      subtleSoundEffects: !settings.playback.subtleSoundEffects,
                    });
                    notifySaved('Audio cadence updated');
                  }}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center border transition-colors ${
                    settings.playback.subtleSoundEffects
                      ? 'border-accent bg-accent'
                      : 'border-border bg-canvas'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform transition-transform ${
                      settings.playback.subtleSoundEffects
                        ? 'translate-x-5 bg-canvas'
                        : 'translate-x-1 bg-ink-secondary'
                    }`}
                  />
                </button>
              </div>

              {/* Speed & Gain Fader */}
              <div className="grid gap-6 sm:grid-cols-2">
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                    Playback Rate
                  </label>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    {PLAYBACK_SPEEDS.map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => {
                          updatePlaybackSettings({ playbackSpeed: spd });
                          notifySaved(`Playback rate set to ${spd}x`);
                        }}
                        className={`border px-3 py-1.5 font-mono text-xs transition-colors ${
                          settings.playback.playbackSpeed === spd
                            ? 'border-accent bg-accent-muted text-accent font-semibold'
                            : 'border-border bg-canvas text-ink-secondary hover:text-ink-primary'
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em]">
                    <label htmlFor="volume-slider" className="text-ink-muted">
                      Output Gain
                    </label>
                    <span className="text-ink-primary">
                      {Math.round(settings.playback.volume * 100)}%
                    </span>
                  </div>
                  <input
                    id="volume-slider"
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.playback.volume}
                    onChange={(e) =>
                      updatePlaybackSettings({ volume: Number(e.target.value) })
                    }
                    className="studio-fader mt-4 w-full cursor-pointer"
                  />
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
