import { describe, it, expect, beforeEach } from 'vitest';
import type { ArtifactTypeValue } from '@ai-collab/protocol';
import type * as vscode from 'vscode';
import { FilterState } from '../../views/artifact-filter/filter-state.js';

/**
 * In-memory mock of vscode.ExtensionContext.workspaceState
 */
function createMockContext(): vscode.ExtensionContext {
  const store: Map<string, unknown> = new Map();
  return {
    workspaceState: {
      get: <T>(key: string): T | undefined => store.get(key) as T | undefined,
      update: async (key: string, value: unknown): Promise<void> => {
        store.set(key, value);
      },
      keys: () => [...store.keys()]
    }
  } as unknown as vscode.ExtensionContext;
}

const ALL_TYPES: ArtifactTypeValue[] = ['plan', 'critique', 'decision', 'patch'];

describe('FilterState', () => {
  let filterState: FilterState;
  let mockContext: vscode.ExtensionContext;

  beforeEach(() => {
    mockContext = createMockContext();
    filterState = new FilterState(mockContext);
  });

  describe('load (default — no saved state)', () => {
    it('returns all 4 artifact types when nothing is saved', async () => {
      const result = await filterState.load();
      expect(result.size).toBe(4);
      for (const type of ALL_TYPES) {
        expect(result.has(type)).toBe(true);
      }
    });
  });

  describe('FILTER-PERSIST-1: save then load returns same set', () => {
    it('saves and reloads a subset of types', async () => {
      const types: Set<ArtifactTypeValue> = new Set(['plan', 'patch']);
      await filterState.save(types);
      const loaded = await filterState.load();
      expect(loaded.size).toBe(2);
      expect(loaded.has('plan')).toBe(true);
      expect(loaded.has('patch')).toBe(true);
      expect(loaded.has('critique')).toBe(false);
      expect(loaded.has('decision')).toBe(false);
    });

    it('saves all 4 types and reloads correctly', async () => {
      const types: Set<ArtifactTypeValue> = new Set(ALL_TYPES);
      await filterState.save(types);
      const loaded = await filterState.load();
      expect(loaded.size).toBe(4);
      for (const type of ALL_TYPES) {
        expect(loaded.has(type)).toBe(true);
      }
    });

    it('saves empty set and loads empty set (user explicitly cleared all)', async () => {
      const empty: Set<ArtifactTypeValue> = new Set();
      await filterState.save(empty);
      const loaded = await filterState.load();
      // Empty array is defined (not undefined), so it returns an empty set
      expect(loaded.size).toBe(0);
    });
  });

  describe('reset', () => {
    it('restores all 4 types after a partial filter was saved', async () => {
      // Save a partial filter
      await filterState.save(new Set(['plan']));

      // Reset should restore all types
      await filterState.reset();
      const loaded = await filterState.load();
      expect(loaded.size).toBe(4);
      for (const type of ALL_TYPES) {
        expect(loaded.has(type)).toBe(true);
      }
    });

    it('restores all 4 types after an empty filter was saved', async () => {
      await filterState.save(new Set());
      await filterState.reset();
      const loaded = await filterState.load();
      expect(loaded.size).toBe(4);
    });
  });
});
