import type { RunResultType } from '@ai-collab/protocol';
import type { RepositoryResult } from './types.js';

/**
 * Repository contract for immutable run result evidence records.
 *
 * RunResult is NOT part of the Artifact discriminated union (Plan | Critique | Decision | Patch),
 * so it cannot extend ArtifactRepository<Artifact>. This dedicated interface follows the same
 * pattern as SessionRepository.
 *
 * Write-once semantics (INV-4): createRunResult rejects with CONFLICT if the runId already exists.
 * No update operation is provided — a new run must be submitted to retry.
 *
 * INV-4, INV-5, INV-6, INV-7
 */
export interface RunResultRepository {
  /**
   * Persist an immutable RunResult.
   * Returns CONFLICT if a run with the same runId already exists.
   * Write-once semantics — no update operation exists (INV-4).
   * Infrastructure failures throw exceptions.
   */
  createRunResult(result: RunResultType): Promise<RepositoryResult<RunResultType>>;

  /**
   * Retrieve a single RunResult by runId within a session.
   * Returns NOT_FOUND if runId does not exist in the given session.
   * Infrastructure failures throw exceptions.
   */
  getRunResult(sessionId: string, runId: string): Promise<RepositoryResult<RunResultType>>;

  /**
   * List all RunResults for a session, ordered by startedAt ascending.
   * Returns an empty array (not NOT_FOUND) if no runs exist for the session.
   * Infrastructure failures throw exceptions.
   */
  listRunResultsBySession(sessionId: string): Promise<RepositoryResult<RunResultType[]>>;

  /**
   * Minimal save interface compatible with RunResultSaver in verification-request-validator.ts.
   * Delegates to createRunResult; ignores CONFLICT (idempotent for denial records).
   */
  save(result: RunResultType): Promise<void>;
}
