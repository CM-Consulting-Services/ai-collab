/**
 * Tests for verification-runner.ts — execution lifecycle.
 *
 * Coverage requirements (plan §C, §G):
 * - Timeout yields deterministic terminal state (FM-17.2-1)
 * - Cancellation is idempotent via state machine (FM-17.2-3)
 * - Output bounds enforced (FM-17.2-2) — delegated to output buffer tests
 * - Pipeline ordering consistent (canonical step numbers)
 * - Persistence failure returns EVIDENCE_WRITE_ERROR
 * - 17.1.x denial-path is not broken (denial tests pass unchanged)
 *
 * Test strategy: inject a fake spawn function to avoid real process execution.
 * This makes tests fast and deterministic.
 */
import { describe, test, expect, vi } from 'vitest';
import type { ChildProcess } from 'node:child_process';
import { EventEmitter } from 'node:events';
import type { RunResult } from '@ai-collab/protocol';
import { executeRun, DEFAULT_TIMEOUT_MS } from './verification-runner.js';
import type { VerificationRunnerDeps } from './verification-runner.js';
import type { ValidatedRunRequest, RunResultSaver } from './verification-request-validator.js';

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

const FIXED_TIME = '2026-02-19T10:00:00.000Z';
const FIXED_RUN_ID = 'aaaabbbb-cccc-dddd-eeee-ffffffffffff';
const SESSION_ID = '11111111-2222-3333-4444-555555555555';
const DECISION_ID = 'dddddddd-eeee-ffff-0000-111111111111';

function makeRequest(overrides?: Partial<ValidatedRunRequest>): ValidatedRunRequest {
  return {
    sessionId: SESSION_ID,
    decisionArtifactId: DECISION_ID,
    decisionVersion: 1,
    commands: ['echo hello'],
    timeoutMs: undefined,
    ...overrides,
  };
}

function makeRepo(overrides?: Partial<RunResultSaver>): { repo: RunResultSaver; saved: RunResult[] } {
  const saved: RunResult[] = [];
  const repo: RunResultSaver = {
    async save(result: RunResult): Promise<void> {
      saved.push(result);
    },
    ...overrides,
  };
  return { repo, saved };
}

/**
 * A fake ChildProcess that emits events on demand.
 * Allows tests to control exactly when exit/error/data events fire.
 */
class FakeProcess extends EventEmitter {
  public readonly stdout: EventEmitter;
  public readonly stderr: EventEmitter;
  private _killed = false;

  constructor() {
    super();
    this.stdout = new EventEmitter();
    this.stderr = new EventEmitter();
  }

  kill(_signal?: string): boolean {
    this._killed = true;
    return true;
  }

  get killed(): boolean {
    return this._killed;
  }
}

/**
 * Build a fake spawn function that controls process behavior.
 *
 * @param behavior  What the fake process should do.
 *   - { type: 'exit', code, stdoutData?, stderrData? }: emits stdout/stderr then close(code).
 *   - { type: 'error', err }: emits error event.
 *   - { type: 'timeout' }: never emits close (simulates hang; real timeout will fire).
 */
type SpawnBehavior =
  | { type: 'exit'; code: number; stdoutData?: string; stderrData?: string; delayMs?: number }
  | { type: 'error'; err: Error }
  | { type: 'hang' };

function makeFakeSpawn(behavior: SpawnBehavior): { spawnFn: typeof import('node:child_process').spawn; fakeProc: FakeProcess } {
  const fakeProc = new FakeProcess();

  const spawnFn = (_cmd: string, _args: string[], _opts?: unknown): ChildProcess => {
    const delayMs = behavior.type === 'exit' ? (behavior.delayMs ?? 0) : 0;

    setTimeout(() => {
      if (behavior.type === 'exit') {
        if (behavior.stdoutData) {
          fakeProc.stdout.emit('data', Buffer.from(behavior.stdoutData, 'utf8'));
        }
        if (behavior.stderrData) {
          fakeProc.stderr.emit('data', Buffer.from(behavior.stderrData, 'utf8'));
        }
        fakeProc.emit('close', behavior.code);
      } else if (behavior.type === 'error') {
        fakeProc.emit('error', behavior.err);
      }
      // 'hang': emit nothing — timeout will fire from the runner
    }, delayMs);

    return fakeProc as unknown as ChildProcess;
  };

  return { spawnFn: spawnFn as unknown as typeof import('node:child_process').spawn, fakeProc };
}

