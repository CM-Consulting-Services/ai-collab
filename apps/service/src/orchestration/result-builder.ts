import type { Artifact, Uuid } from '@ai-collab/protocol';
import type {
  FlowResult,
  ArtifactSummary,
  StepError,
  ChainValidationResult,
  SchemaValidationResult,
  FlowTiming,
  TokenUsage
} from './types.js';

/**
 * Constructs a FlowResult from flow execution components.
 *
 * Determines flow status based on:
 * - 'cancelled': cancelled parameter is true
 * - 'failed': failedSteps.length > 0 && completedArtifacts.length === 0
 * - 'partial': failedSteps.length > 0 OR !chainValidation.valid OR !schemaValidation.valid
 * - 'completed': Otherwise (all steps succeeded, chain valid, schemas valid)
 *
 * @param flowId - Unique flow identifier
 * @param sessionId - Session the flow executed within
 * @param completedArtifacts - Artifacts successfully created
 * @param failedSteps - Steps that failed during execution
 * @param chainValidation - Causal chain validation result
 * @param schemaValidation - Schema validation result
 * @param timing - Flow execution timing
 * @param tokenUsage - Aggregate token usage across all steps
 * @param cancelled - Whether the flow was explicitly cancelled (default: false)
 * @returns Complete FlowResult structure
 */
export function buildFlowResult(
  flowId: Uuid,
  sessionId: Uuid,
  completedArtifacts: readonly Artifact[],
  failedSteps: readonly StepError[],
  chainValidation: ChainValidationResult,
  schemaValidation: SchemaValidationResult,
  timing: FlowTiming,
  tokenUsage: TokenUsage,
  cancelled: boolean = false
): FlowResult {
  // Determine status
  let status: 'completed' | 'partial' | 'failed' | 'cancelled';

  if (cancelled) {
    status = 'cancelled';
  } else if (failedSteps.length > 0 && completedArtifacts.length === 0) {
    status = 'failed';
  } else if (
    failedSteps.length > 0 ||
    !chainValidation.valid ||
    !schemaValidation.valid
  ) {
    status = 'partial';
  } else {
    status = 'completed';
  }

  // Build artifact summaries
  const artifactSummaries: ArtifactSummary[] = completedArtifacts.map(a => ({
    artifactId: a.artifactId,
    artifactType: a.artifactType,
    version: a.version
  }));

  return {
    flowId,
    sessionId,
    status,
    completedArtifacts: artifactSummaries,
    failedSteps,
    chainValidation,
    schemaValidation,
    timing,
    tokenUsage
  };
}
