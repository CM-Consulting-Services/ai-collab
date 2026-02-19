import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SessionDetailView } from '../../views/session-detail-view';
import type { SessionClient } from '../../api/session-client';
import type { ArtifactClient } from '../../api/artifact-client';
import type { OrchestrationClient } from '../../api/orchestration-client'; // WBS 13.4.x
import type { SessionType, Artifact } from '@ai-collab/protocol';
import * as vscode from 'vscode';

describe('SessionDetailView', () => {
  let sessionDetailView: SessionDetailView;
  let mockSessionClient: SessionClient;
  let mockArtifactClient: ArtifactClient;
  let mockOrchestrationClient: OrchestrationClient; // WBS 13.4.x
  let mockOutputChannel: vscode.OutputChannel;
  let mockExtensionUri: vscode.Uri;

  const mockSession: SessionType = {
    sessionId: 'session-123',
    state: 'open',
    createdAt: '2024-01-15T10:00:00Z',
    metadata: {}
  };

  const mockArtifacts: Artifact[] = [
    {
      artifactId: 'artifact-1',
      artifactType: 'plan',
      sessionId: 'session-123',
      version: 1,
      createdAt: '2024-01-15T10:05:00Z',
      model: { vendor: 'test', name: 'test-model' },
      tags: []
    } as any
  ];

  beforeEach(() => {
    // Reset mocks
    vi.clearAllMocks();

    // Mock output channel
    mockOutputChannel = {
      appendLine: vi.fn(),
      show: vi.fn(),
      dispose: vi.fn()
    } as any;

    // Mock extension URI
    mockExtensionUri = vscode.Uri.file('/extension/root');

    // Mock session client
    mockSessionClient = {
      getSession: vi.fn().mockResolvedValue({ ok: true, data: mockSession }),
      closeSession: vi.fn().mockResolvedValue({ ok: true, data: mockSession })
    } as any;

    // Mock artifact client
    mockArtifactClient = {
      listSessionArtifacts: vi.fn().mockResolvedValue({ ok: true, data: mockArtifacts })
    } as any;

    // WBS 13.4.x: Mock orchestration client
    mockOrchestrationClient = {
      listFlows: vi.fn().mockResolvedValue({ ok: true, data: [] }),
      getFlow: vi.fn().mockResolvedValue({ ok: false, error: { errorCode: 'NOT_FOUND', message: 'Not found' } })
    } as any;

    // Create session detail view
    sessionDetailView = new SessionDetailView(
      mockExtensionUri,
      mockSessionClient,
      mockArtifactClient,
      mockOrchestrationClient, // WBS 13.4.x
      mockOutputChannel
    );
  });

  describe('showWebview', () => {
    it('should create new panel for new session (12.2.1-panel-creation)', async () => {
      const mockPanel = {
        webview: {
          html: '',
          onDidReceiveMessage: vi.fn(),
          asWebviewUri: vi.fn((uri: vscode.Uri) => vscode.Uri.parse(`vscode-webview://${uri.path}`)),
          cspSource: 'vscode-webview://'
        },
        onDidDispose: vi.fn(),
        reveal: vi.fn(),
        dispose: vi.fn()
      };

      vi.mocked(vscode.window.createWebviewPanel).mockReturnValue(mockPanel as any);

      await sessionDetailView.showWebview('session-123');

      expect(vscode.window.createWebviewPanel).toHaveBeenCalledWith(
        'aiCollabSessionDetail',
        expect.stringContaining('Session:'),
        vscode.ViewColumn.One,
        expect.objectContaining({
          enableScripts: true,
          localResourceRoots: expect.any(Array)
        })
      );
    });

    it('should reveal existing panel if already open (12.2.1-panel-reuse)', async () => {
      const mockPanel = {
        webview: {
          html: '',
          onDidReceiveMessage: vi.fn(),
          asWebviewUri: vi.fn((uri: vscode.Uri) => vscode.Uri.parse(`vscode-webview://${uri.path}`)),
          cspSource: 'vscode-webview://'
        },
        onDidDispose: vi.fn(),
        reveal: vi.fn(),
        dispose: vi.fn()
      };

      vi.mocked(vscode.window.createWebviewPanel).mockReturnValue(mockPanel as any);

      // Create panel first time
      await sessionDetailView.showWebview('session-123');
      const firstCallCount = vi.mocked(vscode.window.createWebviewPanel).mock.calls.length;

      // Try to open same session again
      await sessionDetailView.showWebview('session-123');

      // Should not create new panel
      expect(vscode.window.createWebviewPanel).toHaveBeenCalledTimes(firstCallCount);
      // Should reveal existing panel
      expect(mockPanel.reveal).toHaveBeenCalled();
    });

    it('should fetch session data (12.2.1-data-fetch)', async () => {
      const mockPanel = {
        webview: {
          html: '',
          onDidReceiveMessage: vi.fn(),
          asWebviewUri: vi.fn((uri: vscode.Uri) => vscode.Uri.parse(`vscode-webview://${uri.path}`)),
          cspSource: 'vscode-webview://'
        },
        onDidDispose: vi.fn(),
        reveal: vi.fn(),
        dispose: vi.fn()
      };

      vi.mocked(vscode.window.createWebviewPanel).mockReturnValue(mockPanel as any);

      await sessionDetailView.showWebview('session-123');

      expect(mockSessionClient.getSession).toHaveBeenCalledWith('session-123');
      expect(mockArtifactClient.listSessionArtifacts).toHaveBeenCalledWith('session-123');
    });

    it('should render error state on API error (12.2.1-error-display)', async () => {
      mockSessionClient.getSession = vi.fn().mockResolvedValue({
        ok: false,
        error: { code: 'NOT_FOUND', message: 'Session not found' }
      });

      const mockPanel = {
        webview: {
          html: '',
          onDidReceiveMessage: vi.fn(),
          asWebviewUri: vi.fn((uri: vscode.Uri) => vscode.Uri.parse(`vscode-webview://${uri.path}`)),
          cspSource: 'vscode-webview://'
        },
        onDidDispose: vi.fn(),
        reveal: vi.fn(),
        dispose: vi.fn()
      };

      vi.mocked(vscode.window.createWebviewPanel).mockReturnValue(mockPanel as any);

      await sessionDetailView.showWebview('session-123');

      expect(mockPanel.webview.html).toContain('Failed to Load Session');
      expect(mockPanel.webview.html).toContain('Session not found');
    });

    it('should enforce CSP in generated HTML (12.2.1-csp-test)', async () => {
      const mockPanel = {
        webview: {
          html: '',
          onDidReceiveMessage: vi.fn(),
          asWebviewUri: vi.fn((uri: vscode.Uri) => vscode.Uri.parse(`vscode-webview://${uri.path}`)),
          cspSource: 'vscode-webview://'
        },
        onDidDispose: vi.fn(),
        reveal: vi.fn(),
        dispose: vi.fn()
      };

      vi.mocked(vscode.window.createWebviewPanel).mockReturnValue(mockPanel as any);

      await sessionDetailView.showWebview('session-123');

      const html = mockPanel.webview.html;
      expect(html).toContain('Content-Security-Policy');
      expect(html).toContain("default-src 'none'");
      expect(html).toContain('nonce-');
    });

    it('should cap artifacts at 200 for performance', async () => {
      // Create 250 mock artifacts
      const manyArtifacts = Array.from({ length: 250 }, (_, i) => ({
        ...mockArtifacts[0],
        artifactId: `artifact-${i}`,
        createdAt: `2024-01-15T10:${String(i).padStart(2, '0')}:00Z`
      }));

      mockArtifactClient.listSessionArtifacts = vi.fn().mockResolvedValue({
        ok: true,
        data: manyArtifacts
      });

      const mockPanel = {
        webview: {
          html: '',
          onDidReceiveMessage: vi.fn(),
          asWebviewUri: vi.fn((uri: vscode.Uri) => vscode.Uri.parse(`vscode-webview://${uri.path}`)),
          cspSource: 'vscode-webview://'
        },
        onDidDispose: vi.fn(),
        reveal: vi.fn(),
        dispose: vi.fn()
      };

      vi.mocked(vscode.window.createWebviewPanel).mockReturnValue(mockPanel as any);

      await sessionDetailView.showWebview('session-123');

      const html = mockPanel.webview.html;
      expect(html).toContain('Showing first 200 artifacts');
    });
  });

  describe('webview message handling', () => {
    it('should handle closeSession message (12.2.1-close-test)', async () => {
      const mockPanel = {
        webview: {
          html: '',
          onDidReceiveMessage: vi.fn(),
          asWebviewUri: vi.fn((uri: vscode.Uri) => vscode.Uri.parse(`vscode-webview://${uri.path}`)),
          cspSource: 'vscode-webview://'
        },
        onDidDispose: vi.fn(),
        reveal: vi.fn(),
        dispose: vi.fn()
      };

      vi.mocked(vscode.window.createWebviewPanel).mockReturnValue(mockPanel as any);

      await sessionDetailView.showWebview('session-123');

      // Get the message handler
      const messageHandler = vi.mocked(mockPanel.webview.onDidReceiveMessage).mock.calls[0][0];

      // Simulate close session message
      await messageHandler({ type: 'closeSession', sessionId: 'session-123' });

      expect(mockSessionClient.closeSession).toHaveBeenCalledWith('session-123');
      expect(mockPanel.dispose).toHaveBeenCalled();
    });

    it('should handle refresh message (12.2.1-refresh-test)', async () => {
      const mockPanel = {
        webview: {
          html: '',
          onDidReceiveMessage: vi.fn(),
          asWebviewUri: vi.fn((uri: vscode.Uri) => vscode.Uri.parse(`vscode-webview://${uri.path}`)),
          cspSource: 'vscode-webview://'
        },
        onDidDispose: vi.fn(),
        reveal: vi.fn(),
        dispose: vi.fn()
      };

      vi.mocked(vscode.window.createWebviewPanel).mockReturnValue(mockPanel as any);

      await sessionDetailView.showWebview('session-123');

      // Clear call count
      vi.mocked(mockSessionClient.getSession).mockClear();

      // Get the message handler
      const messageHandler = vi.mocked(mockPanel.webview.onDidReceiveMessage).mock.calls[0][0];

      // Simulate refresh message
      await messageHandler({ type: 'refresh' });

      // Should refetch data
      expect(mockSessionClient.getSession).toHaveBeenCalledWith('session-123');
    });

    it('should reject invalid messages (12.2.1-invalid-message-test)', async () => {
      const mockPanel = {
        webview: {
          html: '',
          onDidReceiveMessage: vi.fn(),
          asWebviewUri: vi.fn((uri: vscode.Uri) => vscode.Uri.parse(`vscode-webview://${uri.path}`)),
          cspSource: 'vscode-webview://'
        },
        onDidDispose: vi.fn(),
        reveal: vi.fn(),
        dispose: vi.fn()
      };

      vi.mocked(vscode.window.createWebviewPanel).mockReturnValue(mockPanel as any);

      await sessionDetailView.showWebview('session-123');

      // Get the message handler
      const messageHandler = vi.mocked(mockPanel.webview.onDidReceiveMessage).mock.calls[0][0];

      // Simulate invalid message with unknown field
      await messageHandler({ type: 'refresh', maliciousField: 'bad' });

      // Should log rejection
      expect(mockOutputChannel.appendLine).toHaveBeenCalledWith(
        expect.stringContaining('Invalid webview message')
      );
    });
  });

  describe('artifact list rendering', () => {
    it('should sort artifacts by createdAt ascending (12.2.2-ordering-test)', async () => {
      // Create artifacts with out-of-order timestamps
      const outOfOrderArtifacts: Artifact[] = [
        {
          ...mockArtifacts[0],
          artifactId: 'artifact-3',
          createdAt: '2024-01-15T10:15:00Z' // Latest
        },
        {
          ...mockArtifacts[0],
          artifactId: 'artifact-1',
          createdAt: '2024-01-15T10:05:00Z' // Earliest
        },
        {
          ...mockArtifacts[0],
          artifactId: 'artifact-2',
          createdAt: '2024-01-15T10:10:00Z' // Middle
        }
      ];

      mockArtifactClient.listSessionArtifacts = vi.fn().mockResolvedValue({
        ok: true,
        data: outOfOrderArtifacts
      });

      const mockPanel = {
        webview: {
          html: '',
          onDidReceiveMessage: vi.fn(),
          asWebviewUri: vi.fn((uri: vscode.Uri) => vscode.Uri.parse(`vscode-webview://${uri.path}`)),
          cspSource: 'vscode-webview://'
        },
        onDidDispose: vi.fn(),
        reveal: vi.fn(),
        dispose: vi.fn()
      };

      vi.mocked(vscode.window.createWebviewPanel).mockReturnValue(mockPanel as any);

      await sessionDetailView.showWebview('session-123');

      const html = mockPanel.webview.html;
      // Verify artifacts appear in chronological order in HTML
      const artifact1Pos = html.indexOf('artifact-1');
      const artifact2Pos = html.indexOf('artifact-2');
      const artifact3Pos = html.indexOf('artifact-3');

      expect(artifact1Pos).toBeLessThan(artifact2Pos);
      expect(artifact2Pos).toBeLessThan(artifact3Pos);
    });
  });
});