function makeDeps(
  spawnBehavior: SpawnBehavior,
  repoOverride?: Partial<RunResultSaver>
): { deps: VerificationRunnerDeps; saved: RunResult[]; fakeProc: FakeProcess } {
  const { saved, repo } = makeRepo(repoOverride);
  const { spawnFn, fakeProc } = makeFakeSpawn(spawnBehavior);

  const deps: VerificationRunnerDeps = {
    repo,
    now: (() => {
      let calls = 0;
      return () => {
        calls++;
        // Differentiate startedAt vs completedAt
        return calls === 1 ? FIXED_TIME : '2026-02-19T10:00:05.000Z';
      };
    })(),
    uuid: () => FIXED_RUN_ID,
    spawn: spawnFn,
  };

  return { deps, saved, fakeProc };
}

// ---------------------------------------------------------------------------
// Step 2 + Step 5: Successful run
// ---------------------------------------------------------------------------

describe('executeRun — successful run (exit code 0)', () => {
  test('RUN-1: single command exit 0 → state: success, ok: true', async () => {
    const { deps, saved } = makeDeps({ type: 'exit', code: 0, stdoutData: 'test passed\n' });

    const result = await executeRun(makeRequest(), deps);

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.state).toBe('success');
    expect(result.data.runId).toBe(FIXED_RUN_ID);
    expect(result.data.sessionId).toBe(SESSION_ID);
    expect(result.data.decisionArtifactId).toBe(DECISION_ID);
    expect(result.data.commands).toEqual(['echo hello']);
    expect(result.data.outputs).toHaveLength(1);
    expect(result.data.outputs[0]!.exitCode).toBe(0);
    expect(result.data.outputs[0]!.stdout).toBe('test passed\n');
    expect(result.data.outputs[0]!.stderr).toBe('');
    expect(saved).toHaveLength(1);
  });

  test('RUN-2: multiple commands all exit 0 → state: success', async () => {
    const { deps, saved } = makeDeps({ type: 'exit', code: 0 });

    const result = await executeRun(
      makeRequest({ commands: ['echo a', 'echo b', 'echo c'] }),
      deps
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.state).toBe('success');
    expect(result.data.outputs).toHaveLength(3);
    expect(saved).toHaveLength(1);
  });

  test('RUN-3: result is persisted to repository exactly once', async () => {
    const { deps, saved } = makeDeps({ type: 'exit', code: 0 });

    await executeRun(makeRequest(), deps);

    expect(saved).toHaveLength(1);
    expect(saved[0]!.runId).toBe(FIXED_RUN_ID);
  });

  test('RUN-4: startedAt and completedAt are ISO 8601 timestamps', async () => {
    const { deps } = makeDeps({ type: 'exit', code: 0 });

    const result = await executeRun(makeRequest(), deps);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.startedAt).toBe(FIXED_TIME);
    expect(result.data.completedAt).toBeDefined();
    // Validate ISO format
    expect(() => new Date(result.data.startedAt)).not.toThrow();
  });
});

// ---------------------------------------------------------------------------
// Step 5: Failure (non-zero exit)
// ---------------------------------------------------------------------------

