import { mkdir, readFile, writeFile, rename, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { RunResult } from '@ai-collab/protocol';
import type { RunResultType } from '@ai-collab/protocol';
import type { RunResultRepository } from './run-result-repository.js';
import type { RepositoryResult } from './types.js';

/**
 * File-backed implementation of RunResultRepository for production use.
 *
 * Storage layout:
 *   {baseDir}/sessions/{sessionId}/runs/{runId}.json
 *
 * Write-once semantics are enforced via the 'wx' flag (fail if file exists).
 * Reads validate data through the RunResult Zod schema (Law 2: validate at boundary).
 */
export class FileRunResultRepository implements RunResultRepository {
  constructor(private readonly baseDir: string) {}

  private runDir(sessionId: string): string {
    return join(this.baseDir, 'sessions', sessionId, 'runs');
  }

  private runPath(sessionId: string, runId: string): string {
    return join(this.runDir(sessionId), `${runId}.json`);
  }

  private async ensureRunDir(sessionId: string): Promise<void> {
    await mkdir(this.runDir(sessionId), { recursive: true });
  }

  private isFileNotFound(err: unknown): boolean {
    return (
      err instanceof Error &&
      'code' in err &&
      (err as NodeJS.ErrnoException).code === 'ENOENT'
    );
  }

  private isFileExists(err: unknown): boolean {
    return (
      err instanceof Error &&
      'code' in err &&
      (err as NodeJS.ErrnoException).code === 'EEXIST'
    );
  }

  private async atomicWrite(filePath: string, data: string): Promise<void> {
    const tmpPath = `${filePath}.tmp`;
    await writeFile(tmpPath, data, 'utf-8');
    await rename(tmpPath, filePath);
  }

  private parseAndValidate(content: string, filePath: string): RunResultType {
    const raw: unknown = JSON.parse(content);
    const parsed = RunResult.safeParse(raw);
    if (!parsed.success) {
      throw new Error(
        `Repository corruption: invalid RunResult in ${filePath}: ` +
        parsed.error.issues.map(i => i.message).join('; ')
      );
    }
    return parsed.data;
  }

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

    await this.ensureRunDir(parsed.data.sessionId);
    const filePath = this.runPath(parsed.data.sessionId, parsed.data.runId);
    const data = JSON.stringify(parsed.data, null, 2);

    try {
      await writeFile(filePath, data, { encoding: 'utf-8', flag: 'wx' });
    } catch (err) {
      if (this.isFileExists(err)) {
        return {
          ok: false,
          error: {
            code: 'CONFLICT',
            message: `RunResult with runId ${parsed.data.runId} already exists`,
          },
        };
      }
      throw err;
    }

    return { ok: true, data: { ...parsed.data } };
  }

  async getRunResult(sessionId: string, runId: string): Promise<RepositoryResult<RunResultType>> {
    const filePath = this.runPath(sessionId, runId);
    try {
      const content = await readFile(filePath, 'utf-8');
      const record = this.parseAndValidate(content, filePath);
      // Confirm the record belongs to the requested session (defence-in-depth)
      if (record.sessionId !== sessionId) {
        return {
          ok: false,
          error: {
            code: 'NOT_FOUND',
            message: `RunResult runId=${runId} not found in session ${sessionId}`,
          },
        };
      }
      return { ok: true, data: record };
    } catch (err) {
      if (this.isFileNotFound(err)) {
        return {
          ok: false,
          error: {
            code: 'NOT_FOUND',
            message: `RunResult runId=${runId} not found in session ${sessionId}`,
          },
        };
      }
      throw err;
    }
  }

  async listRunResultsBySession(sessionId: string): Promise<RepositoryResult<RunResultType[]>> {
    const dir = this.runDir(sessionId);
    let files: string[];
    try {
      files = await readdir(dir);
    } catch (err) {
      if (this.isFileNotFound(err)) {
        // Session run directory does not exist yet — return empty list
        return { ok: true, data: [] };
      }
      throw err;
    }

    const results: RunResultType[] = [];
    for (const file of files) {
      if (!file.endsWith('.json') || file.endsWith('.tmp')) continue;
      const filePath = join(dir, file);
      const content = await readFile(filePath, 'utf-8');
      const record = this.parseAndValidate(content, filePath);
      if (record.sessionId === sessionId) {
        results.push(record);
      }
    }

    // Order by startedAt ascending (lexicographic = chronological for ISO 8601)
    results.sort((a, b) => a.startedAt.localeCompare(b.startedAt));
    return { ok: true, data: results };
  }

  /**
   * Implements the RunResultSaver interface used by verification-request-validator.ts.
   * Delegates to createRunResult; CONFLICT is ignored.
   */
  async save(result: RunResultType): Promise<void> {
    await this.createRunResult(result);
  }
}
