/**
 * Verification run execution lifecycle — spawns commands, captures bounded output,
 * enforces timeouts, and classifies terminal states.
 *
 * Law 3: All lifecycle decisions (timeout, cancel, terminal state classification)
 *         are owned here. No policy logic — that belongs to 17.1.x.
 * Law 4: On any ambiguous state, the transition table in verification-run-state.ts
 *         is applied; uncertain states are never silently dropped.
 *
 * Prohibited import: VerificationRunRequest (Zod schema). This module accepts
 * only ValidatedRunRequest from 17.1.x, which has already passed policy checks.
 *
 * Pipeline (canonical step ordering):
 *   Step 1: Validate request and policy        — 17.1.x, BEFORE this module
 *   Step 2: Start process with constrained env  — executeRun()
 *   Step 3: Capture bounded stdout/stderr       — verification-output-buffer.ts
 *   Step 4: Apply timeout/cancel transitions    — verification-run-state.ts
 *   Step 5: Classify terminal result            — transitionState()
 *   Step 6: Emit run result for persistence     — RunResultRepository.save()
 */
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import type { RunResult } from '@ai-collab/protocol';
import type { ServiceResult, Logger } from './types.js';
import { noopLogger } from './types.js';
import type { ValidatedRunRequest, RunResultSaver } from './verification-request-validator.js';
import { transitionState, isTerminal } from './verification-run-state.js';
import { createOutputBuffer, appendChunk, finalizeBuffer } from './verification-output-buffer.js';

/**
 * Service-level default timeout applied when the request did not supply one.
 * 60,000 ms = 1 minute.
 */
export const DEFAULT_TIMEOUT_MS = 60_000;

/**
 * Dependencies injected into the runner.
 * Narrow interfaces allow test doubles without complex setup.
 */
export interface VerificationRunnerDeps {
  /** RunResult saver for persisting the terminal result (Step 6). */
  readonly repo: RunResultSaver;
  /** Optional logger. Defaults to no-op. */
  readonly logger?: Logger;
  /** Optional clock override for deterministic timestamps in tests. */
  readonly now?: () => string;
  /** Optional UUID generator override for deterministic IDs in tests. */
  readonly uuid?: () => string;
  /**
   * Optional process spawner override for tests.
   * Signature matches child_process.spawn.
   */
  readonly spawn?: typeof spawn;
}

/**
 * Execute all commands in a ValidatedRunRequest sequentially.
 *
 * The runner:
 * 1. Generates a runId and records startedAt.
 * 2. Executes each command in order, stopping on the first non-zero exit or
 *    timeout. If a command times out, subsequent commands are not run.
 * 3. Captures bounded stdout/stderr per command.
 * 4. Persists the RunResult via the repository (Step 6).
 * 5. Returns a ServiceResult wrapping the persisted RunResult.
 *
 * On persistence failure, returns ServiceResult with errorCode EVIDENCE_WRITE_ERROR.
 *
 * @param request  The validated, policy-approved run request.
 * @param deps     Injected dependencies.
 * @returns        ServiceResult<RunResult> — ok if run completed (any terminal
 *                 state) and persisted; error if persistence failed.
 */
