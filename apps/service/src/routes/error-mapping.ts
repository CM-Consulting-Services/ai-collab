import type { ErrorCode } from '@ai-collab/protocol';

export interface ServiceError {
  errorCode: ErrorCode;
  message: string;
  details?: Record<string, unknown>;
}

export interface ErrEnvelope {
  ok: false;
  error: {
    errorCode: ErrorCode;
    message: string;
    details?: Record<string, unknown>;
  };
}

/**
 * Central mapping module - ONLY source of truth for ErrorCode → HTTP status
 *
 * CRITICAL: No other module should duplicate this mapping logic.
 *
 * Note: BACKPRESSURE_EXCEEDED is NOT in this mapping - it is an SSE stream
 * error event, not an initial HTTP response status.
 */
export function mapOrchestrationErrorToHttp(err: ServiceError): {
  status: number;
  body: ErrEnvelope;
  headers?: Record<string, string>;
} {
  // Note: BACKPRESSURE_EXCEEDED is an SSE stream error, not an HTTP response status.
  // It's included here to satisfy TypeScript's Record<ErrorCode, number> type,
  // but should never reach this function in practice (it's emitted as SSE event).
  const statusMap: Record<ErrorCode, number> = {
    VALIDATION_ERROR: 400,
    REFERENCE_INVALID: 400,
    NOT_FOUND: 404,
    RUN_NOT_FOUND: 404,
    ORCHESTRATION_IN_PROGRESS: 409,
    SESSION_CLOSED: 409,
    CONFLICT: 409,
    VERSION_CONFLICT: 409,
    POLICY_DENIED: 403,
    BUDGET_EXCEEDED: 429,
    INTERNAL_ERROR: 500,
    EXECUTION_FAILED: 500,
    EVIDENCE_WRITE_ERROR: 500,
    PROVIDER_UNAVAILABLE: 503,
    ORCHESTRATION_TIMEOUT: 504,
    BACKPRESSURE_EXCEEDED: 500, // SSE stream error - should not reach here
  };

  const status = statusMap[err.errorCode] ?? 500;
  const body: ErrEnvelope = {
    ok: false,
    error: {
      errorCode: err.errorCode,
      message: err.message,
      ...(err.details && { details: err.details }),
    },
  };

  // BUDGET_EXCEEDED should include Retry-After header
  const headers: Record<string, string> = {};
  if (err.errorCode === 'BUDGET_EXCEEDED') {
    headers['Retry-After'] = '60'; // 60 seconds
  }

  return { status, body, headers: Object.keys(headers).length > 0 ? headers : undefined };
}
