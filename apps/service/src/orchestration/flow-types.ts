// Flow definition types for WBS 9.4.1

import type { ArtifactType } from '@ai-collab/protocol';
import type { ModelRef } from '@ai-collab/protocol';

/**
 * A single step in an orchestration flow.
 * Each step represents one artifact generation task.
 */
export interface OrchestrationStep {
  /** Unique identifier for this step within the flow. */
  readonly stepId: string;
  /** Type of artifact this step produces. */
  readonly artifactType: ArtifactType;
  /** Provider to use for this step. */
  readonly provider: ModelRef;
  /** Step IDs that must complete before this step can run. */
  readonly dependsOn: readonly string[];
}

/**
 * An orchestration flow: an ordered sequence of steps with dependencies.
 */
export interface OrchestrationFlow {
  /** Unique identifier for this flow instance. */
  readonly flowId: string;
  /** Session this flow operates within. */
  readonly sessionId: string;
  /** Steps that comprise this flow. */
  readonly steps: readonly OrchestrationStep[];
}

/**
 * Creates the canonical dual-model flow:
 * Plan (Provider A) → Critique (Provider B) → Decision (Provider A) → Patch (Provider A)
 *
 * @param flowId - UUID for the flow
 * @param sessionId - UUID for the session
 * @param providerA - Primary provider (for Plan, Decision, Patch)
 * @param providerB - Critique provider
 * @returns OrchestrationFlow with four steps
 */
export function createCanonicalFlow(
  flowId: string,
  sessionId: string,
  providerA: ModelRef,
  providerB: ModelRef,
): OrchestrationFlow {
  return {
    flowId,
    sessionId,
    steps: [
      { stepId: 'plan', artifactType: 'plan', provider: providerA, dependsOn: [] },
      { stepId: 'critique', artifactType: 'critique', provider: providerB, dependsOn: ['plan'] },
      { stepId: 'decision', artifactType: 'decision', provider: providerA, dependsOn: ['critique'] },
      { stepId: 'patch', artifactType: 'patch', provider: providerA, dependsOn: ['decision'] },
    ],
  };
}
