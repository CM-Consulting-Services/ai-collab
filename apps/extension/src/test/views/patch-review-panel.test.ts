import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as vscode from 'vscode';
import { PatchReviewPanel } from '../../views/patch-review-panel.js';
import { createMockPatch } from '../fixtures/artifacts.js';

describe('PatchReviewPanel', () => {
  let mockContext: vscode.ExtensionContext;
  let mockOutputChannel: vscode.OutputChannel;

  // Captured dispose callback so we can trigger it to reset static state
  let capturedDisposeCallback: (() => void) | undefined;

  function createMockPanelFactory() {
    const panel = {
      webview: {
        html: '',
        onDidReceiveMessage: vi.fn(),
        postMessage: vi.fn()
      },
      onDidDispose: vi.fn().mockImplementation((cb: () => void) => {
        capturedDisposeCallback = cb;
      }),
      reveal: vi.fn(),
      dispose: vi.fn()
    };
    return panel;
  }

  function triggerDispose(): void {
    if (capturedDisposeCallback) {
      capturedDisposeCallback();
      capturedDisposeCallback = undefined;
    }
  }

  beforeEach(() => {
    vi.clearAllMocks();
    capturedDisposeCallback = undefined;

    // Trigger dispose to reset static state before each test
    triggerDispose();

    mockContext = {
      subscriptions: [],
      extensionUri: vscode.Uri.file('/extension')
    } as unknown as vscode.ExtensionContext;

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
  });

  describe('show', () => {
    it('PATCH-REVIEW-PANEL-1: creates a webview panel', async () => {
      const mockPanel = createMockPanelFactory();
      vi.mocked(vscode.window.createWebviewPanel).mockReturnValue(
        mockPanel as unknown as vscode.WebviewPanel
      );

      const patch = createMockPatch();
      await PatchReviewPanel.show(patch, mockContext, mockOutputChannel);

      expect(vscode.window.createWebviewPanel).toHaveBeenCalledWith(
        'ai-collab.patchReview',
        expect.stringContaining('Review Patch:'),
        vscode.ViewColumn.One,
        expect.objectContaining({ enableScripts: true, retainContextWhenHidden: true })
      );

      // Clean up static state
      triggerDispose();
    });

    it('sets webview HTML after creation', async () => {
      const mockPanel = createMockPanelFactory();
      vi.mocked(vscode.window.createWebviewPanel).mockReturnValue(
        mockPanel as unknown as vscode.WebviewPanel
      );

      const patch = createMockPatch();
      await PatchReviewPanel.show(patch, mockContext, mockOutputChannel);

      expect(mockPanel.webview.html).toContain('Patch Review');

      triggerDispose();
    });

    it('HTML includes file path from patch', async () => {
      const mockPanel = createMockPanelFactory();
      vi.mocked(vscode.window.createWebviewPanel).mockReturnValue(
        mockPanel as unknown as vscode.WebviewPanel
      );

      const patch = createMockPatch();
      await PatchReviewPanel.show(patch, mockContext, mockOutputChannel);

      expect(mockPanel.webview.html).toContain('src/test-file.ts');

      triggerDispose();
    });

    it('HTML includes hunk count', async () => {
      const mockPanel = createMockPanelFactory();
      vi.mocked(vscode.window.createWebviewPanel).mockReturnValue(
        mockPanel as unknown as vscode.WebviewPanel
      );

      const patch = createMockPatch();
      await PatchReviewPanel.show(patch, mockContext, mockOutputChannel);

      // Patch has 2 hunks
      expect(mockPanel.webview.html).toContain('2 hunks');

      triggerDispose();
    });

    it('registers onDidReceiveMessage handler', async () => {
      const mockPanel = createMockPanelFactory();
      vi.mocked(vscode.window.createWebviewPanel).mockReturnValue(
        mockPanel as unknown as vscode.WebviewPanel
      );

      const patch = createMockPatch();
      await PatchReviewPanel.show(patch, mockContext, mockOutputChannel);

      expect(mockPanel.webview.onDidReceiveMessage).toHaveBeenCalled();

      triggerDispose();
    });

    it('reveals existing panel instead of creating a new one when already open', async () => {
      const mockPanel = createMockPanelFactory();
      vi.mocked(vscode.window.createWebviewPanel).mockReturnValue(
        mockPanel as unknown as vscode.WebviewPanel
      );

      const patch = createMockPatch();

      // First show creates panel
      await PatchReviewPanel.show(patch, mockContext, mockOutputChannel);
      const firstCallCount = vi.mocked(vscode.window.createWebviewPanel).mock.calls.length;

      // Second show should reveal, not create a new one
      await PatchReviewPanel.show(patch, mockContext, mockOutputChannel);
      const secondCallCount = vi.mocked(vscode.window.createWebviewPanel).mock.calls.length;

      expect(secondCallCount).toBe(firstCallCount); // No new panel created
      expect(mockPanel.reveal).toHaveBeenCalled();

      triggerDispose();
    });
  });
});
