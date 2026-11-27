import {
  enforceRateLimit,
  extractClientIdentifier,
} from './middleware/rateLimit';
import { withRequestTimeout } from './middleware/timeout';
import { handleAskPost } from './routes/ask';
import { handleConfigGet } from './routes/config';
import { handleDevElevenLabsTtsPost } from './routes/devElevenLabsTts';
import { handleDevGeminiAskPost } from './routes/devGeminiAsk';
import { handleHealthGet } from './routes/health';
import { handleX402QuotePost, handleX402SupportedGet } from './routes/x402';
import type { RequestContext, WorkerEnv } from './types';
import { SECURITY_LIMITS } from './utils/constants';
import { HttpError } from './utils/errors';
import { createRequestId, errorResponse } from './utils/http';

function normalizeApiPath(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return pathname.slice(0, -1);
  }
  return pathname;
}

function buildCorsPreflightResponse(request: Request, requestId: string): Response {
  const origin = request.headers.get('origin');
  const requestOrigin = new URL(request.url).origin;

  // Same-origin or non-credentialed preflight only
  const allowedOrigin = origin && origin === requestOrigin ? origin : requestOrigin;

  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': allowedOrigin,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers':
        'Content-Type, PAYMENT-SIGNATURE, X-PayPerAsk-Dev-AI-Bridge',
      'Access-Control-Expose-Headers':
        'PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-Request-Id',
      'Access-Control-Max-Age': '86400',
      'X-Request-Id': requestId,
    },
  });
}

async function routeApiRequest(
  request: Request,
  env: WorkerEnv,
  ctx: RequestContext
): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return buildCorsPreflightResponse(request, ctx.requestId);
  }

  const normalizedPath = normalizeApiPath(ctx.url.pathname);
  const isWriteMethod = request.method !== 'GET' && request.method !== 'HEAD';

  let rateHeaders: Record<string, string> = {};
  try {
    const rateResult = enforceRateLimit(
      ctx.clientIp,
      isWriteMethod ? 'write' : 'read',
      ctx.startedAtMs
    );
    rateHeaders = rateResult.headers;

    return await withRequestTimeout(
      async (signal) => {
        if (normalizedPath === '/api/health') {
          if (request.method !== 'GET') {
            throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'Use GET for /api/health.');
          }
          return await handleHealthGet(env, ctx, rateHeaders);
        }

        if (normalizedPath === '/api/config') {
          if (request.method !== 'GET') {
            throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'Use GET for /api/config.');
          }
          return handleConfigGet(env, ctx, rateHeaders);
        }

        if (normalizedPath === '/api/ask') {
          if (request.method !== 'POST') {
            throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'Use POST for /api/ask.');
          }
          return await handleAskPost(request, env, ctx, rateHeaders, signal);
        }

        if (normalizedPath === '/api/x402/supported') {
          if (request.method !== 'GET') {
            throw new HttpError(
              405,
              'METHOD_NOT_ALLOWED',
              'Use GET for /api/x402/supported.'
            );
          }
          return await handleX402SupportedGet(env, ctx, rateHeaders);
        }

        if (normalizedPath === '/api/x402/quote') {
          if (request.method !== 'POST') {
            throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'Use POST for /api/x402/quote.');
          }
          return await handleX402QuotePost(request, env, ctx, rateHeaders);
        }

        if (normalizedPath === '/api/dev/gemini-ask') {
          if (request.method !== 'POST') {
            throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'Use POST for /api/dev/gemini-ask.');
          }
          return await handleDevGeminiAskPost(request, env, ctx, rateHeaders, signal);
        }

        if (normalizedPath === '/api/dev/elevenlabs-tts') {
          if (request.method !== 'POST') {
            throw new HttpError(
              405,
              'METHOD_NOT_ALLOWED',
              'Use POST for /api/dev/elevenlabs-tts.'
            );
          }
          return await handleDevElevenLabsTtsPost(request, env, ctx, rateHeaders, signal);
        }

        throw new HttpError(
          404,
          'API_ROUTE_NOT_FOUND',
          `API endpoint "${normalizedPath}" does not exist.`
        );
      },
      SECURITY_LIMITS.REQUEST_TIMEOUT_MS,
      request.signal
    );
  } catch (err) {
    return errorResponse(err, ctx.requestId, rateHeaders);
  }
}

/**
 * Cloudflare Worker Entrypoint for PayPerAsk.
 * - Routes `/api/*` requests directly through the modular TypeScript Worker backend.
 * - Delegates all non-API requests to Cloudflare Workers Static Assets (`env.ASSETS`)
 *   with `single-page-application` fallback preserving `/`, `/app`, `/history`, `/settings`.
 */
export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      const ctx: RequestContext = {
        requestId: createRequestId(),
        clientIp: extractClientIdentifier(request),
        startedAtMs: Date.now(),
        url,
      };
      return routeApiRequest(request, env, ctx);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Static assets binding (ASSETS) is not configured.', {
      status: 404,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  },
};
