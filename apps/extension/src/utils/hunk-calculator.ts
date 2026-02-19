import type { PatchHunk } from '@ai-collab/protocol';

/**
 * Calculate the cumulative line offset from applying previous hunks.
 * Each hunk may add or remove lines; subsequent hunks must account for this.
 *
 * @param hunks - All hunks in the file
 * @param currentIndex - Index of the hunk being applied next
 * @returns Cumulative line offset to add to hunk start positions
 */
export function calculateLineOffset(hunks: PatchHunk[], currentIndex: number): number {
  let offset = 0;
  for (let i = 0; i < currentIndex; i++) {
    const hunk = hunks[i];
    offset += hunk.newRange.count - hunk.oldRange.count;
  }
  return offset;
}

/**
 * Adjust hunk start lines by the accumulated offset from previously applied hunks.
 *
 * @param hunk - The hunk to adjust
 * @param offset - The line offset accumulated from prior hunks
 * @returns New hunk with adjusted start positions
 */
export function adjustHunkStartLine(hunk: PatchHunk, offset: number): PatchHunk {
  return {
    ...hunk,
    oldRange: { ...hunk.oldRange, start: hunk.oldRange.start + offset },
    newRange: { ...hunk.newRange, start: hunk.newRange.start + offset }
  };
}

/**
 * Validate that a hunk's range is within file bounds after applying offset.
 *
 * @param hunk - The hunk to validate
 * @param fileLineCount - Total number of lines in the target file
 * @param offset - The line offset accumulated from prior hunks
 * @returns true if the hunk range is valid, false otherwise
 */
export function validateHunkRange(hunk: PatchHunk, fileLineCount: number, offset: number): boolean {
  const adjustedStart = hunk.oldRange.start + offset;
  const adjustedEnd = adjustedStart + hunk.oldRange.count;
  if (adjustedStart < 0 || adjustedStart > fileLineCount) return false;
  if (adjustedEnd > fileLineCount) return false;
  return true;
}
