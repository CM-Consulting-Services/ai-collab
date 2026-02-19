import type { ArtifactRepository } from '../repository/index.js';
import type { ArtifactRefType, NonEmptyStringType } from '@ai-collab/protocol';
import type { ServiceResult } from './types.js';

function notFoundMessage(artifactId: string, version: number): string {
  return `Referenced artifact ${artifactId} version ${version} does not exist`;
}

function sessionMismatchMessage(
  artifactId: string,
  version: number,
  actualSessionId: string,
  expectedSessionId: string
): string {
  return `Referenced artifact ${artifactId} version ${version} belongs to session ${actualSessionId}, expected ${expectedSessionId}`;
}

async function validateSingleReference(
  repo: ArtifactRepository,
  ref: ArtifactRefType,
  sessionId: NonEmptyStringType
): Promise<ServiceResult<void>> {
  const result = await repo.findById(ref.artifactId, ref.version);
  if (!result.ok) {
    return {
      ok: false,
      error: {
        errorCode: 'REFERENCE_INVALID',
        message: notFoundMessage(ref.artifactId, ref.version),
        details: { artifactId: ref.artifactId, version: ref.version }
      }
    };
  }
  if (result.data.sessionId !== sessionId) {
    return {
      ok: false,
      error: {
        errorCode: 'REFERENCE_INVALID',
        message: sessionMismatchMessage(ref.artifactId, ref.version, result.data.sessionId, sessionId),
        details: {
          artifactId: ref.artifactId,
          version: ref.version,
          expectedSessionId: sessionId,
          actualSessionId: result.data.sessionId
        }
      }
    };
  }
  return { ok: true, data: undefined };
}

/**
 * Validate that all artifact references exist and belong to the specified session.
 *
 * For each reference in `refs`, calls `repo.findById()` exactly once.
 * - If the artifact does not exist: returns REFERENCE_INVALID with
 *   details `{ artifactId, version }`.
 * - If the artifact exists but belongs to a different session: returns
 *   REFERENCE_INVALID with details `{ artifactId, version,
 *   expectedSessionId, actualSessionId }`.
 * - If `refs` is empty: returns `{ ok: true, data: undefined }`.
 *
 * Uses first-failure semantics: stops at the first invalid reference.
 *
 * Precondition: all inputs have been schema-validated at the route boundary.
 */
export async function validateReferencesInSession(
  repo: ArtifactRepository,
  refs: readonly ArtifactRefType[],
  sessionId: NonEmptyStringType
): Promise<ServiceResult<void>> {
  for (const ref of refs) {
    const result = await validateSingleReference(repo, ref, sessionId);
    if (!result.ok) {
      return result;
    }
  }
  return { ok: true, data: undefined };
}
