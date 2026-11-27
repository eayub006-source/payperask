import { SECURITY_LIMITS } from '../utils/constants';
import { HttpError } from '../utils/errors';

interface RateBucket {
  count: number;
  resetAtMs: number;
}

const MAX_TRACKED_CLIENTS = 2048;
const rateBuckets = new Map<string, RateBucket>();

export interface RateLimitCheckResult {
  limit: number;
  remaining: number;
  resetEpochSeconds: number;
  headers: Record<string, string>;
}

function pruneExpiredBuckets(nowMs: number): void {
  if (rateBuckets.size < MAX_TRACKED_CLIENTS) return;
  for (const [key, bucket] of rateBuckets.entries()) {
    if (bucket.resetAtMs <= nowMs) {
      rateBuckets.delete(key);
    }
  }
  // Hard cap eviction of oldest entry if map is still full under burst load
  if (rateBuckets.size >= MAX_TRACKED_CLIENTS) {
    const oldestKey = rateBuckets.keys().next().value;
    if (oldestKey !== undefined) {
      rateBuckets.delete(oldestKey);
    }
  }
}

export function extractClientIdentifier(request: Request): string {
  const cfIp = request.headers.get('cf-connecting-ip');
  if (cfIp && cfIp.trim()) return cfIp.trim();

  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }

  return 'anonymous-local';
}

/**
 * Sliding fixed-window per-isolate rate limiter for Cloudflare Workers.
 * Protects `/api/*` endpoints against burst abuse while returning standard RateLimit headers.
 */
export function enforceRateLimit(
  clientIp: string,
  bucketScope: 'read' | 'write' | 'gemini_live' | 'elevenlabs_live',
  nowMs = Date.now()
): RateLimitCheckResult {
  pruneExpiredBuckets(nowMs);

  const limit =
    bucketScope === 'gemini_live'
      ? SECURITY_LIMITS.RATE_LIMIT_MAX_LIVE_GEMINI_REQUESTS
      : bucketScope === 'elevenlabs_live'
      ? SECURITY_LIMITS.RATE_LIMIT_MAX_LIVE_TTS_REQUESTS
      : bucketScope === 'write'
      ? SECURITY_LIMITS.RATE_LIMIT_MAX_WRITE_REQUESTS
      : SECURITY_LIMITS.RATE_LIMIT_MAX_READ_REQUESTS;

  const key = `${bucketScope}:${clientIp}`;
  const existing = rateBuckets.get(key);

  let bucket: RateBucket;
  if (!existing || existing.resetAtMs <= nowMs) {
    bucket = {
      count: 1,
      resetAtMs: nowMs + SECURITY_LIMITS.RATE_LIMIT_WINDOW_MS,
    };
    rateBuckets.set(key, bucket);
  } else {
    existing.count += 1;
    bucket = existing;
  }

  const remaining = Math.max(0, limit - bucket.count);
  const resetEpochSeconds = Math.ceil(bucket.resetAtMs / 1000);
  const retryAfterSeconds = Math.max(1, Math.ceil((bucket.resetAtMs - nowMs) / 1000));

  const headers: Record<string, string> = {
    'X-RateLimit-Limit': String(limit),
    'X-RateLimit-Remaining': String(remaining),
    'X-RateLimit-Reset': String(resetEpochSeconds),
  };

  if (bucket.count > limit) {
    throw new HttpError(
      429,
      'RATE_LIMIT_EXCEEDED',
      'Too many requests. Please wait briefly before retrying.',
      { retryAfterSeconds }
    );
  }

  return {
    limit,
    remaining,
    resetEpochSeconds,
    headers,
  };
}

export function resetRateLimiterForTests(): void {
  rateBuckets.clear();
}
