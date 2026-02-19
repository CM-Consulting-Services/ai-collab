/**
 * Service for persisting and retrieving immutable RunResult evidence records.
 *
 * Law 2: All external inputs are validated at the boundary via Zod safeParse.
 * Law 3: All policy/domain logic lives here, not in routes.
 * Law 4: On validation failure or ambiguous state, reject with a structured error.
 * INV-4: RunResult is immutable after creation (write-once).
 * INV-6: All causal relationships are explicit and validated at the service boundary.
 */
import { RunResult, DecisionArtifact, CausalChainResponseSchema } from '@ai-collab/protocol';
import type { RunResultType, CausalChainResponse } from '@ai-collab/protocol';
import type { RunResultRepository } from '../repository/run-result-repository.js';
import type { ArtifactRepository } from '../repository/artifact-repository.js';
import type { ServiceResult } from './types.js';

export interface VerificationResultServiceDeps {
  readonly runResultRepo: RunResultRepository;
  readonly artifactRepo: ArtifactRepository;
}

/**
 * Persist a RunResult after validating that the referenced decision artifact exists.
 *
 * Validation order (INV-6):
 *   1. Parse/validate the RunResult shape via Zod.
 *   2. Confirm that decisionArtifactId at decisionVersion exists in the artifact repository.
 *   3. Delegate to the repository (write-once, CONFLICT on duplicate runId).
 *
 * Error codes returned:
 *   VALIDATION_ERROR    — RunResult shape is invalid
 *   REFERENCE_INVALID   — decisionArtifactId/decisionVersion does not exist
 *   CONFLICT            — runId already exists (INV-4)
 *   EVIDENCE_WRITE_ERROR — unexpected repository failure mapped from CONFLICT/infra
 */
export async function createRunResult(
  deps: VerificationResultServiceDeps,
  rawResult: unknown,
  decisionVersion: number
): Promise<ServiceResult<RunResultType>> {
  // Law 2: validate at boundary
  const parsed = RunResult.safeParse(rawResult);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        errorCode: 'VALIDATION_ERROR',
        message: parsed.error.issues.map(i => i.message).join('; '),
      },
    };
  }

  const result = parsed.data;

  // INV-6: verify decision artifact + version exists before persisting
  const artifactCheck = await deps.artifactRepo.findById(result.decisionArtifactId, decisionVersion);
  if (!artifactCheck.ok) {
    return {
      ok: false,
      error: {
        errorCode: 'REFERENCE_INVALID',
        message: `Decision artifact ${result.decisionArtifactId} version ${decisionVersion} does not exist`,
        details: {
          decisionArtifactId: result.decisionArtifactId,
          decisionVersion,
        },
      },
    };
  }

  // Persist (write-once)
  const repoResult = await deps.runResultRepo.createRunResult(result);
  if (!repoResult.ok) {
    const errorCode =
      repoResult.error.code === 'CONFLICT' ? 'CONFLICT' : 'EVIDENCE_WRITE_ERROR';
    return {
      ok: false,
      error: {
        errorCode,
        message: repoResult.error.message,
      },
    };
  }

  return { ok: true, data: repoResult.data };
}

/**
 * Retrieve a single RunResult by sessionId and runId.
 *
 * Error codes returned:
 *   RUN_NOT_FOUND — runId does not exist in the given session
 */
export async function getRunResult(
  deps: Pick<VerificationResultServiceDeps, 'runResultRepo'>,
  sessionId: string,
  runId: string
): Promise<ServiceResult<RunResultType>> {
  const repoResult = await deps.runResultRepo.getRunResult(sessionId, runId);
  if (!repoResult.ok) {
    return {
      ok: false,
      error: {
        errorCode: 'RUN_NOT_FOUND',
        message: repoResult.error.message,
      },
    };
  }
  return { ok: true, data: repoResult.data };
}

/**
 * List all RunResults for a session, ordered by startedAt ascending.
 * Returns an empty array if no runs exist — NOT_FOUND is never returned for an empty list.
 */
