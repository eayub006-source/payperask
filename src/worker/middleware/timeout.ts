import { SECURITY_LIMITS } from '../utils/constants';
import { HttpError } from '../utils/errors';

/**
 * Executes an async operation under a strict server-side timeout budget
 * with an AbortSignal propagated down to upstream fetch/provider calls.
 */
export async function withRequestTimeout<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number = SECURITY_LIMITS.REQUEST_TIMEOUT_MS,
  parentSignal?: AbortSignal
): Promise<T> {
  const controller = new AbortController();

  const onParentAbort = () => controller.abort();
  if (parentSignal) {
    if (parentSignal.aborted) {
      controller.abort();
    } else {
      parentSignal.addEventListener('abort', onParentAbort, { once: true });
    }
  }

  let timerId: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timerId = setTimeout(() => {
      controller.abort();
      reject(
        new HttpError(
          504,
          'REQUEST_TIMEOUT',
          `Request exceeded the ${timeoutMs}ms execution timeout.`
        )
      );
    }, timeoutMs);
  });

  try {
    return await Promise.race([operation(controller.signal), timeoutPromise]);
  } finally {
    if (timerId !== undefined) {
      clearTimeout(timerId);
    }
    if (parentSignal) {
      parentSignal.removeEventListener('abort', onParentAbort);
    }
  }
}
