import React, { useEffect, useState } from 'react';
import { Check, Loader2, Lock, Play, RefreshCw, Square, Wallet } from 'lucide-react';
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
  { id: 'environment', label: 'Environment' },
  { id: 'wallet', label: 'Wallet & payment' },
  { id: 'voices', label: 'Voices' },
  { id: 'playback', label: 'Playback' },
];

const optionCard = (active: boolean) =>
  `rounded-2xl border p-4 text-left transition-all duration-200 ${
    active
      ? 'border-accent/40 bg-accent/[0.07] shadow-[0_0_0_1px_rgba(167,139,250,0.12),0_12px_32px_-16px_rgba(124,58,237,0.7)]'
      : 'border-white/[0.07] bg-white/[0.02] hover:border-white/15'
  }`;

const Radio: React.FC<{ on: boolean }> = ({ on }) => (
  <span
    aria-hidden="true"
    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors ${
      on ? 'border-accent bg-accent' : 'border-white/20'
    }`}
  >
    {on && <span className="h-1.5 w-1.5 rounded-full bg-canvas" />}
  </span>
);

const Switch: React.FC<{ on: boolean; onToggle: () => void; label: string }> = ({
  on,
  onToggle,
  label,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={on}
    aria-label={label}
    onClick={onToggle}
    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 ${
      on ? 'bg-brand-500 shadow-[0_0_16px_-2px_rgba(139,92,246,0.8)]' : 'bg-white/10'
    }`}
  >
    <span
      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-200 ${
        on ? 'translate-x-[22px]' : 'translate-x-0.5'
      }`}
    />
  </button>
);

const SectionHeader: React.FC<{
  eyebrow: string;
  title: string;
  children?: React.ReactNode;
  aside?: React.ReactNode;
}> = ({ eyebrow, title, children, aside }) => (
  <div>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-xs font-medium text-accent">{eyebrow}</p>
      {aside}
    </div>
    <h2 className="mt-1.5 text-xl font-medium tracking-[-0.01em] text-ink-primary">{title}</h2>
    {children && <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{children}</p>}
  </div>
);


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
    <div className="relative">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-[72px] h-[480px] overflow-hidden"
      >
        <div className="glow absolute left-1/2 top-[-160px] h-[560px] w-[1100px] -translate-x-1/2 opacity-60" />
      </div>

      <div className="relative mx-auto max-w-5xl px-4 pb-20 pt-8 sm:px-6 sm:pt-12">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="eyebrow">Configuration</span>
            <h1 className="mt-4 font-display text-4xl font-light tracking-[-0.04em] text-ink-primary sm:text-5xl">
              Settings
            </h1>
            <p className="mt-3 max-w-lg text-sm text-ink-muted">
              Choose your AI engine, Solana wallet and payment rail, default voice and playback
              preferences.
            </p>
          </div>

          <div aria-live="polite" className="min-h-[32px]">
            {savedBanner && (
              <span className="chip chip-live animate-reveal-up !py-1.5 !text-xs">
                <Check className="h-3.5 w-3.5" />
                {savedBanner}
              </span>
            )}
          </div>
        </div>

        <div className="mt-10 grid gap-8 lg:grid-cols-12">
          {/* Section index */}
          <aside className="lg:col-span-3">
            <nav
              aria-label="Settings sections"
              className="flex gap-1 overflow-x-auto pb-2 lg:sticky lg:top-24 lg:flex-col lg:pb-0"
            >
              {SETTINGS_SECTIONS.map((sec) => (
                <a
                  key={sec.id}
                  href={`#${sec.id}`}
                  className="shrink-0 rounded-full px-3.5 py-2 text-sm text-ink-muted transition-colors hover:bg-white/[0.04] hover:text-ink-primary"
                >
                  {sec.label}
                </a>
              ))}
            </nav>
          </aside>

          <div className="space-y-6 lg:col-span-9">
            {/* 1. Environment */}
            <section id="environment" className="surface scroll-mt-24 rounded-3xl p-5 sm:p-7">
              <SectionHeader eyebrow="Environment" title="AI & voice engine">
                Choose between deterministic local simulation and real server-side Google Gemini +
                ElevenLabs. Wallet and payment rail live in the next section.
              </SectionHeader>

              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  aria-pressed={settings.aiProviderMode === 'DEMO'}
                  onClick={() => {
                    updateAiProviderMode('DEMO');
                    notifySaved('AI & voice engine set to DEMO');
                  }}
                  className={optionCard(settings.aiProviderMode === 'DEMO')}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-sm font-medium text-ink-primary">
                      <span className="dot bg-signal-amber" />
                      Demo engine
                    </span>
                    <Radio on={settings.aiProviderMode === 'DEMO'} />
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-ink-muted">
                    Deterministic local providers for x402 quotes, Gemini answers and ElevenLabs
                    waveforms. No external API calls and no real funds.
                  </p>
                </button>

                <button
                  type="button"
                  aria-pressed={settings.aiProviderMode === 'LIVE'}
                  onClick={() => {
                    updateAiProviderMode('LIVE');
                    notifySaved('Engine set to LIVE Google Gemini + ElevenLabs TTS');
                  }}
                  className={optionCard(settings.aiProviderMode === 'LIVE')}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-sm font-medium text-ink-primary">
                      <span className="dot bg-accent" />
                      Live Gemini + ElevenLabs
                    </span>
                    <Radio on={settings.aiProviderMode === 'LIVE'} />
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-ink-muted">
                    Calls Gemini and ElevenLabs through Cloudflare Worker secrets{' '}
                    <code className="font-mono text-ink-secondary">GEMINI_API_KEY</code> and{' '}
                    <code className="font-mono text-ink-secondary">ELEVENLABS_API_KEY</code>. Works
                    with demo payment or verified Devnet x402 settlement.
                  </p>
                </button>
              </div>

              <div className="surface-inset mt-3 rounded-2xl px-4 py-3.5 text-xs">
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <span className="inline-flex items-center gap-2 text-ink-secondary">
                    <Lock className="h-3.5 w-3.5 text-ink-muted" />
                    Server-side settlement gate{' '}
                    <code className="hidden font-mono text-[11px] text-ink-muted md:inline">
                      X402_LIVE_SETTLEMENT_ENABLED
                    </code>
                  </span>
                  <span
                    className={`chip self-start sm:self-auto ${
                      backendStatus?.config?.features.livePaymentsEnabled
                        ? 'chip-success'
                        : 'chip-demo'
                    }`}
                  >
                    {backendStatus === null
                      ? 'Checking Worker…'
                      : backendStatus.config?.features.livePaymentsEnabled
                        ? 'Enabled · Solana Devnet'
                        : 'Disabled on Worker (demo safe)'}
                  </span>
                </div>
                {!backendStatus?.config?.features.livePaymentsEnabled && (
                  <p className="mt-2.5 border-t border-white/[0.05] pt-2.5 leading-relaxed text-ink-muted">
                    <strong className="text-ink-secondary">Why live settlement is disabled:</strong>{' '}
                    The public deployment intentionally keeps{' '}
                    <code className="font-mono text-ink-secondary">
                      X402_LIVE_SETTLEMENT_ENABLED=&quot;false&quot;
                    </code>{' '}
                    so anyone can test Gemini briefings, ElevenLabs audio, Phantom Devnet RPC
                    balances, and live <code className="font-mono">x402.org/facilitator</code> HTTP
                    402 quotes with zero risk of unintended token transfers.
                  </p>
                )}
              </div>

              {/* Worker API status */}
              <div className="surface-inset mt-3 rounded-2xl p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className={`dot h-2 w-2 ${
                        backendStatus?.reachable
                          ? 'bg-signal-mint shadow-[0_0_8px_rgba(140,184,255,0.85)]'
                          : 'bg-ink-muted'
                      }`}
                    />
                    <span className="text-sm font-medium text-ink-primary">Cloudflare Worker API</span>
                    <span className="chip chip-neutral">
                      {backendStatus === null
                        ? 'Checking…'
                        : backendStatus.reachable
                        ? `Online · ${backendStatus.health?.environment ?? 'worker'}`
                        : 'Frontend-only fallback'}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={refreshBackendStatus}
                    disabled={probingBackend}
                    className="btn-secondary btn-sm"
                  >
                    <RefreshCw className={`h-3 w-3 ${probingBackend ? 'animate-spin' : ''}`} />
                    Check again
                  </button>
                </div>

                {backendStatus?.reachable && backendStatus.health && backendStatus.config ? (
                  <dl className="mt-4 grid gap-3 border-t border-white/[0.05] pt-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <dt className="text-ink-muted">Gemini</dt>
                      <dd className="mt-0.5 text-ink-primary">
                        {backendStatus.health.integrations.gemini.enabled
                          ? `Live (${backendStatus.config.geminiModel})`
                          : 'Demo'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink-muted">ElevenLabs</dt>
                      <dd className="mt-0.5 text-ink-primary">
                        {backendStatus.health.integrations.elevenlabs.enabled
                          ? `Live (${backendStatus.config.elevenLabsModel ?? 'eleven_flash_v2_5'})`
                          : 'Demo'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink-muted">Payments</dt>
                      <dd
                        className={`mt-0.5 ${
                          backendStatus.config.features.livePaymentsEnabled
                            ? 'text-accent'
                            : 'text-signal-amber'
                        }`}
                      >
                        {backendStatus.config.features.livePaymentsEnabled
                          ? 'Live (Solana Devnet x402)'
                          : 'Demo (live settlement off)'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink-muted">x402 rail</dt>
                      <dd className="mt-0.5 font-mono text-ink-primary">
                        {formatUsdc(backendStatus.config.payment.amountUsdc)} ·{' '}
                        {backendStatus.config.payment.scheme}
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <p className="mt-3 text-xs leading-relaxed text-ink-muted">
                    Demo mode works on its own while the Worker API is offline. Run{' '}
                    <code className="font-mono text-ink-secondary">npm run dev:worker</code> to serve
                    the app and <code className="font-mono text-ink-secondary">/api/*</code> together.
                  </p>
                )}
              </div>
            </section>

            {/* 2. Wallet & rail */}
            <section id="wallet" className="surface scroll-mt-24 space-y-6 rounded-3xl p-5 sm:p-7">
              <SectionHeader
                eyebrow="Wallet & payment rail"
                title="Solana wallet"
                aside={
                  <span className={`chip ${wallet.mode === 'LIVE' ? 'chip-success' : 'chip-demo'}`}>
                    {wallet.mode === 'LIVE' ? 'Phantom · Devnet' : 'Demo adapter'}
                  </span>
                }
              >
                Connect Phantom on Solana Devnet or keep the demo wallet. Seed phrases and private
                keys are never requested or stored.
              </SectionHeader>

              {/* Adapter mode */}
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  aria-pressed={settings.walletAdapterMode !== 'PHANTOM_DEVNET'}
                  onClick={() => {
                    setWalletActionError(null);
                    updateWalletAdapterMode('DEMO');
                    notifySaved('Wallet & payment rail set to DEMO');
                  }}
                  className={optionCard(settings.walletAdapterMode !== 'PHANTOM_DEVNET')}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-ink-primary">Demo wallet &amp; pay</span>
                    <Radio on={settings.walletAdapterMode !== 'PHANTOM_DEVNET'} />
                  </div>
                  <p className="mt-1.5 text-xs text-ink-muted">
                    A simulated 25.00 USDC Devnet wallet for instant local testing.
                  </p>
                </button>

                <button
                  type="button"
                  aria-pressed={settings.walletAdapterMode === 'PHANTOM_DEVNET'}
                  onClick={() => {
                    setWalletActionError(null);
                    updateWalletAdapterMode('PHANTOM_DEVNET');
                    updatePaymentRailMode('LIVE');
                    notifySaved('Phantom Devnet + x402 V2 quote mode selected');
                  }}
                  className={optionCard(settings.walletAdapterMode === 'PHANTOM_DEVNET')}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-ink-primary">
                      Phantom on Solana Devnet
                    </span>
                    <span className="flex items-center gap-2">
                      <span className={`chip ${phantomAvailable ? 'chip-success' : 'chip-neutral'}`}>
                        {phantomAvailable ? 'Detected' : 'Not installed'}
                      </span>
                      <Radio on={settings.walletAdapterMode === 'PHANTOM_DEVNET'} />
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-ink-muted">
                    Real Phantom connection, genesis-verified RPC and SPL USDC balance check.
                  </p>
                </button>
              </div>

              {/* Connection status */}
              <div className="surface-inset flex flex-col justify-between gap-4 rounded-2xl p-4 sm:flex-row sm:items-center">
                {wallet.connected && wallet.address ? (
                  <div className="flex items-start gap-3">
                    <span className="icon-tile h-10 w-10 !rounded-xl">
                      <Wallet className="h-4 w-4" />
                    </span>
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-ink-primary">
                        {wallet.providerName} connected{' '}
                        <span className="font-normal text-ink-muted">
                          ({wallet.mode === 'LIVE' ? 'Solana Devnet' : 'Demo'})
                        </span>
                      </p>
                      <p className="font-mono text-xs text-ink-secondary">
                        {truncateAddress(wallet.address, 8, 8)} ·{' '}
                        <span className="text-accent">{formatUsdc(wallet.usdcBalance)}</span>
                        {wallet.mode === 'LIVE' && typeof wallet.solBalance === 'number' && (
                          <> · {wallet.solBalance.toFixed(4)} SOL</>
                        )}
                      </p>
                      <p className="text-[11px] text-ink-muted">
                        {formatNetworkLabel(wallet.network)}
                        {wallet.mode === 'LIVE' &&
                          ` · Genesis ${wallet.genesisVerified ? 'EtWTRABZ...rZBG verified' : 'pending'}`}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-3">
                    <span className="icon-tile-muted h-10 w-10 !rounded-xl">
                      <Wallet className="h-4 w-4" />
                    </span>
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-ink-primary">No wallet connected</p>
                      <p className="text-xs text-ink-muted">
                        {settings.walletAdapterMode === 'PHANTOM_DEVNET'
                          ? phantomAvailable
                            ? 'Connect Phantom on Solana Devnet to see your real SPL USDC and SOL balances.'
                            : 'Phantom is not installed in this browser. Install it or switch back to the demo wallet.'
                          : 'Connect a simulated Devnet wallet to test 0.20 USDC x402 authorizations.'}
                      </p>
                    </div>
                  </div>
                )}

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {wallet.connected ? (
                    <>
                      {wallet.mode === 'LIVE' ? (
                        <button
                          type="button"
                          disabled={wallet.balanceLoading}
                          onClick={() => void refreshDevnetBalances()}
                          className="btn-secondary btn-sm"
                        >
                          <RefreshCw className={`h-3 w-3 ${wallet.balanceLoading ? 'animate-spin' : ''}`} />
                          Refresh balances
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            resetDemoBalance();
                            notifySaved('Demo balance reset to 25.00 USDC');
                          }}
                          className="btn-secondary btn-sm"
                        >
                          <RefreshCw className="h-3 w-3" />
                          Reset balance
                        </button>
                      )}
                      <button type="button" onClick={disconnectWallet} className="btn-danger !py-1.5">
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
                      className="btn-primary btn-sm"
                    >
                      {wallet.connecting ? 'Connecting Phantom…' : 'Connect Phantom'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => connectWallet(settings.preferredWallet)}
                      className="btn-primary btn-sm"
                    >
                      Connect {settings.preferredWallet} (demo)
                    </button>
                  )}
                </div>
              </div>

              {(walletActionError || wallet.lastError) && (
                <div className="rounded-2xl border border-signal-crimson/30 bg-signal-crimson/[0.06] p-3.5 text-xs text-signal-crimson">
                  {walletActionError ?? wallet.lastError}
                </div>
              )}

              {/* Facilitator capability check */}
              <div className="surface-inset space-y-3 rounded-2xl p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-ink-primary">x402 facilitator check</p>
                    <p className="font-mono text-[11px] text-ink-muted">/api/x402/supported</p>
                  </div>
                  <button
                    type="button"
                    disabled={probingFacilitator}
                    onClick={() => void verifyFacilitatorLive()}
                    className="btn-secondary btn-sm"
                  >
                    {probingFacilitator ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3 w-3" />
                    )}
                    Verify
                  </button>
                </div>
                {facilitatorStatus ? (
                  <dl className="grid gap-3 border-t border-white/[0.05] pt-3 text-xs sm:grid-cols-2">
                    <div>
                      <dt className="text-ink-muted">Protocol / scheme</dt>
                      <dd className="mt-0.5 text-accent">
                        x402 V2 · {facilitatorStatus.supportsExactDevnet ? 'exact (verified)' : 'unsupported'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink-muted">CAIP-2 network</dt>
                      <dd className="mt-0.5 font-mono text-ink-primary">
                        {truncateAddress(facilitatorStatus.network, 14, 6)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink-muted">Verified USDC mint</dt>
                      <dd className="mt-0.5 font-mono text-ink-primary">
                        {truncateAddress(facilitatorStatus.acceptedAsset, 8, 6)} (
                        {facilitatorStatus.acceptedAssetDecimals} dec)
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink-muted">Fee payer sponsor</dt>
                      <dd className="mt-0.5 font-mono text-ink-primary">
                        {facilitatorStatus.feePayer
                          ? truncateAddress(facilitatorStatus.feePayer, 8, 6)
                          : '—'}
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <p className="text-xs text-ink-muted">
                    Click Verify while running with the Cloudflare Worker to inspect live facilitator
                    capabilities.
                  </p>
                )}
              </div>

              {/* Preferred demo adapter */}
              {settings.walletAdapterMode !== 'PHANTOM_DEVNET' && (
                <div>
                  <p className="label">Preferred simulated wallet persona</p>
                  <div role="group" aria-label="Preferred demo adapter" className="segmented mt-2.5">
                    {WALLET_PROVIDERS.map((provider) => (
                      <button
                        key={provider}
                        type="button"
                        aria-pressed={settings.preferredWallet === provider}
                        onClick={() => {
                          updatePreferredWallet(provider);
                          notifySaved(`Simulated wallet persona set to ${provider}`);
                        }}
                        className={`segmented-item ${
                          settings.preferredWallet === provider ? 'segmented-item-active' : ''
                        }`}
                      >
                        {provider} (Sim)
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Cluster */}
              <div className="border-t border-white/[0.06] pt-6">
                <p className="label">Cluster</p>
                <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    aria-pressed={settings.network === 'solana-devnet'}
                    onClick={() => {
                      updateNetwork('solana-devnet');
                      notifySaved('Target cluster set to Solana Devnet');
                    }}
                    className={optionCard(settings.network === 'solana-devnet')}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-ink-primary">Solana Devnet</span>
                      <Radio on={settings.network === 'solana-devnet'} />
                    </div>
                    <p className="mt-1.5 text-xs text-ink-muted">
                      Default cluster for x402 V2 development and SPL USDC testing.
                    </p>
                  </button>

                  <div className="rounded-2xl border border-white/[0.05] bg-white/[0.01] p-4 opacity-60">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-ink-secondary">Solana Mainnet-Beta</span>
                      <span className="chip chip-neutral">
                        <Lock className="h-3 w-3" />
                        Locked
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-ink-muted">
                      Real-value USDC settlement is disabled in this build.
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* 3. Voices */}
            <section id="voices" className="surface scroll-mt-24 rounded-3xl p-5 sm:p-7">
              <SectionHeader eyebrow="Voices" title="Default voice">
                Pick the voice the studio starts with. Audition plays a short real ElevenLabs sample,
                cached locally so replays are free.
              </SectionHeader>

              {auditionError && (
                <p
                  role="alert"
                  className="mt-4 rounded-xl border border-signal-amber/25 bg-signal-amber/[0.06] px-3 py-2 text-xs text-signal-amber"
                >
                  Voice sample unavailable: {auditionError}
                </p>
              )}

              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                {voices.map((voice) => {
                  const selected = settings.defaultVoiceId === voice.id;
                  const isLoadingSample = loadingVoiceId === voice.id;
                  const isPlayingSample = playingVoiceId === voice.id;
                  return (
                    <div key={voice.id} className={`${optionCard(selected)} flex flex-col justify-between`}>
                      <div className="flex items-start gap-3">
                        <span
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
                            selected
                              ? 'bg-gradient-to-br from-brand-300 via-brand-500 to-brand-800 text-white'
                              : 'bg-white/[0.06] text-ink-secondary'
                          }`}
                        >
                          {voice.name.charAt(0)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-medium text-ink-primary">{voice.name}</span>
                            <span className="truncate text-[11px] text-ink-muted">{voice.accent}</span>
                          </div>
                          <p className="mt-0.5 text-xs text-ink-secondary">{voice.descriptor}</p>
                          <p className="mt-1 text-[11px] text-ink-muted">{voice.tone}</p>
                        </div>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-white/[0.05] pt-3">
                        <button
                          type="button"
                          onClick={() => {
                            void toggleAudition(voice.id);
                          }}
                          className="btn-ghost !px-2"
                        >
                          {isLoadingSample ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                          ) : isPlayingSample ? (
                            <Square className="h-3 w-3 fill-current text-accent" />
                          ) : (
                            <Play className="h-3.5 w-3.5 fill-current text-accent" />
                          )}
                          {isLoadingSample ? 'Loading…' : isPlayingSample ? 'Stop' : 'Audition'}
                        </button>

                        {selected ? (
                          <span className="chip chip-live">
                            <Check className="h-3 w-3" />
                            Default
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              updateDefaultVoice(voice.id);
                              notifySaved(`Default voice set to ${voice.name}`);
                            }}
                            className="btn-secondary btn-sm"
                          >
                            Set as default
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 4. Playback */}
            <section id="playback" className="surface scroll-mt-24 rounded-3xl p-5 sm:p-7">
              <SectionHeader eyebrow="Audio output" title="Playback" />

              <div className="mt-6 divide-y divide-white/[0.05]">
                <div className="flex items-center justify-between gap-4 pb-5">
                  <div>
                    <p className="text-sm text-ink-primary">Auto-play answers</p>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      Start playback as soon as the voice is ready.
                    </p>
                  </div>
                  <Switch
                    label="Auto-play answers"
                    on={settings.playback.autoPlayResponses}
                    onToggle={() => {
                      updatePlaybackSettings({
                        autoPlayResponses: !settings.playback.autoPlayResponses,
                      });
                      notifySaved('Auto-play updated');
                    }}
                  />
                </div>

                <div className="flex items-center justify-between gap-4 py-5">
                  <div>
                    <p className="text-sm text-ink-primary">Demo audio tones</p>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      Play soft tones in time with the waveform during simulated playback.
                    </p>
                  </div>
                  <Switch
                    label="Demo audio tones"
                    on={settings.playback.subtleSoundEffects}
                    onToggle={() => {
                      updatePlaybackSettings({
                        subtleSoundEffects: !settings.playback.subtleSoundEffects,
                      });
                      notifySaved('Audio cadence updated');
                    }}
                  />
                </div>

                <div className="grid gap-6 pt-5 sm:grid-cols-2">
                  <div>
                    <p className="label">Playback speed</p>
                    <div role="group" aria-label="Playback speed" className="segmented mt-2.5">
                      {PLAYBACK_SPEEDS.map((spd) => (
                        <button
                          key={spd}
                          type="button"
                          aria-pressed={settings.playback.playbackSpeed === spd}
                          onClick={() => {
                            updatePlaybackSettings({ playbackSpeed: spd });
                            notifySaved(`Playback rate set to ${spd}x`);
                          }}
                          className={`segmented-item font-mono ${
                            settings.playback.playbackSpeed === spd ? 'segmented-item-active' : ''
                          }`}
                        >
                          {spd}x
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <label htmlFor="volume-slider" className="label">
                        Volume
                      </label>
                      <span className="font-mono text-xs text-ink-primary">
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
                      onChange={(e) => updatePlaybackSettings({ volume: Number(e.target.value) })}
                      style={{ '--fill': `${Math.round(settings.playback.volume * 100)}%` } as React.CSSProperties}
                      className="studio-fader mt-5 w-full cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};
