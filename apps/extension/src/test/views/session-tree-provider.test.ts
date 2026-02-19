import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as vscode from 'vscode';
import { SessionTreeProvider } from '../../views/session-tree-provider.js';
import { SessionTreeItem } from '../../views/session-tree-item.js';
import type { SessionClient } from '../../api/session-client.js';
import type { ConfigManager } from '../../config/config-manager.js';
import type { ApiResult } from '../../api/errors.js';
import type { SessionType } from '@ai-collab/protocol';

describe('SessionTreeProvider', () => {
  let provider: SessionTreeProvider;
  let mockSessionClient: SessionClient;
  let mockConfigManager: ConfigManager;
  let mockOutputChannel: vscode.OutputChannel;

  beforeEach(() => {
    // Mock session client
    mockSessionClient = {
      listSessions: vi.fn()
    } as unknown as SessionClient;

    // Mock config manager
    mockConfigManager = {
      getAutoRefresh: vi.fn(() => false) // Disable auto-refresh for tests
    } as unknown as ConfigManager;

    // Mock output channel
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

    provider = new SessionTreeProvider(
      mockSessionClient,
      mockConfigManager,
      mockOutputChannel
    );
  });

  describe('getChildren', () => {
    it('should return state groups at root level', async () => {
      const children = await provider.getChildren();

      expect(children).toHaveLength(2);
      expect(children[0]).toBeInstanceOf(vscode.TreeItem);
      expect(children[0].label).toBe('Active Sessions');
      expect(children[1]).toBeInstanceOf(vscode.TreeItem);
      expect(children[1].label).toBe('Closed Sessions');
    });

    it('should return sessions for active state group', async () => {
      const mockSessions: SessionType[] = [
        {
          sessionId: 'session-1',
          state: 'open',
          createdAt: '2026-02-11T10:00:00Z',
          closedAt: null,
          metadata: {}
        },
        {
          sessionId: 'session-2',
          state: 'open',
          createdAt: '2026-02-11T09:00:00Z',
          closedAt: null,
          metadata: {}
        },
        {
          sessionId: 'session-3',
          state: 'closed',
          createdAt: '2026-02-11T08:00:00Z',
          closedAt: '2026-02-11T08:30:00Z',
          metadata: {}
        }
      ];

      const mockResult: ApiResult<SessionType[]> = {
        ok: true,
        data: mockSessions
      };

      vi.mocked(mockSessionClient.listSessions).mockResolvedValue(mockResult);

      const rootChildren = await provider.getChildren();
      const activeGroup = rootChildren[0];
      const activeSessions = await provider.getChildren(activeGroup);

      expect(activeSessions).toHaveLength(2);
      expect(activeSessions[0]).toBeInstanceOf(SessionTreeItem);
      expect(activeSessions[1]).toBeInstanceOf(SessionTreeItem);
    });

    it('should sort sessions by creation time (newest first) per UF-12.1-4', async () => {
      const mockSessions: SessionType[] = [
        {
          sessionId: 'session-old',
          state: 'open',
          createdAt: '2026-02-11T08:00:00Z',
          closedAt: null,
          metadata: {}
        },
        {
          sessionId: 'session-new',
          state: 'open',
          createdAt: '2026-02-11T10:00:00Z',
          closedAt: null,
          metadata: {}
        },
        {
          sessionId: 'session-mid',
          state: 'open',
          createdAt: '2026-02-11T09:00:00Z',
          closedAt: null,
          metadata: {}
        }
      ];

      const mockResult: ApiResult<SessionType[]> = {
        ok: true,
        data: mockSessions
      };

      vi.mocked(mockSessionClient.listSessions).mockResolvedValue(mockResult);

      const rootChildren = await provider.getChildren();
      const activeGroup = rootChildren[0];
      const activeSessions = await provider.getChildren(activeGroup) as SessionTreeItem[];

      // Verify sorting: newest first (per UF-12.1-4: parse dates and compare numbers)
      const timestamps = activeSessions.map(item =>
        new Date(item.session.createdAt).getTime()
      );

      expect(timestamps[0]).toBeGreaterThan(timestamps[1]);
      expect(timestamps[1]).toBeGreaterThan(timestamps[2]);
      expect(activeSessions[0].session.sessionId).toBe('session-new');
      expect(activeSessions[1].session.sessionId).toBe('session-mid');
      expect(activeSessions[2].session.sessionId).toBe('session-old');
    });

    it('should return error tree item on API failure (per UF-12.1-1)', async () => {
      const mockResult: ApiResult<SessionType[]> = {
        ok: false,
        error: {
          errorCode: 'INTERNAL_ERROR',
          message: 'Network error',
          statusCode: 500
        }
      };

      vi.mocked(mockSessionClient.listSessions).mockResolvedValue(mockResult);

      const rootChildren = await provider.getChildren();
      const activeGroup = rootChildren[0];
      const children = await provider.getChildren(activeGroup);

      expect(children).toHaveLength(1);
      expect(children[0]).toBeInstanceOf(vscode.TreeItem);
      expect(children[0].label).toContain('Failed to load sessions');
      expect(children[0].contextValue).toBe('error');
    });

    it('should return empty array for session items (no children)', async () => {
      const session: SessionType = {
        sessionId: 'session-1',
        state: 'open',
        createdAt: '2026-02-11T10:00:00Z',
        closedAt: null,
        metadata: {}
      };

      const sessionItem = new SessionTreeItem(session, vscode.TreeItemCollapsibleState.None);
      const children = await provider.getChildren(sessionItem);

      expect(children).toHaveLength(0);
    });
  });

  describe('getTreeItem', () => {
    it('should return the tree item as-is', () => {
      const session: SessionType = {
        sessionId: 'session-1',
        state: 'open',
        createdAt: '2026-02-11T10:00:00Z',
        closedAt: null,
        metadata: {}
      };

      const sessionItem = new SessionTreeItem(session, vscode.TreeItemCollapsibleState.None);
      const result = provider.getTreeItem(sessionItem);

      expect(result).toBe(sessionItem);
    });
  });

  describe('refresh', () => {
    it('should fire tree data change event', async () => {
      const fireEventSpy = vi.fn();
      // Access private property for testing
      (provider as any)._onDidChangeTreeData.fire = fireEventSpy;

      await provider.refresh();

      expect(fireEventSpy).toHaveBeenCalledWith(undefined);
    });

    it('should log refresh action', async () => {
      await provider.refresh();

      expect(mockOutputChannel.appendLine).toHaveBeenCalledWith(
        expect.stringContaining('[SessionTreeProvider] Refreshing session list')
      );
    });
  });

  describe('dispose', () => {
    it('should clear auto-refresh timer if enabled', () => {
      const clearIntervalSpy = vi.spyOn(global, 'clearInterval');

      // Enable auto-refresh for this test
      const autoRefreshConfig = {
        getAutoRefresh: vi.fn(() => true)
      } as unknown as ConfigManager;

      const providerWithAutoRefresh = new SessionTreeProvider(
        mockSessionClient,
        autoRefreshConfig,
        mockOutputChannel
      );

      providerWithAutoRefresh.dispose();

      expect(clearIntervalSpy).toHaveBeenCalled();
    });
  });

  describe('auto-refresh setup', () => {
    it('should not start timer when autoRefresh is disabled', () => {
      const setIntervalSpy = vi.spyOn(global, 'setInterval');

      new SessionTreeProvider(
        mockSessionClient,
        mockConfigManager,
        mockOutputChannel
      );

      expect(setIntervalSpy).not.toHaveBeenCalled();
    });

    it('should start timer when autoRefresh is enabled', () => {
      const setIntervalSpy = vi.spyOn(global, 'setInterval');

      const autoRefreshConfig = {
        getAutoRefresh: vi.fn(() => true)
      } as unknown as ConfigManager;

      new SessionTreeProvider(
        mockSessionClient,
        autoRefreshConfig,
        mockOutputChannel
      );

      expect(setIntervalSpy).toHaveBeenCalledWith(expect.any(Function), 30000);
    });
  });
});
