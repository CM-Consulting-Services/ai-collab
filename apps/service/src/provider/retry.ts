// apps/service/src/provider/retry.ts
//
// Shared retry utility for provider adapters.
// Extracted from adapter-specific implementations (8.2.x, 8.3.x).
// Pure functions for testability and reuse.

/**
 * Configuration for retry behavior.
 *
 * Adapters create a RetryPolicy with their vendor-specific
 * retryable-status-code logic. The shared utility handles
 * backoff timing and attempt counting.
 */
export interface RetryPolicy {
  /** Maximum number of retry attempts (not counting the initial attempt). */
  readonly maxRetries: number;
  /** Base delay in milliseconds for the first retry. Default: 1000. */
  readonly baseDelayMs?: number;
  /** Maximum delay cap in milliseconds. Default: 30000. */
  readonly maxDelayMs?: number;
  /** Determine if an error is retryable. */
  readonly isRetryable: (error: unknown) => boolean;
}

/** Default base delay for exponential backoff. */
const DEFAULT_BASE_DELAY_MS = 1000;

/** Default maximum delay cap. */
const DEFAULT_MAX_DELAY_MS = 30_000;

/**
 * Calculate exponential backoff delay with full jitter.
 *
 * Formula: random(0, min(cap, baseDelay * 2^attempt))
 *
 * @param attempt - Zero-based attempt number (0 = first retry)
 * @param baseDelayMs - Base delay in milliseconds (default: 1000)
 * @param maxDelayMs - Maximum delay cap in milliseconds (default: 30000)
 * @returns Delay in milliseconds, in range [0, min(cap, base * 2^attempt)]
 */
export function calculateBackoffDelay(
  attempt: number,
  baseDelayMs: number = DEFAULT_BASE_DELAY_MS,
  maxDelayMs: number = DEFAULT_MAX_DELAY_MS,
): number {
  const exponentialDelay = baseDelayMs * Math.pow(2, attempt);
  const cappedDelay = Math.min(exponentialDelay, maxDelayMs);
  return Math.random() * cappedDelay;
}

/**
 * Sleep for the specified number of milliseconds.
 *
 * Uses `setTimeout` internally -- testable via `vi.useFakeTimers()`.
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Execute an async function with retry logic per the given policy.
 *
 * On each failed attempt:
 * 1. Checks if the error is retryable via `policy.isRetryable(error)`
 * 2. If retryable and attempts remain, waits with exponential backoff + jitter
 * 3. If not retryable or attempts exhausted, throws the error
 *
 * @param fn - Async function to execute
 * @param policy - Retry policy configuration
 * @returns The result of `fn()` on success
 * @throws The last error if all retries are exhausted or error is not retryable
 */
export async function executeWithRetry<T>(
  fn: () => Promise<T>,
  policy: RetryPolicy,
): Promise<T> {
  const baseDelayMs = policy.baseDelayMs ?? DEFAULT_BASE_DELAY_MS;
  const maxDelayMs = policy.maxDelayMs ?? DEFAULT_MAX_DELAY_MS;

  for (let attempt = 0; attempt <= policy.maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error: unknown) {
      if (policy.isRetryable(error) && attempt < policy.maxRetries) {
        const delay = calculateBackoffDelay(attempt, baseDelayMs, maxDelayMs);
        await sleep(delay);
        continue;
      }
      throw error;
    }
  }

  // Unreachable, but TypeScript needs it
  throw new Error('executeWithRetry: unexpected exit from retry loop');
}
