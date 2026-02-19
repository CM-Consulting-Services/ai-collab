import type { ArtifactRefType } from '@ai-collab/protocol';

/**
 * Detects circular references in artifact chains.
 * Stateless per-traversal: instantiate for each navigation operation.
 *
 * Invariant: Cycle detection is scoped to single traversal. No persistent state.
 */
export class CycleDetector {
  private visited = new Set<string>();

  /**
   * Checks if visiting this artifact would create a cycle.
   * Does not mutate state.
   *
   * @param ref - Artifact reference to check
   * @returns true if ref is already visited (cycle detected), false otherwise
   */
  hasCycle(ref: ArtifactRefType): boolean {
    const key = `${ref.artifactId}:${ref.version}`;
    return this.visited.has(key);
  }

  /**
   * Marks artifact as visited in this traversal.
   * Call before following reference to prevent revisiting.
   *
   * @param ref - Artifact reference to mark visited
   */
  visit(ref: ArtifactRefType): void {
    const key = `${ref.artifactId}:${ref.version}`;
    this.visited.add(key);
  }

  /**
   * Clears visited set for new chain traversal.
   * Not needed if detector is instantiated per traversal.
   */
  reset(): void {
    this.visited.clear();
  }
}
