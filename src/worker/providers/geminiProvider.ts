import type {
  AIAnswerService,
  GenerateAnswerOptions,
} from '../services/interfaces';
import type { ProviderSelectionMode, ServerAIAnswerOutput } from '../types';
import { SECURITY_LIMITS } from '../utils/constants';
import { HttpError, UnconfiguredProviderError } from '../utils/errors';
import { createRequestId } from '../utils/http';

/**
 * Explicit DEMO AI Answer Provider (server-side counterpart).
 * Clearly marked `mode: 'DEMO'` — never masquerades as live Google Gemini inference.
 */
export class DemoServerAIAnswerProvider implements AIAnswerService {
  public readonly providerId = 'demo-gemini-simulator';
  public readonly selectionMode: ProviderSelectionMode = 'demo';

  async generateAnswer(
    question: string,
    _options?: GenerateAnswerOptions
  ): Promise<ServerAIAnswerOutput> {
    const trimmed = question.trim();
    if (trimmed.length < SECURITY_LIMITS.MIN_QUESTION_LENGTH) {
      throw new HttpError(400, 'QUESTION_TOO_SHORT', 'Question is below minimum length.');
    }

    return {
      answerId: `demo_srv_${createRequestId().slice(0, 12)}`,
      question: trimmed,
      summary: `DEMO server preview for "${trimmed.slice(0, 88)}${trimmed.length > 88 ? '...' : ''}". Live Google Gemini inference is disabled in Phase 2A.`,
      bodyParagraphs: [
        'This response was produced by DemoServerAIAnswerProvider with explicit DEMO labeling.',
        'In Phase 2B, once x402 V2 Solana Devnet settlement verification and GEMINI_API_KEY are enabled, GeminiAnswerProvider will execute real server-side inference.',
      ],
      keyTakeaways: [
        'Explicit DEMO provider selection — never presented as live Gemini output.',
        'API keys remain strictly inside Cloudflare Worker secrets.',
      ],
      modelLabel: 'gemini-2.5-flash (DEMO-SERVER)',
      latencyMs: 1,
      createdAt: new Date().toISOString(),
      mode: 'DEMO',
      simulatedNotice:
        'DEMO provider output. Live Google Gemini API calls are not enabled in Phase 2A.',
    };
  }
}

export interface GeminiProviderConfig {
  apiKey?: string;
  model?: string;
}

/**
 * Prepared Google Gemini API Provider (Phase 2A foundation).
 * Holds server-only secret configuration without faking live responses.
 */
export class GeminiAnswerProvider implements AIAnswerService {
  public readonly providerId = 'google-gemini';
  public readonly selectionMode: ProviderSelectionMode;
  private readonly hasApiKey: boolean;
  public readonly targetModel: string;

  constructor(config: GeminiProviderConfig) {
    this.hasApiKey = Boolean(config.apiKey && config.apiKey.trim().length >= 8);
    this.targetModel = config.model ?? 'gemini-2.5-flash';
    this.selectionMode = 'live_unconfigured';
  }

  async generateAnswer(
    _question: string,
    _options?: GenerateAnswerOptions
  ): Promise<ServerAIAnswerOutput> {
    const reason = this.hasApiKey
      ? 'awaiting Phase 2B live x402 payment gate & Gemini API activation'
      : 'missing GEMINI_API_KEY Worker secret';
    throw new UnconfiguredProviderError('GeminiAnswerProvider', reason);
  }
}
