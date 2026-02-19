import { describe, it, expect, beforeEach, vi } from 'vitest';
import { OrchestrationProgressView } from './orchestration-progress-view';
import type { OrchestrationClient } from '../api/orchestration-client';
import type { OrchestrationRequestType, OrchestrationStreamEventType } from '@ai-collab/protocol';
import * as vscode from 'vscode';

// Mock vscode
vi.mock('vscode', () => ({
  window: {
    createWebviewPanel: vi.fn(),
    showErrorMessage: vi.fn()
  },
  Uri: {
    joinPath: vi.fn((base, ...paths) => ({ path: paths.join('/') }))
  },
  ViewColumn: {
    One: 1
  }
}));

// Mock OrchestrationClient
class MockOrchestrationClient {
  public mockEvents: OrchestrationStreamEventType[] = [];
  public signalReceived: AbortSignal | undefined;

  async *startOrchestrationSSE(
    request: OrchestrationRequestType,
    options?: { signal?: AbortSignal }
  ): AsyncIterable<OrchestrationStreamEventType> {
    this.signalReceived = options?.signal;

    for (const event of this.mockEvents) {
      // Check if aborted before yielding
      if (options?.signal?.aborted) {
        break;
      }
      yield event;
    }
  }

  setMockEvents(events: OrchestrationStreamEventType[]) {
    this.mockEvents = events;
  }
}

// Mock WebviewPanel
class MockWebviewPanel {
  public messages: any[] = [];
  private messageHandlers: Array<(message: any) => void> = [];
  private disposeHandlers: Array<() => void> = [];
  public _html: string = '';

  public webview: any;

  constructor() {
    const self = this;
    this.webview = {
      get html(): string {
        return self._html;
      },
      set html(value: string) {
        self._html = value;
      },
      cspSource: 'vscode-webview:',
      postMessage: vi.fn((message: any) => {
        self.messages.push(message);
      }),
      onDidReceiveMessage: vi.fn((handler: (message: any) => void) => {
        self.messageHandlers.push(handler);
        return { dispose: vi.fn() };
      })
    };
  }

  get html(): string {
    return this._html;
  }

  reveal() {}

  dispose() {
    this.disposeHandlers.forEach(h => h());
  }

  onDidDispose(handler: () => void) {
    this.disposeHandlers.push(handler);
    return { dispose: vi.fn() };
  }

  // Helper to simulate message from webview
  simulateMessage(message: any) {
    this.messageHandlers.forEach(h => h(message));
  }
}

// Mock OutputChannel
class MockOutputChannel {
  public lines: string[] = [];

  appendLine(line: string) {
    this.lines.push(line);
  }

  clear() {
    this.lines = [];
  }

  show() {}
  hide() {}
  dispose() {}

  get name() {
    return 'Test Output';
  }
}

