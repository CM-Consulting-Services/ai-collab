import { describe, test, expect } from 'vitest';
import { mapOrchestrationErrorToHttp } from './error-mapping.js';

describe('Error Mapping Module (Single Source of Truth)', () => {
  test('ORCHESTRATION_IN_PROGRESS → 409', () => {
    const result = mapOrchestrationErrorToHttp({
      errorCode: 'ORCHESTRATION_IN_PROGRESS',
      message: 'Flow lock held',
      details: { activeFlowId: 'flow-123' },
    });

    expect(result.status).toBe(409);
    expect(result.body.error.errorCode).toBe('ORCHESTRATION_IN_PROGRESS');
    expect(result.body.error.details).toEqual({ activeFlowId: 'flow-123' });
  });

  test('PROVIDER_UNAVAILABLE → 503', () => {
    const result = mapOrchestrationErrorToHttp({
      errorCode: 'PROVIDER_UNAVAILABLE',
      message: 'Provider unavailable',
    });

    expect(result.status).toBe(503);
    expect(result.body.error.errorCode).toBe('PROVIDER_UNAVAILABLE');
  });

  test('BUDGET_EXCEEDED → 429 with Retry-After header', () => {
    const result = mapOrchestrationErrorToHttp({
      errorCode: 'BUDGET_EXCEEDED',
      message: 'Budget exceeded',
    });

    expect(result.status).toBe(429);
    expect(result.body.error.errorCode).toBe('BUDGET_EXCEEDED');
    expect(result.headers).toEqual({ 'Retry-After': '60' });
  });

  test('ORCHESTRATION_TIMEOUT → 504', () => {
    const result = mapOrchestrationErrorToHttp({
      errorCode: 'ORCHESTRATION_TIMEOUT',
      message: 'Flow timeout',
    });

    expect(result.status).toBe(504);
    expect(result.body.error.errorCode).toBe('ORCHESTRATION_TIMEOUT');
  });

  test('VALIDATION_ERROR → 400', () => {
    const result = mapOrchestrationErrorToHttp({
      errorCode: 'VALIDATION_ERROR',
      message: 'Invalid request',
    });

    expect(result.status).toBe(400);
    expect(result.body.error.errorCode).toBe('VALIDATION_ERROR');
  });

  test('NOT_FOUND → 404', () => {
    const result = mapOrchestrationErrorToHttp({
      errorCode: 'NOT_FOUND',
      message: 'Session not found',
    });

    expect(result.status).toBe(404);
    expect(result.body.error.errorCode).toBe('NOT_FOUND');
  });

  test('SESSION_CLOSED → 409', () => {
    const result = mapOrchestrationErrorToHttp({
      errorCode: 'SESSION_CLOSED',
      message: 'Session is closed',
    });

    expect(result.status).toBe(409);
    expect(result.body.error.errorCode).toBe('SESSION_CLOSED');
  });

  test('CONFLICT → 409', () => {
    const result = mapOrchestrationErrorToHttp({
      errorCode: 'CONFLICT',
      message: 'Conflict',
    });

    expect(result.status).toBe(409);
    expect(result.body.error.errorCode).toBe('CONFLICT');
  });

  test('VERSION_CONFLICT → 409', () => {
    const result = mapOrchestrationErrorToHttp({
      errorCode: 'VERSION_CONFLICT',
      message: 'Version conflict',
    });

    expect(result.status).toBe(409);
    expect(result.body.error.errorCode).toBe('VERSION_CONFLICT');
  });

  test('REFERENCE_INVALID → 400', () => {
    const result = mapOrchestrationErrorToHttp({
      errorCode: 'REFERENCE_INVALID',
      message: 'Invalid reference',
    });

    expect(result.status).toBe(400);
    expect(result.body.error.errorCode).toBe('REFERENCE_INVALID');
  });

  test('INTERNAL_ERROR → 500', () => {
    const result = mapOrchestrationErrorToHttp({
      errorCode: 'INTERNAL_ERROR',
      message: 'Internal error',
    });

    expect(result.status).toBe(500);
    expect(result.body.error.errorCode).toBe('INTERNAL_ERROR');
  });

  test('Unknown error code → 500 (safe fallback)', () => {
    const result = mapOrchestrationErrorToHttp({
      errorCode: 'UNKNOWN_CODE' as any,
      message: 'Unknown error',
    });

    expect(result.status).toBe(500);
  });

  test('Error without details → no details key in body', () => {
    const result = mapOrchestrationErrorToHttp({
      errorCode: 'NOT_FOUND',
      message: 'Not found',
    });

    expect(result.body.error.details).toBeUndefined();
  });

  test('Error with details → details preserved in body', () => {
    const result = mapOrchestrationErrorToHttp({
      errorCode: 'VALIDATION_ERROR',
      message: 'Validation failed',
      details: { field: 'sessionId', reason: 'Invalid UUID' },
    });

    expect(result.body.error.details).toEqual({ field: 'sessionId', reason: 'Invalid UUID' });
  });

  test('Non-BUDGET_EXCEEDED error → no headers', () => {
    const result = mapOrchestrationErrorToHttp({
      errorCode: 'NOT_FOUND',
      message: 'Not found',
    });

    expect(result.headers).toBeUndefined();
  });

  // FR-12 runner-specific error code mapping (17.4.x)
  test('POLICY_DENIED → 403', () => {
    const result = mapOrchestrationErrorToHttp({
      errorCode: 'POLICY_DENIED',
      message: 'Command denied by policy',
    });

    expect(result.status).toBe(403);
    expect(result.body.error.errorCode).toBe('POLICY_DENIED');
  });

  test('EXECUTION_FAILED → 500', () => {
    const result = mapOrchestrationErrorToHttp({
      errorCode: 'EXECUTION_FAILED',
      message: 'Process exited with non-zero code',
    });

    expect(result.status).toBe(500);
    expect(result.body.error.errorCode).toBe('EXECUTION_FAILED');
  });

  test('EVIDENCE_WRITE_ERROR → 500', () => {
    const result = mapOrchestrationErrorToHttp({
      errorCode: 'EVIDENCE_WRITE_ERROR',
      message: 'RunResult persistence failed',
    });

    expect(result.status).toBe(500);
    expect(result.body.error.errorCode).toBe('EVIDENCE_WRITE_ERROR');
  });

  test('RUN_NOT_FOUND → 404', () => {
    const result = mapOrchestrationErrorToHttp({
      errorCode: 'RUN_NOT_FOUND',
      message: 'Referenced runId does not exist',
    });

    expect(result.status).toBe(404);
    expect(result.body.error.errorCode).toBe('RUN_NOT_FOUND');
  });

  test('ORCHESTRATION_TIMEOUT → 504 (runner timeout path)', () => {
    const result = mapOrchestrationErrorToHttp({
      errorCode: 'ORCHESTRATION_TIMEOUT',
      message: 'Run exceeded configured timeout',
      details: { timeoutMs: 30000 },
    });

    expect(result.status).toBe(504);
    expect(result.body.error.errorCode).toBe('ORCHESTRATION_TIMEOUT');
    expect(result.body.error.details).toEqual({ timeoutMs: 30000 });
  });

  // FR-12 correctness: policy denial must be 403, not 500, to prevent silent
  // misclassification of security decisions as server errors.
  test('FR-12: POLICY_DENIED is 403 (not 500) — security classification', () => {
    const result = mapOrchestrationErrorToHttp({
      errorCode: 'POLICY_DENIED',
      message: 'npm build is not on the allowlist',
      details: { deniedCommand: 'npm build' },
    });

    expect(result.status).toBe(403);
    expect(result.body.ok).toBe(false);
    expect(result.body.error.details).toEqual({ deniedCommand: 'npm build' });
    expect(result.headers).toBeUndefined();
  });

  // WBS 19.1.x — decision update flow error code mappings
  // These codes are reused for updateDecision; no new codes needed.
  describe('Decision update flow error codes (WBS 19.1.x)', () => {
    test('NOT_FOUND → 404 (prior version missing)', () => {
      const result = mapOrchestrationErrorToHttp({
        errorCode: 'NOT_FOUND',
        message: 'Artifact prior version does not exist',
        details: { artifactId: 'some-uuid', priorVersion: 1 },
      });
      expect(result.status).toBe(404);
      expect(result.body.error.errorCode).toBe('NOT_FOUND');
    });

    test('VERSION_CONFLICT → 409 (non-linear supersession)', () => {
      const result = mapOrchestrationErrorToHttp({
        errorCode: 'VERSION_CONFLICT',
        message: 'Version already exists for artifact',
        details: { artifactId: 'some-uuid', version: 2 },
      });
      expect(result.status).toBe(409);
      expect(result.body.error.errorCode).toBe('VERSION_CONFLICT');
    });

    test('RUN_NOT_FOUND → 404 (evidence run missing)', () => {
      const result = mapOrchestrationErrorToHttp({
        errorCode: 'RUN_NOT_FOUND',
        message: 'Evidence run does not exist',
        details: { evidenceRunId: 'some-run-uuid' },
      });
      expect(result.status).toBe(404);
      expect(result.body.error.errorCode).toBe('RUN_NOT_FOUND');
    });

    test('VALIDATION_ERROR → 400 (invalid DecisionUpdateInput)', () => {
      const result = mapOrchestrationErrorToHttp({
        errorCode: 'VALIDATION_ERROR',
        message: 'targetArtifactId: Invalid uuid',
      });
      expect(result.status).toBe(400);
      expect(result.body.error.errorCode).toBe('VALIDATION_ERROR');
    });
  });
});
