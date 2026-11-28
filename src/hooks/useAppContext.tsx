import type { TransactionPartialSigner } from '@solana/kit';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { INITIAL_DEMO_TRANSACTIONS, VOICE_PROFILES } from '../data/mockData';
import { services } from '../services';
import {
  type BackendConnectivityState,
  probeBackendFoundation,
} from '../services/api/backendClient';
import {
  connectPhantomDevnetWallet,
  type ConnectedPhantomSession,
  detectPhantomAvailability,
  PhantomWalletError,
} from '../services/payments/phantomWalletClient';
import {
  DEFAULT_SOLANA_DEVNET_RPC,
  fetchDevnetWalletBalances,
  SOLANA_DEVNET_USDC_MINT,
} from '../services/payments/solanaDevnetRpc';
import {
  AppSettings,
  PlaybackSettings,
  RuntimeMode,
  SolanaNetwork,
  TransactionRecord,
  WalletAdapterMode,
  WalletProviderName,
  WalletState,
} from '../types';
import { appConfig } from '../utils/env';

const SETTINGS_STORAGE_KEY = 'payperask.settings.v1';
const HISTORY_STORAGE_KEY = 'payperask.demo_history.v1';

const DEFAULT_SETTINGS: AppSettings = {
  runtimeMode: 'DEMO',
  aiProviderMode: 'DEMO',
  walletAdapterMode: 'DEMO',
  paymentRailMode: 'DEMO',
  network: 'solana-devnet',
  defaultVoiceId: VOICE_PROFILES[0].id,
  preferredWallet: 'Phantom',
  playback: {
    autoPlayResponses: false,
    playbackSpeed: 1.0,
    volume: 0.8,
    subtleSoundEffects: true,
  },
};

function loadInitialSettings(): AppSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      // Phase 3A locks cluster to Solana Devnet (Mainnet is explicitly disallowed)
      network: 'solana-devnet',
      runtimeMode: parsed.paymentRailMode === 'LIVE' ? 'LIVE' : 'DEMO',
      aiProviderMode: parsed.aiProviderMode === 'LIVE' ? 'LIVE' : 'DEMO',
      walletAdapterMode:
        parsed.walletAdapterMode === 'PHANTOM_DEVNET' ? 'PHANTOM_DEVNET' : 'DEMO',
      paymentRailMode: parsed.paymentRailMode === 'LIVE' ? 'LIVE' : 'DEMO',
      playback: {
        ...DEFAULT_SETTINGS.playback,
        ...(parsed.playback ?? {}),
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadInitialHistory(): TransactionRecord[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return INITIAL_DEMO_TRANSACTIONS;
    const parsed = JSON.parse(raw) as TransactionRecord[];
    return Array.isArray(parsed) ? parsed : INITIAL_DEMO_TRANSACTIONS;
  } catch {
    return INITIAL_DEMO_TRANSACTIONS;
  }
}

interface AppContextValue {
  settings: AppSettings;
  wallet: WalletState;
  phantomAvailable: boolean;
  backendCapabilities: BackendConnectivityState | null;
  refreshBackendCapabilities: () => Promise<BackendConnectivityState>;
  transactions: TransactionRecord[];
  connectWallet: (provider?: WalletProviderName) => Promise<WalletState>;
  connectRealPhantomWallet: () => Promise<WalletState>;
  refreshDevnetBalances: () => Promise<void>;
  getActivePhantomSigner: () => TransactionPartialSigner | null;
  disconnectWallet: () => Promise<void>;
  deductDemoBalance: (amount: number) => void;
  resetDemoBalance: () => void;
  updateAiProviderMode: (aiProviderMode: RuntimeMode) => void;
  updateWalletAdapterMode: (walletAdapterMode: WalletAdapterMode) => void;
  updatePaymentRailMode: (paymentRailMode: RuntimeMode) => void;
  updateNetwork: (network: SolanaNetwork) => void;
  updateDefaultVoice: (voiceId: string) => void;
  updatePreferredWallet: (provider: WalletProviderName) => void;
  updatePlaybackSettings: (patch: Partial<PlaybackSettings>) => void;
  addTransaction: (tx: TransactionRecord) => void;
  clearTransactions: () => void;
  restoreSeedTransactions: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<AppSettings>(loadInitialSettings);
  const [transactions, setTransactions] = useState<TransactionRecord[]>(loadInitialHistory);
  const [phantomAvailable, setPhantomAvailable] = useState<boolean>(
    () => detectPhantomAvailability().installed
  );
  const [backendCapabilities, setBackendCapabilities] =
    useState<BackendConnectivityState | null>(null);
  const phantomSessionRef = useRef<ConnectedPhantomSession | null>(null);
  const unsubscribeEventsRef = useRef<(() => void) | null>(null);

