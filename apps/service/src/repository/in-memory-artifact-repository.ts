import type { Artifact } from '@ai-collab/protocol';
import type { UuidType, NonEmptyStringType } from '@ai-collab/protocol';
import type { ArtifactRepository } from './artifact-repository.js';
import type { RepositoryResult } from './types.js';

export class InMemoryArtifactRepository implements ArtifactRepository {
  // Composite key: `${artifactId}:${version}`
  // Key collision is impossible: artifactId is UUID (no colons), version is integer.
  private readonly artifacts = new Map<string, Artifact>();

  private static key(artifactId: string, version: number): string {
    return `${artifactId}:${version}`;
  }

  async create(artifact: Artifact): Promise<RepositoryResult<Artifact>> {
    const key = InMemoryArtifactRepository.key(artifact.artifactId, artifact.version);
    if (this.artifacts.has(key)) {
      return {
        ok: false,
        error: {
          code: 'CONFLICT',
          message: `Artifact ${artifact.artifactId} version ${artifact.version} already exists`,
        },
      };
    }
    const stored = { ...artifact };
    this.artifacts.set(key, stored);
    return { ok: true, data: { ...stored } };
  }

  async findById(
    artifactId: UuidType,
    version: number,
  ): Promise<RepositoryResult<Artifact>> {
    const key = InMemoryArtifactRepository.key(artifactId, version);
    const artifact = this.artifacts.get(key);
    if (!artifact) {
      return {
        ok: false,
        error: {
          code: 'NOT_FOUND',
          message: `Artifact ${artifactId} version ${version} not found`,
        },
      };
    }
    return { ok: true, data: { ...artifact } };
  }

  async findBySessionId(
    sessionId: NonEmptyStringType,
  ): Promise<RepositoryResult<Artifact[]>> {
    const results: Artifact[] = [];
    for (const artifact of this.artifacts.values()) {
      if (artifact.sessionId === sessionId) {
        results.push({ ...artifact });
      }
    }
    // Primary sort: createdAt ascending (lexicographic = chronological for ISO 8601).
    // Ordering of artifacts with identical createdAt is implementation-defined.
    results.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return { ok: true, data: results };
  }

  async exists(artifactId: UuidType, version: number): Promise<boolean> {
    return this.artifacts.has(
      InMemoryArtifactRepository.key(artifactId, version),
    );
  }

  async findAllVersions(artifactId: UuidType): Promise<Artifact[]> {
    const results: Artifact[] = [];
    for (const artifact of this.artifacts.values()) {
      if (artifact.artifactId === artifactId) {
        results.push({ ...artifact });
      }
    }
    results.sort((a, b) => a.version - b.version);
    return results;
  }
}
