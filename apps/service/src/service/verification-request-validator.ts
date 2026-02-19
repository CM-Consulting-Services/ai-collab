/**
 * Request boundary validation and policy evaluation for verification runs.
 *
 * Law 2: This module receives typed domain input (VerificationRunRequest), not raw HTTP bodies.
 *        The route layer owns schema validation; this module owns policy and business rules.
 * Law 3: Domain logic is protocol-agnostic — no Fastify imports.
 * ADR-002 §5 Rule 5: A policy denial MUST produce a persisted RunResult record.
 */
import { randomUUID } from 'node:crypto';
import type { VerificationRunRequest, RunResult } from '@ai-collab/protocol';
import type { ServiceResult } from './types.js';
import { evaluatePolicy } from './verification-policy.js';
import type { AllowlistPolicy } from './verification-policy.js';

/**
 * Minimal repository interface required by the validator.
 * Intentionally narrow — the validator only needs to persist denial records.
 *
 * Named RunResultSaver to avoid collision with the full RunResultRepository
 * interface in the repository layer. The full RunResultRepository implements
 * this interface via its save() method.
 */
export interface RunResultSaver {
  save(result: RunResult): Promise<void>;
}

/**
 * The typed domain object produced after validation succeeds.
 * Safe to hand directly to the runner without further validation.
 */
export interface ValidatedRunRequest {
  readonly sessionId: string;
  readonly decisionArtifactId: string;
  readonly decisionVersion: number;
  readonly commands: string[];
  readonly timeoutMs: number | undefined;
}

/** Injected clock for deterministic testing. */
export interface ValidatorOptions {
  readonly now?: () => string;
  readonly uuid?: () => string;
}

/**
 * Validate a VerificationRunRequest against the allowlist policy.
 *
 * On success: returns a ValidatedRunRequest.
 * On denial: persists a RunResult with state 'failure' and errorCode 'POLICY_DENIED',
 *            then returns a POLICY_DENIED ServiceError (ADR-002 §5 Rule 5).
 *
 * Canonicalization (VR-6): whitespace-trimming is applied to each command token
 * before policy evaluation. The policy evaluator applies this internally.
 *
 * @param request   The typed request from the route layer.
 * @param policy    The allowlist policy to evaluate against.
 * @param repo      RunResult repository for persistence of denial records.
 * @param sessionId The session ID for the denial RunResult record.
 * @param options   Optional clock/UUID overrides for testing.
 */
export async function validateRunRequest(
  request: VerificationRunRequest,
  policy: AllowlistPolicy,
  repo: RunResultSaver,
  sessionId: string,
  options?: ValidatorOptions
): Promise<ServiceResult<ValidatedRunRequest>> {
  const generateNow = options?.now ?? (() => new Date().toISOString());
  const generateUuid = options?.uuid ?? randomUUID;

  const startedAt = generateNow();

  // Evaluate each command against the allowlist policy.
  // The first denied command short-circuits the entire request.
  for (const rawCommand of request.commands) {
    // Commands in VerificationRunRequest are plain strings ("npm test", "cargo build").
    // Split on first whitespace to separate executable from args,
    // matching the intent of the allowlist where command is the executable name.
    // VR-6: canonicalization (trim) is applied inside evaluatePolicy.
    const parts = rawCommand.trim().split(/\s+/);
    const executable = parts[0] ?? rawCommand;
    const args = parts.slice(1);

    const policyResult = evaluatePolicy(policy, executable, args);

    if (!policyResult.allowed) {
      // ADR-002 §5 Rule 5: persist the denial RunResult before returning the error.
      const denialRecord: RunResult = {
        sessionId: request.sessionId,
        decisionArtifactId: request.decisionArtifactId,
        runId: generateUuid(),
        state: 'failure',
        commands: request.commands,
        outputs: [],
        startedAt,
        completedAt: generateNow(),
        errorCode: 'POLICY_DENIED',
      };

      await repo.save(denialRecord);

      return {
        ok: false,
        error: {
          errorCode: 'POLICY_DENIED',
          message: `Command denied by policy: ${policyResult.reason}`,
          details: {
            deniedCommand: rawCommand,
          },
        },
      };
    }
  }

  // All commands passed policy evaluation.
  const validated: ValidatedRunRequest = {
    sessionId: request.sessionId,
    decisionArtifactId: request.decisionArtifactId,
    decisionVersion: request.decisionVersion,
    commands: request.commands,
    timeoutMs: request.timeoutMs,
  };

  return { ok: true, data: validated };
}
