/**
 * Custom error for timeout operations.
 */
export class TimeoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TimeoutError';
  }
}

/**
 * Execute async operation with timeout.
 *
 * Uses AbortController to signal cancellation to the operation and
 * a hard deadline timer to enforce the timeout even if the operation
 * does not listen to the AbortSignal.
 *
 * @param operation Async function to execute with abort signal
 * @param timeoutMs Timeout in milliseconds
 * @returns Promise resolving to operation result
 * @throws TimeoutError if operation exceeds timeout
 */
export async function withTimeout<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number
): Promise<T> {
  const controller = new AbortController();

  return new Promise<T>((resolve, reject) => {
    let settled = false;

    const timeoutId = setTimeout(() => {
      if (!settled) {
        settled = true;
        controller.abort();
        reject(new TimeoutError(`Operation timed out after ${timeoutMs}ms`));
      }
    }, timeoutMs);

    // Attach a no-op catch to suppress unhandled rejection if the operation
    // rejects after the timeout has already fired and settled the outer promise.
    const operationPromise = operation(controller.signal);
    operationPromise.catch(() => undefined);

    operationPromise.then(
      (result) => {
        if (!settled) {
          settled = true;
          clearTimeout(timeoutId);
          resolve(result);
        }
      },
      (error) => {
        if (!settled) {
          settled = true;
          clearTimeout(timeoutId);
          // Convert AbortError to TimeoutError as a fallback for operations that
          // respect the abort signal
          if (error instanceof Error && error.name === 'AbortError') {
            reject(new TimeoutError(`Operation timed out after ${timeoutMs}ms`));
          } else {
            reject(error);
          }
        }
      }
    );
  });
}