export async function listRunResults(
  deps: Pick<VerificationResultServiceDeps, 'runResultRepo'>,
  sessionId: string
): Promise<ServiceResult<RunResultType[]>> {
  const repoResult = await deps.runResultRepo.listRunResultsBySession(sessionId);
  if (!repoResult.ok) {
    return {
      ok: false,
      error: {
        errorCode: 'INTERNAL_ERROR',
        message: repoResult.error.message,
      },
    };
  }
  return { ok: true, data: repoResult.data };
}

/**
 * Assemble a causal chain for a session.
 *
 * The chain includes all decision artifact versions for the session,
 * ordered chronologically by createdAt. For each decision version that
 * carries a runResultId, a corresponding run node is included immediately
 * after that decision node.
 *
 * Law 2: Validate the assembled response with CausalChainResponseSchema.safeParse
 *        before returning — raw repo data never passes through.
 * INV-6 / M-1 (Fail Closed): If any referenced run artifact cannot be resolved,
 *        reject the entire request with REFERENCE_INVALID — partial chains
 *        MUST NOT be returned.
 *
 * Error codes returned:
 *   INTERNAL_ERROR     — repository failure when listing artifacts or runs
 *   REFERENCE_INVALID  — a runResultId on a decision points to a non-existent run
 *   INTERNAL_ERROR     — assembled chain fails schema validation (should never happen)
 */
export async function getCausalChain(
  deps: VerificationResultServiceDeps,
  sessionId: string
): Promise<ServiceResult<CausalChainResponse>> {
  // Fetch all artifacts for the session
  const artifactsResult = await deps.artifactRepo.findBySessionId(sessionId);
  if (!artifactsResult.ok) {
    return {
      ok: false,
      error: {
        errorCode: 'INTERNAL_ERROR',
        message: artifactsResult.error.message,
      },
    };
  }

  // Fetch all run results for the session
  const runsResult = await deps.runResultRepo.listRunResultsBySession(sessionId);
  if (!runsResult.ok) {
    return {
      ok: false,
      error: {
        errorCode: 'INTERNAL_ERROR',
        message: runsResult.error.message,
      },
    };
  }

  // Index run results by runId for fast lookup
  const runById = new Map<string, RunResultType>();
  for (const run of runsResult.data) {
    runById.set(run.runId, run);
  }

  // Filter to decision artifacts only, sorted by createdAt ascending
  // (artifact repo returns sorted by createdAt, but we only want decisions)
  const decisions = artifactsResult.data
    .filter(a => a.artifactType === 'decision')
    .map(a => {
      const parsed = DecisionArtifact.safeParse(a);
      return parsed.success ? parsed.data : null;
    })
    .filter((d): d is NonNullable<typeof d> => d !== null);

  // Build chain nodes
  const nodes: Array<{
    artifactId: string;
    artifactType: 'plan' | 'critique' | 'decision' | 'patch';
    version: number;
    runId?: string;
  }> = [];

  for (const decision of decisions) {
    // Add the decision node
    nodes.push({
      artifactId: decision.artifactId,
      artifactType: 'decision',
      version: decision.version,
    });

    // If this decision version references a run, add a run node
    if (decision.runResultId !== undefined) {
      const run = runById.get(decision.runResultId);
      if (run === undefined) {
        // M-1: Partial chains MUST NOT be returned
        return {
          ok: false,
          error: {
            errorCode: 'REFERENCE_INVALID',
            message: `Decision artifact ${decision.artifactId} version ${decision.version} references run ${decision.runResultId} which does not exist in session ${sessionId}`,
            details: {
              artifactId: decision.artifactId,
              version: decision.version,
              missingRunResultId: decision.runResultId,
            },
          },
        };
      }

      nodes.push({
        artifactId: decision.artifactId,
        artifactType: 'decision',
        version: decision.version,
        runId: run.runId,
      });
    }
  }

  // Law 2: Validate assembled response with safeParse before returning
  const response = {
    sessionId,
    nodes,
    retrievedAt: new Date().toISOString(),
  };

  const validated = CausalChainResponseSchema.safeParse(response);
  if (!validated.success) {
    return {
      ok: false,
      error: {
        errorCode: 'INTERNAL_ERROR',
        message: `Assembled causal chain failed schema validation: ${validated.error.issues.map((i: { message: string }) => i.message).join('; ')}`,
      },
    };
  }

  return { ok: true, data: validated.data };
}
