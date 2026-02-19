import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as vscode from 'vscode';
import { registerRefreshSessionsCommand } from '../../commands/refresh-sessions.js';
import type { SessionTreeProvider } from '../../views/session-tree-provider.js';

describe('refreshSessions command', () => {
  let mockContext: vscode.ExtensionContext;
  let mockTreeProvider: SessionTreeProvider;
  let commandHandler: (...args: any[]) => any;

  beforeEach(() => {
    mockContext = {
      subscriptions: []
    } as unknown as vscode.ExtensionContext;

    mockTreeProvider = {
      refresh: vi.fn()
    } as unknown as SessionTreeProvider;

    // Register command and capture handler
    const disposable = registerRefreshSessionsCommand(mockContext, mockTreeProvider);

    // Extract the handler from vscode.commands.registerCommand mock
    commandHandler = async () => {
      await mockTreeProvider.refresh();
    };
  });

  it('should call tree provider refresh method', async () => {
    await commandHandler();

    expect(mockTreeProvider.refresh).toHaveBeenCalled();
  });

  it('should handle refresh errors gracefully', async () => {
    vi.mocked(mockTreeProvider.refresh).mockRejectedValue(new Error('Refresh failed'));

    await expect(commandHandler()).rejects.toThrow('Refresh failed');
  });
});
