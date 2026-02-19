import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ContextPicker } from './context-picker.js';
import * as vscode from 'vscode';

describe('ContextPicker', () => {
  let picker: ContextPicker;

  beforeEach(() => {
    picker = new ContextPicker();
    vi.clearAllMocks();
  });

  it('should return file paths when files are selected', async () => {
    const mockUris = [
      { fsPath: '/workspace/src/file1.ts' },
      { fsPath: '/workspace/src/file2.ts' }
    ];

    (vscode.workspace as any).workspaceFolders = [
      { uri: { fsPath: '/workspace' } } as any
    ];
    vi.mocked(vscode.window.showOpenDialog).mockResolvedValue(mockUris as any);

    const result = await picker.selectFiles('sess-123');

    expect(result).toEqual(['/workspace/src/file1.ts', '/workspace/src/file2.ts']);
    expect(vscode.window.showOpenDialog).toHaveBeenCalledWith({
      canSelectFiles: true,
      canSelectFolders: false,
      canSelectMany: true,
      defaultUri: { fsPath: '/workspace' },
      openLabel: 'Select Context Files',
      filters: {
        'Source Files': ['ts', 'js', 'tsx', 'jsx', 'json', 'md', 'py', 'rs', 'go', 'java'],
        'All Files': ['*']
      }
    });
  });

  it('should return undefined when user cancels', async () => {
    (vscode.workspace as any).workspaceFolders = [
      { uri: { fsPath: '/workspace' } } as any
    ];
    vi.mocked(vscode.window.showOpenDialog).mockResolvedValue(undefined);

    const result = await picker.selectFiles('sess-123');

    expect(result).toBeUndefined();
  });

  it('should return undefined when no files selected', async () => {
    (vscode.workspace as any).workspaceFolders = [
      { uri: { fsPath: '/workspace' } } as any
    ];
    vi.mocked(vscode.window.showOpenDialog).mockResolvedValue([]);

    const result = await picker.selectFiles('sess-123');

    expect(result).toBeUndefined();
  });

  it('should show error and return undefined when no workspace folder', async () => {
    (vscode.workspace as any).workspaceFolders = undefined;

    const result = await picker.selectFiles('sess-123');

    expect(result).toBeUndefined();
    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith('No workspace folder open');
  });
});
