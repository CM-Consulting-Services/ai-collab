import type { Artifact, ArtifactRefType } from '@ai-collab/protocol';
import { CycleDetector } from './cycle-detector.js';

/**
 * Chain navigator for artifact causal relationships.
 * Provides bidirectional traversal and chain resolution using protocol reference fields.
 *
 * Scope: Causal chain navigation and chain resolution (WBS 14.3.x).
 *
 * Limitations:
 * - Session-scoped index only (no persisted graph cache)
 * - Multi-hop traversal bounded by maxHops
 *
 * Type safety: All artifact type narrowing uses exhaustive switch on the
 * `artifactType` discriminant — no unsafe type casts.
 */
export class ChainNavigator {
  /**
   * Gets the next artifact in the causal chain.
   * Returns null if artifact is terminal node (Plan) or has no outgoing reference.
   *
   * Chain progression semantics:
   * - Plan: No outgoing refs → terminal node (UF-14.3-8: "Next" button hidden for plans)
   * - Critique: target field → single forward ref
   * - Decision: highest-version entry in considered[] (deterministic tie-break: first in array)
   * - Patch: appliesTo field → single forward ref
   *
   * Type safety: Exhaustive switch on artifactType discriminant.
   * No type assertions. Compile error if new artifact type added without handler.
   *
   * @param artifact - Current artifact (protocol-validated from API)
   * @returns Next artifact reference, or null if terminal/no-reference
   */
  getNextRef(artifact: Artifact): ArtifactRefType | null {
    // Exhaustive type narrowing on discriminated union
    switch (artifact.artifactType) {
      case 'plan': {
        // Plan has no outgoing references in protocol schema (terminal node)
        // UF-14.3-8: Plan is terminal; "Next" button hidden for plans.
        return null;
      }

      case 'critique': {
        // Critique.target is a single ArtifactRef — always present (required field)
        return artifact.target;
      }

      case 'decision': {
        // Canonical rule: navigate to highest-version considered ref.
        // Tie-break: first occurrence for deterministic behavior (UF-14.3-4, Step 2.3).
        // Decision.considered has min(1) at protocol level; defensive guard for safety.
        if (artifact.considered.length === 0) return null;
        let chosen = artifact.considered[0];
        for (const ref of artifact.considered) {
          if (ref.version > chosen.version) chosen = ref;
        }
        return chosen;
      }

      case 'patch': {
        // Patch.appliesTo is a single ArtifactRef — always present (required field)
        return artifact.appliesTo;
      }

      default: {
        // Exhaustiveness check: TypeScript will error here if new artifact type added
        // to the protocol discriminated union without a corresponding case above.
        const exhaustiveCheck: never = artifact;
        return exhaustiveCheck;
      }
    }
  }

  /**
   * Gets the previous artifact in the causal chain using a prebuilt reverse index.
   * Returns null when no predecessor exists for the given artifact reference.
   *
   * Selection rule: Deterministic predecessor — highest version among predecessors.
   * Tie-break: first by insertion order.
   *
   * @param current - The artifact reference to find a predecessor for
   * @param index - Reverse lookup index (from buildReverseIndex)
   * @returns Previous artifact reference, or null if no predecessor
   */
  getPreviousRef(
    current: ArtifactRefType,
    index: Map<string, ArtifactRefType[]>
  ): ArtifactRefType | null {
    const key = `${current.artifactId}:${current.version}`;
    const predecessors = index.get(key) ?? [];
    if (predecessors.length === 0) return null;

    // Deterministic predecessor selection: highest version, then first by insertion order.
    let chosen = predecessors[0];
    for (const ref of predecessors) {
      if (ref.version > chosen.version) chosen = ref;
    }
    return chosen;
  }

  /**
   * Retrieves the ordered artifact chain associated with a given run ID.
   * WBS 18.3.x: Integration hook for evidence context panel.
   *
   * Looks up the run ID in the provided run-to-chain index (a Map keyed by
   * runId to an ordered array of ArtifactRefType). Returns an empty array
   * for unknown run IDs.
   *
   * Additive method — no existing method signatures modified.
   *
   * @param runId - The verification run identifier
   * @param runIndex - Map of runId to ordered ArtifactRefType chain
   * @returns Ordered chain for the known runId, or empty array for unknown
   */
  getChainForRun(
    runId: string,
    runIndex: Map<string, ArtifactRefType[]>
  ): ArtifactRefType[] {
    return runIndex.get(runId) ?? [];
  }

  /**
   * Builds a reverse lookup index from a session artifact list.
   * Maps each referenced artifact ("artifactId:version") to the ArtifactRefs that point to it.
   *
   * Call once per session load or on viewer refresh; invalidate when session artifacts change.
   * The returned index is passed to getPreviousRef() to resolve backward navigation
   * without fetching all artifacts on every navigation step (NFR-3 performance).
   *
   * @param artifacts - All artifacts in the current session
   * @returns Map keyed by "artifactId:version" → predecessor ArtifactRefs
   */
  static buildReverseIndex(artifacts: Artifact[]): Map<string, ArtifactRefType[]> {
    const index = new Map<string, ArtifactRefType[]>();
    const navigator = new ChainNavigator();

    for (const artifact of artifacts) {
      const outgoingRef = navigator.getNextRef(artifact);
      if (!outgoingRef) continue;

      const key = `${outgoingRef.artifactId}:${outgoingRef.version}`;
      const predecessorRef: ArtifactRefType = {
        artifactId: artifact.artifactId,
        version: artifact.version
      };
      const existing = index.get(key) ?? [];
      existing.push(predecessorRef);
      index.set(key, existing);
    }

    return index;
  }

  /**
   * Resolves forward causal chain from a starting artifact.
   * Returns ordered list of ArtifactRefs reachable by following getNextRef().
   *
   * Traversal terminates when:
   * - getNextRef() returns null (terminal node reached)
   * - A cycle is detected (ref already visited in this traversal)
   * - fetchByRef() returns null (missing artifact — graceful degradation)
   * - maxHops limit reached (prevents unbounded traversal)
   *
   * Cycle detector is traversal-scoped: instantiated once per resolveForwardChain call,
   * not per hop. This prevents FM-5 (memory leak).
   *
   * @param start - The starting artifact for traversal
   * @param fetchByRef - Async function to resolve an ArtifactRef to an Artifact (or null if missing)
   * @param maxHops - Maximum traversal hops (default 32); prevents unbounded traversal
   * @returns Ordered array of ArtifactRefs in the forward chain (start excluded)
   */
  async resolveForwardChain(
    start: Artifact,
    fetchByRef: (ref: ArtifactRefType) => Promise<Artifact | null>,
    maxHops = 32
  ): Promise<ArtifactRefType[]> {
    const detector = new CycleDetector();
    const refs: ArtifactRefType[] = [];
    let current: Artifact | null = start;

    // Mark the start artifact as visited before traversal begins
    detector.visit({ artifactId: start.artifactId, version: start.version });

    for (let hop = 0; hop < maxHops && current !== null; hop += 1) {
      const nextRef = this.getNextRef(current);
      if (nextRef === null || detector.hasCycle(nextRef)) break;

      refs.push(nextRef);
      detector.visit(nextRef);
      current = await fetchByRef(nextRef);
    }

    return refs;
  }
}
