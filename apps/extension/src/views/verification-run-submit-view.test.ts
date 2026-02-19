import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Mock } from 'vitest';

// ---------------------------------------------------------------------------
// Mock vscode before importing the module under test
// ---------------------------------------------------------------------------
vi.mock('vscode', () => {
  return {
    window: {
      createWebviewPanel: vi.fn(),
    },
    ViewColumn: { One: 1 },
    Uri: {
      joinPath: vi.fn(),
    },
  };
}, { virtual: true });

import * as vscode from 'vscode';
import { VerificationRunSubmitView, type SubmitState } from './verification-run-submit-view.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeWebview() {
  const listeners: Array<(msg: unknown) => void> = [];
  return {
    html: '',
    onDidReceiveMessage: vi.fn((cb: (msg: unknown) => void) => {
      listeners.push(cb);
      return { dispose: vi.fn() };
    }),
    postMessage: vi.fn(),
    _listeners: listeners,
    _fire: async (msg: unknown) => {
      for (const cb of listeners) await cb(msg);
    },
  };
}

function makePanel(webview: ReturnType<typeof makeWebview>) {
  const disposeListeners: Array<() => void> = [];
  return {
    webview,
    reveal: vi.fn(),
    dispose: vi.fn(),
    onDidDispose: vi.fn((cb: () => void) => {
      disposeListeners.push(cb);
      return { dispose: vi.fn() };
    }),
    _disposeListeners: disposeListeners,
    _triggerDispose: () => { for (const cb of disposeListeners) cb(); },
  };
}

function makeHttpClient(result: { ok: boolean; data?: unknown; error?: unknown }) {
  return {
    post: vi.fn().mockResolvedValue(result),
    get: vi.fn(),
  };
}

function makeOutputChannel() {
  return { appendLine: vi.fn() };
}

