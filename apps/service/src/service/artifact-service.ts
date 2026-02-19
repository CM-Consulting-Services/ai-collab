import type { Artifact } from '@ai-collab/protocol';
import type { UuidType } from '@ai-collab/protocol';
import type { ArtifactRepository } from '../repository/index.js';
import type { ServiceResult } from './types.js';
import { mapRepositoryError } from './shared.js';

export interface GetArtifactDeps {
  artifactRepo: ArtifactRepository;
}

/**
 * Retrieve the latest version of an artifact by artifactId.
 * Returns NOT_FOUND if no versions exist.
 */
export async function getArtifact(
  deps: GetArtifactDeps,
  artifactId: UuidType
): Promise<ServiceResult<Artifact>> {
  // findAllVersions returns plain array, sorted ascending by version
  const versions = await deps.artifactRepo.findAllVersions(artifactId);

  if (versions.length === 0) {
    return {
      ok: false,
      error: {
        errorCode: 'NOT_FOUND',
        message: `Artifact ${artifactId} not found`,
      },
    };
  }

  // Last element is highest version
  return { ok: true, data: versions[versions.length - 1] };
}

/**
 * Retrieve a specific version of an artifact.
 * Returns NOT_FOUND if artifact or version does not exist.
 */
export async function getArtifactVersion(
  deps: GetArtifactDeps,
  artifactId: UuidType,
  version: number
): Promise<ServiceResult<Artifact>> {
  // findById returns RepositoryResult
  const result = await deps.artifactRepo.findById(artifactId, version);

  if (!result.ok) {
    return { ok: false, error: mapRepositoryError(result.error) };
  }

  return { ok: true, data: result.data };
}
