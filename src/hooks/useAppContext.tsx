import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { INITIAL_DEMO_TRANSACTIONS, VOICE_PROFILES } from '../data/mockData';
import { services } from '../services';
import {
  AppSettings,
  PlaybackSettings,
  RuntimeMode,
  SolanaNetwork,
  TransactionRecord,
  WalletProviderName,
  WalletState,
} from '../types';
import { appConfig } from '../utils/env';

const SETTINGS_STORAGE_KEY = 'payperask.settings.v1';
const HISTORY_STORAGE_KEY = 'payperask.demo_history.v1';

const DEFAULT_SETTINGS: AppSettings = {
  runtimeMode: appConfig.runtimeMode,
  aiProviderMode: 'DEMO',
  network: appConfig.defaultNetwork === 'solana-mainnet-beta' ? 'solana-devnet' : appConfig.defaultNetwork,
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
      // Payment runtimeMode remains strictly DEMO until real x402 settlement is enabled
      runtimeMode: 'DEMO',
      aiProviderMode: parsed.aiProviderMode === 'LIVE' ? 'LIVE' : 'DEMO',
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
  transactions: TransactionRecord[];
  connectWallet: (provider?: WalletProviderName) => Promise<WalletState>;
  disconnectWallet: () => Promise<void>;
  deductDemoBalance: (amount: number) => void;
  resetDemoBalance: () => void;
  updateAiProviderMode: (aiProviderMode: RuntimeMode) => void;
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
  const [wallet, setWallet] = useState<WalletState>({
    connected: false,
    connecting: false,
    address: null,
    providerName: null,
    network: settings.network,
    usdcBalance: 0,
    mode: 'DEMO',
  });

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

  const connectWallet = useCallback(
    async (provider?: WalletProviderName): Promise<WalletState> => {
      const chosenProvider = provider ?? settings.preferredWallet;
      setWallet((prev) => ({ ...prev, connecting: true }));
      try {
        const nextWallet = await services.wallet.connect(chosenProvider, settings.network);
        setWallet(nextWallet);
        setSettings((prev) => ({ ...prev, preferredWallet: chosenProvider }));
        return nextWallet;
      } catch (err) {
        setWallet((prev) => ({ ...prev, connecting: false }));
        throw err;
      }
    },
    [settings.network, settings.preferredWallet]
  );

  const disconnectWallet = useCallback(async () => {
    const nextWallet = await services.wallet.disconnect(settings.network);
    setWallet(nextWallet);
  }, [settings.network]);

  const deductDemoBalance = useCallback((amount: number) => {
    setWallet((prev) => ({
      ...prev,
      usdcBalance: Math.max(0, Number((prev.usdcBalance - amount).toFixed(2))),
    }));
  }, []);

  const resetDemoBalance = useCallback(() => {
    setWallet((prev) => ({
      ...prev,
      usdcBalance: prev.connected ? 25.0 : 0,
    }));
  }, []);

  const updateAiProviderMode = useCallback((aiProviderMode: RuntimeMode) => {
    setSettings((prev) => ({ ...prev, aiProviderMode }));
  }, []);

  const updateNetwork = useCallback((network: SolanaNetwork) => {
    setSettings((prev) => ({ ...prev, network }));
    setWallet((prev) => ({ ...prev, network }));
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
      transactions,
      connectWallet,
      disconnectWallet,
      deductDemoBalance,
      resetDemoBalance,
      updateAiProviderMode,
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
      transactions,
      connectWallet,
      disconnectWallet,
      deductDemoBalance,
      resetDemoBalance,
      updateAiProviderMode,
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