const SESSION_ID = 'session-uuid-0001';
const ARTIFACT_ID = '123e4567-e89b-12d3-a456-426614174000';
const ARTIFACT_VERSION = 3;

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('VerificationRunSubmitView', () => {
  let webview: ReturnType<typeof makeWebview>;
  let panel: ReturnType<typeof makePanel>;
  let createWebviewPanelMock: Mock;

  beforeEach(() => {
    vi.clearAllMocks();
    webview = makeWebview();
    panel = makePanel(webview);
    createWebviewPanelMock = (vscode.window.createWebviewPanel as Mock);
    createWebviewPanelMock.mockReturnValue(panel);
  });

  // -------------------------------------------------------------------------
  // renderHtml
  // -------------------------------------------------------------------------

  describe('renderHtml', () => {
    it('renders idle state with submit button enabled', () => {
      const http = makeHttpClient({ ok: true });
      const view = new VerificationRunSubmitView(
        {} as vscode.Uri,
        http as any,
        makeOutputChannel() as any
      );
      const html = view.renderHtml(
        { cspSource: 'vscode-resource:' } as unknown as vscode.Webview,
        SESSION_ID,
        ARTIFACT_ID,
        ARTIFACT_VERSION
      );
      expect(html).toContain('Submit Verification Run');
      expect(html).toContain(SESSION_ID);
      expect(html).toContain(ARTIFACT_ID);
      expect(html).toContain(String(ARTIFACT_VERSION));
      // Submit button should not be disabled in idle state
      expect(html).not.toMatch(/submit-btn[^>]*disabled/);
    });

    it('escapes HTML special characters in session ID', () => {
      const http = makeHttpClient({ ok: true });
      const view = new VerificationRunSubmitView(
        {} as vscode.Uri,
        http as any,
        makeOutputChannel() as any
      );
      const dangerousId = '<script>alert(1)</script>';
      const html = view.renderHtml(
        { cspSource: 'vscode-resource:' } as unknown as vscode.Webview,
        dangerousId,
        ARTIFACT_ID,
        ARTIFACT_VERSION
      );
      expect(html).not.toContain('<script>alert(1)</script>');
      expect(html).toContain('&lt;script&gt;');
    });

    it('contains CSP meta tag', () => {
      const http = makeHttpClient({ ok: true });
      const view = new VerificationRunSubmitView(
        {} as vscode.Uri,
        http as any,
        makeOutputChannel() as any
      );
      const html = view.renderHtml(
        { cspSource: 'vscode-resource:' } as unknown as vscode.Webview,
        SESSION_ID,
        ARTIFACT_ID,
        ARTIFACT_VERSION
      );
      expect(html).toContain('Content-Security-Policy');
    });
  });

  // -------------------------------------------------------------------------
  // show()
  // -------------------------------------------------------------------------

  describe('show()', () => {
    it('creates a webview panel on first call', async () => {
      const http = makeHttpClient({ ok: true });
      const view = new VerificationRunSubmitView(
        {} as vscode.Uri,
        http as any,
        makeOutputChannel() as any
      );
      await view.show(SESSION_ID, ARTIFACT_ID, ARTIFACT_VERSION);
      expect(createWebviewPanelMock).toHaveBeenCalledOnce();
      expect(createWebviewPanelMock).toHaveBeenCalledWith(
        'aiCollabVerificationRunSubmit',
        'Submit Verification Run',
        vscode.ViewColumn.One,
        expect.objectContaining({ enableScripts: true })
      );
    });

    it('reveals existing panel on second call', async () => {
      const http = makeHttpClient({ ok: true });
      const view = new VerificationRunSubmitView(
        {} as vscode.Uri,
        http as any,
        makeOutputChannel() as any
      );
      await view.show(SESSION_ID, ARTIFACT_ID, ARTIFACT_VERSION);
      await view.show(SESSION_ID, ARTIFACT_ID, ARTIFACT_VERSION);
      expect(createWebviewPanelMock).toHaveBeenCalledOnce();
      expect(panel.reveal).toHaveBeenCalledOnce();
    });

    it('sets initial HTML on the webview', async () => {
      const http = makeHttpClient({ ok: true });
      const view = new VerificationRunSubmitView(
        {} as vscode.Uri,
        http as any,
        makeOutputChannel() as any
      );
      await view.show(SESSION_ID, ARTIFACT_ID, ARTIFACT_VERSION);
      expect(webview.html).toContain('Submit Verification Run');
    });
  });

  // -------------------------------------------------------------------------
  // Message handling — happy path (submitVerificationRun)
  // -------------------------------------------------------------------------

  describe('submitVerificationRun message handling', () => {
    it('transitions to submitted state on successful API call', async () => {
      const runId = '99999999-aaaa-bbbb-cccc-000000000001';
      const http = makeHttpClient({
        ok: true,
        data: {
          sessionId: SESSION_ID,
          decisionArtifactId: ARTIFACT_ID,
          runId,
          state: 'success',
          commands: ['npm test'],
          outputs: [{ command: 'npm test', exitCode: 0, stdout: '', stderr: '', durationMs: 100 }],
          startedAt: '2026-02-19T10:00:00.000Z',
        },
      });
      const view = new VerificationRunSubmitView(
        {} as vscode.Uri,
        http as any,
        makeOutputChannel() as any
      );
      await view.show(SESSION_ID, ARTIFACT_ID, ARTIFACT_VERSION);

      await webview._fire({
        command: 'submitVerificationRun',
        data: {
          decisionArtifactId: ARTIFACT_ID,
          decisionVersion: ARTIFACT_VERSION,
          commands: ['npm test'],
        },
      });

      expect(http.post).toHaveBeenCalledOnce();
      expect(webview.html).toContain('Run submitted successfully');
      expect(webview.html).toContain(runId);
    });

    it('passes correct payload to http.post', async () => {
      const runId = '99999999-aaaa-bbbb-cccc-000000000002';
      const http = makeHttpClient({
        ok: true,
        data: {
          sessionId: SESSION_ID,
          decisionArtifactId: ARTIFACT_ID,
          runId,
          state: 'success',
          commands: ['npm test'],
          outputs: [],
          startedAt: '2026-02-19T10:00:00.000Z',
        },
      });
      const view = new VerificationRunSubmitView(
        {} as vscode.Uri,
        http as any,
        makeOutputChannel() as any
      );
      await view.show(SESSION_ID, ARTIFACT_ID, ARTIFACT_VERSION);

      await webview._fire({
        command: 'submitVerificationRun',
        data: {
          decisionArtifactId: ARTIFACT_ID,
          decisionVersion: ARTIFACT_VERSION,
          commands: ['npm test', 'npm run lint'],
          timeoutMs: 30000,
        },
      });

      expect(http.post).toHaveBeenCalledWith(
        '/runs',
        expect.objectContaining({
          sessionId: SESSION_ID,
          decisionArtifactId: ARTIFACT_ID,
          decisionVersion: ARTIFACT_VERSION,
          commands: ['npm test', 'npm run lint'],
          timeoutMs: 30000,
        }),
        expect.anything()
      );
    });

    it('injects sessionId from extension host (not from webview message)', async () => {
      const runId = '99999999-aaaa-bbbb-cccc-000000000003';
      const http = makeHttpClient({
        ok: true,
        data: {
          sessionId: SESSION_ID,
          decisionArtifactId: ARTIFACT_ID,
          runId,
          state: 'success',
          commands: ['npm test'],
          outputs: [],
          startedAt: '2026-02-19T10:00:00.000Z',
        },
      });
      const view = new VerificationRunSubmitView(
        {} as vscode.Uri,
        http as any,
        makeOutputChannel() as any
      );
      await view.show(SESSION_ID, ARTIFACT_ID, ARTIFACT_VERSION);

      // Webview message does NOT include sessionId
      await webview._fire({
        command: 'submitVerificationRun',
        data: {
          decisionArtifactId: ARTIFACT_ID,
          decisionVersion: ARTIFACT_VERSION,
          commands: ['npm test'],
        },
      });

      const callArgs = (http.post as Mock).mock.calls[0];
      expect(callArgs[1]).toHaveProperty('sessionId', SESSION_ID);
    });
  });

  // -------------------------------------------------------------------------
  // Message handling — error path
  // -------------------------------------------------------------------------

  describe('error handling', () => {
    it('transitions to error state on API failure', async () => {
      const http = makeHttpClient({
        ok: false,
        error: {
          errorCode: 'POLICY_DENIED',
          message: 'Command not in allowlist',
          statusCode: 403,
        },
      });
      const view = new VerificationRunSubmitView(
        {} as vscode.Uri,
        http as any,
        makeOutputChannel() as any
      );
      await view.show(SESSION_ID, ARTIFACT_ID, ARTIFACT_VERSION);

      await webview._fire({
        command: 'submitVerificationRun',
        data: {
          decisionArtifactId: ARTIFACT_ID,
          decisionVersion: ARTIFACT_VERSION,
          commands: ['rm -rf /'],
        },
      });

      expect(webview.html).toContain('error-banner');
      expect(webview.html).toContain('Submit Verification Run failed');
    });

    it('ignores malformed messages without crashing', async () => {
      const http = makeHttpClient({ ok: true });
      const output = makeOutputChannel();
      const view = new VerificationRunSubmitView(
        {} as vscode.Uri,
        http as any,
        output as any
      );
      await view.show(SESSION_ID, ARTIFACT_ID, ARTIFACT_VERSION);

      // Completely invalid message
      await webview._fire('not-an-object');

      expect(http.post).not.toHaveBeenCalled();
      expect(output.appendLine).toHaveBeenCalledWith(
        expect.stringContaining('Invalid message')
      );
    });

    it('ignores submitVerificationRun with missing commands', async () => {
      const http = makeHttpClient({ ok: true });
      const output = makeOutputChannel();
      const view = new VerificationRunSubmitView(
        {} as vscode.Uri,
        http as any,
        output as any
      );
      await view.show(SESSION_ID, ARTIFACT_ID, ARTIFACT_VERSION);

      await webview._fire({
        command: 'submitVerificationRun',
        data: {
          decisionArtifactId: ARTIFACT_ID,
          decisionVersion: ARTIFACT_VERSION,
          // commands omitted
        },
      });

      expect(http.post).not.toHaveBeenCalled();
      expect(output.appendLine).toHaveBeenCalledWith(
        expect.stringContaining('Invalid message')
      );
    });
  });

  // -------------------------------------------------------------------------
  // Cancel message
  // -------------------------------------------------------------------------

  describe('cancel command', () => {
    it('disposes the panel when cancel command is received', async () => {
      const http = makeHttpClient({ ok: true });
      const view = new VerificationRunSubmitView(
        {} as vscode.Uri,
        http as any,
        makeOutputChannel() as any
      );
      await view.show(SESSION_ID, ARTIFACT_ID, ARTIFACT_VERSION);

      await webview._fire({ command: 'cancel' });

      expect(panel.dispose).toHaveBeenCalled();
    });
  });

  // -------------------------------------------------------------------------
  // dispose()
  // -------------------------------------------------------------------------

  describe('dispose()', () => {
    it('disposes the panel and resets state', async () => {
      const http = makeHttpClient({ ok: true });
      const view = new VerificationRunSubmitView(
        {} as vscode.Uri,
        http as any,
        makeOutputChannel() as any
      );
      await view.show(SESSION_ID, ARTIFACT_ID, ARTIFACT_VERSION);

      view.dispose();

      expect(panel.dispose).toHaveBeenCalled();
    });
  });
});

