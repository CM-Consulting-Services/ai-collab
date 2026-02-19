import type { ErrorCodeType } from '@ai-collab/protocol';
import type { ErrorContext } from './types.js';

/**
 * User-friendly error message catalog.
 * UF-12.4-1: ONLY protocol-proven ErrorCode values from Protocol Alignment Gate.
 * Protocol proof: packages/protocol/src/schemas/common.ts:33-50
 */
const ERROR_MESSAGES: Record<ErrorCodeType, string> = {
  // System-level errors (used in this WBS)
  VALIDATION_ERROR: 'Invalid input. Please check your data and try again.',
  NOT_FOUND: 'Resource not found. It may have been deleted.',
  CONFLICT: 'Action not allowed in current state.',
  INTERNAL_ERROR: 'Server error occurred. Please try again later.',
  // Domain-specific errors
  SESSION_CLOSED: 'Session is closed. No further changes are allowed.',
  REFERENCE_INVALID: 'Referenced artifact does not exist.',
  VERSION_CONFLICT: 'Version conflict detected.',
  // Orchestration-specific errors
  ORCHESTRATION_IN_PROGRESS: 'Orchestration already in progress for this session.',
  PROVIDER_UNAVAILABLE: 'Service provider unavailable.',
  BUDGET_EXCEEDED: 'Budget or rate limit exceeded.',
  ORCHESTRATION_TIMEOUT: 'Operation timed out. Please try again.',
  // Streaming errors
  BACKPRESSURE_EXCEEDED: 'Stream backpressure exceeded.',
  // Runner-specific errors (Phase 17 / FR-12) — owned by WBS 18.1.x
  POLICY_DENIED: 'Command denied by policy. The requested command is not on the allowlist.',
  EXECUTION_FAILED: 'Command execution failed at runtime.',
  EVIDENCE_WRITE_ERROR: 'Failed to persist run result evidence.',
  RUN_NOT_FOUND: 'Verification run not found. It may have expired or never existed.'
};

/**
 * Set of retryable error codes.
 * Only transient errors that may succeed on retry.
 */
const RETRYABLE: ReadonlySet<ErrorCodeType> = new Set([
  'INTERNAL_ERROR',
  'ORCHESTRATION_TIMEOUT'
]);

/**
 * Gets user-friendly error message for the given error code.
 * @param errorCode - Protocol error code
 * @param context - Error context for message interpolation
 * @returns User-friendly error message
 */
export function getUserMessage(errorCode: ErrorCodeType, context: ErrorContext): string {
  let message = ERROR_MESSAGES[errorCode] || 'An unexpected error occurred.';

  if (context.operation) {
    message = `${context.operation} failed: ${message}`;
  }

  if (context.resourceId && errorCode === 'NOT_FOUND') {
    message = `${message} (ID: ${truncateId(context.resourceId)})`;
  }

  return message;
}

/**
 * Determines if an error code is retryable.
 * @param errorCode - Protocol error code
 * @returns True if the error is retryable
 */
export function isRetryable(errorCode: ErrorCodeType): boolean {
  return RETRYABLE.has(errorCode);
}

/**
 * Truncates long IDs for display.
 * @param id - Resource ID
 * @returns Truncated ID (first 8 chars + ellipsis if longer)
 */
function truncateId(id: string): string {
  return id.length > 8 ? `${id.slice(0, 8)}...` : id;
}
