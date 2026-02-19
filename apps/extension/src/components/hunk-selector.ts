import type { Patch } from '@ai-collab/protocol';

export interface HunkSelectorSummary {
  totalFiles: number;
  selectedFiles: number;
  totalHunks: number;
  selectedHunks: number;
}

/**
 * Manages the user's selection of which files and hunks to include in a patch application.
 * PATCH-REVIEW-FILE-1: All files and hunks are selected by default.
 * PATCH-REVIEW-HUNK-1: Individual hunks can be toggled independently.
 */
export class HunkSelector {
  /**
   * Map of filePath → Set<hunkIndex> for selected hunks.
   * Initialized with all hunks selected.
   */
  private readonly selection: Map<string, Set<number>>;

  constructor(private readonly patch: Patch) {
    this.selection = new Map();
    // Initialize: all files and all hunks selected (PATCH-REVIEW-FILE-1)
    for (const file of patch.targetFiles) {
      const hunkIndices = new Set<number>();
      for (let i = 0; i < file.hunks.length; i++) {
        hunkIndices.add(i);
      }
      this.selection.set(file.path, hunkIndices);
    }
  }

  /**
   * Toggle all hunks in a file: if all are selected, deselect all; otherwise select all.
   * PATCH-REVIEW-FILE-1: File-level toggle affects all hunks in that file.
   *
   * @param filePath - The file path to toggle
   */
  toggleFile(filePath: string): void {
    const file = this.patch.targetFiles.find(f => f.path === filePath);
    if (!file) return;

    const currentSelection = this.selection.get(filePath);
    const allSelected = currentSelection !== undefined && currentSelection.size === file.hunks.length;

    if (allSelected) {
      // Deselect all hunks
      this.selection.set(filePath, new Set());
    } else {
      // Select all hunks
      const allIndices = new Set<number>();
      for (let i = 0; i < file.hunks.length; i++) {
        allIndices.add(i);
      }
      this.selection.set(filePath, allIndices);
    }
  }

  /**
   * Toggle a specific hunk's selection state.
   * PATCH-REVIEW-HUNK-1: Individual hunk toggle.
   *
   * @param filePath - The file path containing the hunk
   * @param hunkIndex - The index of the hunk within the file
   */
  toggleHunk(filePath: string, hunkIndex: number): void {
    const currentSelection = this.selection.get(filePath);
    if (currentSelection === undefined) return;

    if (currentSelection.has(hunkIndex)) {
      currentSelection.delete(hunkIndex);
    } else {
      currentSelection.add(hunkIndex);
    }
  }

  /**
   * Check if all hunks in a file are selected (file is "accepted").
   *
   * @param filePath - The file path to check
   * @returns true if all hunks in the file are selected
   */
  isFileAccepted(filePath: string): boolean {
    const file = this.patch.targetFiles.find(f => f.path === filePath);
    if (!file) return false;
    const currentSelection = this.selection.get(filePath);
    if (!currentSelection) return false;
    return currentSelection.size === file.hunks.length;
  }

  /**
   * Check if a specific hunk is selected.
   *
   * @param filePath - The file path containing the hunk
   * @param hunkIndex - The index of the hunk within the file
   * @returns true if the hunk is selected
   */
  isHunkSelected(filePath: string, hunkIndex: number): boolean {
    const currentSelection = this.selection.get(filePath);
    if (!currentSelection) return false;
    return currentSelection.has(hunkIndex);
  }

  /**
   * Get a copy of the current selection state.
   * Returns a deep copy to prevent external mutation.
   *
   * @returns Map of filePath → Set<hunkIndex> with selected hunks
   */
  getSelectedHunks(): Map<string, Set<number>> {
    const copy = new Map<string, Set<number>>();
    for (const [filePath, hunkIndices] of this.selection) {
      copy.set(filePath, new Set(hunkIndices));
    }
    return copy;
  }

  /**
   * Get a summary of the current selection state.
   *
   * @returns Summary with counts of total/selected files and hunks
   */
  getSummary(): HunkSelectorSummary {
    let totalHunks = 0;
    let selectedHunks = 0;
    let selectedFiles = 0;

    for (const file of this.patch.targetFiles) {
      totalHunks += file.hunks.length;
      const currentSelection = this.selection.get(file.path);
      if (currentSelection && currentSelection.size > 0) {
        selectedFiles++;
        selectedHunks += currentSelection.size;
      }
    }

    return {
      totalFiles: this.patch.targetFiles.length,
      selectedFiles,
      totalHunks,
      selectedHunks
    };
  }
}
