import { describe, it, expect } from 'vitest';
import { calculateLineOffset, adjustHunkStartLine, validateHunkRange } from '../../utils/hunk-calculator.js';
import type { PatchHunk } from '@ai-collab/protocol';

const makeHunk = (
  oldStart: number,
  oldCount: number,
  newStart: number,
  newCount: number
): PatchHunk => ({
  oldRange: { start: oldStart, count: oldCount },
  newRange: { start: newStart, count: newCount },
  oldContent: 'old content',
  newContent: 'new content'
});

describe('hunk-calculator', () => {
  describe('calculateLineOffset', () => {
    it('returns 0 when currentIndex is 0 (no prior hunks)', () => {
      const hunks: PatchHunk[] = [
        makeHunk(0, 2, 0, 4), // adds 2 lines
        makeHunk(5, 1, 7, 1)
      ];
      expect(calculateLineOffset(hunks, 0)).toBe(0);
    });

    it('returns offset after first hunk that adds 2 lines', () => {
      const hunks: PatchHunk[] = [
        makeHunk(0, 2, 0, 4), // newCount(4) - oldCount(2) = +2
        makeHunk(5, 1, 7, 1)
      ];
      expect(calculateLineOffset(hunks, 1)).toBe(2);
    });

    it('returns cumulative offset after two hunks', () => {
      const hunks: PatchHunk[] = [
        makeHunk(0, 2, 0, 4), // +2
        makeHunk(5, 3, 7, 1), // -2
        makeHunk(10, 1, 9, 1)
      ];
      // After hunk 0: +2; after hunk 1: +2 + (1-3) = 0
      expect(calculateLineOffset(hunks, 2)).toBe(0);
    });

    it('handles hunks that remove lines', () => {
      const hunks: PatchHunk[] = [
        makeHunk(0, 5, 0, 2), // newCount(2) - oldCount(5) = -3
        makeHunk(10, 1, 7, 1)
      ];
      expect(calculateLineOffset(hunks, 1)).toBe(-3);
    });

    it('handles single hunk that adds lines', () => {
      const hunks: PatchHunk[] = [
        makeHunk(0, 0, 0, 3) // insertion: +3
      ];
      // offset for index 1 (past end) = 3
      expect(calculateLineOffset(hunks, 1)).toBe(3);
    });
  });

  describe('adjustHunkStartLine', () => {
    it('adjusts both oldRange and newRange start by offset', () => {
      const hunk = makeHunk(10, 2, 10, 3);
      const adjusted = adjustHunkStartLine(hunk, 5);
      expect(adjusted.oldRange.start).toBe(15);
      expect(adjusted.newRange.start).toBe(15);
    });

    it('preserves count values', () => {
      const hunk = makeHunk(10, 4, 10, 6);
      const adjusted = adjustHunkStartLine(hunk, 3);
      expect(adjusted.oldRange.count).toBe(4);
      expect(adjusted.newRange.count).toBe(6);
    });

    it('handles negative offset', () => {
      const hunk = makeHunk(10, 2, 10, 2);
      const adjusted = adjustHunkStartLine(hunk, -3);
      expect(adjusted.oldRange.start).toBe(7);
      expect(adjusted.newRange.start).toBe(7);
    });

    it('does not mutate the original hunk', () => {
      const hunk = makeHunk(10, 2, 10, 3);
      const adjusted = adjustHunkStartLine(hunk, 5);
      expect(hunk.oldRange.start).toBe(10);
      expect(adjusted.oldRange.start).toBe(15);
    });
  });

  describe('validateHunkRange', () => {
    it('returns true for valid hunk with zero offset', () => {
      const hunk = makeHunk(0, 3, 0, 3);
      // file has 10 lines, hunk covers lines 0-3
      expect(validateHunkRange(hunk, 10, 0)).toBe(true);
    });

    it('returns true for hunk at end of file', () => {
      const hunk = makeHunk(7, 3, 7, 3);
      expect(validateHunkRange(hunk, 10, 0)).toBe(true);
    });

    it('returns false when adjustedStart exceeds fileLineCount', () => {
      const hunk = makeHunk(10, 1, 10, 1);
      // file has 5 lines, start 10 > 5
      expect(validateHunkRange(hunk, 5, 0)).toBe(false);
    });

    it('returns false when adjustedEnd exceeds fileLineCount', () => {
      const hunk = makeHunk(8, 5, 8, 5);
      // adjustedEnd = 8 + 5 = 13 > 10
      expect(validateHunkRange(hunk, 10, 0)).toBe(false);
    });

    it('accounts for positive offset correctly', () => {
      const hunk = makeHunk(3, 2, 3, 2);
      // adjustedStart = 3 + 2 = 5, adjustedEnd = 5 + 2 = 7, file = 10 → valid
      expect(validateHunkRange(hunk, 10, 2)).toBe(true);
    });

    it('returns false when offset pushes start beyond file', () => {
      const hunk = makeHunk(8, 1, 8, 1);
      // adjustedStart = 8 + 5 = 13 > 10 → invalid
      expect(validateHunkRange(hunk, 10, 5)).toBe(false);
    });

    it('returns false for negative adjusted start', () => {
      const hunk = makeHunk(1, 1, 1, 1);
      // adjustedStart = 1 + (-5) = -4 → invalid
      expect(validateHunkRange(hunk, 10, -5)).toBe(false);
    });

    it('returns true for zero-count deletion hunk at valid position', () => {
      const hunk = makeHunk(5, 0, 5, 2); // pure insertion
      expect(validateHunkRange(hunk, 10, 0)).toBe(true);
    });
  });
});