export async function executeRun(
  request: ValidatedRunRequest,
  deps: VerificationRunnerDeps
): Promise<ServiceResult<RunResult>> {
  const log = deps.logger ?? noopLogger;
  const generateNow = deps.now ?? (() => new Date().toISOString());
  const generateUuid = deps.uuid ?? randomUUID;
  const spawnFn = deps.spawn ?? spawn;

  const runId = generateUuid();
  const startedAt = generateNow();
  const timeoutMs = request.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  log.info(
    {
      runId,
      sessionId: request.sessionId,
      decisionArtifactId: request.decisionArtifactId,
      commandCount: request.commands.length,
      timeoutMs,
      event: 'run.start',
    },
    'Verification run started'
  );

  // Mutable state: overall run state (starts at queued, immediately transitions to running)
  // Step 2: transition queued → running
  let runState = transitionState('queued', { type: 'spawned' });

  const outputs: RunResult['outputs'] = [];

  // Step 3/4/5: Execute each command sequentially.
  //
  // Design note: the run-level state machine remains 'running' between individual
  // commands that exit 0. A successful exit from one command does NOT transition
  // the run state to 'success' — that only happens after ALL commands complete.
  // The state is only transitioned to a terminal state mid-loop on timeout,
  // spawn-error (failure), or non-zero exit (failure). After all commands complete
  // without error, the final transition running → success is applied below.
  for (const command of request.commands) {
    // If we already have a terminal state (timeout or failure from a prior command), stop.
    if (isTerminal(runState)) {
      break;
    }

    const commandResult = await executeCommand(command, timeoutMs, spawnFn, log, runId);

    outputs.push(commandResult.output);

    // Only apply the event if it's a non-success terminal event.
    // A successful exit (exitCode 0) keeps the run in 'running' state so that
    // subsequent commands can execute.
    if (commandResult.event.type === 'timeout') {
      runState = transitionState(runState, commandResult.event);
    } else if (commandResult.event.type === 'exited' && commandResult.event.exitCode !== 0) {
      runState = transitionState(runState, commandResult.event);
    } else if (commandResult.event.type === 'cancelled') {
      runState = transitionState(runState, commandResult.event);
    }
    // For exited(0): state remains 'running' — continue to next command.

    log.info(
      {
        runId,
        command,
        exitCode: commandResult.output.exitCode,
        durationMs: commandResult.output.durationMs,
        truncated: commandResult.output.truncated,
        runState,
        event: 'run.command.complete',
      },
      'Command execution complete'
    );
  }

  // After all commands have been processed, finalize the run state.
  // If still 'running', all commands exited 0 — transition to success.
  if (!isTerminal(runState)) {
    runState = transitionState(runState, { type: 'exited', exitCode: 0 });
  }

  const completedAt = generateNow();

  log.info(
    {
      runId,
      sessionId: request.sessionId,
      finalState: runState,
      event: 'run.complete',
    },
    'Verification run completed'
  );

  // Step 6: Build and persist the RunResult
  const result: RunResult = {
    sessionId: request.sessionId,
    decisionArtifactId: request.decisionArtifactId,
    runId,
    state: runState,
    commands: request.commands,
    outputs,
    startedAt,
    completedAt,
  };

  try {
    await deps.repo.save(result);
  } catch (err) {
    log.error(
      {
        runId,
        sessionId: request.sessionId,
        error: err,
        event: 'run.persist.error',
      },
      'Failed to persist RunResult'
    );
    return {
      ok: false,
      error: {
        errorCode: 'EVIDENCE_WRITE_ERROR',
        message: 'Failed to persist RunResult to repository',
        details: {
          runId,
          cause: err instanceof Error ? err.message : String(err),
        },
      },
    };
  }

  return { ok: true, data: result };
}

// ---------------------------------------------------------------------------
// Internal command execution
// ---------------------------------------------------------------------------

/**
 * Result from executing a single command.
 */
interface CommandExecutionResult {
  /** The output entry to append to RunResult.outputs[]. */
  readonly output: RunResult['outputs'][number];
  /**
   * The RunEvent to apply to the state machine after this command.
   * timeout → { type: 'timeout' }
   * exit    → { type: 'exited', exitCode }
   */
  readonly event: import('./verification-run-state.js').RunEvent;
}

/**
 * Execute a single command string as a subprocess.
 *
 * The command string is split on the first run of whitespace to obtain
 * the executable and args (consistent with 17.1.x canonicalization).
 *
 * Captures stdout/stderr with bounded buffers (OUTPUT_CHAR_LIMIT chars).
 * Applies the per-run timeout: if elapsed before the process exits, the
 * process is killed and the command result carries a timeout event.
 *
 * @param command    The full command string (e.g. "npm test").
 * @param timeoutMs  Maximum allowed duration for this command in milliseconds.
 * @param spawnFn    Spawn function (injectable for tests).
 * @param log        Logger.
 * @param runId      Run ID for structured log context.
 * @returns          CommandExecutionResult with bounded output and next RunEvent.
 */
