// apps/service/src/provider/errors.ts
import type { ErrorCodeType } from '@ai-collab/protocol';
import type { ServiceError } from '../service/types.js';
import type { ProviderErrorCategory } from './types.js';
import { ProviderError } from './types.js';

/**
 * Maps ProviderErrorCategory to protocol ErrorCode for service-layer consumption.
 *
 * Mapping rationale:
 * - RATE_LIMIT, AUTH, NETWORK, INTERNAL -> INTERNAL_ERROR:
 *   These are infrastructure failures opaque to the client.
 *   The client cannot fix a rate limit or auth issue via a different request.
 * - INVALID_RESPONSE -> VALIDATION_ERROR:
 *   The model produced output that failed schema validation.
 *   This is semantically a validation failure at the provider boundary.
 */
const CATEGORY_TO_ERROR_CODE: Record<ProviderErrorCategory, ErrorCodeType> = {
  RATE_LIMIT: 'INTERNAL_ERROR',
  AUTH: 'INTERNAL_ERROR',
  NETWORK: 'INTERNAL_ERROR',
  INVALID_RESPONSE: 'VALIDATION_ERROR',
  INTERNAL: 'INTERNAL_ERROR',
};

/**
 * Stable, client-safe error messages per provider error category.
 *
 * These messages are returned in ServiceError.message and ultimately in
 * the HTTP error envelope (ErrorBody.message). They MUST NOT contain
 * vendor-specific details such as API keys, endpoint URLs, vendor error
 * codes, or raw SDK messages.
 *
 * Per 05-api-boundaries.md:L288: "Vendor error codes or messages (must be translated)"
 */
const CATEGORY_TO_CLIENT_MESSAGE: Record<ProviderErrorCategory, string> = {
  RATE_LIMIT: 'Provider rate limit exceeded',
  AUTH: 'Provider authentication failed',
  NETWORK: 'Provider network error',
  INVALID_RESPONSE: 'Provider returned invalid response',
  INTERNAL: 'Provider internal error',
};

/**
 * Map a ProviderError to a ServiceError using protocol ErrorCode values.
 *
 * This is the boundary translation point between provider-domain errors
 * and service-domain errors. Similar structure to mapRepositoryError()
 * in service/shared.ts.
 *
 * Vendor detail isolation:
 * - ServiceError.message: Stable, client-safe string per category.
 *   Does NOT contain the original ProviderError.message (which may
 *   include vendor SDK details, API keys, or endpoint URLs).
 * - ServiceError.details: Contains vendor and model name for server-side
 *   logging and diagnostics. Does NOT contain raw vendor error messages.
 * - ProviderError.cause: Preserves the original vendor SDK error for
 *   stack trace logging at the orchestration layer.
 *
 * @param error - ProviderError thrown by a ModelProvider implementation
 * @returns ServiceError with a valid protocol ErrorCode and client-safe message
 */
export function mapProviderErrorToServiceError(error: ProviderError): ServiceError {
  const errorCode = CATEGORY_TO_ERROR_CODE[error.category];
  const message = CATEGORY_TO_CLIENT_MESSAGE[error.category];

  return {
    errorCode,
    message,
    details: error.provider
      ? {
          vendor: error.provider.vendor,
          model: error.provider.name,
          category: error.category,
          retryable: error.retryable,
        }
      : {
          category: error.category,
          retryable: error.retryable,
        },
  };
}
