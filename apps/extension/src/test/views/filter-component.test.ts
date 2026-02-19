import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { ArtifactTypeValue } from '@ai-collab/protocol';
import { FilterComponent } from '../../views/artifact-filter/filter-component.js';
import type { FilterState } from '../../views/artifact-filter/filter-state.js';

const ALL_TYPES: ArtifactTypeValue[] = ['plan', 'critique', 'decision', 'patch'];

function createMockFilterState(initialTypes?: ArtifactTypeValue[]): FilterState {
  const stored: ArtifactTypeValue[] = initialTypes ?? [...ALL_TYPES];
  return {
    load: vi.fn().mockResolvedValue(new Set(stored)),
    save: vi.fn().mockResolvedValue(undefined),
    reset: vi.fn().mockResolvedValue(undefined)
  } as unknown as FilterState;
}

describe('FilterComponent', () => {
  let mockFilterState: FilterState;
  let onFilterChange: ReturnType<typeof vi.fn>;
  let filterComponent: FilterComponent;

  beforeEach(() => {
    onFilterChange = vi.fn();
    mockFilterState = createMockFilterState();
    filterComponent = new FilterComponent(mockFilterState, onFilterChange);
  });

  describe('FILTER-TYPE-ENUM-1: Filter uses ArtifactTypeValue enum values', () => {
    it('default filter includes all 4 artifact types', () => {
      const filter = filterComponent.getActiveFilter();
      expect(filter.size).toBe(4);
      for (const type of ALL_TYPES) {
        expect(filter.has(type)).toBe(true);
      }
    });

    it('all 4 enum values are present: plan, critique, decision, patch', () => {
      const filter = filterComponent.getActiveFilter();
      expect(filter.has('plan')).toBe(true);
      expect(filter.has('critique')).toBe(true);
      expect(filter.has('decision')).toBe(true);
      expect(filter.has('patch')).toBe(true);
    });
  });

  describe('applyFilter', () => {
    it('calls onFilterChange callback with updated types', () => {
      const newTypes: Set<ArtifactTypeValue> = new Set(['plan', 'patch']);
      filterComponent.applyFilter(newTypes);
      expect(onFilterChange).toHaveBeenCalledWith(newTypes);
    });

    it('updates the active filter', () => {
      const newTypes: Set<ArtifactTypeValue> = new Set(['critique']);
      filterComponent.applyFilter(newTypes);
      const active = filterComponent.getActiveFilter();
      expect(active.size).toBe(1);
      expect(active.has('critique')).toBe(true);
    });

    it('persists the new filter via filterState.save', () => {
      const newTypes: Set<ArtifactTypeValue> = new Set(['plan', 'decision']);
      filterComponent.applyFilter(newTypes);
      expect(mockFilterState.save).toHaveBeenCalledWith(expect.any(Set));
    });
  });

  describe('isTypeIncluded', () => {
    it('returns true for types in the active filter', () => {
      // Default filter includes all types
      expect(filterComponent.isTypeIncluded('plan')).toBe(true);
      expect(filterComponent.isTypeIncluded('critique')).toBe(true);
    });

    it('returns false for types not in the active filter', () => {
      filterComponent.applyFilter(new Set(['plan']));
      expect(filterComponent.isTypeIncluded('critique')).toBe(false);
      expect(filterComponent.isTypeIncluded('decision')).toBe(false);
      expect(filterComponent.isTypeIncluded('patch')).toBe(false);
    });

    it('returns false for all types after clearAll', () => {
      filterComponent.clearAll();
      for (const type of ALL_TYPES) {
        expect(filterComponent.isTypeIncluded(type)).toBe(false);
      }
    });
  });

  describe('selectAll', () => {
    it('results in all 4 types being included', () => {
      // First clear all
      filterComponent.clearAll();
      expect(filterComponent.getActiveFilter().size).toBe(0);

      // Then select all
      filterComponent.selectAll();
      const filter = filterComponent.getActiveFilter();
      expect(filter.size).toBe(4);
      for (const type of ALL_TYPES) {
        expect(filter.has(type)).toBe(true);
      }
    });

    it('calls onFilterChange when selecting all', () => {
      vi.clearAllMocks();
      filterComponent.selectAll();
      expect(onFilterChange).toHaveBeenCalledOnce();
      const arg = onFilterChange.mock.calls[0][0] as Set<ArtifactTypeValue>;
      expect(arg.size).toBe(4);
    });
  });

  describe('clearAll', () => {
    it('results in empty filter set', () => {
      filterComponent.clearAll();
      expect(filterComponent.getActiveFilter().size).toBe(0);
    });

    it('calls onFilterChange with empty set', () => {
      vi.clearAllMocks();
      filterComponent.clearAll();
      expect(onFilterChange).toHaveBeenCalledOnce();
      const arg = onFilterChange.mock.calls[0][0] as Set<ArtifactTypeValue>;
      expect(arg.size).toBe(0);
    });
  });

  describe('initialize', () => {
    it('loads persisted state and calls onFilterChange', async () => {
      const persistedTypes: ArtifactTypeValue[] = ['plan', 'patch'];
      const customFilterState = createMockFilterState(persistedTypes);
      const customOnFilterChange = vi.fn();
      const component = new FilterComponent(customFilterState, customOnFilterChange);

      await component.initialize();

      expect(customFilterState.load).toHaveBeenCalledOnce();
      expect(customOnFilterChange).toHaveBeenCalledOnce();
      const arg = customOnFilterChange.mock.calls[0][0] as Set<ArtifactTypeValue>;
      expect(arg.size).toBe(2);
      expect(arg.has('plan')).toBe(true);
      expect(arg.has('patch')).toBe(true);
    });

    it('updates internal active filter from persisted state', async () => {
      const persistedTypes: ArtifactTypeValue[] = ['critique', 'decision'];
      const customFilterState = createMockFilterState(persistedTypes);
      const component = new FilterComponent(customFilterState, vi.fn());

      await component.initialize();

      expect(component.isTypeIncluded('critique')).toBe(true);
      expect(component.isTypeIncluded('decision')).toBe(true);
      expect(component.isTypeIncluded('plan')).toBe(false);
      expect(component.isTypeIncluded('patch')).toBe(false);
    });
  });

  describe('getActiveFilter returns a copy', () => {
    it('mutating the returned set does not affect the internal state', () => {
      const filter = filterComponent.getActiveFilter();
      filter.clear();
      // Internal state should remain unchanged
      expect(filterComponent.getActiveFilter().size).toBe(4);
    });
  });

  describe('Performance: filter 500+ artifacts', () => {
    it('isTypeIncluded runs for 500+ checks in under 100ms', () => {
      const start = Date.now();
      for (let i = 0; i < 500; i++) {
        const type = ALL_TYPES[i % ALL_TYPES.length];
        filterComponent.isTypeIncluded(type);
      }
      const elapsed = Date.now() - start;
      expect(elapsed).toBeLessThan(100);
    });

    it('applyFilter on 500 consecutive updates completes in under 100ms', () => {
      const start = Date.now();
      for (let i = 0; i < 500; i++) {
        const type = ALL_TYPES[i % ALL_TYPES.length];
        filterComponent.applyFilter(new Set([type]));
      }
      const elapsed = Date.now() - start;
      expect(elapsed).toBeLessThan(100);
    });
  });
});
