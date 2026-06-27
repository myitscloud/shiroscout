/**
 * Retry wrapper for Tauri invocations (F-3)
 * Exponential backoff with configurable max retries
 */

export interface RetryOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  retryOn?: (error: unknown) => boolean;
}

const DEFAULT_OPTIONS: Required<RetryOptions> = {
  maxRetries: 3,
  baseDelayMs: 1000,
  maxDelayMs: 10000,
  retryOn: () => true,
};

export class InvokeError extends Error {
  constructor(
    message: string,
    public readonly originalError: unknown,
    public readonly attempts: number,
  ) {
    super(message);
    this.name = 'InvokeError';
  }
}

/**
 * Invoke a function with automatic retry on failure.
 * Uses exponential backoff: baseDelayMs * 2^attempt (capped at maxDelayMs)
 */
export async function invokeWithRetry<T>(
  invokeFn: () => Promise<T>,
  options?: RetryOptions,
): Promise<T> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  let lastError: unknown;

  for (let attempt = 0; attempt <= opts.maxRetries; attempt++) {
    try {
      return await invokeFn();
    } catch (error) {
      lastError = error;

      // If retryOn returns false, don't retry — propagate immediately
      if (!opts.retryOn(error)) {
        throw new InvokeError(
          `Not retrying: filter rejected error`,
          error,
          attempt + 1,
        );
      }

      if (attempt < opts.maxRetries) {
        const delay = Math.min(
          opts.baseDelayMs * Math.pow(2, attempt),
          opts.maxDelayMs,
        );
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }

  throw new InvokeError(
    `Failed after ${opts.maxRetries + 1} attempts`,
    lastError,
    opts.maxRetries + 1,
  );
}

/**
 * Higher-order function that wraps a Tauri invoke call with retry logic.
 */
export function withRetry<T>(
  invokePromise: Promise<T>,
  options?: RetryOptions,
): Promise<T> {
  return invokeWithRetry(() => invokePromise, options);
}