async function executeCommand(
  command: string,
  timeoutMs: number,
  spawnFn: typeof spawn,
  log: Logger,
  runId: string
): Promise<CommandExecutionResult> {
  const parts = command.trim().split(/\s+/);
  const executable = parts[0] ?? command;
  const args = parts.slice(1);

  const commandStartMs = Date.now();

  log.info(
    { runId, command, executable, args, event: 'run.command.start' },
    'Spawning command'
  );

  return new Promise<CommandExecutionResult>((resolve) => {
    let stdoutBuffer = createOutputBuffer();
    let stderrBuffer = createOutputBuffer();

    // Step 4 state flag: track whether timeout fired before exit.
    // Precedence: timeout > cancelled > natural exit (FM-17.2-3).
    let timedOut = false;
    let settled = false;

    const child = spawnFn(executable, args, {
      // Constrained environment: inherit PATH but set HOME and clean env.
      // Shell: false — never interpret the command through a shell.
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        PATH: process.env['PATH'] ?? '/usr/local/bin:/usr/bin:/bin',
        HOME: process.env['HOME'] ?? '/tmp',
      },
    });

    // Step 3: Capture bounded stdout
    child.stdout?.on('data', (chunk: Buffer) => {
      stdoutBuffer = appendChunk(stdoutBuffer, chunk.toString('utf8'));
    });

    // Step 3: Capture bounded stderr
    child.stderr?.on('data', (chunk: Buffer) => {
      stderrBuffer = appendChunk(stderrBuffer, chunk.toString('utf8'));
    });

    // Timeout guard (FM-17.2-1: hung process without timeout)
    const timeoutHandle = setTimeout(() => {
      if (settled) return;
      timedOut = true;
      settled = true;

      log.warn(
        { runId, command, timeoutMs, event: 'run.command.timeout' },
        'Command timed out — killing process'
      );

      // Kill the process; the 'close' event will still fire after SIGTERM.
      child.kill('SIGTERM');

      const stdoutFinal = finalizeBuffer(stdoutBuffer);
      const stderrFinal = finalizeBuffer(stderrBuffer);
      const durationMs = Date.now() - commandStartMs;

      const output: RunResult['outputs'][number] = {
        command,
        exitCode: -1,
        stdout: stdoutFinal.value,
        stderr: stderrFinal.value,
        durationMs,
        ...(stdoutFinal.truncated || stderrFinal.truncated ? { truncated: true } : {}),
      };

      resolve({
        output,
        event: { type: 'timeout' },
      });
    }, timeoutMs);

    // Process exit / close
    child.on('close', (code: number | null) => {
      // If timeout already fired, ignore the close event (precedence: timeout > exit).
      if (settled) return;
      settled = true;
      clearTimeout(timeoutHandle);

      const exitCode = code ?? 1;
      const stdoutFinal = finalizeBuffer(stdoutBuffer);
      const stderrFinal = finalizeBuffer(stderrBuffer);
      const durationMs = Date.now() - commandStartMs;

      const output: RunResult['outputs'][number] = {
        command,
        exitCode,
        stdout: stdoutFinal.value,
        stderr: stderrFinal.value,
        durationMs,
        ...(stdoutFinal.truncated || stderrFinal.truncated ? { truncated: true } : {}),
      };

      resolve({
        output,
        event: { type: 'exited', exitCode },
      });
    });

    // Spawn error (e.g., executable not found)
    child.on('error', (err: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutHandle);

      log.warn(
        { runId, command, error: err.message, event: 'run.command.spawn-error' },
        'Command spawn error'
      );

      const durationMs = Date.now() - commandStartMs;

      const output: RunResult['outputs'][number] = {
        command,
        exitCode: 1,
        stdout: '',
        stderr: err.message,
        durationMs,
      };

      resolve({
        output,
        // Spawn errors are treated as a non-zero exit (failure, not timeout).
        event: { type: 'exited', exitCode: 1 },
      });
    });

    // Ignore 'timedOut' used-before-assigned lint warning:
    void timedOut;
  });
}
