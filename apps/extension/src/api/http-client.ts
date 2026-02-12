import { z } from 'zod';
import { OkEnvelope, ErrEnvelope } from '@ai-collab/protocol';
import { mapStatusToErrorCode, createApiError, type ApiResult } from './errors.js';
import { TransportAdapter, FetchTransportAdapter } from './transport-adapter.js';
import { validateBaseUrl } from './validation.js';

/**
 * HTTP client for API communication.
 * Features:
 * - Fetch-based transport (UF-2: no axios dependency)
 * - Deterministic retry logic (UF-3: explicit attempt count)
 * - Priority error mapping (UF-4: trust ErrEnvelope.errorCode when present)
 * - Protocol envelope validation (INV-1: fail fast on invalid responses)
 */
export class HttpClient {
  private readonly transport: TransportAdapter;
  private readonly maxAttempts = 3; // UF-3: Explicit attempt count
  private readonly retryDelays = [100, 200, 400]; // ms, deterministic backoff

  constructor(
    private readonly baseURL: string,
    transport?: TransportAdapter,
    private readonly timeout = 30000
  ) {
    // Validate baseURL (Section 3.2.5)
    const error = validateBaseUrl(baseURL);
    if (error) {
      throw new Error(error);
    }

    this.transport = transport ?? new FetchTransportAdapter();
  }

  /**
   * Performs a GET request.
   * @param path - Request path (relative to baseURL)
   * @param schema - Zod schema for response data validation
   * @returns ApiResult with validated data or error
   */
  async get<T>(path: string, schema: z.ZodType<T>): Promise<ApiResult<T>> {
    return this.request('GET', path, undefined, schema);
  }

  /**
   * Performs a POST request.
   * @param path - Request path (relative to baseURL)
   * @param body - Request body (will be JSON serialized)
   * @param responseSchema - Zod schema for response data validation
   * @returns ApiResult with validated data or error
   */
  async post<T, R>(
    path: string,
    body: T,
    responseSchema: z.ZodType<R>
  ): Promise<ApiResult<R>> {
    return this.request('POST', path, body, responseSchema);
  }

  /**
   * Core request method with retry logic and envelope parsing.
   * UF-3: Deterministic retry with explicit attempt tracking
   * UF-4: Priority error mapping (trust ErrEnvelope.errorCode when present)
   */
  private async request<T>(
    method: 'GET' | 'POST',
    path: string,
    body: unknown,
    schema: z.ZodType<T>
  ): Promise<ApiResult<T>> {
    const url = new URL(path, this.baseURL).toString();
    let attempts = 0;

    // UF-3: Deterministic retry with explicit attempt tracking
    while (attempts < this.maxAttempts) {
      attempts++;

      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), this.timeout);

        const response = await this.transport.request({
          method,
          url,
          body,
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        // Success path: Parse OkEnvelope
        if (response.ok) {
          const json = await response.json();
          const envelope = OkEnvelope(schema).safeParse(json);

          if (!envelope.success) {
            return {
              ok: false,
              error: createApiError(
                'INTERNAL_ERROR',
                'Invalid response envelope from service',
                response.status,
                { envelopeMismatch: true } // Behavior Guarantee Gate
              ),
            };
          }

          return { ok: true, data: envelope.data.data };
        }

        // Error path: Parse ErrEnvelope or map status
        const json = await response.json().catch(() => null);

        // UF-4: Priority 1 - Trust ErrEnvelope.errorCode if present
        if (json) {
          const errEnvelope = ErrEnvelope.safeParse(json);
          if (errEnvelope.success) {
            return {
              ok: false,
              error: {
                errorCode: errEnvelope.data.error.errorCode,
                message: errEnvelope.data.error.message,
                statusCode: response.status,
                details: errEnvelope.data.error.details,
              },
            };
          }
        }

        // UF-4: Priority 2 - Map by status conservatively
        const errorCode = mapStatusToErrorCode(response.status);

        // Retry on 503
        if (response.status === 503 && attempts < this.maxAttempts) {
          await this.delay(this.retryDelays[attempts - 1]);
          continue;
        }

        // UF-4: Priority 3 - Include status in details
        return {
          ok: false,
          error: createApiError(
            errorCode,
            `HTTP ${response.status}: ${response.statusText}`,
            response.status,
            { httpStatus: response.status }
          ),
        };
      } catch (err) {
        const error = err as Error;

        // Network error or timeout — retry logic
        if (this.shouldRetry(error, attempts)) {
          await this.delay(this.retryDelays[attempts - 1]);
          continue;
        }

        // UF-3: Max retries exhausted
        return {
          ok: false,
          error: createApiError(
            'INTERNAL_ERROR',
            error.message,
            undefined,
            { retriesExhausted: true, attempts }
          ),
        };
      }
    }

    // UF-3: Unreachable (safety)
    return {
      ok: false,
      error: createApiError(
        'INTERNAL_ERROR',
        'Unexpected retry loop exit',
        undefined,
        { retriesExhausted: true, attempts }
      ),
    };
  }

  /**
   * Determines if a request should be retried.
   * UF-3: Clear retry conditions
   */
  private shouldRetry(error: Error, attempts: number): boolean {
    if (attempts >= this.maxAttempts) return false;

    // Retry on network errors (AbortError for timeout, TypeError for network failure)
    if (error.name === 'AbortError' || error.name === 'TypeError') {
      return true;
    }

    return false;
  }

  /**
   * Delays execution for testing determinism.
   * UF-3: Mocked in tests for deterministic timing
   */
  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
