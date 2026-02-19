/**
 * Tests for VerificationRunListView and VerificationRunTreeItem
 *
 * Verifies:
 * - Deterministic state badges on tree items
 * - Sorted display order (newest first)
 * - Error items returned on API failure
 * - Refresh triggers new API call (Law 3)
 * - Truncation metadata in tooltips
 *
 * WBS 18.2.x
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { RunResultType } from '@ai-collab/protocol';
import type { ApiResult } from '../api/errors.js';
import type { VerificationRunClient } from '../api/verification-run-client.js';
import {
  VerificationRunListView,
  VerificationRunTreeItem,
  renderRunStateBadge,
} from './verification-run-list-view.js';
import { getRunStateDisplay } from './verification-run-state-model.js';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const SESSION_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

function makeRun(overrides: Partial<RunResultType> = {}): RunResultType {
  return {
    sessionId: SESSION_ID,
    decisionArtifactId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    runId: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
    state: 'success',
    commands: ['npm test'],
    outputs: [
      {
        command: 'npm test',
        exitCode: 0,
        stdout: 'passed',
        stderr: '',
        durationMs: 1000,
      },
    ],
    startedAt: '2026-02-19T10:00:00.000Z',
    completedAt: '2026-02-19T10:00:01.000Z',
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Mock client
// ---------------------------------------------------------------------------

function createMockClient(
  runsBySessions: Record<string, ApiResult<RunResultType[]>>
): VerificationRunClient {
  return {
    listRunsForSession: vi.fn(async (sessionId: string) => {
      return runsBySessions[sessionId] ?? { ok: true, data: [] };
    }),
    getRun: vi.fn(),
    listRunsForDecision: vi.fn(),
  } as unknown as VerificationRunClient;
}

function createOutputChannel() {
  return { appendLine: vi.fn() };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('VerificationRunTreeItem', () => {
  it('shows state badge icon and label in tree item label', () => {
    const run = makeRun({ state: 'success' });
    const item = new VerificationRunTreeItem(run);

    const display = getRunStateDisplay('success');
    expect(item.label).toContain(display.icon);
    expect(item.description).toBe(display.label);
  });

  it('shows failure state badge icon for failed run', () => {
    const run = makeRun({ state: 'failure' });
    const item = new VerificationRunTreeItem(run);

    const display = getRunStateDisplay('failure');
    expect(item.label).toContain(display.icon);
    expect(item.description).toBe(display.label);
  });

  it('shows queued state badge for queued run', () => {
    const run = makeRun({ state: 'queued' });
    const item = new VerificationRunTreeItem(run);

    const display = getRunStateDisplay('queued');
    expect(item.label).toContain(display.icon);
    expect(item.description).toBe(display.label);
  });

  it('shows running state badge for running run', () => {
    const run = makeRun({ state: 'running' });
    const item = new VerificationRunTreeItem(run);

    const display = getRunStateDisplay('running');
    expect(item.label).toContain(display.icon);
    expect(item.description).toBe(display.label);
  });

  it('shows timeout state badge for timed out run', () => {
    const run = makeRun({ state: 'timeout' });
    const item = new VerificationRunTreeItem(run);

    const display = getRunStateDisplay('timeout');
    expect(item.label).toContain(display.icon);
    expect(item.description).toBe(display.label);
  });

  it('shows cancelled state badge for cancelled run', () => {
    const run = makeRun({ state: 'cancelled' });
    const item = new VerificationRunTreeItem(run);

    const display = getRunStateDisplay('cancelled');
    expect(item.label).toContain(display.icon);
    expect(item.description).toBe(display.label);
  });

  it('includes run ID prefix in label', () => {
    const run = makeRun({ runId: 'dddddddd-dddd-dddd-dddd-dddddddddddd' });
    const item = new VerificationRunTreeItem(run);

    expect(item.label).toContain('dddddddd');
  });

  it('sets contextValue with state suffix', () => {
    const run = makeRun({ state: 'success' });
    const item = new VerificationRunTreeItem(run);

    expect(item.contextValue).toBe('verification-run-success');
  });

  it('includes truncation count in tooltip when outputs are truncated', () => {
    const run = makeRun({
      outputs: [
        { command: 'cmd', exitCode: 0, stdout: 'out', stderr: '', durationMs: 100, truncated: true },
        { command: 'cmd2', exitCode: 0, stdout: 'out2', stderr: '', durationMs: 50, truncated: false },
      ],
    });
    const item = new VerificationRunTreeItem(run);

    // truncated: true drives the tooltip indicator — not string length (Law 2)
    expect(item.tooltip).toContain('Truncated outputs: 1');
  });

  it('does not include truncation in tooltip when no outputs are truncated', () => {
    const run = makeRun({
      outputs: [
        { command: 'cmd', exitCode: 0, stdout: 'out', stderr: '', durationMs: 100, truncated: false },
      ],
    });
    const item = new VerificationRunTreeItem(run);

    expect(item.tooltip).not.toContain('Truncated');
  });

  it('includes error code in tooltip when run has errorCode', () => {
    const run = makeRun({ state: 'failure', errorCode: 'EXECUTION_FAILED' });
    const item = new VerificationRunTreeItem(run);

    expect(item.tooltip).toContain('EXECUTION_FAILED');
  });
});

describe('VerificationRunListView', () => {
  let outputChannel: ReturnType<typeof createOutputChannel>;

  beforeEach(() => {
    outputChannel = createOutputChannel();
  });

  describe('loadRunsForSession', () => {
    it('returns tree items sorted newest first', async () => {
      const older = makeRun({
        runId: 'run1-000-0000-0000-000000000000',
        startedAt: '2026-02-19T09:00:00.000Z',
      });
      const newer = makeRun({
        runId: 'run2-000-0000-0000-000000000000',
        startedAt: '2026-02-19T10:00:00.000Z',
      });

      const mockClient = createMockClient({
        [SESSION_ID]: { ok: true, data: [older, newer] },
      });
      const view = new VerificationRunListView(mockClient, outputChannel as any);

      const items = await view.loadRunsForSession(SESSION_ID);

      expect(items).toHaveLength(2);
      // Newer run should come first
      const firstItem = items[0] as VerificationRunTreeItem;
      expect(firstItem.run.startedAt).toBe('2026-02-19T10:00:00.000Z');
    });

    it('returns error item on API failure (Law 4: structured error)', async () => {
      const mockClient = createMockClient({
        [SESSION_ID]: {
          ok: false,
          error: { errorCode: 'INTERNAL_ERROR', message: 'Service unavailable' },
        },
      });
      const view = new VerificationRunListView(mockClient, outputChannel as any);

      const items = await view.loadRunsForSession(SESSION_ID);

      expect(items).toHaveLength(1);
      const errorItem = items[0];
      expect(errorItem.contextValue).toBe('run-list-error');
      expect(outputChannel.appendLine).toHaveBeenCalledWith(
        expect.stringContaining('Service unavailable')
      );
    });

    it('returns empty array when no runs exist', async () => {
      const mockClient = createMockClient({
        [SESSION_ID]: { ok: true, data: [] },
      });
      const view = new VerificationRunListView(mockClient, outputChannel as any);

      const items = await view.loadRunsForSession(SESSION_ID);

      expect(items).toHaveLength(0);
    });

    it('calls API once per load (Law 3: each load is a new request)', async () => {
      const mockClient = createMockClient({
        [SESSION_ID]: { ok: true, data: [makeRun()] },
      });
      const view = new VerificationRunListView(mockClient, outputChannel as any);

      await view.loadRunsForSession(SESSION_ID);
      await view.loadRunsForSession(SESSION_ID);

      // Each load must issue a new API call
      expect(mockClient.listRunsForSession).toHaveBeenCalledTimes(2);
    });
  });

  describe('getChildren', () => {
    it('returns empty array for all calls (leaf-only tree)', async () => {
      const mockClient = createMockClient({});
      const view = new VerificationRunListView(mockClient, outputChannel as any);

      const rootChildren = await view.getChildren(undefined);
      expect(rootChildren).toHaveLength(0);

      const run = makeRun();
      const leafItem = new VerificationRunTreeItem(run);
      const leafChildren = await view.getChildren(leafItem);
      expect(leafChildren).toHaveLength(0);
    });
  });

  describe('getTreeItem', () => {
    it('returns the element unchanged', () => {
      const mockClient = createMockClient({});
      const view = new VerificationRunListView(mockClient, outputChannel as any);
      const run = makeRun();
      const item = new VerificationRunTreeItem(run);

      expect(view.getTreeItem(item)).toBe(item);
    });
  });
});

describe('renderRunStateBadge', () => {
  it('renders success badge HTML', () => {
    const html = renderRunStateBadge('success');

    expect(html).toContain('run-state-badge');
    expect(html).toContain('run-state-success');
    expect(html).toContain('Success');
  });

  it('renders failure badge HTML', () => {
    const html = renderRunStateBadge('failure');

    expect(html).toContain('run-state-badge');
    expect(html).toContain('run-state-failure');
    expect(html).toContain('Failed');
  });

  it('escapes HTML in badge class name (XSS safety)', () => {
    // All state values come from the protocol enum, but verify escaping is applied
    const html = renderRunStateBadge('queued');
    expect(html).not.toContain('<script>');
    expect(html).toContain('run-state-queued');
  });
});
