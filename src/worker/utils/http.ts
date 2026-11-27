import type { ApiErrorPayload } from '../types';
import { HttpError } from './errors';

const BASE_SECURITY_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store, no-cache, must-revalidate',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

export function jsonResponse<T>(
  payload: T,
  init: {
    status?: number;
    requestId: string;
    headers?: Record<string, string>;
  }
): Response {
  const status = init.status ?? 200;
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...BASE_SECURITY_HEADERS,
      'X-Request-Id': init.requestId,
      ...(init.headers ?? {}),
    },
  });
}

export function errorResponse(
  error: unknown,
  requestId: string,
  extraHeaders?: Record<string, string>
): Response {
  if (error instanceof HttpError) {
    const body: ApiErrorPayload = {
      error: {
        code: error.code,
        message: error.message,
        requestId,
        ...(error.details ? { details: error.details } : {}),
      },
    };
    return jsonResponse(body, {
      status: error.status,
      requestId,
      headers: {
        ...(extraHeaders ?? {}),
        ...(error.responseHeaders ?? {}),
      },
    });
  }

  // Never leak stack traces, internal URLs, or secret values on unexpected errors
  const body: ApiErrorPayload = {
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected server error occurred while processing the request.',
      requestId,
    },
  };

  return jsonResponse(body, {
    status: 500,
    requestId,
    headers: extraHeaders,
  });
}

export function createRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function usdcToAtomicUnits(amountUsdc: number): string {
  return Math.round(amountUsdc * 1_000_000).toString();
}
