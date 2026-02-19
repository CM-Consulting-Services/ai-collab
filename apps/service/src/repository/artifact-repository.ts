import type { Artifact } from '@ai-collab/protocol';
import type { UuidType, NonEmptyStringType } from '@ai-collab/protocol';
import type { RepositoryResult } from './types.js';

export interface ArtifactRepository {
  /**
   * Store a new artifact. Rejects with CONFLICT if artifactId + version
   * already exists (identity immutability — INV-4).
   *
   * Callers must validate the artifact through protocol schemas before
   * calling this method. The repository does not re-validate.
   */
  create(artifact: Artifact): Promise<RepositoryResult<Artifact>>;

  /**
   * Retrieve a specific artifact by artifactId and version.
   * Returns NOT_FOUND if no match.
   */
  findById(artifactId: UuidType, version: number): Promise<RepositoryResult<Artifact>>;

  /**
   * Retrieve all artifacts belonging to a session.
   *
   * Ordering: results are sorted by createdAt ascending (lexicographic
   * comparison of ISO 8601 strings). When multiple artifacts share the
   * same createdAt value, their relative order is implementation-defined
   * and must not be relied upon by callers.
   *
   * Returns empty array (not NOT_FOUND) if session has no artifacts.
   */
  findBySessionId(sessionId: NonEmptyStringType): Promise<RepositoryResult<Artifact[]>>;

  /**
   * Check whether a specific artifactId + version exists.
   *
   * Returns a plain boolean rather than RepositoryResult because existence
   * is a predicate with no meaningful structured error case. For future
   * non-in-memory implementations, infrastructure failures during existence
   * checks should surface as thrown exceptions rather than structured errors,
   * since they indicate systemic problems that would affect all repository
   * operations equally.
   */
  exists(artifactId: UuidType, version: number): Promise<boolean>;

  /**
   * Retrieve all versions of an artifact by artifactId.
   *
   * Ordering: results are sorted by version ascending (numeric).
   *
   * Returns empty array (not NOT_FOUND) if no versions exist,
   * consistent with findBySessionId behavior.
   *
   * Infrastructure failures throw exceptions.
   */
  findAllVersions(artifactId: UuidType): Promise<Artifact[]>;
}