  const refreshBackendCapabilities = useCallback(async () => {
    const snapshot = await probeBackendFoundation();
    setBackendCapabilities(snapshot);
    return snapshot;
  }, []);

  useEffect(() => {
    let active = true;
    probeBackendFoundation().then((snapshot) => {
      if (active) setBackendCapabilities(snapshot);
    });
    return () => {
      active = false;
    };
  }, []);

  const [wallet, setWallet] = useState<WalletState>({
    connected: false,
    connecting: false,
    address: null,
    providerName: null,
    network: 'solana-devnet',
    usdcBalance: 0,
    solBalance: undefined,
    usdcMint: SOLANA_DEVNET_USDC_MINT,
    genesisVerified: false,
    phantomAvailable: detectPhantomAvailability().installed,
    balanceLoading: false,
    lastError: null,
    mode: 'DEMO',
  });

  // Detect Phantom Wallet Standard registration dynamically on mount
  useEffect(() => {
    const refreshDetection = () => {
      const detected = detectPhantomAvailability().installed;
      setPhantomAvailable(detected);
      setWallet((prev) => ({ ...prev, phantomAvailable: detected }));
    };
    refreshDetection();
    const timer = window.setTimeout(refreshDetection, 600);
    return () => {
      window.clearTimeout(timer);
      unsubscribeEventsRef.current?.();
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  useEffect(() => {
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(transactions));
    } catch {
      // Ignore storage quota errors
    }
  }, [transactions]);

  const loadBalancesForPhantomAddress = useCallback(async (ownerAddress: string) => {
    const rpcUrl = appConfig.solanaRpcUrl || DEFAULT_SOLANA_DEVNET_RPC;
    setWallet((prev) => ({ ...prev, balanceLoading: true, lastError: null }));
    try {
      const balances = await fetchDevnetWalletBalances({
        ownerAddress,
        rpcUrl,
      });
      setWallet((prev) => ({
        ...prev,
        usdcBalance: balances.usdcBalance,
        solBalance: balances.solBalance,
        usdcMint: balances.usdcMint,
        genesisVerified: true,
        balanceLoading: false,
        lastError: null,
      }));
    } catch (err) {
      setWallet((prev) => ({
        ...prev,
        balanceLoading: false,
        genesisVerified: false,
        lastError:
          err instanceof Error
            ? err.message
            : 'Could not read Solana Devnet SPL USDC balance from RPC.',
      }));
    }
  }, []);

  const refreshDevnetBalances = useCallback(async () => {
    if (wallet.mode !== 'LIVE' || !wallet.connected || !wallet.address) return;
    await loadBalancesForPhantomAddress(wallet.address);
  }, [loadBalancesForPhantomAddress, wallet.address, wallet.connected, wallet.mode]);

  const connectRealPhantomWallet = useCallback(async (): Promise<WalletState> => {
    setWallet((prev) => ({ ...prev, connecting: true, lastError: null }));
    try {
      unsubscribeEventsRef.current?.();
      const session = await connectPhantomDevnetWallet();
      phantomSessionRef.current = session;

      unsubscribeEventsRef.current = session.subscribeEvents({
        onAccountChanged: (nextAddress) => {
          if (!nextAddress) {
            phantomSessionRef.current = null;
            setWallet((prev) => ({
              ...prev,
              connected: false,
              connecting: false,
              address: null,
              providerName: null,
              usdcBalance: 0,
              solBalance: undefined,
              genesisVerified: false,
            }));
            return;
          }
          setWallet((prev) => ({
            ...prev,
            connected: true,
            address: nextAddress,
          }));
          void loadBalancesForPhantomAddress(nextAddress);
        },
        onDisconnect: () => {
          phantomSessionRef.current = null;
          setWallet((prev) => ({
            ...prev,
            connected: false,
            connecting: false,
            address: null,
            providerName: null,
            usdcBalance: 0,
            solBalance: undefined,
            genesisVerified: false,
          }));
        },
      });

      const rpcUrl = appConfig.solanaRpcUrl || DEFAULT_SOLANA_DEVNET_RPC;
      let usdcBalance = 0;
      let solBalance = 0;
      let genesisVerified = false;
      let balanceWarning: string | null = null;

      try {
        const balances = await fetchDevnetWalletBalances({
          ownerAddress: session.address,
          rpcUrl,
        });
        usdcBalance = balances.usdcBalance;
        solBalance = balances.solBalance;
        genesisVerified = true;
      } catch (rpcErr) {
        balanceWarning =
          rpcErr instanceof Error
            ? rpcErr.message
            : 'Connected Phantom, but Devnet RPC balance verification failed.';
      }

      const nextState: WalletState = {
        connected: true,
        connecting: false,
        address: session.address,
        providerName: 'Phantom',
        network: 'solana-devnet',
        usdcBalance,
        solBalance,
        usdcMint: SOLANA_DEVNET_USDC_MINT,
        genesisVerified,
        phantomAvailable: true,
        balanceLoading: false,
        lastError: balanceWarning,
        mode: 'LIVE',
      };

      setWallet(nextState);
      setSettings((prev) => ({
        ...prev,
        preferredWallet: 'Phantom',
        walletAdapterMode: 'PHANTOM_DEVNET',
      }));

      return nextState;
    } catch (err) {
      const message =
        err instanceof PhantomWalletError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Failed to connect Phantom Wallet on Solana Devnet.';
      setWallet((prev) => ({
        ...prev,
        connecting: false,
        connected: false,
        lastError: message,
      }));
      throw err;
    }
  }, [loadBalancesForPhantomAddress]);

  const connectWallet = useCallback(
    async (provider?: WalletProviderName): Promise<WalletState> => {
      if (
        settings.walletAdapterMode === 'PHANTOM_DEVNET' ||
        settings.paymentRailMode === 'LIVE'
      ) {
        return connectRealPhantomWallet();
      }

      const chosenProvider = provider ?? settings.preferredWallet;
      setWallet((prev) => ({ ...prev, connecting: true, lastError: null }));
      try {
        const nextWallet = await services.wallet.connect(chosenProvider, 'solana-devnet');
        const enriched: WalletState = {
          ...nextWallet,
          phantomAvailable,
          lastError: null,
        };
        setWallet(enriched);
        setSettings((prev) => ({ ...prev, preferredWallet: chosenProvider }));
        return enriched;
      } catch (err) {
        setWallet((prev) => ({
          ...prev,
          connecting: false,
          lastError: err instanceof Error ? err.message : 'Demo wallet connection failed.',
        }));
        throw err;
      }
    },
    [
      connectRealPhantomWallet,
      phantomAvailable,
      settings.paymentRailMode,
      settings.preferredWallet,
      settings.walletAdapterMode,
    ]
  );

  const disconnectWallet = useCallback(async () => {
    unsubscribeEventsRef.current?.();
    unsubscribeEventsRef.current = null;
    if (phantomSessionRef.current) {
      try {
        await phantomSessionRef.current.disconnect();
      } catch {
        // Ignore provider disconnect errors
      }
      phantomSessionRef.current = null;
    }
    const nextWallet = await services.wallet.disconnect('solana-devnet');
    setWallet({
      ...nextWallet,
      solBalance: undefined,
      genesisVerified: false,
      phantomAvailable,
      lastError: null,
      mode: settings.walletAdapterMode === 'PHANTOM_DEVNET' ? 'LIVE' : 'DEMO',
    });
  }, [phantomAvailable, settings.walletAdapterMode]);

  const getActivePhantomSigner = useCallback((): TransactionPartialSigner | null => {
    return phantomSessionRef.current?.signer ?? null;
  }, []);

  const deductDemoBalance = useCallback((amount: number) => {
    setWallet((prev) => {
      if (prev.mode === 'LIVE') return prev;
      return {
        ...prev,
        usdcBalance: Math.max(0, Number((prev.usdcBalance - amount).toFixed(2))),
      };
    });
  }, []);

  const resetDemoBalance = useCallback(() => {
    setWallet((prev) => {
      if (prev.mode === 'LIVE') return prev;
      return {
        ...prev,
        usdcBalance: prev.connected ? 25.0 : 0,
      };
    });
  }, []);

  const updateAiProviderMode = useCallback((aiProviderMode: RuntimeMode) => {
    setSettings((prev) => ({ ...prev, aiProviderMode }));
  }, []);

  const updateWalletAdapterMode = useCallback(
    (walletAdapterMode: WalletAdapterMode) => {
      setSettings((prev) => ({
        ...prev,
        walletAdapterMode,
        // If switching back to DEMO wallet, also reset payment rail to DEMO
        ...(walletAdapterMode === 'DEMO'
          ? { paymentRailMode: 'DEMO', runtimeMode: 'DEMO' }
          : {}),
      }));
      if (wallet.connected) {
        void disconnectWallet();
      }
    },
    [disconnectWallet, wallet.connected]
  );

  const updatePaymentRailMode = useCallback((paymentRailMode: RuntimeMode) => {
    setSettings((prev) => ({
      ...prev,
      paymentRailMode,
      runtimeMode: paymentRailMode,
      ...(paymentRailMode === 'LIVE' ? { walletAdapterMode: 'PHANTOM_DEVNET' } : {}),
    }));
  }, []);

  const updateNetwork = useCallback((_network: SolanaNetwork) => {
    // Phase 3A enforces Solana Devnet exclusively (Mainnet disallowed)
    setSettings((prev) => ({ ...prev, network: 'solana-devnet' }));
    setWallet((prev) => ({ ...prev, network: 'solana-devnet' }));
  }, []);

  const updateDefaultVoice = useCallback((defaultVoiceId: string) => {
    setSettings((prev) => ({ ...prev, defaultVoiceId }));
  }, []);

  const updatePreferredWallet = useCallback((preferredWallet: WalletProviderName) => {
    setSettings((prev) => ({ ...prev, preferredWallet }));
  }, []);

  const updatePlaybackSettings = useCallback((patch: Partial<PlaybackSettings>) => {
    setSettings((prev) => ({
      ...prev,
      playback: {
        ...prev.playback,
        ...patch,
      },
    }));
  }, []);

  const addTransaction = useCallback((tx: TransactionRecord) => {
    setTransactions((prev) => [tx, ...prev]);
  }, []);

  const clearTransactions = useCallback(() => {
    setTransactions([]);
  }, []);

  const restoreSeedTransactions = useCallback(() => {
    setTransactions(INITIAL_DEMO_TRANSACTIONS);
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      settings,
      wallet,
      phantomAvailable,
      backendCapabilities,
      refreshBackendCapabilities,
      transactions,
      connectWallet,
      connectRealPhantomWallet,
      refreshDevnetBalances,
      getActivePhantomSigner,
      disconnectWallet,
      deductDemoBalance,
      resetDemoBalance,
      updateAiProviderMode,
      updateWalletAdapterMode,
      updatePaymentRailMode,
      updateNetwork,
      updateDefaultVoice,
      updatePreferredWallet,
      updatePlaybackSettings,
      addTransaction,
      clearTransactions,
      restoreSeedTransactions,
    }),
    [
      settings,
      wallet,
      phantomAvailable,
      backendCapabilities,
      refreshBackendCapabilities,
      transactions,
      connectWallet,
      connectRealPhantomWallet,
      refreshDevnetBalances,
      getActivePhantomSigner,
      disconnectWallet,
      deductDemoBalance,
      resetDemoBalance,
      updateAiProviderMode,
      updateWalletAdapterMode,
      updatePaymentRailMode,
      updateNetwork,
      updateDefaultVoice,
      updatePreferredWallet,
      updatePlaybackSettings,
      addTransaction,
      clearTransactions,
      restoreSeedTransactions,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