describe('OrchestrationProgressView', () => {
  let mockClient: MockOrchestrationClient;
  let mockOutputChannel: MockOutputChannel;
  let view: OrchestrationProgressView;
  let mockPanel: MockWebviewPanel;
  const extensionUri = { path: '/test/extension' } as vscode.Uri;

  beforeEach(() => {
    mockClient = new MockOrchestrationClient();
    mockOutputChannel = new MockOutputChannel();
    view = new OrchestrationProgressView(
      extensionUri,
      mockClient as unknown as OrchestrationClient,
      mockOutputChannel as any
    );

    // Create fresh mock panel for each test
    vi.mocked(vscode.window.createWebviewPanel).mockImplementation(() => {
      mockPanel = new MockWebviewPanel();
      return mockPanel as any;
    });
  });

  const mockRequest: OrchestrationRequestType = {
    sessionId: '550e8400-e29b-41d4-a716-446655440000',
    problemDescription: 'Test problem'
  };

  describe('showProgress', () => {
    it('creates webview panel with correct configuration (MAN-13.2-OPEN-1)', async () => {
      const flowId = '550e8400-e29b-41d4-a716-446655440001';
      const sessionId = '550e8400-e29b-41d4-a716-446655440000';

      mockClient.setMockEvents([
        {
          kind: 'done',
          seq: 0,
          ts: '2024-01-01T00:00:00Z',
          flowId,
          sessionId,
          data: { success: true }
        }
      ]);

      await view.showProgress(flowId, sessionId, mockRequest);

      expect(vscode.window.createWebviewPanel).toHaveBeenCalledWith(
        'aiCollabOrchestrationProgress',
        expect.stringContaining(flowId.substring(0, 8)),
        vscode.ViewColumn.One,
        expect.objectContaining({
          enableScripts: true,
          retainContextWhenHidden: true
        })
      );

      expect(mockPanel.html).toContain(flowId);
      expect(mockPanel.html).toContain('initializing');
    });

    it('reveals existing panel if already open', async () => {
      const flowId = '550e8400-e29b-41d4-a716-446655440001';
      const sessionId = '550e8400-e29b-41d4-a716-446655440000';

      mockClient.setMockEvents([
        {
          kind: 'done',
          seq: 0,
          ts: '2024-01-01T00:00:00Z',
          flowId,
          sessionId,
          data: { success: true }
        }
      ]);

      let capturedPanel: MockWebviewPanel | null = null;
      let createCount = 0;
      vi.mocked(vscode.window.createWebviewPanel).mockImplementation(() => {
        createCount++;
        if (!capturedPanel) {
          capturedPanel = new MockWebviewPanel();
        }
        return capturedPanel as any;
      });

      await view.showProgress(flowId, sessionId, mockRequest);
      const revealSpy = vi.spyOn(capturedPanel!, 'reveal');

      await view.showProgress(flowId, sessionId, mockRequest);

      expect(createCount).toBe(1);
      // Panel is reused - reveal should be called on second showProgress
      expect(revealSpy).toHaveBeenCalledTimes(1);
    });

    it('passes AbortSignal to OrchestrationClient', async () => {
      const flowId = '550e8400-e29b-41d4-a716-446655440001';
      const sessionId = '550e8400-e29b-41d4-a716-446655440000';

      mockClient.setMockEvents([
        {
          kind: 'done',
          seq: 0,
          ts: '2024-01-01T00:00:00Z',
          flowId,
          sessionId,
          data: { success: true }
        }
      ]);

      await view.showProgress(flowId, sessionId, mockRequest);

      // Wait for consumption loop to start
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(mockClient.signalReceived).toBeDefined();
      expect(mockClient.signalReceived?.aborted).toBe(false);
    });
  });

  describe('dispose (PROG-13.2-DISPOSE-1)', () => {
    it('aborts stream consumption when disposed', async () => {
      const flowId = '550e8400-e29b-41d4-a716-446655440001';
      const sessionId = '550e8400-e29b-41d4-a716-446655440000';

      mockClient.setMockEvents([
        {
          kind: 'progress',
          seq: 0,
          ts: '2024-01-01T00:00:00Z',
          flowId,
          sessionId,
          data: { phase: 'planning', message: 'Starting' }
        },
        {
          kind: 'done',
          seq: 1,
          ts: '2024-01-01T00:00:01Z',
          flowId,
          sessionId,
          data: { success: true }
        }
      ]);

      await view.showProgress(flowId, sessionId, mockRequest);

      // Wait for consumption to start
      await new Promise(resolve => setTimeout(resolve, 50));

      // Dispose
      view.dispose(flowId);

      expect(mockClient.signalReceived?.aborted).toBe(true);
      // Check output contains dispose message (may appear anywhere in log)
      const hasDisposeMessage = mockOutputChannel.lines.some(line => line.includes('Disposing flow'));
      expect(hasDisposeMessage).toBe(true);
    });

    it('cleans up all resources on dispose', async () => {
      const flowId = '550e8400-e29b-41d4-a716-446655440001';
      const sessionId = '550e8400-e29b-41d4-a716-446655440000';

      mockClient.setMockEvents([
        {
          kind: 'done',
          seq: 0,
          ts: '2024-01-01T00:00:00Z',
          flowId,
          sessionId,
          data: { success: true }
        }
      ]);

      await view.showProgress(flowId, sessionId, mockRequest);

      const disposeSpy = vi.spyOn(mockPanel, 'dispose');

      view.dispose(flowId);

      expect(disposeSpy).toHaveBeenCalled();
    });
  });

  describe('retry (PROG-13.2-RETRY-2)', () => {
    it('aborts existing stream before starting new one', async () => {
      const flowId = '550e8400-e29b-41d4-a716-446655440001';
      const sessionId = '550e8400-e29b-41d4-a716-446655440000';

      mockClient.setMockEvents([
        {
          kind: 'progress',
          seq: 0,
          ts: '2024-01-01T00:00:00Z',
          flowId,
          sessionId,
          data: { phase: 'planning', message: 'Starting' }
        }
      ]);

      await view.showProgress(flowId, sessionId, mockRequest);
      await new Promise(resolve => setTimeout(resolve, 50));

      const firstSignal = mockClient.signalReceived;
      expect(firstSignal?.aborted).toBe(false);

      // Set new events for retry
      mockClient.setMockEvents([
        {
          kind: 'done',
          seq: 0,
          ts: '2024-01-01T00:00:01Z',
          flowId,
          sessionId,
          data: { success: true }
        }
      ]);

      // Retry
      await view.retry(flowId, mockRequest);
      await new Promise(resolve => setTimeout(resolve, 50));

      // First signal should be aborted
      expect(firstSignal?.aborted).toBe(true);

      // New signal should be active
      expect(mockClient.signalReceived).not.toBe(firstSignal);
      expect(mockClient.signalReceived?.aborted).toBe(false);

      const hasRetryMessage = mockOutputChannel.lines.some(line => line.includes('Retrying flow'));
      expect(hasRetryMessage).toBe(true);
    });

    it('handles retry from webview message', async () => {
      const flowId = '550e8400-e29b-41d4-a716-446655440001';
      const sessionId = '550e8400-e29b-41d4-a716-446655440000';

      mockClient.setMockEvents([
        {
          kind: 'done',
          seq: 0,
          ts: '2024-01-01T00:00:00Z',
          flowId,
          sessionId,
          data: { success: true }
        }
      ]);

      await view.showProgress(flowId, sessionId, mockRequest);
      await new Promise(resolve => setTimeout(resolve, 50));

      // Simulate retry message from webview
      mockPanel.simulateMessage({ type: 'retry' });
      await new Promise(resolve => setTimeout(resolve, 50));

      const hasRetryMessage = mockOutputChannel.lines.some(line => line.includes('Retrying flow'));
      expect(hasRetryMessage).toBe(true);
    });
  });

  describe('stream consumption', () => {
    it('transitions to disconnected on stream error without abort', async () => {
      const flowId = '550e8400-e29b-41d4-a716-446655440001';
      const sessionId = '550e8400-e29b-41d4-a716-446655440000';

      // Mock client that throws error
      const errorClient = {
        async *startOrchestrationSSE() {
          throw new Error('Network error');
        }
      };

      const errorView = new OrchestrationProgressView(
        extensionUri,
        errorClient as any,
        mockOutputChannel as any
      );

      vi.mocked(vscode.window.createWebviewPanel).mockImplementation(() => {
        mockPanel = new MockWebviewPanel();
        return mockPanel as any;
      });

      await errorView.showProgress(flowId, sessionId, mockRequest);
      await new Promise(resolve => setTimeout(resolve, 100));

      expect(mockPanel.html).toContain('disconnected');
      const hasErrorMessage = mockOutputChannel.lines.some(line => line.includes('Stream error'));
      expect(hasErrorMessage).toBe(true);
    });

    it('handles done event and completes stream', async () => {
      const flowId = '550e8400-e29b-41d4-a716-446655440001';
      const sessionId = '550e8400-e29b-41d4-a716-446655440000';

      mockClient.setMockEvents([
        {
          kind: 'progress',
          seq: 0,
          ts: '2024-01-01T00:00:00Z',
          flowId,
          sessionId,
          data: { phase: 'planning', message: 'Starting' }
        },
        {
          kind: 'done',
          seq: 1,
          ts: '2024-01-01T00:00:01Z',
          flowId,
          sessionId,
          data: { success: true }
        }
      ]);

      await view.showProgress(flowId, sessionId, mockRequest);
      await new Promise(resolve => setTimeout(resolve, 20));

      // Should have posted events to webview
      expect(mockPanel.webview.postMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'event',
          event: expect.objectContaining({ kind: 'progress' })
        })
      );

      expect(mockPanel.webview.postMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'event',
          event: expect.objectContaining({ kind: 'done' })
        })
      );
    });
  });
});