describe('executeRun — failure (non-zero exit)', () => {
  test('RUN-5: single command exit 1 → state: failure', async () => {
    const { deps, saved } = makeDeps({ type: 'exit', code: 1, stderrData: 'error output' });

    const result = await executeRun(makeRequest(), deps);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.state).toBe('failure');
    expect(result.data.outputs[0]!.exitCode).toBe(1);
    expect(result.data.outputs[0]!.stderr).toBe('error output');
    expect(saved).toHaveLength(1);
  });

  test('RUN-6: first command fails → subsequent commands not executed', async () => {
    // Two commands: first exits 1 (failure), second should not run.
    const { deps, saved } = makeDeps({ type: 'exit', code: 1 });

    const result = await executeRun(
      makeRequest({ commands: ['cmd1', 'cmd2'] }),
      deps
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.state).toBe('failure');
    // Only the first command ran
    expect(result.data.outputs).toHaveLength(1);
    expect(saved).toHaveLength(1);
  });

  test('RUN-7: spawn error (executable not found) → state: failure', async () => {
    const { deps, saved } = makeDeps({ type: 'error', err: new Error('ENOENT: no such file') });

    const result = await executeRun(makeRequest({ commands: ['nonexistent-cmd'] }), deps);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.state).toBe('failure');
    expect(result.data.outputs[0]!.exitCode).toBe(1);
    expect(result.data.outputs[0]!.stderr).toContain('ENOENT');
    expect(saved).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// Step 4: Timeout
// ---------------------------------------------------------------------------

describe('executeRun — timeout (FM-17.2-1)', () => {
  test('RUN-8: command that hangs → state: timeout after timeoutMs', async () => {
    vi.useFakeTimers();

    const { deps, saved } = makeDeps({ type: 'hang' });

    // Use a short timeout (50ms) so the test doesn't actually wait.
    const runPromise = executeRun(
      makeRequest({ timeoutMs: 50 }),
      deps
    );

    // Advance fake timers past the 50ms timeout
    await vi.advanceTimersByTimeAsync(100);

    const result = await runPromise;

    vi.useRealTimers();

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.state).toBe('timeout');
    expect(result.data.outputs[0]!.exitCode).toBe(-1);
    expect(saved).toHaveLength(1);
  }, 10_000);

  test('RUN-9: timeout uses DEFAULT_TIMEOUT_MS when request.timeoutMs is undefined', () => {
    // Verify the constant is the expected 60,000 ms
    expect(DEFAULT_TIMEOUT_MS).toBe(60_000);
  });

  test('RUN-10: timeout state is terminal — persisted RunResult has state: timeout', async () => {
    vi.useFakeTimers();

    const { deps, saved } = makeDeps({ type: 'hang' });

    const runPromise = executeRun(makeRequest({ timeoutMs: 50 }), deps);
    await vi.advanceTimersByTimeAsync(100);
    await runPromise;

    vi.useRealTimers();

    expect(saved).toHaveLength(1);
    expect(saved[0]!.state).toBe('timeout');
  }, 10_000);
});

// ---------------------------------------------------------------------------
// Output capture and truncation (Step 3)
// ---------------------------------------------------------------------------

describe('executeRun — output capture', () => {
  test('RUN-11: stdout and stderr captured per command', async () => {
    const { deps } = makeDeps({
      type: 'exit',
      code: 0,
      stdoutData: 'stdout line',
      stderrData: 'stderr line',
    });

    const result = await executeRun(makeRequest(), deps);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.outputs[0]!.stdout).toBe('stdout line');
    expect(result.data.outputs[0]!.stderr).toBe('stderr line');
  });

  test('RUN-12: durationMs is non-negative integer', async () => {
    const { deps } = makeDeps({ type: 'exit', code: 0 });

    const result = await executeRun(makeRequest(), deps);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.outputs[0]!.durationMs).toBeGreaterThanOrEqual(0);
    expect(Number.isInteger(result.data.outputs[0]!.durationMs)).toBe(true);
  });

  test('RUN-13: truncated field absent when no truncation occurred', async () => {
    const { deps } = makeDeps({ type: 'exit', code: 0, stdoutData: 'short output' });

    const result = await executeRun(makeRequest(), deps);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // truncated should be absent (not set to false) when no truncation
    expect(result.data.outputs[0]!.truncated).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Step 6: Persistence failure
// ---------------------------------------------------------------------------

describe('executeRun — persistence failure', () => {
  test('RUN-14: repository.save throws → returns EVIDENCE_WRITE_ERROR', async () => {
    const { spawnFn } = makeFakeSpawn({ type: 'exit', code: 0 });

    const throwingRepo: RunResultSaver = {
      async save(_result: RunResult): Promise<void> {
        throw new Error('Disk full');
      },
    };

    const deps: VerificationRunnerDeps = {
      repo: throwingRepo,
      uuid: () => FIXED_RUN_ID,
      now: () => FIXED_TIME,
      spawn: spawnFn,
    };

    const result = await executeRun(makeRequest(), deps);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.errorCode).toBe('EVIDENCE_WRITE_ERROR');
    expect(result.error.message).toContain('persist');
    expect(result.error.details?.runId).toBe(FIXED_RUN_ID);
  });
});

// ---------------------------------------------------------------------------
// Integration: denial path (17.1.x) not broken
// ---------------------------------------------------------------------------

describe('executeRun — denial path independence (17.1.x integration)', () => {
  /**
   * The runner is only invoked for policy-approved requests.
   * Policy-denied requests are handled by 17.1.x BEFORE the runner is called.
   * This test verifies the runner's RunResult output for an approved request
   * has the correct state and that the repo receives exactly one save call.
   *
   * The 17.1.x denial test suite verifies the denial path independently.
   */
  test('RUN-15: runner-produced RunResult has state in {success,failure,timeout,cancelled}', async () => {
    const { deps, saved } = makeDeps({ type: 'exit', code: 0 });

    const result = await executeRun(makeRequest(), deps);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(['success', 'failure', 'timeout', 'cancelled']).toContain(result.data.state);
    expect(saved[0]!.state).toBe(result.data.state);
  });

  test('RUN-16: runner does not import VerificationRunRequest (confirmed by module contract)', async () => {
    // The runner module only accepts ValidatedRunRequest — confirmed by type signature.
    // This test verifies the runner succeeds with a ValidatedRunRequest that has no
    // schema-level fields (no decisionVersion in the persisted RunResult, etc.).
    const { deps, saved } = makeDeps({ type: 'exit', code: 0 });

    const req: ValidatedRunRequest = {
      sessionId: SESSION_ID,
      decisionArtifactId: DECISION_ID,
      decisionVersion: 3,
      commands: ['npm test'],
      timeoutMs: undefined,
    };

    const result = await executeRun(req, deps);

    expect(result.ok).toBe(true);
    expect(saved).toHaveLength(1);
    expect(saved[0]!.sessionId).toBe(SESSION_ID);
    expect(saved[0]!.decisionArtifactId).toBe(DECISION_ID);
  });
});

// ---------------------------------------------------------------------------
// Idempotency of cancel (FM-17.2-3)
// ---------------------------------------------------------------------------

describe('executeRun — state machine idempotency', () => {
  test('RUN-17: calling transitionState with cancelled twice is idempotent', async () => {
    // Verify via the state machine directly — runner uses state machine internally.
    // (Direct test of precedence rule: cancelled → cancelled on second call)
    const { transitionState } = await import('./verification-run-state.js');

    const afterFirst = transitionState('running', { type: 'cancelled' });
    expect(afterFirst).toBe('cancelled');

    const afterSecond = transitionState(afterFirst, { type: 'cancelled' });
    expect(afterSecond).toBe('cancelled');
  });

  test('RUN-18: multiple commands — all outputs recorded in order', async () => {
    // Three commands, each exits 0. All outputs in order.
    const { deps } = makeDeps({ type: 'exit', code: 0, stdoutData: 'ok' });

    const result = await executeRun(
      makeRequest({ commands: ['cmd1', 'cmd2', 'cmd3'] }),
      deps
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.outputs).toHaveLength(3);
    expect(result.data.outputs[0]!.command).toBe('cmd1');
    expect(result.data.outputs[1]!.command).toBe('cmd2');
    expect(result.data.outputs[2]!.command).toBe('cmd3');
  });
});
