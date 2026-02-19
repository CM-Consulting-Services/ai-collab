/**
 * Verification Run API Client
 *
 * Dedicated client for verification run retrieval. Follows the ArtifactClient
 * pattern: HttpClient.get(path, Schema) — validation happens inside HttpClient
 * via OkEnvelope(schema).safeParse. No direct fetch calls, no response casting.
 *
 * Law 2: RunResult from @ai-collab/protocol is the validation boundary.
 * Law 4: Fail closed — errors return ApiResult { ok: false, error } with
 *         structured error codes (POLICY_DENIED, EXECUTION_FAILED, etc.).
 *
 * WBS 18.2.x
 */

import type { RunResultType } from '@ai-collab/protocol';
import { RunResult } from '@ai-collab/protocol';
import { z } from 'zod';
import { HttpClient } from './http-client.js';
import type { ApiResult } from './errors.js';
import { validateSessionId } from './validation.js';
import { createApiError } from './errors.js';

/**
 * Validates a run ID is non-empty.
 * @param runId - Run ID to validate
 * @returns null if valid, ApiResult error if invalid
 */
function validateRunId(runId: string): ApiResult<never> | null {
  if (!runId || runId.trim().length === 0) {
    return {
      ok: false,
      error: createApiError(
        'VALIDATION_ERROR',
        'runId is required and must not be empty'
      ),
    };
  }
  return null;
}

/**
 * Verification Run API client.
 * Provides methods for run result retrieval.
 * Run results are immutable evidence records created by the service.
 *
 * Retry note: VerificationRunRequest does not include an idempotency key.
 * Retry attempts from the results view are treated as new run submissions.
 * The extension must not attempt client-side deduplication.
 */
export class VerificationRunClient {
  constructor(private readonly http: HttpClient) {}

  /**
   * Retrieves a single run result by run ID.
   * Uses HttpClient.get(path, RunResult) — validation happens inside HttpClient.
   *
   * @param runId - UUID of the run to retrieve
   * @returns ApiResult with the run result data
   */
  async getRun(runId: string): Promise<ApiResult<RunResultType>> {
    const validationError = validateRunId(runId);
    if (validationError) {
      return validationError;
    }
    return this.http.get(`/runs/${runId}`, RunResult);
  }

  /**
   * Lists all runs for a session.
   * Returns runs in descending order by startedAt (newest first).
   *
   * @param sessionId - Session ID to list runs for
   * @returns ApiResult with an array of run results
   */
  async listRunsForSession(sessionId: string): Promise<ApiResult<RunResultType[]>> {
    const validationError = validateSessionId(sessionId);
    if (validationError) {
      return validationError;
    }
    return this.http.get(`/sessions/${sessionId}/runs`, z.array(RunResult));
  }

  /**
   * Lists all runs for a decision artifact.
   * Useful for showing run history on the results detail view.
   *
   * @param sessionId - Session that owns the decision artifact
   * @param decisionArtifactId - UUID of the decision artifact
   * @returns ApiResult with an array of run results
   */
  async listRunsForDecision(
    sessionId: string,
    decisionArtifactId: string
  ): Promise<ApiResult<RunResultType[]>> {
    const sessionValidation = validateSessionId(sessionId);
    if (sessionValidation) {
      return sessionValidation;
    }

    if (!decisionArtifactId || decisionArtifactId.trim().length === 0) {
      return {
        ok: false,
        error: createApiError(
          'VALIDATION_ERROR',
          'decisionArtifactId is required and must not be empty'
        ),
      };
    }

    return this.http.get(
      `/sessions/${sessionId}/decisions/${decisionArtifactId}/runs`,
      z.array(RunResult)
    );
  }
}
