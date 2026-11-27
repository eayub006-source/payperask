import { AIAnswerResult } from '../../types';
import { appConfig } from '../../utils/env';
import { AIAnswerService, GenerateAnswerInput } from './types';

interface DevGeminiBridgeResponse {
  requestId: string;
  aiMode: 'LIVE';
  paymentMode: 'DEMO';
  paymentSimulated: boolean;
  answer: AIAnswerResult;
}

interface BackendApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
    requestId?: string;
  };
}

/**
 * Real Backend Google Gemini Answer Adapter (`POST /api/dev/gemini-ask`).
 *
 * Security & Separation Guarantees:
 * - Never touches or embeds `GEMINI_API_KEY` on the client.
 * - Requires an explicit simulated x402 authorization header (`X-PAYMENT`) and explicit
 *   `X-PayPerAsk-Dev-AI-Bridge` header — preserving the payment-gated architecture without
 *   claiming real cryptocurrency settlement occurred.
 * - Never silently falls back to fake/demo answers on failure; surfaces real API errors clearly.
 */
export class LiveGeminiAnswerProvider implements AIAnswerService {
  public readonly providerName = 'Google Gemini API (Server-Side LIVE)';

  async generateAnswer(input: GenerateAnswerInput): Promise<AIAnswerResult> {
    const response = await fetch(`${appConfig.apiBasePath}/dev/gemini-ask`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-PAYMENT': input.paymentProof.paymentProofHeader,
        'X-PayPerAsk-Dev-AI-Bridge': 'phase2b-simulated-x402',
      },
      body: JSON.stringify({
        question: input.question.trim(),
        ...(input.voiceId ? { voiceId: input.voiceId } : {}),
      }),
      signal: input.signal,
    });

    if (!response.ok) {
      let backendMessage: string | undefined;
      try {
        const errPayload = (await response.json()) as BackendApiErrorPayload;
        backendMessage = errPayload.error?.message;
      } catch {
        // Ignore non-JSON upstream gateway errors
      }

      throw new Error(
        backendMessage ||
          `Google Gemini backend request failed (HTTP ${response.status}). Switch AI Engine back to DEMO if GEMINI_API_KEY is not configured locally.`
      );
    }

    const payload = (await response.json()) as DevGeminiBridgeResponse;
    if (!payload?.answer || typeof payload.answer.summary !== 'string') {
      throw new Error('Backend returned an unexpected Gemini response format.');
    }

    return {
      ...payload.answer,
      mode: 'LIVE',
    };
  }
}