// ---------------------------------------------------------------------------
// parseWebviewMessage — submitVerificationRun variant (Law 2 coverage)
// ---------------------------------------------------------------------------

describe('parseWebviewMessage — submitVerificationRun guard', () => {
  // Import parseWebviewMessage directly to test the guard in isolation
  // (avoiding the view instantiation overhead for pure message parsing tests)
  let parseWebviewMessage: typeof import('../types/webview-message.js').parseWebviewMessage;

  beforeEach(async () => {
    const mod = await import('../types/webview-message.js');
    parseWebviewMessage = mod.parseWebviewMessage;
  });

  it('accepts a valid submitVerificationRun message', () => {
    const result = parseWebviewMessage({
      command: 'submitVerificationRun',
      data: {
        decisionArtifactId: '123e4567-e89b-12d3-a456-426614174000',
        decisionVersion: 2,
        commands: ['npm test'],
      },
    });
    expect(result).toEqual({
      command: 'submitVerificationRun',
      data: {
        decisionArtifactId: '123e4567-e89b-12d3-a456-426614174000',
        decisionVersion: 2,
        commands: ['npm test'],
        timeoutMs: undefined,
      },
    });
  });

  it('accepts a valid message with timeoutMs', () => {
    const result = parseWebviewMessage({
      command: 'submitVerificationRun',
      data: {
        decisionArtifactId: '123e4567-e89b-12d3-a456-426614174000',
        decisionVersion: 1,
        commands: ['npm test', 'npm run lint'],
        timeoutMs: 60000,
      },
    });
    if ('error' in result) throw new Error(`Expected success but got error: ${result.error}`);
    expect(result.command).toBe('submitVerificationRun');
    expect(result.data.timeoutMs).toBe(60000);
  });

  it('rejects when data is absent', () => {
    const result = parseWebviewMessage({ command: 'submitVerificationRun' });
    expect(result).toHaveProperty('error');
    if (!('error' in result)) throw new Error('Expected error');
    expect(result.error).toContain('must have data object');
  });

  it('rejects when decisionArtifactId is not a UUID', () => {
    const result = parseWebviewMessage({
      command: 'submitVerificationRun',
      data: {
        decisionArtifactId: 'not-a-uuid',
        decisionVersion: 1,
        commands: ['npm test'],
      },
    });
    expect(result).toHaveProperty('error');
    if (!('error' in result)) throw new Error('Expected error');
    expect(result.error).toContain('valid UUID');
  });

  it('rejects when decisionVersion is zero', () => {
    const result = parseWebviewMessage({
      command: 'submitVerificationRun',
      data: {
        decisionArtifactId: '123e4567-e89b-12d3-a456-426614174000',
        decisionVersion: 0,
        commands: ['npm test'],
      },
    });
    expect(result).toHaveProperty('error');
    if (!('error' in result)) throw new Error('Expected error');
    expect(result.error).toContain('positive integer');
  });

  it('rejects when commands array is empty', () => {
    const result = parseWebviewMessage({
      command: 'submitVerificationRun',
      data: {
        decisionArtifactId: '123e4567-e89b-12d3-a456-426614174000',
        decisionVersion: 1,
        commands: [],
      },
    });
    expect(result).toHaveProperty('error');
    if (!('error' in result)) throw new Error('Expected error');
    expect(result.error).toContain('1 to 10');
  });

  it('rejects when commands array has more than 10 entries', () => {
    const result = parseWebviewMessage({
      command: 'submitVerificationRun',
      data: {
        decisionArtifactId: '123e4567-e89b-12d3-a456-426614174000',
        decisionVersion: 1,
        commands: Array(11).fill('npm test'),
      },
    });
    expect(result).toHaveProperty('error');
    if (!('error' in result)) throw new Error('Expected error');
    expect(result.error).toContain('1 to 10');
  });

  it('rejects when a command entry is empty string', () => {
    const result = parseWebviewMessage({
      command: 'submitVerificationRun',
      data: {
        decisionArtifactId: '123e4567-e89b-12d3-a456-426614174000',
        decisionVersion: 1,
        commands: ['npm test', ''],
      },
    });
    expect(result).toHaveProperty('error');
    if (!('error' in result)) throw new Error('Expected error');
    expect(result.error).toContain('non-empty string');
  });

  it('rejects when timeoutMs is out of range', () => {
    const result = parseWebviewMessage({
      command: 'submitVerificationRun',
      data: {
        decisionArtifactId: '123e4567-e89b-12d3-a456-426614174000',
        decisionVersion: 1,
        commands: ['npm test'],
        timeoutMs: 500, // below 1000
      },
    });
    expect(result).toHaveProperty('error');
    if (!('error' in result)) throw new Error('Expected error');
    expect(result.error).toContain('1000');
  });

  it('rejects when timeoutMs is above 300000', () => {
    const result = parseWebviewMessage({
      command: 'submitVerificationRun',
      data: {
        decisionArtifactId: '123e4567-e89b-12d3-a456-426614174000',
        decisionVersion: 1,
        commands: ['npm test'],
        timeoutMs: 300001,
      },
    });
    expect(result).toHaveProperty('error');
    if (!('error' in result)) throw new Error('Expected error');
    expect(result.error).toContain('300000');
  });

  it('does not cast the raw payload (no typescript "as" bypass)', () => {
    // This is a structural test: parseWebviewMessage returns typed data
    // without casting — we verify the discriminant is the string literal
    const result = parseWebviewMessage({
      command: 'submitVerificationRun',
      data: {
        decisionArtifactId: '123e4567-e89b-12d3-a456-426614174000',
        decisionVersion: 1,
        commands: ['npm test'],
      },
    });
    if ('error' in result) throw new Error('Expected success');
    // TypeScript discriminant guard works:
    if (result.command === 'submitVerificationRun') {
      expect(result.data.commands).toEqual(['npm test']);
    } else {
      throw new Error('Expected submitVerificationRun command');
    }
  });
});
