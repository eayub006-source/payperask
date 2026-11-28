import { VOICE_PROFILES } from '../../data/mockData';
import type {
  Caip2SolanaNetwork,
  IntegrationReadiness,
  RuntimeEnvironment,
  RuntimeExecutionMode,
  SolanaClusterSlug,
  WorkerEnv,
} from '../types';
import {
  DEFAULT_ELEVENLABS_MODEL,
  DEFAULT_ELEVENLABS_OUTPUT_FORMAT,
  DEFAULT_GEMINI_API_VERSION,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_QUESTION_PRICE_USDC,
  DEFAULT_SOLANA_DEVNET_RPC_URL,
  DEFAULT_X402_FACILITATOR_URL,
  SOLANA_CAIP2_BY_CLUSTER,
  SOLANA_DEVNET_GENESIS_HASH,
  SOLANA_DEVNET_USDC_MINT,
} from './constants';

export interface ResolvedWorkerRuntimeConfig {
  environment: RuntimeEnvironment;
  mode: RuntimeExecutionMode;
  liveModeAvailable: boolean;
  liveGeminiAvailable: boolean;
  liveElevenLabsAvailable: boolean;
  liveX402SandboxAvailable: boolean;
  liveSettlementEnabled: boolean;
  geminiModel: string;
  geminiModelExplicitlyPinned: boolean;
  geminiApiVersion: string;
  elevenLabsModel: string;
  elevenLabsModelExplicitlyPinned: boolean;
  elevenLabsOutputFormat: string;
  questionPriceUsdc: number;
  cluster: SolanaClusterSlug;
  caip2NetworkId: Caip2SolanaNetwork;
  expectedGenesisHash: string;
  solanaRpcUrl: string;
  facilitatorUrl: string;
  usdcMintAddress: string;
  recipientConfigured: boolean;
  facilitatorConfigured: boolean;
  geminiSecretPresent: boolean;
  elevenLabsSecretPresent: boolean;
  integrations: {
    gemini: IntegrationReadiness;
    elevenlabs: IntegrationReadiness;
    x402Solana: IntegrationReadiness;
  };
  voices: typeof VOICE_PROFILES;
}

export function hasNonEmptySecret(value: string | undefined): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (trimmed.length < 8) return false;
  // Reject obvious template placeholders from .env.example
  if (trimmed.startsWith('your_') || trimmed.includes('<REPLACE_ME>')) return false;
  return true;
}

export function detectEnvironment(env: WorkerEnv, requestUrl: URL): RuntimeEnvironment {
  const raw = env.APP_ENV?.trim().toLowerCase();
  if (raw === 'production') return 'production';
  if (raw === 'preview') return 'preview';
  if (raw === 'development' || raw === 'local' || raw === 'dev') return 'development';

  const host = requestUrl.hostname.toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1' || host.endsWith('.e2b.app')) {
    return 'development';
  }
  if (host.includes('-payperask.') || host.includes('.preview.')) {
    return 'preview';
  }
  return 'production';
}

export function resolveQuestionPriceUsdc(env: WorkerEnv): number {
  if (!env.QUESTION_PRICE_USDC) return DEFAULT_QUESTION_PRICE_USDC;
  const parsed = Number(env.QUESTION_PRICE_USDC);
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 100) {
    return DEFAULT_QUESTION_PRICE_USDC;
  }
  return Number(parsed.toFixed(2));
}

export function resolveMerchantRecipientWallet(env: WorkerEnv): string | undefined {
  if (hasNonEmptySecret(env.X402_RECIPIENT_WALLET)) {
    return env.X402_RECIPIENT_WALLET!.trim();
  }
  if (hasNonEmptySecret(env.X402_RECIPIENT_USDC_TOKEN_ACCOUNT)) {
    return env.X402_RECIPIENT_USDC_TOKEN_ACCOUNT!.trim();
  }
  return undefined;
}

export function resolveSolanaCluster(env: WorkerEnv): SolanaClusterSlug {
  // Phase 3B explicitly disallows Solana Mainnet and locks all x402 operations to Solana Devnet.
  const raw = env.SOLANA_NETWORK?.trim().toLowerCase();
  if (raw === 'solana-devnet' || !raw) {
    return 'solana-devnet';
  }
  return 'solana-devnet';
}

export function isMainnetMisconfigured(env: WorkerEnv): boolean {
  const raw = env.SOLANA_NETWORK?.trim().toLowerCase();
  if (!raw) return false;
  return raw.includes('mainnet') || raw.includes('5eykt4usfv8p8njdtrepy1vzqkqzkvdp');
}

export function resolveSolanaRpcUrl(env: WorkerEnv): string {
  const raw = env.SOLANA_RPC_URL?.trim();
  if (raw && raw.startsWith('https://') && !raw.toLowerCase().includes('mainnet')) {
    return raw;
  }
  return DEFAULT_SOLANA_DEVNET_RPC_URL;
}

export function resolveFacilitatorUrl(env: WorkerEnv): string {
  const raw = env.X402_FACILITATOR_URL?.trim();
  if (raw && raw.startsWith('https://')) {
    return raw.replace(/\/+$/, '');
  }
  return DEFAULT_X402_FACILITATOR_URL;
}

export function hasExplicitGeminiModelOverride(env: WorkerEnv): boolean {
  const raw = env.GEMINI_MODEL?.trim();
  return Boolean(raw && /^[a-z0-9._-]+$/i.test(raw));
}

export function resolveGeminiModel(env: WorkerEnv): string {
  const raw = env.GEMINI_MODEL?.trim();
  if (raw && /^[a-z0-9._-]+$/i.test(raw)) {
    return raw;
  }
  return DEFAULT_GEMINI_MODEL;
}

