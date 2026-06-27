import { describe, it, expect, vi } from 'vitest';
import { invokeWithRetry, withRetry, InvokeError } from './use-invoke-with-retry';

describe('invokeWithRetry', () => {
  it('succeeds on first attempt without retry', async () => {
    const fn = vi.fn().mockResolvedValue('success');
    const result = await invokeWithRetry(fn);
    expect(result).toBe('success');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('retries on failure and eventually succeeds', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(new Error('temporary error'))
      .mockRejectedValueOnce(new Error('retry error'))
      .mockResolvedValue('success after retry');

    const result = await invokeWithRetry(fn, { maxRetries: 3, baseDelayMs: 10 });
    expect(result).toBe('success after retry');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('throws InvokeError after max retries exceeded', async () => {
    const error = new Error('persistent error');
    const fn = vi.fn().mockRejectedValue(error);

    await expect(invokeWithRetry(fn, { maxRetries: 2, baseDelayMs: 10 }))
      .rejects.toThrow(InvokeError);

    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('respects custom retryOn filter', async () => {
    const fn = vi.fn().mockRejectedValue(new Error('non-retryable'));

    await expect(invokeWithRetry(fn, {
      maxRetries: 3,
      baseDelayMs: 10,
      retryOn: () => false,
    })).rejects.toThrow(InvokeError);

    // When retryOn returns false, the function is called once (initial attempt),
    // then the error propagates without retrying
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('InvokeError contains original error and attempt count', async () => {
    const original = new Error('test error');
    const fn = vi.fn().mockRejectedValue(original);

    try {
      await invokeWithRetry(fn, { maxRetries: 1, baseDelayMs: 10 });
    } catch (e) {
      expect(e).toBeInstanceOf(InvokeError);
      expect((e as InvokeError).originalError).toBe(original);
      expect((e as InvokeError).attempts).toBe(2);
    }
  });

  it('uses exponential backoff for delays', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(new Error('err1'))
      .mockRejectedValueOnce(new Error('err2'))
      .mockResolvedValue('ok');

    const start = Date.now();
    await invokeWithRetry(fn, { maxRetries: 2, baseDelayMs: 50, maxDelayMs: 200 });
    const elapsed = Date.now() - start;

    expect(elapsed).toBeGreaterThanOrEqual(90);
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('uses default options when none provided', async () => {
    const fn = vi.fn()
      .mockRejectedValue(new Error('persistent error'));

    await expect(invokeWithRetry(fn, { baseDelayMs: 10, maxDelayMs: 100 })).rejects.toThrow(InvokeError);
    expect(fn).toHaveBeenCalledTimes(4);
  }, 10000);
});

describe('withRetry', () => {
  it('passes through a resolved promise', async () => {
    const promise = Promise.resolve('success');
    const result = await withRetry(promise);
    expect(result).toBe('success');
  });

  it('rejects when promise is rejected', async () => {
    const promise = Promise.reject(new Error('fail'));
    await expect(withRetry(promise, { maxRetries: 0 })).rejects.toThrow(InvokeError);
  });
});
