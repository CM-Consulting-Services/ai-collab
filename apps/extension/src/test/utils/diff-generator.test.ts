import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as vscode from 'vscode';
import { extractOldContent, extractNewContent, generateHunkDiffString } from '../../utils/diff-generator.js';
import type { PatchHunk } from '@ai-collab/protocol';

const makeHunk = (
  oldContent: string,
  newContent: string,
  oldStart = 0,
  oldCount = 1,
  newStart = 0,
  newCount = 1
): PatchHunk => ({
  oldRange: { start: oldStart, count: oldCount },
  newRange: { start: newStart, count: newCount },
  oldContent,
  newContent
});

describe('diff-generator', () => {
  describe('extractOldContent', () => {
    it('splits oldContent on newline', () => {
      const hunk = makeHunk('line1\nline2\nline3', 'new');
      expect(extractOldContent(hunk)).toEqual(['line1', 'line2', 'line3']);
    });

    it('returns single-element array for single-line content', () => {
      const hunk = makeHunk('single line', 'new');
      expect(extractOldContent(hunk)).toEqual(['single line']);
    });

    it('handles empty string', () => {
      const hunk = makeHunk('', 'new');
      expect(extractOldContent(hunk)).toEqual(['']);
    });
  });

  describe('extractNewContent', () => {
    it('splits newContent on newline', () => {
      const hunk = makeHunk('old', 'lineA\nlineB');
      expect(extractNewContent(hunk)).toEqual(['lineA', 'lineB']);
    });

    it('returns single-element array for single-line content', () => {
      const hunk = makeHunk('old', 'single');
      expect(extractNewContent(hunk)).toEqual(['single']);
    });

    it('handles empty string', () => {
      const hunk = makeHunk('old', '');
      expect(extractNewContent(hunk)).toEqual(['']);
    });
  });

  describe('generateHunkDiffString', () => {
    it('produces correct unified diff header format', () => {
      const hunk = makeHunk('old line', 'new line', 5, 2, 5, 3);
      const result = generateHunkDiffString(hunk);
      expect(result).toContain('@@ -5,2 +5,3 @@');
    });

    it('prefixes old lines with -', () => {
      const hunk = makeHunk('old1\nold2', 'new1', 0, 2, 0, 1);
      const result = generateHunkDiffString(hunk);
      expect(result).toContain('-old1');
      expect(result).toContain('-old2');
    });

    it('prefixes new lines with +', () => {
      const hunk = makeHunk('old', 'new1\nnew2', 0, 1, 0, 2);
      const result = generateHunkDiffString(hunk);
      expect(result).toContain('+new1');
      expect(result).toContain('+new2');
    });

    it('includes header, old lines, and new lines in order', () => {
      const hunk = makeHunk('old', 'new', 10, 1, 10, 1);
      const result = generateHunkDiffString(hunk);
      const lines = result.split('\n');
      expect(lines[0]).toBe('@@ -10,1 +10,1 @@');
      expect(lines[1]).toBe('-old');
      expect(lines[2]).toBe('+new');
    });
  });

  describe('createVirtualDocument', () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    it('calls vscode.workspace.openTextDocument with content and language', async () => {
      const mockDoc = { uri: { fsPath: 'untitled:1' }, getText: vi.fn() };
      vi.mocked(vscode.workspace.openTextDocument as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(mockDoc);

      // Import dynamically to pick up mocks
      const { createVirtualDocument } = await import('../../utils/diff-generator.js');
      const result = await createVirtualDocument('hello world', 'typescript');

      expect(vscode.workspace.openTextDocument).toHaveBeenCalledWith({
        content: 'hello world',
        language: 'typescript'
      });
      expect(result).toBe(mockDoc);
    });
  });
});
