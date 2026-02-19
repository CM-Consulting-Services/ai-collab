import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as vscode from 'vscode';
import { previewPatchCommand } from '../../commands/preview-patch.js';
import { createMockPatch } from '../fixtures/artifacts.js';

vi.mock('../../views/patch-preview-view.js', () => ({
  PatchPreviewView: vi.fn().mockImplementation(() => ({
    showPreview: vi.fn().mockResolvedValue(undefined)
  }))
}));

describe('previewPatchCommand', () => {
  let outputChannel: vscode.OutputChannel;

  beforeEach(async () => {
    vi.clearAllMocks();

    const { PatchPreviewView } = await import('../../views/patch-preview-view.js');
    vi.mocked(PatchPreviewView).mockImplementation(() => ({
      showPreview: vi.fn().mockResolvedValue(undefined)
    }));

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

  it('instantiates PatchPreviewView and calls showPreview', async () => {
    const { PatchPreviewView } = await import('../../views/patch-preview-view.js');
    const mockShowPreview = vi.fn().mockResolvedValue(undefined);
    vi.mocked(PatchPreviewView).mockImplementation(() => ({
      showPreview: mockShowPreview
    }));

    const patch = createMockPatch();
    const selection = new Map<string, Set<number>>();
    selection.set('src/test-file.ts', new Set([0]));

    await previewPatchCommand(patch, selection, '/workspace', outputChannel);

    expect(PatchPreviewView).toHaveBeenCalledWith('/workspace', outputChannel);
    expect(mockShowPreview).toHaveBeenCalledWith(patch, selection);
  });

  it('passes workspaceRoot and outputChannel to PatchPreviewView', async () => {
    const { PatchPreviewView } = await import('../../views/patch-preview-view.js');
    const mockShowPreview = vi.fn().mockResolvedValue(undefined);
    vi.mocked(PatchPreviewView).mockImplementation(() => ({
      showPreview: mockShowPreview
    }));

    const patch = createMockPatch();
    const selection = new Map<string, Set<number>>();

    await previewPatchCommand(patch, selection, '/my/workspace', outputChannel);

    expect(PatchPreviewView).toHaveBeenCalledWith('/my/workspace', outputChannel);
  });

  it('passes the selection map to showPreview', async () => {
    const { PatchPreviewView } = await import('../../views/patch-preview-view.js');
    const mockShowPreview = vi.fn().mockResolvedValue(undefined);
    vi.mocked(PatchPreviewView).mockImplementation(() => ({
      showPreview: mockShowPreview
    }));

    const patch = createMockPatch();
    const selection = new Map<string, Set<number>>();
    selection.set('src/test-file.ts', new Set([0, 1]));

    await previewPatchCommand(patch, selection, '/workspace', outputChannel);

    expect(mockShowPreview).toHaveBeenCalledWith(patch, selection);
  });
});
