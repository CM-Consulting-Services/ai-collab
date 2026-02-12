import type { ErrorCodeType } from '@ai-collab/protocol';

/**
 * Client-side API error with protocol-aligned error codes.
 * UF-4: Priority order for error mapping:
 * 1. Trust ErrEnvelope.errorCode when present
 * 2. Map by status code conservatively
 * 3. Return INTERNAL_ERROR with details
 */
export interface ApiError {
  readonly errorCode: ErrorCodeType;
  readonly message: string;
  readonly statusCode?: number;
  readonly details?: Record<string, unknown>;
}

/**
 * Result wrapper for all API client methods.
 * Provides uniform error handling across all clients.
 * UF-6: HealthCheck also returns ApiResult<HealthStatus> for consistency.
 */
export type ApiResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: ApiError };

/**
 * Maps HTTP status code to protocol ErrorCode.
 * UF-4: Priority order:
 * 1. Caller should prefer ErrEnvelope.errorCode when present
 * 2. This function maps by status conservatively
 * 3. Include status in details for observability
 */
export function mapStatusToErrorCode(status: number): ErrorCodeType {
  if (status === 400) return 'VALIDATION_ERROR';
  if (status === 404) return 'NOT_FOUND';
  if (status === 409) return 'CONFLICT';
  if (status === 504) return 'ORCHESTRATION_TIMEOUT';
  // Conservative mapping for 503 and all other errors
  return 'INTERNAL_ERROR';
}

/**
 * Creates an ApiError with defaults.
 * Centralizes error construction to ensure consistent structure.
 */
export function createApiError(
  errorCode: ErrorCodeType,
  message: string,
  statusCode?: number,
  details?: Record<string, unknown>
): ApiError {
  return { errorCode, message, statusCode, details };
}
