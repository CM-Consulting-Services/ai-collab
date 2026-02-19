import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as vscode from 'vscode';
import { PatchPreviewView } from '../../views/patch-preview-view.js';
import { createMockPatch } from '../fixtures/artifacts.js';

describe('PatchPreviewView', () => {
  let outputChannel: vscode.OutputChannel;

  beforeEach(() => {
    vi.clearAllMocks();

    outputChannel = {
      appendLine: vi.fn(),
      show: vi.fn(),
      hide: vi.fn(),
      dispose: vi.fn(),
      name: 'Test',
      append: vi.fn(),
      clear: vi.fn(),
      replace: vi.fn()
    } as unknown as vscode.OutputChannel;
  });

  function getMockFs() {
    return vscode.workspace.fs as unknown as {
      readFile: ReturnType<typeof vi.fn>;
      writeFile: ReturnType<typeof vi.fn>;
      stat: ReturnType<typeof vi.fn>;
    };
  }

  describe('showPreview', () => {
    it('PATCH-PREVIEW-READONLY-1: never calls writeFile', async () => {
      const patch = createMockPatch();
      const mockFs = getMockFs();

      const fileContent = 'line1\nline2\nline3\nline4\nline5\nline6\nline7';
      mockFs.readFile = vi.fn().mockResolvedValue(Buffer.from(fileContent, 'utf-8'));
      mockFs.writeFile = vi.fn();

      // Mock openTextDocument
      const mockDoc = { uri: vscode.Uri.file('/tmp/doc'), getText: vi.fn() };
      vi.mocked(vscode.workspace.openTextDocument as unknown as ReturnType<typeof vi.fn>)
        .mockResolvedValue(mockDoc);
      vi.mocked(vscode.commands.executeCommand).mockResolvedValue(undefined);

      const selection = new Map<string, Set<number>>();
      selection.set('src/test-file.ts', new Set([0]));

      const previewView = new PatchPreviewView('/workspace', outputChannel);
      await previewView.showPreview(patch, selection);

      // PATCH-PREVIEW-READONLY-1: writeFile must NEVER be called
      expect(mockFs.writeFile).not.toHaveBeenCalled();
    });

    it('reads the correct file content', async () => {
      const patch = createMockPatch();
      const mockFs = getMockFs();

      const fileContent = 'line1\nline2\nline3\nline4\nline5\nline6\nline7';
      mockFs.readFile = vi.fn().mockResolvedValue(Buffer.from(fileContent, 'utf-8'));

      const mockDoc = { uri: vscode.Uri.file('/tmp/doc'), getText: vi.fn() };
      vi.mocked(vscode.workspace.openTextDocument as unknown as ReturnType<typeof vi.fn>)
        .mockResolvedValue(mockDoc);
      vi.mocked(vscode.commands.executeCommand).mockResolvedValue(undefined);

      const selection = new Map<string, Set<number>>();
      selection.set('src/test-file.ts', new Set([0]));

      const previewView = new PatchPreviewView('/workspace', outputChannel);
      await previewView.showPreview(patch, selection);

      expect(mockFs.readFile).toHaveBeenCalled();
    });

    it('shows vscode.diff for each selected file', async () => {
      const patch = createMockPatch();
      const mockFs = getMockFs();

      const fileContent = 'line1\nline2\nline3\nline4\nline5\nline6\nline7';
      mockFs.readFile = vi.fn().mockResolvedValue(Buffer.from(fileContent, 'utf-8'));

      const mockDoc = { uri: vscode.Uri.file('/tmp/doc'), getText: vi.fn() };
      vi.mocked(vscode.workspace.openTextDocument as unknown as ReturnType<typeof vi.fn>)
        .mockResolvedValue(mockDoc);
      vi.mocked(vscode.commands.executeCommand).mockResolvedValue(undefined);

      const selection = new Map<string, Set<number>>();
      selection.set('src/test-file.ts', new Set([0]));

      const previewView = new PatchPreviewView('/workspace', outputChannel);
      await previewView.showPreview(patch, selection);

      expect(vscode.commands.executeCommand).toHaveBeenCalledWith(
        'vscode.diff',
        expect.anything(),
        expect.anything(),
        expect.stringContaining('Preview: src/test-file.ts'),
        expect.objectContaining({ preview: true })
      );
    });

    it('shows warning when file cannot be read and skips to empty original', async () => {
      const patch = createMockPatch();
      const mockFs = getMockFs();

      // readFile fails — should use empty string as original
      mockFs.readFile = vi.fn().mockRejectedValue(new Error('FileNotFound'));

      const mockDoc = { uri: vscode.Uri.file('/tmp/doc'), getText: vi.fn() };
      vi.mocked(vscode.workspace.openTextDocument as unknown as ReturnType<typeof vi.fn>)
        .mockResolvedValue(mockDoc);
      vi.mocked(vscode.commands.executeCommand).mockResolvedValue(undefined);

      const selection = new Map<string, Set<number>>();
      selection.set('src/test-file.ts', new Set([0]));

      const previewView = new PatchPreviewView('/workspace', outputChannel);

      // Should not throw even if readFile fails
      await expect(previewView.showPreview(patch, selection)).resolves.not.toThrow();
      expect(mockFs.writeFile).not.toHaveBeenCalled();
    });

    it('skips files with empty selection', async () => {
      const patch = createMockPatch();
      const mockFs = getMockFs();

      mockFs.readFile = vi.fn().mockResolvedValue(Buffer.from('content', 'utf-8'));

      const mockDoc = { uri: vscode.Uri.file('/tmp/doc'), getText: vi.fn() };
      vi.mocked(vscode.workspace.openTextDocument as unknown as ReturnType<typeof vi.fn>)
        .mockResolvedValue(mockDoc);
      vi.mocked(vscode.commands.executeCommand).mockResolvedValue(undefined);

      // Empty selection
      const selection = new Map<string, Set<number>>();

      const previewView = new PatchPreviewView('/workspace', outputChannel);
      await previewView.showPreview(patch, selection);

      // No diff commands should be executed for empty selection
      expect(vscode.commands.executeCommand).not.toHaveBeenCalled();
    });
  });
});
