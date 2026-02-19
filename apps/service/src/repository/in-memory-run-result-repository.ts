import { RunResult } from '@ai-collab/protocol';
import type { RunResultType } from '@ai-collab/protocol';
import type { RunResultRepository } from './run-result-repository.js';
import type { RepositoryResult } from './types.js';

/**
 * In-memory implementation of RunResultRepository for tests and development.
 *
 * Keyed by runId (globally unique UUID). Session-scoped lookups filter the map.
 * All reads validate data through the RunResult Zod schema (Law 2: validate at boundary).
 */
export class InMemoryRunResultRepository implements RunResultRepository {
  private readonly records = new Map<string, RunResultType>();

  async createRunResult(result: RunResultType): Promise<RepositoryResult<RunResultType>> {
    // Validate on write (Law 2)
    const parsed = RunResult.safeParse(result);
    if (!parsed.success) {
      return {
        ok: false,
        error: {
          code: 'CONFLICT',
          message: `Invalid RunResult: ${parsed.error.issues.map(i => i.message).join('; ')}`,
        },
      };
    }

    if (this.records.has(parsed.data.runId)) {
      return {
        ok: false,
        error: {
          code: 'CONFLICT',
          message: `RunResult with runId ${parsed.data.runId} already exists`,
        },
      };
    }

    const stored = { ...parsed.data };
    this.records.set(stored.runId, stored);
    return { ok: true, data: { ...stored } };
  }

  async getRunResult(sessionId: string, runId: string): Promise<RepositoryResult<RunResultType>> {
    const record = this.records.get(runId);
    if (!record || record.sessionId !== sessionId) {
      return {
        ok: false,
        error: {
          code: 'NOT_FOUND',
          message: `RunResult runId=${runId} not found in session ${sessionId}`,
        },
      };
    }

    // Validate on read (Law 2)
    const parsed = RunResult.safeParse(record);
    if (!parsed.success) {
      throw new Error(
        `Repository corruption: RunResult runId=${runId} failed schema validation: ` +
        parsed.error.issues.map(i => i.message).join('; ')
      );
    }

    return { ok: true, data: { ...parsed.data } };
  }

  async listRunResultsBySession(sessionId: string): Promise<RepositoryResult<RunResultType[]>> {
    const results: RunResultType[] = [];
    for (const record of this.records.values()) {
      if (record.sessionId !== sessionId) continue;

      // Validate on read (Law 2)
      const parsed = RunResult.safeParse(record);
      if (!parsed.success) {
        throw new Error(
          `Repository corruption: RunResult runId=${record.runId} failed schema validation: ` +
          parsed.error.issues.map(i => i.message).join('; ')
        );
      }
      results.push({ ...parsed.data });
    }

    // Order by startedAt ascending (lexicographic = chronological for ISO 8601)
    results.sort((a, b) => a.startedAt.localeCompare(b.startedAt));
    return { ok: true, data: results };
  }

  /**
   * Implements the RunResultSaver interface used by verification-request-validator.ts.
   * Delegates to createRunResult; CONFLICT is ignored (denial records are idempotent
   * in the sense that we do not want a save failure to mask the original POLICY_DENIED error).
   */
  async save(result: RunResultType): Promise<void> {
    await this.createRunResult(result);
    // CONFLICT ignored intentionally — denial records from the validator
    // should not fail the containing operation.
  }
}