export function resolveGeminiApiVersion(env: WorkerEnv): string {
  const raw = env.GEMINI_API_VERSION?.trim();
  if (raw === 'v1' || raw === 'v1beta' || raw === 'v1alpha') {
    return raw;
  }
  return DEFAULT_GEMINI_API_VERSION;
}

export function hasExplicitElevenLabsModelOverride(env: WorkerEnv): boolean {
  const raw = env.ELEVENLABS_MODEL?.trim();
  return Boolean(raw && /^[a-z0-9._-]+$/i.test(raw));
}

export function resolveElevenLabsModel(env: WorkerEnv): string {
  const raw = env.ELEVENLABS_MODEL?.trim();
  if (raw && /^[a-z0-9._-]+$/i.test(raw)) {
    return raw;
  }
  return DEFAULT_ELEVENLABS_MODEL;
}

export function resolveElevenLabsOutputFormat(env: WorkerEnv): string {
  const raw = env.ELEVENLABS_OUTPUT_FORMAT?.trim();
  if (raw && /^mp3_\d+_\d+$/.test(raw)) {
    return raw;
  }
  return DEFAULT_ELEVENLABS_OUTPUT_FORMAT;
}

/**
 * Computes sanitized, secret-free runtime & integration status from Cloudflare Worker `env`.
 * Never returns or logs raw secret strings.
 */
export function resolveWorkerRuntimeConfig(
  env: WorkerEnv,
  requestUrl: URL
): ResolvedWorkerRuntimeConfig {
  const environment = detectEnvironment(env, requestUrl);
  const questionPriceUsdc = resolveQuestionPriceUsdc(env);
  const cluster = resolveSolanaCluster(env);
  const caip2NetworkId = SOLANA_CAIP2_BY_CLUSTER[cluster];
  const geminiModel = resolveGeminiModel(env);
  const geminiModelExplicitlyPinned = hasExplicitGeminiModelOverride(env);
  const geminiApiVersion = resolveGeminiApiVersion(env);
  const elevenLabsModel = resolveElevenLabsModel(env);
  const elevenLabsModelExplicitlyPinned = hasExplicitElevenLabsModelOverride(env);
  const elevenLabsOutputFormat = resolveElevenLabsOutputFormat(env);

  const geminiSecretPresent = hasNonEmptySecret(env.GEMINI_API_KEY);
  const elevenLabsSecretPresent = hasNonEmptySecret(env.ELEVENLABS_API_KEY);
  const recipientConfigured = Boolean(resolveMerchantRecipientWallet(env));
  const facilitatorUrl = resolveFacilitatorUrl(env);
  const solanaRpcUrl = resolveSolanaRpcUrl(env);
  const facilitatorConfigured = Boolean(facilitatorUrl.startsWith('https://'));
  const liveSettlementEnabled =
    env.X402_LIVE_SETTLEMENT_ENABLED?.trim().toLowerCase() === 'true' &&
    recipientConfigured &&
    !isMainnetMisconfigured(env);

  // Real Gemini AI and ElevenLabs TTS remain available whenever their Worker secrets are configured.
  // Phase 3A keeps default production runtime in DEMO mode unless X402_LIVE_SETTLEMENT_ENABLED=true
  // and recipient configuration are explicitly present, while exposing the Devnet x402 V2 quote/review sandbox.
  const liveGeminiAvailable = geminiSecretPresent;
  const liveElevenLabsAvailable = elevenLabsSecretPresent;
  const liveX402SandboxAvailable = !isMainnetMisconfigured(env);
  const liveModeAvailable = liveSettlementEnabled;
  const mode: RuntimeExecutionMode =
    env.PAYPERASK_MODE?.trim().toUpperCase() === 'LIVE' && liveSettlementEnabled
      ? 'LIVE'
      : 'DEMO';

  return {
    environment,
    mode,
    liveModeAvailable,
    liveGeminiAvailable,
    liveElevenLabsAvailable,
    liveX402SandboxAvailable,
    liveSettlementEnabled,
    geminiModel,
    geminiModelExplicitlyPinned,
    geminiApiVersion,
    elevenLabsModel,
    elevenLabsModelExplicitlyPinned,
    elevenLabsOutputFormat,
    questionPriceUsdc,
    cluster,
    caip2NetworkId,
    expectedGenesisHash: SOLANA_DEVNET_GENESIS_HASH,
    solanaRpcUrl,
    facilitatorUrl,
    usdcMintAddress: SOLANA_DEVNET_USDC_MINT,
    recipientConfigured,
    facilitatorConfigured,
    geminiSecretPresent,
    elevenLabsSecretPresent,
    integrations: {
      gemini: {
        configured: geminiSecretPresent,
        enabled: geminiSecretPresent,
        provider: 'Google Gemini API (@google/genai)',
        mode: geminiSecretPresent ? 'live_ready' : 'demo',
        model: geminiModel,
      },
      elevenlabs: {
        configured: elevenLabsSecretPresent,
        enabled: elevenLabsSecretPresent,
        provider: 'ElevenLabs Text-to-Speech API',
        mode: elevenLabsSecretPresent ? 'live_ready' : 'demo',
        model: elevenLabsModel,
      },
      x402Solana: {
        configured: recipientConfigured && facilitatorConfigured,
        enabled: liveSettlementEnabled,
        provider: 'Solana x402 V2 (@x402/core + @x402/svm · exact · Devnet USDC)',
        mode: liveSettlementEnabled
          ? 'live_ready'
          : facilitatorConfigured
            ? 'live_unconfigured'
            : 'demo',
      },
    },
    voices: VOICE_PROFILES,
  };
}
