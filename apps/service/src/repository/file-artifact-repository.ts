import { mkdir, readFile, writeFile, rename, readdir, access } from 'node:fs/promises';
import { join } from 'node:path';
import type { Artifact } from '@ai-collab/protocol';
import type { UuidType, NonEmptyStringType } from '@ai-collab/protocol';
import type { ArtifactRepository } from './artifact-repository.js';
import type { RepositoryResult } from './types.js';

export class FileArtifactRepository implements ArtifactRepository {
  private readonly artifactsDir: string;
  private initialized = false;

  constructor(baseDir: string) {
    this.artifactsDir = join(baseDir, 'artifacts');
  }

  private async ensureDir(): Promise<void> {
    if (!this.initialized) {
      await mkdir(this.artifactsDir, { recursive: true });
      this.initialized = true;
    }
  }

  private artifactPath(artifactId: string, version: number): string {
    return join(this.artifactsDir, `${artifactId}_v${version}.json`);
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

  private assertArtifactShape(parsed: unknown, filePath: string): asserts parsed is Artifact {
    if (
      typeof parsed !== 'object' || parsed === null ||
      !('artifactId' in parsed) || !('version' in parsed) || !('artifactType' in parsed)
    ) {
      throw new Error(`Repository corruption: missing required keys in ${filePath}`);
    }
  }

  async create(artifact: Artifact): Promise<RepositoryResult<Artifact>> {
    await this.ensureDir();
    const filePath = this.artifactPath(artifact.artifactId, artifact.version);
    const stored = { ...artifact };
    const data = JSON.stringify(stored, null, 2);
    try {
      await writeFile(filePath, data, { encoding: 'utf-8', flag: 'wx' });
    } catch (err) {
      if (this.isFileExists(err)) {
        return {
          ok: false,
          error: {
            code: 'CONFLICT',
            message: `Artifact ${artifact.artifactId} version ${artifact.version} already exists`,
          },
        };
      }
      throw err;
    }
    return { ok: true, data: { ...stored } };
  }

  async findById(
    artifactId: UuidType,
    version: number,
  ): Promise<RepositoryResult<Artifact>> {
    await this.ensureDir();
    const filePath = this.artifactPath(artifactId, version);
    try {
      const content = await readFile(filePath, 'utf-8');
      const parsed: unknown = JSON.parse(content);
      this.assertArtifactShape(parsed, filePath);
      return { ok: true, data: parsed };
    } catch (err) {
      if (this.isFileNotFound(err)) {
        return {
          ok: false,
          error: {
            code: 'NOT_FOUND',
            message: `Artifact ${artifactId} version ${version} not found`,
          },
        };
      }
      throw err;
    }
  }

  async findBySessionId(
    sessionId: NonEmptyStringType,
  ): Promise<RepositoryResult<Artifact[]>> {
    await this.ensureDir();
    const files = await readdir(this.artifactsDir);
    const results: Artifact[] = [];
    for (const file of files) {
      if (!file.endsWith('.json') || file.endsWith('.tmp')) continue;
      const filePath = join(this.artifactsDir, file);
      const content = await readFile(filePath, 'utf-8');
      const parsed: unknown = JSON.parse(content);
      this.assertArtifactShape(parsed, filePath);
      if (parsed.sessionId === sessionId) {
        results.push(parsed);
      }
    }
    results.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return { ok: true, data: results };
  }

  async exists(artifactId: UuidType, version: number): Promise<boolean> {
    await this.ensureDir();
    try {
      await access(this.artifactPath(artifactId, version));
      return true;
    } catch (err) {
      if (this.isFileNotFound(err)) return false;
      throw err;
    }
  }

  async findAllVersions(artifactId: UuidType): Promise<Artifact[]> {
    await this.ensureDir();
    const files = await readdir(this.artifactsDir);
    const prefix = `${artifactId}_v`;
    const results: Artifact[] = [];
    for (const file of files) {
      if (!file.startsWith(prefix) || !file.endsWith('.json') || file.endsWith('.tmp')) continue;
      const filePath = join(this.artifactsDir, file);
      const content = await readFile(filePath, 'utf-8');
      const parsed: unknown = JSON.parse(content);
      this.assertArtifactShape(parsed, filePath);
      results.push(parsed);
    }
    results.sort((a, b) => a.version - b.version);
    return results;
  }
}
