// apps/service/src/provider/retry.test.ts
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { calculateBackoffDelay, sleep, executeWithRetry } from './retry.js';
import type { RetryPolicy } from './retry.js';

describe('calculateBackoffDelay', () => {
  test('RETRY-1: returns value in [0, baseDelay] for attempt 0', () => {
    // With default base of 1000ms, attempt 0: random(0, min(30000, 1000 * 2^0))
    // = random(0, 1000)
    for (let i = 0; i < 100; i++) {
      const delay = calculateBackoffDelay(0);
      expect(delay).toBeGreaterThanOrEqual(0);
      expect(delay).toBeLessThanOrEqual(1000);
    }
  });

  test('RETRY-2: exponential growth with attempt number', () => {
    // attempt 0: max 1000, attempt 1: max 2000, attempt 2: max 4000
    const maxAttempt0 = 1000;
    const maxAttempt1 = 2000;
    const maxAttempt2 = 4000;

    for (let i = 0; i < 100; i++) {
      expect(calculateBackoffDelay(0)).toBeLessThanOrEqual(maxAttempt0);
      expect(calculateBackoffDelay(1)).toBeLessThanOrEqual(maxAttempt1);
      expect(calculateBackoffDelay(2)).toBeLessThanOrEqual(maxAttempt2);
    }
  });

  test('RETRY-3: delay is capped at maxDelayMs', () => {
    // Very high attempt number should be capped at max delay
    for (let i = 0; i < 100; i++) {
      const delay = calculateBackoffDelay(20, 1000, 30_000);
      expect(delay).toBeLessThanOrEqual(30_000);
    }
  });

  test('RETRY-4: custom baseDelayMs and maxDelayMs respected', () => {
    for (let i = 0; i < 100; i++) {
      const delay = calculateBackoffDelay(0, 500, 5000);
      expect(delay).toBeGreaterThanOrEqual(0);
      expect(delay).toBeLessThanOrEqual(500);
    }
  });

  test('RETRY-5: delay is always non-negative', () => {
    for (let attempt = 0; attempt < 10; attempt++) {
      for (let i = 0; i < 50; i++) {
        expect(calculateBackoffDelay(attempt)).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe('sleep', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('RETRY-6: sleep resolves after specified delay', async () => {
    const promise = sleep(1000);
    await vi.advanceTimersByTimeAsync(1000);
    await expect(promise).resolves.toBeUndefined();
  });
});

describe('executeWithRetry', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('RETRY-7: returns result on first success', async () => {
    const fn = vi.fn().mockResolvedValue('success');
    const policy: RetryPolicy = {
      maxRetries: 3,
      isRetryable: () => true,
    };

    const result = await executeWithRetry(fn, policy);

    expect(result).toBe('success');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  test('RETRY-8: retries on retryable error and succeeds', async () => {
    let callCount = 0;
    const fn = vi.fn().mockImplementation(async () => {
      callCount++;
      if (callCount < 3) {
        throw new Error('transient');
      }
      return 'eventual success';
    });

    const policy: RetryPolicy = {
      maxRetries: 3,
      isRetryable: () => true,
    };

    const promise = executeWithRetry(fn, policy);

    // Advance through retry delays
    for (let i = 0; i < 3; i++) {
      await vi.advanceTimersByTimeAsync(60_000);
    }

    const result = await promise;
    expect(result).toBe('eventual success');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  test('RETRY-9: throws on non-retryable error without retry', async () => {
    const fn = vi.fn().mockRejectedValue(new Error('fatal'));
    const policy: RetryPolicy = {
      maxRetries: 3,
      isRetryable: () => false,
    };

    await expect(executeWithRetry(fn, policy)).rejects.toThrow('fatal');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  test('RETRY-10: throws last error when retries exhausted', async () => {
    const fn = vi.fn().mockRejectedValue(new Error('still failing'));
    const policy: RetryPolicy = {
      maxRetries: 2,
      isRetryable: () => true,
    };

    const promise = executeWithRetry(fn, policy);

    // Advance through all retry delays
    for (let i = 0; i <= 3; i++) {
      await vi.advanceTimersByTimeAsync(60_000);
    }

    await expect(promise).rejects.toThrow('still failing');
    expect(fn).toHaveBeenCalledTimes(3); // initial + 2 retries
  });

  test('RETRY-11: respects maxRetries count', async () => {
    const fn = vi.fn().mockRejectedValue(new Error('fail'));
    const policy: RetryPolicy = {
      maxRetries: 1,
      isRetryable: () => true,
    };

    const promise = executeWithRetry(fn, policy);

    for (let i = 0; i <= 2; i++) {
      await vi.advanceTimersByTimeAsync(60_000);
    }

    await expect(promise).rejects.toThrow('fail');
    expect(fn).toHaveBeenCalledTimes(2); // initial + 1 retry
  });

  test('RETRY-12: uses isRetryable to determine retry eligibility', async () => {
    let callCount = 0;
    const fn = vi.fn().mockImplementation(async () => {
      callCount++;
      if (callCount === 1) throw Object.assign(new Error('retryable'), { status: 429 });
      if (callCount === 2) throw Object.assign(new Error('fatal'), { status: 400 });
      return 'success';
    });

    const policy: RetryPolicy = {
      maxRetries: 3,
      isRetryable: (err) => {
        const status = (err as { status?: number }).status;
        return status === 429;
      },
    };

    const promise = executeWithRetry(fn, policy);
    await vi.advanceTimersByTimeAsync(60_000);

    // Second call throws non-retryable, should propagate
    await expect(promise).rejects.toThrow('fatal');
    expect(fn).toHaveBeenCalledTimes(2);
  });
});
