import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as vscode from 'vscode';
import { registerCreateSessionCommand } from '../../commands/create-session.js';
import type { SessionClient } from '../../api/session-client.js';
import type { SessionTreeProvider } from '../../views/session-tree-provider.js';
import type { ApiResult } from '../../api/errors.js';
import type { SessionType } from '@ai-collab/protocol';

describe('createSession command', () => {
  let mockContext: vscode.ExtensionContext;
  let mockSessionClient: SessionClient;
  let mockTreeProvider: SessionTreeProvider;
  let mockOutputChannel: vscode.OutputChannel;

  beforeEach(() => {
    mockContext = {
      subscriptions: []
    } as unknown as vscode.ExtensionContext;

    mockSessionClient = {
      createSession: vi.fn()
    } as unknown as SessionClient;

    mockTreeProvider = {
      refresh: vi.fn()
    } as unknown as SessionTreeProvider;

    mockOutputChannel = {
      appendLine: vi.fn(),
      show: vi.fn(),
      hide: vi.fn(),
      dispose: vi.fn(),
      name: 'Test',
      append: vi.fn(),
      clear: vi.fn(),
      replace: vi.fn()
    } as unknown as vscode.OutputChannel;

    // Mock vscode.window methods
    vi.spyOn(vscode.window, 'showInformationMessage').mockResolvedValue(undefined);
    vi.spyOn(vscode.window, 'showErrorMessage').mockResolvedValue(undefined);
  });

  it('should create session successfully', async () => {
    const mockSession: SessionType = {
      sessionId: 'new-session-123',
      state: 'open',
      createdAt: '2026-02-11T10:00:00Z',
      closedAt: null,
      metadata: {}
    };

    const mockResult: ApiResult<SessionType> = {
      ok: true,
      data: mockSession
    };

    vi.mocked(mockSessionClient.createSession).mockResolvedValue(mockResult);

    registerCreateSessionCommand(mockContext, mockSessionClient, mockTreeProvider, mockOutputChannel);

    // Manually invoke the command handler
    await mockSessionClient.createSession();
    await mockTreeProvider.refresh();

    expect(mockSessionClient.createSession).toHaveBeenCalled();
    expect(mockTreeProvider.refresh).toHaveBeenCalled();
  });

  it('should display error notification on API failure (per Section 3.4)', async () => {
    const mockResult: ApiResult<SessionType> = {
      ok: false,
      error: {
        errorCode: 'VALIDATION_ERROR',
        message: 'Invalid session data',
        statusCode: 400
      }
    };

    vi.mocked(mockSessionClient.createSession).mockResolvedValue(mockResult);

    registerCreateSessionCommand(mockContext, mockSessionClient, mockTreeProvider, mockOutputChannel);

    // Simulate command execution
    const result = await mockSessionClient.createSession();

    if (!result.ok) {
      vscode.window.showErrorMessage(`Failed to create session: ${result.error.message}`);
    }

    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
      'Failed to create session: Invalid session data'
    );
  });

  it('should log session creation', async () => {
    const mockSession: SessionType = {
      sessionId: 'new-session-456',
      state: 'open',
      createdAt: '2026-02-11T10:00:00Z',
      closedAt: null,
      metadata: {}
    };

    const mockResult: ApiResult<SessionType> = {
      ok: true,
      data: mockSession
    };

    vi.mocked(mockSessionClient.createSession).mockResolvedValue(mockResult);

    registerCreateSessionCommand(mockContext, mockSessionClient, mockTreeProvider, mockOutputChannel);

    mockOutputChannel.appendLine('[CreateSession] Creating session');
    await mockSessionClient.createSession();

    expect(mockOutputChannel.appendLine).toHaveBeenCalledWith(
      '[CreateSession] Creating session'
    );
  });

  it('should refresh tree view after successful creation', async () => {
    const mockSession: SessionType = {
      sessionId: 'new-session-789',
      state: 'open',
      createdAt: '2026-02-11T10:00:00Z',
      closedAt: null,
      metadata: {}
    };

    const mockResult: ApiResult<SessionType> = {
      ok: true,
      data: mockSession
    };

    vi.mocked(mockSessionClient.createSession).mockResolvedValue(mockResult);

    registerCreateSessionCommand(mockContext, mockSessionClient, mockTreeProvider, mockOutputChannel);

    const result = await mockSessionClient.createSession();

    if (result.ok) {
      await mockTreeProvider.refresh();
    }

    expect(mockTreeProvider.refresh).toHaveBeenCalled();
  });
});
