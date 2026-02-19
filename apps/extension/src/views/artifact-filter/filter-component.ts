import type { ArtifactTypeValue } from '@ai-collab/protocol';
import type { FilterState } from './filter-state.js';

const ALL_TYPES: ArtifactTypeValue[] = ['plan', 'critique', 'decision', 'patch'];

export class FilterComponent {
  private activeFilter: Set<ArtifactTypeValue> = new Set(ALL_TYPES);

  constructor(
    private filterState: FilterState,
    private onFilterChange: (types: Set<ArtifactTypeValue>) => void
  ) {}

  async initialize(): Promise<void> {
    this.activeFilter = await this.filterState.load();
    this.onFilterChange(this.activeFilter);
  }

  applyFilter(types: Set<ArtifactTypeValue>): void {
    this.activeFilter = new Set(types);
    void this.filterState.save(this.activeFilter);
    this.onFilterChange(this.activeFilter);
  }

  getActiveFilter(): Set<ArtifactTypeValue> {
    return new Set(this.activeFilter);
  }

  isTypeIncluded(type: ArtifactTypeValue): boolean {
    return this.activeFilter.has(type);
  }

  selectAll(): void {
    this.applyFilter(new Set(ALL_TYPES));
  }

  clearAll(): void {
    this.applyFilter(new Set());
  }
}
