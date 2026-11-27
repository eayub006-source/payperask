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
  DEFAULT_QUESTION_PRICE_USDC,
  SOLANA_CAIP2_BY_CLUSTER,
  SOLANA_DEVNET_USDC_MINT,
} from './constants';

export interface ResolvedWorkerRuntimeConfig {
  environment: RuntimeEnvironment;
  mode: RuntimeExecutionMode;
  liveModeAvailable: boolean;
  questionPriceUsdc: number;
  cluster: SolanaClusterSlug;
  caip2NetworkId: Caip2SolanaNetwork;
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

function hasNonEmptySecret(value: string | undefined): boolean {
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

export function resolveSolanaCluster(env: WorkerEnv): SolanaClusterSlug {
  // Phase 2A locks settlement preparation to Solana Devnet for safety
  const raw = env.SOLANA_NETWORK?.trim().toLowerCase();
  if (raw === 'solana-devnet' || !raw) {
    return 'solana-devnet';
  }
  return 'solana-devnet';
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

  const geminiSecretPresent = hasNonEmptySecret(env.GEMINI_API_KEY);
  const elevenLabsSecretPresent = hasNonEmptySecret(env.ELEVENLABS_API_KEY);
  const recipientConfigured = hasNonEmptySecret(
    env.X402_RECIPIENT_USDC_TOKEN_ACCOUNT ?? env.X402_RECIPIENT_WALLET
  );
  const facilitatorConfigured = Boolean(
    env.X402_FACILITATOR_URL && env.X402_FACILITATOR_URL.trim().startsWith('https://')
  );

  // Phase 2A explicitly keeps real payment processing and live upstream invocation disabled
  // until Phase 2B wires live x402 facilitator verification + Gemini + ElevenLabs SDK calls.
  const requestedLive = env.PAYPERASK_MODE?.trim().toUpperCase() === 'LIVE';
  const allSecretsPresent =
    geminiSecretPresent && elevenLabsSecretPresent && recipientConfigured && facilitatorConfigured;

  const liveModeAvailable = false; // Phase 2A gate: real settlement & live providers intentionally not yet enabled
  const mode: RuntimeExecutionMode = requestedLive && allSecretsPresent && liveModeAvailable ? 'LIVE' : 'DEMO';

  return {
    environment,
    mode,
    liveModeAvailable,
    questionPriceUsdc,
    cluster,
    caip2NetworkId,
    usdcMintAddress: SOLANA_DEVNET_USDC_MINT,
    recipientConfigured,
    facilitatorConfigured,
    geminiSecretPresent,
    elevenLabsSecretPresent,
    integrations: {
      gemini: {
        configured: geminiSecretPresent,
        enabled: false,
        provider: 'Google Gemini API',
        mode: geminiSecretPresent ? 'live_unconfigured' : 'demo',
      },
      elevenlabs: {
        configured: elevenLabsSecretPresent,
        enabled: false,
        provider: 'ElevenLabs Text-to-Speech API',
        mode: elevenLabsSecretPresent ? 'live_unconfigured' : 'demo',
      },
      x402Solana: {
        configured: recipientConfigured && facilitatorConfigured,
        enabled: false,
        provider: 'Solana x402 V2 (exact · Devnet USDC)',
        mode: recipientConfigured && facilitatorConfigured ? 'live_unconfigured' : 'demo',
      },
    },
    voices: VOICE_PROFILES,
  };
}
