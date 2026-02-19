import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
import type { Session as SessionType, NonEmptyStringType } from '@ai-collab/protocol';
import type { SessionRepository } from './session-repository.js';
import type { RepositoryResult } from './types.js';

export class FileSessionRepository implements SessionRepository {
  private readonly sessionsDir: string;
  private initialized = false;

  constructor(baseDir: string) {
    this.sessionsDir = join(baseDir, 'sessions');
  }

  private async ensureDir(): Promise<void> {
    if (!this.initialized) {
      await mkdir(this.sessionsDir, { recursive: true });
      this.initialized = true;
    }
  }

  private sessionPath(sessionId: string): string {
    return join(this.sessionsDir, `${encodeURIComponent(sessionId)}.json`);
  }

  private async atomicWrite(filePath: string, data: string): Promise<void> {
    const tmpPath = `${filePath}.tmp`;
    await writeFile(tmpPath, data, 'utf-8');
    await rename(tmpPath, filePath);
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

  async create(session: SessionType): Promise<RepositoryResult<SessionType>> {
    await this.ensureDir();
    const filePath = this.sessionPath(session.sessionId);
    const stored = { ...session };
    const data = JSON.stringify(stored, null, 2);
    try {
      await writeFile(filePath, data, { encoding: 'utf-8', flag: 'wx' });
    } catch (err) {
      if (this.isFileExists(err)) {
        return {
          ok: false,
          error: { code: 'CONFLICT', message: `Session ${session.sessionId} already exists` },
        };
      }
      throw err;
    }
    return { ok: true, data: { ...stored } };
  }

  async findById(sessionId: NonEmptyStringType): Promise<RepositoryResult<SessionType>> {
    await this.ensureDir();
    const filePath = this.sessionPath(sessionId);
    try {
      const content = await readFile(filePath, 'utf-8');
      const parsed: unknown = JSON.parse(content);
      if (
        typeof parsed !== 'object' || parsed === null ||
        !('sessionId' in parsed) || !('state' in parsed)
      ) {
        throw new Error(`Repository corruption: missing required keys in ${filePath}`);
      }
      return { ok: true, data: parsed as SessionType };
    } catch (err) {
      if (this.isFileNotFound(err)) {
        return {
          ok: false,
          error: { code: 'NOT_FOUND', message: `Session ${sessionId} not found` },
        };
      }
      throw err;
    }
  }

  async save(session: SessionType): Promise<RepositoryResult<SessionType>> {
    await this.ensureDir();
    const stored = { ...session };
    await this.atomicWrite(
      this.sessionPath(session.sessionId),
      JSON.stringify(stored, null, 2),
    );
    return { ok: true, data: { ...stored } };
  }
}
