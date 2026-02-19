import { describe, it, expect } from 'vitest';
import { ChainNavigator } from '../../views/chain-navigation/chain-navigator.js';
import type { ArtifactRefType } from '@ai-collab/protocol';
import {
  planA,
  critiqueB,
  decisionC,
  patchD,
  decisionE,
  critiqueF,
  decisionG,
  linearChain
} from '../fixtures/chain-artifacts.js';

describe('ChainNavigator', () => {
  const navigator = new ChainNavigator();

  describe('getNextRef', () => {
    it('returns null for plan artifacts (terminal node)', () => {
      // Test ID: CHAIN-PLAN-TERMINAL-1
      const result = navigator.getNextRef(planA);
      expect(result).toBeNull();
    });

    it('returns target ref for critique artifacts', () => {
      // Test ID: CHAIN-NAV-EXPLICIT-REF-1
      const result = navigator.getNextRef(critiqueB);
      expect(result).toEqual({
        artifactId: planA.artifactId,
        version: 1
      });
    });

    it('returns highest-version considered ref for single-ref decision artifacts', () => {
      // Test ID: CHAIN-DECISION-MULTI-REF-1
      // decisionC has one considered ref; result is unambiguous
      const result = navigator.getNextRef(decisionC);
      expect(result).toEqual({
        artifactId: critiqueB.artifactId,
        version: 1
      });
    });

    it('returns appliesTo ref for patch artifacts', () => {
      // Test ID: CHAIN-NAV-EXPLICIT-REF-1
      const result = navigator.getNextRef(patchD);
      expect(result).toEqual({
        artifactId: decisionC.artifactId,
        version: 1
      });
    });

    it('returns highest-version ref when decision has multiple considered artifacts', () => {
      // Test ID: CHAIN-DECISION-MULTI-REF-1
      // decisionG.considered = [critiqueB v1, critiqueF v2, planA v1]
      // Canonical rule: select highest version → critiqueF v2
      const result = navigator.getNextRef(decisionG);
      expect(result).toEqual({
        artifactId: critiqueF.artifactId,
        version: 2
      });
    });

    it('exhaustive type checking: all artifact types handled without throwing', () => {
      // Test ID: CHAIN-TYPE-SAFETY-1
      // Runtime verification: all artifact types handled.
      // Compile-time: TypeScript errors at exhaustiveCheck line if new type added without handler.
      expect(() => navigator.getNextRef(planA)).not.toThrow();
      expect(() => navigator.getNextRef(critiqueB)).not.toThrow();
      expect(() => navigator.getNextRef(decisionC)).not.toThrow();
      expect(() => navigator.getNextRef(patchD)).not.toThrow();
    });

    it('uses explicit protocol reference fields (target/considered/appliesTo) — no inference', () => {
      // Test ID: CHAIN-NAV-EXPLICIT-REF-1
      // Verify that critiqueB returns exactly its .target field value
      const result = navigator.getNextRef(critiqueB);
      expect(result).toStrictEqual(critiqueB.target);
    });

    it('uses explicit protocol reference fields for patch — appliesTo', () => {
      // Test ID: CHAIN-NAV-EXPLICIT-REF-1
      const result = navigator.getNextRef(patchD);
      expect(result).toStrictEqual(patchD.appliesTo);
    });
  });

  describe('getPreviousRef', () => {
    it('returns null when no predecessors exist in empty index', () => {
      // Test ID: CHAIN-PREVIOUS-NAV-1
      const index = new Map<string, Array<{ artifactId: string; version: number }>>();
      const previous = navigator.getPreviousRef(
        { artifactId: planA.artifactId, version: 1 },
        index
      );
      expect(previous).toBeNull();
    });

    it('returns null when no predecessors exist for this specific ref', () => {
      // Test ID: CHAIN-PREVIOUS-NAV-1
      // Index has predecessors for a different artifact, not planA
      const index = new Map<string, Array<{ artifactId: string; version: number }>>([
        [`${critiqueB.artifactId}:1`, [{ artifactId: patchD.artifactId, version: 1 }]]
      ]);
      const previous = navigator.getPreviousRef(
        { artifactId: planA.artifactId, version: 1 },
        index
      );
      expect(previous).toBeNull();
    });

    it('returns the single predecessor when one exists', () => {
      // Test ID: CHAIN-PREVIOUS-NAV-1
      const index = ChainNavigator.buildReverseIndex(linearChain);
      // planA is referenced by critiqueB, so critiqueB is a predecessor of planA
      const previous = navigator.getPreviousRef(
        { artifactId: planA.artifactId, version: 1 },
        index
      );
      expect(previous).toEqual({ artifactId: critiqueB.artifactId, version: 1 });
    });

    it('returns deterministic predecessor (highest version) when multiple predecessors exist', () => {
      // Test ID: CHAIN-PREVIOUS-NAV-1
      const index = new Map<string, Array<{ artifactId: string; version: number }>>([
        [`${decisionC.artifactId}:1`, [
          { artifactId: patchD.artifactId, version: 1 },
          { artifactId: '00000000-0000-0000-0000-000000000099', version: 2 }
        ]]
      ]);
      const previous = navigator.getPreviousRef(
        { artifactId: decisionC.artifactId, version: 1 },
        index
      );
      // Highest version predecessor wins
      expect(previous).toEqual({ artifactId: '00000000-0000-0000-0000-000000000099', version: 2 });
    });
  });

  describe('buildReverseIndex', () => {
    it('returns empty map for empty artifact list', () => {
      // Test ID: CHAIN-PREVIOUS-NAV-1
      const index = ChainNavigator.buildReverseIndex([]);
      expect(index.size).toBe(0);
    });

    it('indexes critiqueB as predecessor of planA (via target field)', () => {
      const index = ChainNavigator.buildReverseIndex(linearChain);
      const predecessors = index.get(`${planA.artifactId}:1`);
      expect(predecessors).toBeDefined();
      expect(predecessors).toContainEqual({ artifactId: critiqueB.artifactId, version: 1 });
    });

    it('indexes decisionC as predecessor of critiqueB (via considered field)', () => {
      const index = ChainNavigator.buildReverseIndex(linearChain);
      const predecessors = index.get(`${critiqueB.artifactId}:1`);
      expect(predecessors).toBeDefined();
      expect(predecessors).toContainEqual({ artifactId: decisionC.artifactId, version: 1 });
    });

    it('indexes patchD as predecessor of decisionC (via appliesTo field)', () => {
      const index = ChainNavigator.buildReverseIndex(linearChain);
      const predecessors = index.get(`${decisionC.artifactId}:1`);
      expect(predecessors).toBeDefined();
      expect(predecessors).toContainEqual({ artifactId: patchD.artifactId, version: 1 });
    });

    it('does not index planA as a predecessor (plan has no outgoing refs)', () => {
      const index = ChainNavigator.buildReverseIndex(linearChain);
      // planA is terminal — it should not appear as a predecessor anywhere
      for (const [, predecessors] of index) {
        expect(predecessors).not.toContainEqual({ artifactId: planA.artifactId, version: 1 });
      }
    });
  });

  describe('resolveForwardChain', () => {
    it('halts traversal when circular reference is encountered', async () => {
      // Test ID: CHAIN-CYCLE-DETECT-1
      const byRef = new Map([
        [`${decisionE.artifactId}:1`, decisionE],
        [`${critiqueF.artifactId}:2`, critiqueF],
      ]);
      const refs = await navigator.resolveForwardChain(
        decisionE,
        async (ref) => byRef.get(`${ref.artifactId}:${ref.version}`) ?? null
      );
      // decisionE → critiqueF (ref returned), critiqueF → decisionE (cycle detected — stop)
      expect(refs).toEqual([{ artifactId: critiqueF.artifactId, version: 2 }]);
    });

    it('returns empty array for terminal artifact (plan)', async () => {
      // Test ID: CHAIN-PLAN-TERMINAL-1
      const refs = await navigator.resolveForwardChain(
        planA,
        async () => null
      );
      expect(refs).toEqual([]);
    });

    it('returns null when referenced artifact is missing (graceful degradation)', async () => {
      // Test ID: CHAIN-MISSING-ARTIFACT-1
      // critiqueB references planA, but planA is not in the fetch map
      const byRef = new Map([
        [`${critiqueB.artifactId}:1`, critiqueB],
      ]);
      const refs = await navigator.resolveForwardChain(
        critiqueB,
        async (ref) => byRef.get(`${ref.artifactId}:${ref.version}`) ?? null
      );
      // critiqueB → planA ref is returned, then fetch of planA returns null → stops
      expect(refs).toEqual([{ artifactId: planA.artifactId, version: 1 }]);
    });

    it('resolves full linear chain from patchD to planA', async () => {
      // Test ID: CHAIN-NAV-EXPLICIT-REF-1
      const byRef = new Map([
        [`${planA.artifactId}:1`, planA],
        [`${critiqueB.artifactId}:1`, critiqueB],
        [`${decisionC.artifactId}:1`, decisionC],
        [`${patchD.artifactId}:1`, patchD],
      ]);
      const refs = await navigator.resolveForwardChain(
        patchD,
        async (ref) => byRef.get(`${ref.artifactId}:${ref.version}`) ?? null
      );
      // patchD → decisionC → critiqueB → planA (terminal)
      expect(refs).toEqual([
        { artifactId: decisionC.artifactId, version: 1 },
        { artifactId: critiqueB.artifactId, version: 1 },
        { artifactId: planA.artifactId, version: 1 }
      ]);
    });

    it('respects maxHops limit', async () => {
      // Verify traversal stops at maxHops even with resolvable chain
      const byRef = new Map([
        [`${planA.artifactId}:1`, planA],
        [`${critiqueB.artifactId}:1`, critiqueB],
        [`${decisionC.artifactId}:1`, decisionC],
        [`${patchD.artifactId}:1`, patchD],
      ]);
      const refs = await navigator.resolveForwardChain(
        patchD,
        async (ref) => byRef.get(`${ref.artifactId}:${ref.version}`) ?? null,
        1 // maxHops = 1: only one hop from patchD
      );
      // Only first hop: patchD → decisionC
      expect(refs).toHaveLength(1);
      expect(refs[0]).toEqual({ artifactId: decisionC.artifactId, version: 1 });
    });
  });

  // ---------------------------------------------------------------------------
  // WBS 18.3.x: getChainForRun() — run-to-chain lookup
  // ---------------------------------------------------------------------------

  describe('getChainForRun (WBS 18.3.x)', () => {
    const knownRunId = 'run-00000000-0001';

    const orderedChain: ArtifactRefType[] = [
      { artifactId: planA.artifactId, version: 1 },
      { artifactId: critiqueB.artifactId, version: 1 },
      { artifactId: decisionC.artifactId, version: 1 },
    ];

    it('returns ordered chain for a known runId', () => {
      const runIndex = new Map<string, ArtifactRefType[]>([
        [knownRunId, orderedChain],
      ]);

      const result = navigator.getChainForRun(knownRunId, runIndex);

      expect(result).toEqual(orderedChain);
    });

    it('returns chain in the same order as inserted', () => {
      const runIndex = new Map<string, ArtifactRefType[]>([
        [knownRunId, orderedChain],
      ]);

      const result = navigator.getChainForRun(knownRunId, runIndex);

      // Order must be preserved exactly
      expect(result[0]).toEqual({ artifactId: planA.artifactId, version: 1 });
      expect(result[1]).toEqual({ artifactId: critiqueB.artifactId, version: 1 });
      expect(result[2]).toEqual({ artifactId: decisionC.artifactId, version: 1 });
    });

    it('returns empty array for unknown runId', () => {
      const runIndex = new Map<string, ArtifactRefType[]>([
        [knownRunId, orderedChain],
      ]);

      const result = navigator.getChainForRun('unknown-run-id', runIndex);

      expect(result).toEqual([]);
    });

    it('returns empty array when runIndex is empty', () => {
      const emptyIndex = new Map<string, ArtifactRefType[]>();

      const result = navigator.getChainForRun(knownRunId, emptyIndex);

      expect(result).toEqual([]);
    });

    it('returns empty array and does not throw for empty string runId', () => {
      const runIndex = new Map<string, ArtifactRefType[]>([
        [knownRunId, orderedChain],
      ]);

      expect(() => navigator.getChainForRun('', runIndex)).not.toThrow();
      expect(navigator.getChainForRun('', runIndex)).toEqual([]);
    });

    it('returns correct chain when multiple runs are indexed', () => {
      const secondRunId = 'run-00000000-0002';
      const secondChain: ArtifactRefType[] = [
        { artifactId: patchD.artifactId, version: 1 },
      ];

      const runIndex = new Map<string, ArtifactRefType[]>([
        [knownRunId, orderedChain],
        [secondRunId, secondChain],
      ]);

      expect(navigator.getChainForRun(knownRunId, runIndex)).toEqual(orderedChain);
      expect(navigator.getChainForRun(secondRunId, runIndex)).toEqual(secondChain);
    });
  });
});
