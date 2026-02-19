import type { Artifact, ArtifactRef, Uuid } from '@ai-collab/protocol';
import type { ServiceResult } from '../service/types.js';
import type { ChainValidationResult, BrokenLink } from './types.js';

/**
 * Verifies that orchestrated artifacts form a valid causal chain.
 *
 * Expected chain structure:
 * - Critique.target references the Plan
 * - Decision.considered includes the Plan and Critique
 * - Patch.appliesTo references the Decision
 *
 * All references must resolve within the provided artifact set and match the session ID.
 *
 * Partial chains (e.g., Plan + Critique only) are valid when no present artifact
 * points to a missing reference.
 *
 * Empty artifact sets return valid:true (no chain to validate).
 *
 * @param artifacts - Array of artifacts produced by the flow
 * @param sessionId - Session ID all artifacts must belong to
 * @returns ServiceResult with ok:true and validation outcome as data (valid:true or valid:false with brokenLinks)
 *          Only returns ok:false for unexpected internal exceptions (INTERNAL_ERROR)
 */
export function verifyCausalChain(
  artifacts: readonly Artifact[],
  sessionId: Uuid
): ServiceResult<ChainValidationResult> {
  try {
    const brokenLinks: BrokenLink[] = [];

    // Empty set is valid
    if (artifacts.length === 0) {
      return {
        ok: true,
        data: {
          valid: true,
          brokenLinks: []
        }
      };
    }

    // Validate each artifact's references
    for (const artifact of artifacts) {
      switch (artifact.artifactType) {
        case 'critique': {
          // Critique must reference a Plan
          const target = findArtifactByRef(artifacts, artifact.target);
          if (!target) {
            brokenLinks.push({
              from: { artifactId: artifact.artifactId, version: artifact.version },
              to: artifact.target,
              reason: 'Critique target (Plan) not found in artifact set'
            });
          } else if (target.sessionId !== sessionId) {
            brokenLinks.push({
              from: { artifactId: artifact.artifactId, version: artifact.version },
              to: artifact.target,
              reason: 'Critique target (Plan) belongs to different session'
            });
          }
          break;
        }
        case 'decision': {
          // Decision must reference Plan and Critique
          for (const ref of artifact.considered) {
            const considered = findArtifactByRef(artifacts, ref);
            if (!considered) {
              brokenLinks.push({
                from: { artifactId: artifact.artifactId, version: artifact.version },
                to: ref,
                reason: 'Decision considered artifact not found in artifact set'
              });
            } else if (considered.sessionId !== sessionId) {
              brokenLinks.push({
                from: { artifactId: artifact.artifactId, version: artifact.version },
                to: ref,
                reason: 'Decision considered artifact belongs to different session'
              });
            }
          }
          break;
        }
        case 'patch': {
          // Patch must reference a Decision
          const appliesTo = findArtifactByRef(artifacts, artifact.appliesTo);
          if (!appliesTo) {
            brokenLinks.push({
              from: { artifactId: artifact.artifactId, version: artifact.version },
              to: artifact.appliesTo,
              reason: 'Patch appliesTo (Decision) not found in artifact set'
            });
          } else if (appliesTo.sessionId !== sessionId) {
            brokenLinks.push({
              from: { artifactId: artifact.artifactId, version: artifact.version },
              to: artifact.appliesTo,
              reason: 'Patch appliesTo (Decision) belongs to different session'
            });
          }
          break;
        }
        case 'plan': {
          // Plan has no required references
          break;
        }
      }
    }

    return {
      ok: true,
      data: {
        valid: brokenLinks.length === 0,
        brokenLinks
      }
    };
  } catch (error) {
    return {
      ok: false,
      error: {
        errorCode: 'INTERNAL_ERROR',
        message: 'Unexpected error during chain verification',
        details: { error: String(error) }
      }
    };
  }
}

// Private helper functions
function findArtifactByRef(
  artifacts: readonly Artifact[],
  ref: ArtifactRef
): Artifact | undefined {
  return artifacts.find(
    a => a.artifactId === ref.artifactId && a.version === ref.version
  );
}
