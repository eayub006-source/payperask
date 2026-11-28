import type { RuntimeMode, SolanaNetwork, VoiceProfile } from '../../types';
import { appConfig } from '../../utils/env';

export interface BackendHealthSnapshot {
  application: string;
  version: string;
  status: 'ok' | 'degraded';
  environment: 'development' | 'preview' | 'production';
  mode: RuntimeMode;
  subsystemModes?: {
    gemini: RuntimeMode;
    elevenlabs: RuntimeMode;
    payments: RuntimeMode;
  };
  timestamp: string;
  integrations: {
    gemini: {
      configured: boolean;
      enabled: boolean;
      provider: string;
      mode: string;
      model?: string;
    };
    elevenlabs: {
      configured: boolean;
      enabled: boolean;
      provider: string;
      mode: string;
      model?: string;
    };
    x402Solana: { configured: boolean; enabled: boolean; provider: string; mode: string };
  };
}

export interface BackendPublicConfigSnapshot {
  application: string;
  mode: RuntimeMode;
  liveModeAvailable: boolean;
  liveGeminiAvailable: boolean;
  liveElevenLabsAvailable?: boolean;
  geminiModel: string;
  geminiApiVersion?: string;
  elevenLabsModel?: string;
  payment: {
    amountUsdc: number;
    amountAtomicUnits: string;
    currency: 'USDC';
    decimals: 6;
    scheme: 'exact';
    protocol: 'x402-v2';
    network: SolanaNetwork;
    caip2NetworkId: string;
    recipientConfigured?: boolean;
    usdcMintAddress: string;
    supportedWallets: string[];
  };
  voices: VoiceProfile[];
  features: {
    demoSimulation: boolean;
    livePaymentsEnabled: boolean;
    x402DevnetQuoteReviewEnabled?: boolean;
    liveGeminiEnabled: boolean;
    liveGeminiDevBridgeEnabled: boolean;
    liveElevenLabsEnabled: boolean;
    liveElevenLabsDevBridgeEnabled?: boolean;
    voiceRegenerationFree: boolean;
    mainnetEnabled: boolean;
  };
}

export interface BackendConnectivityState {
  reachable: boolean;
  checkedAt: string | null;
  health: BackendHealthSnapshot | null;
  config: BackendPublicConfigSnapshot | null;
}

const CLIENT_FETCH_TIMEOUT_MS = 4500;

async function fetchJsonWithTimeout<T>(path: string): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), CLIENT_FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(`${appConfig.apiBasePath}${path}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return (await response.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Queries `/api/health` and `/api/config` from the Cloudflare Worker backend.
 * Fails gracefully when running frontend-only (`vite` standalone without Worker) so the
 * existing DEMO frontend continues to operate with zero breakage.
 */
export async function probeBackendFoundation(): Promise<BackendConnectivityState> {
  try {
    const [health, config] = await Promise.all([
      fetchJsonWithTimeout<BackendHealthSnapshot>('/health'),
      fetchJsonWithTimeout<BackendPublicConfigSnapshot>('/config'),
    ]);
    return {
      reachable: true,
      checkedAt: new Date().toISOString(),
      health,
      config,
    };
  } catch {
    return {
      reachable: false,
      checkedAt: new Date().toISOString(),
      health: null,
      config: null,
    };
  }
}
