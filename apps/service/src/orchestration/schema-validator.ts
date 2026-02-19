import { Artifact } from '@ai-collab/protocol';
import type { Artifact as ArtifactType } from '@ai-collab/protocol';
import type { ServiceResult } from '../service/types.js';
import type { SchemaValidationResult, InvalidArtifact } from './types.js';

/**
 * Re-validates all artifacts against protocol schemas as a final verification gate.
 *
 * This catch-all ensures no artifact was persisted without full validation,
 * guarding against bugs in the artifact builder.
 *
 * Uses the runtime Zod schemas exported from the protocol package for actual validation.
 *
 * @param artifacts - Array of artifacts to re-validate
 * @returns ServiceResult with ok:true and validation outcome as data (valid:true or valid:false with invalidArtifacts)
 *          Only returns ok:false for unexpected internal exceptions (INTERNAL_ERROR)
 */
export function revalidateArtifacts(
  artifacts: readonly ArtifactType[]
): ServiceResult<SchemaValidationResult> {
  try {
    const invalidArtifacts: InvalidArtifact[] = [];

    for (let i = 0; i < artifacts.length; i++) {
      const artifact = artifacts[i];
      try {
        const result = Artifact.safeParse(artifact);
        if (!result.success) {
          // In Zod v4, errors are in .issues property, not .errors
          const issues = (result.error as any).issues || [];
          invalidArtifacts.push({
            artifactId: artifact.artifactId,
            artifactType: artifact.artifactType,
            errors: issues.map((e: any) => `${e.path.join('.')}: ${e.message}`)
          });
        }
      } catch (parseError) {
        // If we can't even access basic properties, this is a truly corrupt artifact
        // Re-throw to trigger the outer catch block for INTERNAL_ERROR
        throw parseError;
      }
    }

    return {
      ok: true,
      data: {
        valid: invalidArtifacts.length === 0,
        invalidArtifacts
      }
    };
  } catch (error) {
    return {
      ok: false,
      error: {
        errorCode: 'INTERNAL_ERROR',
        message: 'Unexpected error during schema validation',
        details: { error: String(error) }
      }
    };
  }
}
