import type { ArtifactRepository } from '../repository/index.js';
import type { UuidType } from '@ai-collab/protocol';
import type { ServiceResult } from './types.js';

function duplicateMessage(artifactId: string, version: number): string {
  return `Artifact ${artifactId} version ${version} already exists`;
}

function priorMissingMessage(artifactId: string, supersedesVersion: number): string {
  return `Artifact ${artifactId} version ${supersedesVersion} does not exist; cannot supersede a nonexistent version`;
}

function branchingMessage(
  artifactId: string,
  supersedesVersion: number,
  supersededBy: number,
): string {
  return `Artifact ${artifactId} version ${supersedesVersion} is already superseded by version ${supersededBy}`;
}

/**
 * Validate version chain constraints for artifact creation.
 *
 * Checks (in order):
 * 1. (artifactId, version) does not already exist — VERSION_CONFLICT (3.1.3)
 * 2. If supersedesVersion defined: prior version exists — VERSION_CONFLICT (3.1.1)
 * 3. If supersedesVersion defined: no branching — VERSION_CONFLICT (3.1.2)
 *
 * Preconditions:
 * - Schema validation has already passed (version >= 1, supersedesVersion rules)
 * - This function does NOT replace repository-level duplicate rejection;
 *   repo.create() remains the authoritative guard (UF-2)
 *
 * Returns ServiceResult<void>: ok if all checks pass, error with VERSION_CONFLICT otherwise.
 * Infrastructure failures from repository methods are thrown as exceptions.
 */
export async function validateVersioning(
  repo: ArtifactRepository,
  artifactId: UuidType,
  version: number,
  supersedesVersion: number | undefined,
): Promise<ServiceResult<void>> {
  // Step 1 (3.1.3): Version doesn't already exist
  const versionExists = await repo.exists(artifactId, version);
  if (versionExists) {
    return {
      ok: false,
      error: {
        errorCode: 'VERSION_CONFLICT',
        message: duplicateMessage(artifactId, version),
        details: { artifactId, version },
      },
    };
  }

  // Steps 2-3 only apply when superseding
  if (supersedesVersion !== undefined) {
    // Step 2 (3.1.1): Prior version exists
    const priorExists = await repo.exists(artifactId, supersedesVersion);
    if (!priorExists) {
      return {
        ok: false,
        error: {
          errorCode: 'VERSION_CONFLICT',
          message: priorMissingMessage(artifactId, supersedesVersion),
          details: { artifactId, supersedesVersion },
        },
      };
    }

    // Step 3 (3.1.2): Linear chain — no branching
    const allVersions = await repo.findAllVersions(artifactId);
    const conflicting = allVersions.find(
      a => a.supersedesVersion === supersedesVersion,
    );
    if (conflicting) {
      return {
        ok: false,
        error: {
          errorCode: 'VERSION_CONFLICT',
          message: branchingMessage(artifactId, supersedesVersion, conflicting.version),
          details: {
            artifactId,
            supersedesVersion,
            supersededBy: conflicting.version,
          },
        },
      };
    }
  }

  return { ok: true, data: undefined };
}
