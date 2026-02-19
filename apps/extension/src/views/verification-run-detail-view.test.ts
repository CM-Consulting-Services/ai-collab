/**
 * Tests for VerificationRunDetailView and renderOutputSection
 *
 * Verifies:
 * - Metadata rendering (runId, sessionId, state, timestamps)
 * - Truncation badge driven by output.truncated (Law 2)
 * - Per-command output sections (stdout, stderr, exit code, duration)
 * - Error HTML for API failures (Law 4)
 * - Refresh triggers new API call (Law 3)
 *
 * WBS 18.2.x
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as vscode from 'vscode';
import type { RunResultType } from '@ai-collab/protocol';
import type { ApiResult } from '../api/errors.js';
import type { VerificationRunClient } from '../api/verification-run-client.js';
import {
  renderOutputSection,
  getDetailStyles,
  VerificationRunDetailView,
} from './verification-run-detail-view.js';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const SESSION_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const RUN_ID = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

function makeRun(overrides: Partial<RunResultType> = {}): RunResultType {
  return {
    sessionId: SESSION_ID,
    decisionArtifactId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    runId: RUN_ID,
    state: 'success',
    commands: ['npm test'],
    outputs: [
      {
        command: 'npm test',
        exitCode: 0,
        stdout: 'All tests passed.',
        stderr: '',
        durationMs: 3200,
        truncated: false,
      },
    ],
    startedAt: '2026-02-19T10:00:00.000Z',
    completedAt: '2026-02-19T10:00:03.200Z',
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Mock client
// ---------------------------------------------------------------------------

function createMockRunClient(
  runsByRunId: Record<string, ApiResult<RunResultType>> = {}
): VerificationRunClient {
  return {
    getRun: vi.fn(async (runId: string) => {
      return (
        runsByRunId[runId] ?? {
          ok: false,
          error: { errorCode: 'RUN_NOT_FOUND', message: `Run ${runId} not found` },
        }
      );
    }),
    listRunsForSession: vi.fn(),
    listRunsForDecision: vi.fn(),
  } as unknown as VerificationRunClient;
}

function createMockPanel() {
  return {
    reveal: vi.fn(),
    dispose: vi.fn(),
    onDidDispose: vi.fn(),
    title: '' as string,
    webview: {
      html: '' as string,
      cspSource: 'vscode-resource:',
      asWebviewUri: vi.fn((uri: vscode.Uri) =>
        vscode.Uri.parse(`vscode-webview://${uri.path}`)
      ),
      onDidReceiveMessage: vi.fn(),
    },
  };
}

// ---------------------------------------------------------------------------
// renderOutputSection tests
// ---------------------------------------------------------------------------

describe('renderOutputSection', () => {
  it('renders command text', () => {
    const output: RunResultType['outputs'][number] = {
      command: 'npm test',
      exitCode: 0,
      stdout: 'passed',
      stderr: '',
      durationMs: 1000,
    };
    const html = renderOutputSection(output);
    expect(html).toContain('npm test');
  });

  it('renders exit code 0 with success class', () => {
    const output: RunResultType['outputs'][number] = {
      command: 'npm test',
      exitCode: 0,
      stdout: 'ok',
      stderr: '',
      durationMs: 100,
    };
    const html = renderOutputSection(output);
    expect(html).toContain('exit-success');
    expect(html).toContain('exit 0');
  });

  it('renders non-zero exit code with failure class', () => {
    const output: RunResultType['outputs'][number] = {
      command: 'npm test',
      exitCode: 1,
      stdout: '',
      stderr: 'failed',
      durationMs: 100,
    };
    const html = renderOutputSection(output);
    expect(html).toContain('exit-failure');
    expect(html).toContain('exit 1');
  });

  it('renders duration in milliseconds', () => {
    const output: RunResultType['outputs'][number] = {
      command: 'ls',
      exitCode: 0,
      stdout: '',
      stderr: '',
      durationMs: 42,
    };
    const html = renderOutputSection(output);
    expect(html).toContain('42ms');
  });

  it('renders truncation badge when truncated is true (Law 2)', () => {
    const output: RunResultType['outputs'][number] = {
      command: 'npm build',
      exitCode: 0,
      stdout: 'A'.repeat(100),
      stderr: '',
      durationMs: 5000,
      truncated: true,  // Law 2: driven by protocol field, not string length
    };
    const html = renderOutputSection(output);
    expect(html).toContain('truncation-badge');
    expect(html).toContain('Truncated');
  });

  it('does NOT render truncation badge when truncated is false (Law 2)', () => {
    const output: RunResultType['outputs'][number] = {
      command: 'npm test',
      exitCode: 0,
      stdout: 'A'.repeat(100),  // Long output but truncated=false
      stderr: '',
      durationMs: 1000,
      truncated: false,
    };
    const html = renderOutputSection(output);
    // Law 2: truncation must NOT be inferred from string length
    expect(html).not.toContain('truncation-badge');
  });

  it('does NOT render truncation badge when truncated is undefined', () => {
    const output: RunResultType['outputs'][number] = {
      command: 'npm test',
      exitCode: 0,
      stdout: 'short output',
      stderr: '',
      durationMs: 100,
      // truncated is optional — absence means not truncated
    };
    const html = renderOutputSection(output);
    expect(html).not.toContain('truncation-badge');
  });

  it('renders stdout block when stdout is non-empty', () => {
    const output: RunResultType['outputs'][number] = {
      command: 'echo hello',
      exitCode: 0,
      stdout: 'hello world',
      stderr: '',
      durationMs: 5,
    };
    const html = renderOutputSection(output);
    expect(html).toContain('hello world');
    expect(html).toContain('stdout');
  });

  it('renders stderr block when stderr is non-empty', () => {
    const output: RunResultType['outputs'][number] = {
      command: 'npm test',
      exitCode: 1,
      stdout: '',
      stderr: 'Error: test failed',
      durationMs: 50,
    };
    const html = renderOutputSection(output);
    expect(html).toContain('Error: test failed');
    expect(html).toContain('stderr');
    expect(html).toContain('output-stderr');
  });

  it('does NOT render stdout block when stdout is empty', () => {
    const output: RunResultType['outputs'][number] = {
      command: 'cmd',
      exitCode: 0,
      stdout: '',
      stderr: '',
      durationMs: 10,
    };
    const html = renderOutputSection(output);
    // No stdout pre block
    expect(html).not.toContain('>stdout<');
  });

  it('escapes HTML in stdout to prevent XSS', () => {
    const output: RunResultType['outputs'][number] = {
      command: 'cmd',
      exitCode: 0,
      stdout: '<script>alert("xss")</script>',
      stderr: '',
      durationMs: 10,
    };
    const html = renderOutputSection(output);
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('escapes HTML in command text to prevent XSS', () => {
    const output: RunResultType['outputs'][number] = {
      command: 'echo <dangerous>',
      exitCode: 0,
      stdout: '',
      stderr: '',
      durationMs: 5,
    };
    const html = renderOutputSection(output);
    expect(html).not.toContain('<dangerous>');
    expect(html).toContain('&lt;dangerous&gt;');
  });
});

// ---------------------------------------------------------------------------
// getDetailStyles tests
// ---------------------------------------------------------------------------

describe('getDetailStyles', () => {
  it('returns a non-empty CSS string', () => {
    const styles = getDetailStyles();
    expect(typeof styles).toBe('string');
    expect(styles.length).toBeGreaterThan(0);
  });

  it('includes all run state badge classes', () => {
    const styles = getDetailStyles();
    expect(styles).toContain('.run-state-queued');
    expect(styles).toContain('.run-state-running');
    expect(styles).toContain('.run-state-success');
    expect(styles).toContain('.run-state-failure');
    expect(styles).toContain('.run-state-timeout');
    expect(styles).toContain('.run-state-cancelled');
  });

  it('includes truncation-badge class', () => {
    const styles = getDetailStyles();
    expect(styles).toContain('.truncation-badge');
  });
});

// ---------------------------------------------------------------------------
// VerificationRunDetailView tests
// ---------------------------------------------------------------------------

describe('VerificationRunDetailView', () => {
  let mockOutputChannel: { appendLine: ReturnType<typeof vi.fn> };
  let mockExtensionUri: vscode.Uri;
  let mockPanel: ReturnType<typeof createMockPanel>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockOutputChannel = { appendLine: vi.fn() };
    mockExtensionUri = vscode.Uri.file('/extension/root');
    mockPanel = createMockPanel();

    vi.mocked(vscode.window.createWebviewPanel).mockReturnValue(mockPanel as any);
  });

  it('opens a webview panel and renders run HTML on show()', () => {
    const mockClient = createMockRunClient();
    const view = new VerificationRunDetailView(
      mockClient,
      mockExtensionUri,
      mockOutputChannel as any
    );
    const run = makeRun();

    view.show(run);

    expect(vscode.window.createWebviewPanel).toHaveBeenCalledTimes(1);
    expect(mockPanel.webview.html).toContain(RUN_ID);
    expect(mockPanel.webview.html).toContain('success');
  });

  it('renders run metadata in HTML', () => {
    const mockClient = createMockRunClient();
    const view = new VerificationRunDetailView(
      mockClient,
      mockExtensionUri,
      mockOutputChannel as any
    );
    const run = makeRun();

    view.show(run);

    expect(mockPanel.webview.html).toContain(SESSION_ID);
    expect(mockPanel.webview.html).toContain('2026-02-19T10:00:00.000Z');
  });

  it('renders truncation badge in HTML when output.truncated is true (Law 2)', () => {
    const mockClient = createMockRunClient();
    const view = new VerificationRunDetailView(
      mockClient,
      mockExtensionUri,
      mockOutputChannel as any
    );
    const run = makeRun({
      outputs: [
        {
          command: 'npm test',
          exitCode: 0,
          stdout: 'output',
          stderr: '',
          durationMs: 100,
          truncated: true,  // Law 2: from protocol, not inferred
        },
      ],
    });

    view.show(run);

    expect(mockPanel.webview.html).toContain('truncation-badge');
    expect(mockPanel.webview.html).toContain('Truncated');
  });

  it('does NOT render truncation badge when output.truncated is false (Law 2)', () => {
    const mockClient = createMockRunClient();
    const view = new VerificationRunDetailView(
      mockClient,
      mockExtensionUri,
      mockOutputChannel as any
    );
    const run = makeRun({
      outputs: [
        {
          command: 'npm test',
          exitCode: 0,
          stdout: 'A'.repeat(5000),  // long but not truncated per protocol
          stderr: '',
          durationMs: 100,
          truncated: false,
        },
      ],
    });

    view.show(run);

    // Law 2: truncation must not be inferred from string length.
    // Note: The CSS class `.truncation-badge` may appear in inline styles.
    // We check that the badge ELEMENT (with the warning icon and text) is absent.
    expect(mockPanel.webview.html).not.toContain('⚠ Truncated');
  });

  it('renders error banner when run has errorCode', () => {
    const mockClient = createMockRunClient();
    const view = new VerificationRunDetailView(
      mockClient,
      mockExtensionUri,
      mockOutputChannel as any
    );
    const run = makeRun({
      state: 'failure',
      errorCode: 'POLICY_DENIED',
    });

    view.show(run);

    expect(mockPanel.webview.html).toContain('error-banner');
    expect(mockPanel.webview.html).toContain('POLICY_DENIED');
  });

  it('calls getRun on refresh (Law 3: new API call)', async () => {
    const run = makeRun();
    const mockClient = createMockRunClient({
      [RUN_ID]: { ok: true, data: run },
    });
    const view = new VerificationRunDetailView(
      mockClient,
      mockExtensionUri,
      mockOutputChannel as any
    );

    // Open panel first
    view.show(run);

    // Refresh — must issue new API call
    await view.refresh(RUN_ID);

    expect(mockClient.getRun).toHaveBeenCalledWith(RUN_ID);
    expect(mockClient.getRun).toHaveBeenCalledTimes(1);
  });

  it('renders error HTML on refresh failure (Law 4: structured error display)', async () => {
    const mockClient = createMockRunClient({
      [RUN_ID]: {
        ok: false,
        error: { errorCode: 'RUN_NOT_FOUND', message: 'Run not found' },
      },
    });
    const view = new VerificationRunDetailView(
      mockClient,
      mockExtensionUri,
      mockOutputChannel as any
    );

    // Open panel
    view.show(makeRun());
    // Refresh with a failing run
    await view.refresh(RUN_ID);

    expect(mockPanel.webview.html).toContain('RUN_NOT_FOUND');
    expect(mockPanel.webview.html).toContain('Run not found');
    expect(mockPanel.webview.html).toContain('retrieval-error');
    expect(mockOutputChannel.appendLine).toHaveBeenCalledWith(
      expect.stringContaining('Run not found')
    );
  });

  it('reuses existing panel on second show() call', () => {
    const mockClient = createMockRunClient();
    const view = new VerificationRunDetailView(
      mockClient,
      mockExtensionUri,
      mockOutputChannel as any
    );

    view.show(makeRun());
    view.show(makeRun());

    // Panel should only be created once; second call reveals the existing panel
    expect(vscode.window.createWebviewPanel).toHaveBeenCalledTimes(1);
    expect(mockPanel.reveal).toHaveBeenCalledTimes(1);
  });
});
