import { describe, it, expect, vi } from 'vitest';
import { withTimeout, TimeoutError } from './timeout-controller.js';

describe('TimeoutError', () => {
  it('has correct name property', () => {
    const err = new TimeoutError('test message');
    expect(err.name).toBe('TimeoutError');
  });

  it('has correct message', () => {
    const err = new TimeoutError('operation failed');
    expect(err.message).toBe('operation failed');
  });

  it('is an instance of Error', () => {
    const err = new TimeoutError('test');
    expect(err).toBeInstanceOf(Error);
  });
});

describe('withTimeout', () => {
  it('resolves with operation result when operation completes before timeout', async () => {
    const operation = vi.fn().mockImplementation((_signal: AbortSignal) =>
      Promise.resolve('success')
    );

    const result = await withTimeout(operation, 5000);

    expect(result).toBe('success');
    expect(operation).toHaveBeenCalledOnce();
  });

  it('passes an AbortSignal to the operation', async () => {
    let receivedSignal: AbortSignal | undefined;
    const operation = vi.fn().mockImplementation((signal: AbortSignal) => {
      receivedSignal = signal;
      return Promise.resolve('done');
    });

    await withTimeout(operation, 5000);

    expect(receivedSignal).toBeDefined();
    expect(receivedSignal).toBeInstanceOf(AbortSignal);
  });

  it('throws TimeoutError when operation exceeds timeout (real timers)', async () => {
    // Use a very short real timeout to avoid slow tests
    const operation = vi.fn().mockImplementation((_signal: AbortSignal) => {
      // Simulate an operation that takes longer than the timeout
      return new Promise<string>((resolve) => {
        setTimeout(resolve, 500, 'late result');
      });
    });

    const error = await withTimeout(operation, 20).catch(e => e);
    expect(error).toBeInstanceOf(TimeoutError);
    expect(error.message).toBe('Operation timed out after 20ms');
  }, 2000);

  it('propagates non-AbortError errors from operation', async () => {
    const customError = new Error('custom failure');
    const operation = vi.fn().mockImplementation(() =>
      Promise.reject(customError)
    );

    const error = await withTimeout(operation, 5000).catch(e => e);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(TimeoutError);
    expect(error.message).toBe('custom failure');
  });

  it('does not throw TimeoutError for non-AbortError rejections', async () => {
    const operation = vi.fn().mockRejectedValue(new Error('network error'));

    const err = await withTimeout(operation, 5000).catch(e => e);
    expect(err).toBeInstanceOf(Error);
    expect(err).not.toBeInstanceOf(TimeoutError);
  });

  it('includes timeout duration in TimeoutError message', async () => {
    const operation = vi.fn().mockImplementation((_signal: AbortSignal) => {
      return new Promise<string>((resolve) => {
        setTimeout(resolve, 500, 'late result');
      });
    });

    const error = await withTimeout(operation, 15).catch(e => e);
    expect(error).toBeInstanceOf(TimeoutError);
    expect(error.message).toContain('15ms');
  }, 2000);

  it('converts AbortError to TimeoutError when operation respects abort signal', async () => {
    const operation = vi.fn().mockImplementation((signal: AbortSignal) => {
      return new Promise<string>((_, reject) => {
        signal.addEventListener('abort', () => {
          const err = new Error('aborted');
          err.name = 'AbortError';
          reject(err);
        });
        // The abort will be triggered by the timeout timer
      });
    });

    const error = await withTimeout(operation, 20).catch(e => e);
    expect(error).toBeInstanceOf(TimeoutError);
  }, 2000);

  it('clears timeout when operation succeeds', async () => {
    const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');

    const operation = vi.fn().mockResolvedValue('result');
    await withTimeout(operation, 5000);

    expect(clearTimeoutSpy).toHaveBeenCalled();
    clearTimeoutSpy.mockRestore();
  });

  it('clears timeout when operation fails with non-AbortError', async () => {
    const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');

    const operation = vi.fn().mockRejectedValue(new Error('failure'));
    await withTimeout(operation, 5000).catch(() => undefined);

    expect(clearTimeoutSpy).toHaveBeenCalled();
    clearTimeoutSpy.mockRestore();
  });
});
