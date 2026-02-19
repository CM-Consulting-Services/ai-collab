import type { FastifyReply } from 'fastify';
import type { ErrorCodeType } from '@ai-collab/protocol';
import type { ServiceResult, ServiceError } from '../service/index.js';

/**
 * Construct a validation error ServiceResult for use with sendServiceResult.
 * Use this for param/body validation failures at the route level.
 */
export function validationError(message: string): { ok: false; error: ServiceError } {
  return {
    ok: false,
    error: {
      errorCode: 'VALIDATION_ERROR',
      message,
    },
  };
}

const ERROR_CODE_TO_STATUS: Record<ErrorCodeType, number> = {
  VALIDATION_ERROR: 400,
  REFERENCE_INVALID: 400,
  NOT_FOUND: 404,
  ORCHESTRATION_IN_PROGRESS: 409,
  SESSION_CLOSED: 409,
  CONFLICT: 409,
  VERSION_CONFLICT: 409,
  POLICY_DENIED: 403,
  BUDGET_EXCEEDED: 429,
  INTERNAL_ERROR: 500,
  EXECUTION_FAILED: 500,
  EVIDENCE_WRITE_ERROR: 500,
  RUN_NOT_FOUND: 404,
  PROVIDER_UNAVAILABLE: 503,
  ORCHESTRATION_TIMEOUT: 504,
  BACKPRESSURE_EXCEEDED: 200, // SSE error event, not HTTP error
};

export function errorCodeToHttpStatus(errorCode: ErrorCodeType): number {
  return ERROR_CODE_TO_STATUS[errorCode] ?? 500;
}

export function sendServiceResult<T>(
  result: ServiceResult<T>,
  reply: FastifyReply,
  successStatus: number = 200
): void {
  if (result.ok) {
    reply.status(successStatus).send({ ok: true, data: result.data });
  } else {
    const status = errorCodeToHttpStatus(result.error.errorCode);
    reply.status(status).send({
      ok: false,
      error: {
        errorCode: result.error.errorCode,
        message: result.error.message,
        ...(result.error.details !== undefined ? { details: result.error.details } : {}),
      },
    });
  }
}
