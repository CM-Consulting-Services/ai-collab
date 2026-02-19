import { describe, it, expect, vi, beforeEach } from 'vitest';
import { OrchestrationFormView } from './orchestration-form-view.js';
import * as vscode from 'vscode';
import type { OrchestrationService } from '../services/orchestration-service.js';
import type { WorkspaceContextBuilder } from '../services/workspace-context-builder.js';
import type { ConfigManager } from '../config/config-manager.js';
import type { FilesystemPort } from '../services/ports.js';
import type { ContextPicker } from '../components/context-picker.js';
import type { OrchestrationProgressView } from './orchestration-progress-view.js';

describe('OrchestrationFormView', () => {
  let view: OrchestrationFormView;
  let mockContext: vscode.ExtensionContext;
  let mockOrchestrationService: OrchestrationService;
  let mockWorkspaceContextBuilder: WorkspaceContextBuilder;
  let mockConfigManager: ConfigManager;
  let mockFilesystem: FilesystemPort;
  let mockContextPicker: ContextPicker;
  let mockProgressView: OrchestrationProgressView;
  let mockOutputChannel: vscode.OutputChannel;

  beforeEach(() => {
    mockContext = {
      extensionPath: '/ext',
      subscriptions: []
    } as any;

    mockOrchestrationService = {
      startOrchestration: vi.fn()
    } as any;

    mockWorkspaceContextBuilder = {
      build: vi.fn()
    } as any;

    mockConfigManager = {
      getMaxContextBytes: vi.fn().mockReturnValue(100000),
      getMaxBytesPerFile: vi.fn().mockReturnValue(50000)
    } as any;

    mockFilesystem = {
      stat: vi.fn(),
      readFileAsString: vi.fn(),
      discoverFiles: vi.fn().mockResolvedValue([])
    } as any;

    mockContextPicker = {
      selectFiles: vi.fn()
    } as any;

    mockProgressView = {
      showProgress: vi.fn()
    } as any;

    mockOutputChannel = {
      appendLine: vi.fn(),
      show: vi.fn()
    } as any;

    view = new OrchestrationFormView(
      mockContext,
      mockOrchestrationService,
      mockWorkspaceContextBuilder,
      mockConfigManager,
      mockFilesystem,
      mockContextPicker,
      mockProgressView,
      mockOutputChannel
    );

    vi.clearAllMocks();
  });

  it('should create webview panel with correct options', async () => {
    const mockPanel = {
      webview: {
        html: '',
        onDidReceiveMessage: vi.fn(),
        postMessage: vi.fn(),
        asWebviewUri: vi.fn((uri) => uri),
        cspSource: 'vscode-resource:'
      },
      onDidDispose: vi.fn(),
      reveal: vi.fn()
    };

    vi.mocked(vscode.window.createWebviewPanel).mockReturnValue(mockPanel as any);

    await view.show('sess-123');

    expect(vscode.window.createWebviewPanel).toHaveBeenCalledWith(
      'orchestrationForm',
      'Start Orchestration',
      vscode.ViewColumn.One,
      expect.objectContaining({
        enableScripts: true,
        retainContextWhenHidden: true
      })
    );
  });

  it('should validate problem description is required', async () => {
    const mockPanel = {
      webview: {
        html: '',
        onDidReceiveMessage: vi.fn(),
        postMessage: vi.fn(),
        asWebviewUri: vi.fn((uri) => uri),
        cspSource: 'vscode-resource:'
      },
      onDidDispose: vi.fn(),
      reveal: vi.fn(),
      dispose: vi.fn()
    };

    vi.mocked(vscode.window.createWebviewPanel).mockReturnValue(mockPanel as any);

    await view.show('sess-123');

    // Simulate submit with empty problem description
    const messageHandler = vi.mocked(mockPanel.webview.onDidReceiveMessage).mock.calls[0][0];
    await messageHandler({
      command: 'submit',
      data: {
        problemDescription: '',
        preset: 'balanced'
      }
    });

    // Should post validation errors
    expect(mockPanel.webview.postMessage).toHaveBeenCalledWith({
      command: 'validationErrors',
      errors: [
        { field: 'problem-description', message: 'Problem description is required' }
      ]
    });

    // Should NOT call orchestration service
    expect(mockOrchestrationService.startOrchestration).not.toHaveBeenCalled();
  });

  it('should call OrchestrationService.startOrchestration on submit (ORC-PROVIDER-ASSIGN-1)', async () => {
    const mockPanel = {
      webview: {
        html: '',
        onDidReceiveMessage: vi.fn(),
        postMessage: vi.fn(),
        asWebviewUri: vi.fn((uri) => uri),
        cspSource: 'vscode-resource:'
      },
      onDidDispose: vi.fn(),
      reveal: vi.fn(),
      dispose: vi.fn()
    };

    vi.mocked(vscode.window.createWebviewPanel).mockReturnValue(mockPanel as any);
    (vscode.workspace as any).workspaceFolders = [
      { uri: { fsPath: '/workspace' } } as any
    ];

    vi.mocked(mockWorkspaceContextBuilder.build).mockResolvedValue({
      ok: true,
      data: {
        files: [{ path: 'a.ts', content: 'test', language: 'typescript' }]
      }
    } as any);

    vi.mocked(mockOrchestrationService.startOrchestration).mockResolvedValue({
      ok: true,
      data: { flowId: 'flow-123', status: 'active' }
    } as any);

    await view.show('sess-123');

    // Simulate submit
    const messageHandler = vi.mocked(mockPanel.webview.onDidReceiveMessage).mock.calls[0][0];
    await messageHandler({
      command: 'submit',
      data: {
        problemDescription: 'Fix the bug',
        preset: 'balanced'
      }
    });

    // Should call orchestration service
    expect(mockOrchestrationService.startOrchestration).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: 'sess-123',
        problemDescription: 'Fix the bug',
        modelConfig: { temperature: 0.7, maxTokens: 4000 },
        providers: expect.objectContaining({
          plan: { vendor: 'anthropic', name: 'claude-3-5-sonnet' },
          decision: { vendor: 'anthropic', name: 'claude-3-5-sonnet' },
          patch: { vendor: 'anthropic', name: 'claude-3-5-sonnet' }
        })
      })
    );
  });

  it('should use WorkspaceContextBuilder.build for content reads (not direct fs)', async () => {
    const mockPanel = {
      webview: {
        html: '',
        onDidReceiveMessage: vi.fn(),
        postMessage: vi.fn(),
        asWebviewUri: vi.fn((uri) => uri),
        cspSource: 'vscode-resource:'
      },
      onDidDispose: vi.fn(),
      reveal: vi.fn(),
      dispose: vi.fn()
    };

    vi.mocked(vscode.window.createWebviewPanel).mockReturnValue(mockPanel as any);
    (vscode.workspace as any).workspaceFolders = [
      { uri: { fsPath: '/workspace' } } as any
    ];

    vi.mocked(mockWorkspaceContextBuilder.build).mockResolvedValue({
      ok: true,
      data: {
        files: [{ path: 'a.ts', content: 'test', language: 'typescript' }]
      }
    } as any);

    vi.mocked(mockOrchestrationService.startOrchestration).mockResolvedValue({
      ok: true,
      data: { flowId: 'flow-123', status: 'active' }
    } as any);

    await view.show('sess-123');

    // Simulate submit
    const messageHandler = vi.mocked(mockPanel.webview.onDidReceiveMessage).mock.calls[0][0];
    await messageHandler({
      command: 'submit',
      data: {
        problemDescription: 'Fix the bug',
        preset: 'balanced'
      }
    });

    // Should call WorkspaceContextBuilder.build (not filesystem directly)
    expect(mockWorkspaceContextBuilder.build).toHaveBeenCalled();

    // Filesystem readFileAsString should NOT be called directly by view
    expect(mockFilesystem.readFileAsString).not.toHaveBeenCalled();
  });

  it('should generate HTML with CSP nonce (ORC-CSP-NONCE-1)', async () => {
    const mockPanel = {
      webview: {
        html: '',
        onDidReceiveMessage: vi.fn(),
        postMessage: vi.fn(),
        asWebviewUri: vi.fn((uri) => uri.toString()),
        cspSource: 'vscode-resource:'
      },
      onDidDispose: vi.fn(),
      reveal: vi.fn()
    };

    vi.mocked(vscode.window.createWebviewPanel).mockReturnValue(mockPanel as any);

    await view.show('sess-123');

    const html = mockPanel.webview.html;

    // Should contain CSP meta tag
    expect(html).toContain('Content-Security-Policy');
    expect(html).toContain("default-src 'none'");
    expect(html).toContain('script-src \'nonce-');

    // Should contain nonce attribute on script tag
    expect(html).toMatch(/<script nonce="[^"]+" src="/);
  });

  it('should include context-size-display element in HTML template', async () => {
    const mockPanel = {
      webview: {
        html: '',
        onDidReceiveMessage: vi.fn(),
        postMessage: vi.fn(),
        asWebviewUri: vi.fn((uri) => uri.toString()),
        cspSource: 'vscode-resource:'
      },
      onDidDispose: vi.fn(),
      reveal: vi.fn()
    };

    vi.mocked(vscode.window.createWebviewPanel).mockReturnValue(mockPanel as any);

    await view.show('sess-123');

    const html = mockPanel.webview.html;
    // WBS 15.2.5: HTML template must include context size display elements
    expect(html).toContain('context-size-display');
    expect(html).toContain('context-size-summary');
    expect(html).toContain('context-size-warning');
  });

  it('should call WorkspaceContextBuilder.build with workspace root and active editor path', async () => {
    const mockPanel = {
      webview: {
        html: '',
        onDidReceiveMessage: vi.fn(),
        postMessage: vi.fn(),
        asWebviewUri: vi.fn((uri) => uri),
        cspSource: 'vscode-resource:'
      },
      onDidDispose: vi.fn(),
      reveal: vi.fn(),
      dispose: vi.fn()
    };

    vi.mocked(vscode.window.createWebviewPanel).mockReturnValue(mockPanel as any);
    (vscode.workspace as any).workspaceFolders = [
      { uri: { fsPath: '/workspace' } } as any
    ];

    // Set up active text editor (WBS 15.2.3: DIP boundary — view passes fsPath by value)
    (vscode.window as any).activeTextEditor = {
      document: {
        uri: { fsPath: '/workspace/active-file.ts' }
      }
    };

    vi.mocked(mockWorkspaceContextBuilder.build).mockResolvedValue({
      ok: true,
      data: { files: [] }
    } as any);

    vi.mocked(mockOrchestrationService.startOrchestration).mockResolvedValue({
      ok: true,
      data: { flowId: 'flow-123', status: 'active' }
    } as any);

    await view.show('sess-123');

    const messageHandler = vi.mocked(mockPanel.webview.onDidReceiveMessage).mock.calls[0][0];
    await messageHandler({
      command: 'submit',
      data: {
        problemDescription: 'Fix the bug',
        preset: 'balanced'
      }
    });

    // WBS 15.2.4: build() called with workspace root as first arg
    expect(mockWorkspaceContextBuilder.build).toHaveBeenCalledWith(
      '/workspace',
      '/workspace/active-file.ts'
    );

    // Clean up
    (vscode.window as any).activeTextEditor = undefined;
  });
});
