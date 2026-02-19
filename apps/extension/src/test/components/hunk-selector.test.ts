import { describe, it, expect } from 'vitest';
import { HunkSelector } from '../../components/hunk-selector.js';
import { createMockPatch, createMockPatchMultiFile } from '../fixtures/artifacts.js';

describe('HunkSelector', () => {
  describe('initial state', () => {
    it('PATCH-REVIEW-FILE-1: all files and hunks selected by default', () => {
      const patch = createMockPatch();
      const selector = new HunkSelector(patch);

      // All hunks in the only file should be selected
      expect(selector.isHunkSelected('src/test-file.ts', 0)).toBe(true);
      expect(selector.isHunkSelected('src/test-file.ts', 1)).toBe(true);
    });

    it('isFileAccepted returns true when all hunks selected', () => {
      const patch = createMockPatch();
      const selector = new HunkSelector(patch);
      expect(selector.isFileAccepted('src/test-file.ts')).toBe(true);
    });

    it('getSummary reports all hunks selected initially', () => {
      const patch = createMockPatch();
      const selector = new HunkSelector(patch);
      const summary = selector.getSummary();

      expect(summary.totalFiles).toBe(1);
      expect(summary.totalHunks).toBe(2);
      expect(summary.selectedFiles).toBe(1);
      expect(summary.selectedHunks).toBe(2);
    });

    it('initializes correctly for multi-file patch', () => {
      const patch = createMockPatchMultiFile();
      const selector = new HunkSelector(patch);
      const summary = selector.getSummary();

      expect(summary.totalFiles).toBe(2);
      expect(summary.selectedFiles).toBe(2);
      expect(summary.totalHunks).toBe(2);
      expect(summary.selectedHunks).toBe(2);
    });
  });

  describe('toggleFile', () => {
    it('PATCH-REVIEW-FILE-1: toggleFile deselects all hunks when all are selected', () => {
      const patch = createMockPatch();
      const selector = new HunkSelector(patch);

      selector.toggleFile('src/test-file.ts');

      expect(selector.isHunkSelected('src/test-file.ts', 0)).toBe(false);
      expect(selector.isHunkSelected('src/test-file.ts', 1)).toBe(false);
      expect(selector.isFileAccepted('src/test-file.ts')).toBe(false);
    });

    it('toggleFile selects all hunks when none are selected', () => {
      const patch = createMockPatch();
      const selector = new HunkSelector(patch);

      // First toggle: deselect all
      selector.toggleFile('src/test-file.ts');
      expect(selector.isHunkSelected('src/test-file.ts', 0)).toBe(false);

      // Second toggle: select all again
      selector.toggleFile('src/test-file.ts');
      expect(selector.isHunkSelected('src/test-file.ts', 0)).toBe(true);
      expect(selector.isHunkSelected('src/test-file.ts', 1)).toBe(true);
    });

    it('toggleFile selects all hunks when only some are selected', () => {
      const patch = createMockPatch();
      const selector = new HunkSelector(patch);

      // Deselect one hunk
      selector.toggleHunk('src/test-file.ts', 0);
      expect(selector.isFileAccepted('src/test-file.ts')).toBe(false);

      // Toggle file — should select all since not all selected
      selector.toggleFile('src/test-file.ts');
      expect(selector.isHunkSelected('src/test-file.ts', 0)).toBe(true);
      expect(selector.isHunkSelected('src/test-file.ts', 1)).toBe(true);
    });

    it('does nothing for unknown file path', () => {
      const patch = createMockPatch();
      const selector = new HunkSelector(patch);

      // Should not throw
      expect(() => selector.toggleFile('nonexistent.ts')).not.toThrow();
    });
  });

  describe('toggleHunk', () => {
    it('PATCH-REVIEW-HUNK-1: toggles a specific hunk independently', () => {
      const patch = createMockPatch();
      const selector = new HunkSelector(patch);

      selector.toggleHunk('src/test-file.ts', 0);

      expect(selector.isHunkSelected('src/test-file.ts', 0)).toBe(false);
      // Hunk 1 should still be selected
      expect(selector.isHunkSelected('src/test-file.ts', 1)).toBe(true);
    });

    it('toggleHunk re-selects a deselected hunk', () => {
      const patch = createMockPatch();
      const selector = new HunkSelector(patch);

      selector.toggleHunk('src/test-file.ts', 0);
      expect(selector.isHunkSelected('src/test-file.ts', 0)).toBe(false);

      selector.toggleHunk('src/test-file.ts', 0);
      expect(selector.isHunkSelected('src/test-file.ts', 0)).toBe(true);
    });

    it('does nothing for unknown file path', () => {
      const patch = createMockPatch();
      const selector = new HunkSelector(patch);

      expect(() => selector.toggleHunk('nonexistent.ts', 0)).not.toThrow();
    });
  });

  describe('getSelectedHunks', () => {
    it('returns a copy that does not reflect later mutations', () => {
      const patch = createMockPatch();
      const selector = new HunkSelector(patch);

      const copy = selector.getSelectedHunks();

      // Mutate selector
      selector.toggleHunk('src/test-file.ts', 0);

      // Copy should still have hunk 0
      expect(copy.get('src/test-file.ts')?.has(0)).toBe(true);
    });

    it('returns correct initial selection for all files', () => {
      const patch = createMockPatch();
      const selector = new HunkSelector(patch);

      const selection = selector.getSelectedHunks();
      const fileSelection = selection.get('src/test-file.ts');

      expect(fileSelection).toBeDefined();
      expect(fileSelection?.has(0)).toBe(true);
      expect(fileSelection?.has(1)).toBe(true);
    });

    it('reflects toggleHunk changes in subsequent call', () => {
      const patch = createMockPatch();
      const selector = new HunkSelector(patch);

      selector.toggleHunk('src/test-file.ts', 1);

      const selection = selector.getSelectedHunks();
      const fileSelection = selection.get('src/test-file.ts');

      expect(fileSelection?.has(0)).toBe(true);
      expect(fileSelection?.has(1)).toBe(false);
    });
  });

  describe('getSummary', () => {
    it('returns correct counts after deselecting one hunk', () => {
      const patch = createMockPatch();
      const selector = new HunkSelector(patch);

      selector.toggleHunk('src/test-file.ts', 0);

      const summary = selector.getSummary();
      expect(summary.totalHunks).toBe(2);
      expect(summary.selectedHunks).toBe(1);
      expect(summary.selectedFiles).toBe(1); // file still has 1 selected hunk
    });

    it('returns 0 selected files when all hunks deselected', () => {
      const patch = createMockPatch();
      const selector = new HunkSelector(patch);

      selector.toggleFile('src/test-file.ts'); // deselect all

      const summary = selector.getSummary();
      expect(summary.selectedFiles).toBe(0);
      expect(summary.selectedHunks).toBe(0);
    });

    it('multi-file: tracks per-file selection accurately', () => {
      const patch = createMockPatchMultiFile();
      const selector = new HunkSelector(patch);

      // Deselect all of file-a
      selector.toggleFile('src/file-a.ts');

      const summary = selector.getSummary();
      expect(summary.totalFiles).toBe(2);
      expect(summary.selectedFiles).toBe(1);
      expect(summary.totalHunks).toBe(2);
      expect(summary.selectedHunks).toBe(1);
    });
  });
});
