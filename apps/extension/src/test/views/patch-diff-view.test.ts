import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as vscode from 'vscode';
import { PatchDiffView } from '../../views/patch-diff-view.js';
import type { PatchFile, PatchHunk } from '@ai-collab/protocol';

const makeHunk = (oldContent: string, newContent: string): PatchHunk => ({
  oldRange: { start: 0, count: 1 },
  newRange: { start: 0, count: 1 },
  oldContent,
  newContent
});

const makeFile = (filePath: string, hunk: PatchHunk): PatchFile => ({
  path: filePath,
  language: 'typescript',
  hunks: [hunk]
});

describe('PatchDiffView', () => {
  let diffView: PatchDiffView;

  beforeEach(() => {
    vi.clearAllMocks();
    diffView = new PatchDiffView();
  });

  describe('showHunkDiff', () => {
    it('PATCH-DIFF-DISPLAY-1: calls vscode.commands.executeCommand with vscode.diff', async () => {
      const hunk = makeHunk('old line', 'new line');
      const file = makeFile('src/foo.ts', hunk);

      const mockDoc = { uri: vscode.Uri.file('/tmp/doc'), getText: vi.fn() };
      vi.mocked(vscode.workspace.openTextDocument as unknown as ReturnType<typeof vi.fn>)
        .mockResolvedValue(mockDoc);
      vi.mocked(vscode.commands.executeCommand).mockResolvedValue(undefined);

      await diffView.showHunkDiff(file, hunk);

      expect(vscode.commands.executeCommand).toHaveBeenCalledWith(
        'vscode.diff',
        mockDoc.uri,
        mockDoc.uri,
        'Hunk diff: src/foo.ts',
        { preview: true }
      );
    });

    it('uses correct language for typescript files', async () => {
      const hunk = makeHunk('old', 'new');
      const file = makeFile('src/component.tsx', hunk);

      const mockDoc = { uri: vscode.Uri.file('/tmp/doc'), getText: vi.fn() };
      vi.mocked(vscode.workspace.openTextDocument as unknown as ReturnType<typeof vi.fn>)
        .mockResolvedValue(mockDoc);
      vi.mocked(vscode.commands.executeCommand).mockResolvedValue(undefined);

      await diffView.showHunkDiff(file, hunk);

      // openTextDocument should be called with language: 'typescriptreact'
      expect(vscode.workspace.openTextDocument).toHaveBeenCalledWith(
        expect.objectContaining({ language: 'typescriptreact' })
      );
    });
  });

  describe('detectLanguage', () => {
    it('detects typescript from .ts extension', () => {
      expect(diffView.detectLanguage('src/foo.ts')).toBe('typescript');
    });

    it('detects typescriptreact from .tsx extension', () => {
      expect(diffView.detectLanguage('src/foo.tsx')).toBe('typescriptreact');
    });

    it('detects javascript from .js extension', () => {
      expect(diffView.detectLanguage('src/foo.js')).toBe('javascript');
    });

    it('detects json from .json extension', () => {
      expect(diffView.detectLanguage('package.json')).toBe('json');
    });

    it('detects markdown from .md extension', () => {
      expect(diffView.detectLanguage('README.md')).toBe('markdown');
    });

    it('detects python from .py extension', () => {
      expect(diffView.detectLanguage('script.py')).toBe('python');
    });

    it('detects rust from .rs extension', () => {
      expect(diffView.detectLanguage('main.rs')).toBe('rust');
    });

    it('detects go from .go extension', () => {
      expect(diffView.detectLanguage('main.go')).toBe('go');
    });

    it('falls back to plaintext for unknown extension', () => {
      expect(diffView.detectLanguage('file.xyz')).toBe('plaintext');
    });

    it('falls back to plaintext for no extension', () => {
      expect(diffView.detectLanguage('Makefile')).toBe('plaintext');
    });
  });
});
