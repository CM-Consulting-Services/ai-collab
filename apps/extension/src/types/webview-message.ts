/**
 * Webview message contract.
 * Strict discriminated union for type-safe message handling.
 */

import type { VerificationRunRequestType } from '@ai-collab/protocol';

export type PresetName = 'conservative' | 'balanced' | 'creative';

export type WebviewMessage =
  | { command: 'selectContext' }
  | { command: 'submit'; data: FormData }
  | { command: 'cancel' }
  | { command: 'submitVerificationRun'; data: VerificationRunFormData };

export interface FormData {
  problemDescription: string;
  preset: PresetName;
  idempotencyKey?: string;
}

/**
 * Form data for verification run submission.
 * Fields are drawn directly from VerificationRunRequest (protocol types).
 * UI provides decisionArtifactId, decisionVersion, and commands from the form.
 * sessionId is supplied by the extension host (not the webview) to prevent
 * spoofing of the owning session.
 *
 * Law 1: No re-declaration of VerificationRunRequest fields — use protocol type
 * references. The shape here mirrors the protocol but is the UI-collected subset;
 * timeoutMs is optional and limited by the extension host before forwarding.
 *
 * Note: sessionId is intentionally absent from this form data — the extension
 * host injects it from the current context when constructing VerificationRunRequest.
 */
export interface VerificationRunFormData {
  decisionArtifactId: VerificationRunRequestType['decisionArtifactId'];
  decisionVersion: VerificationRunRequestType['decisionVersion'];
  commands: VerificationRunRequestType['commands'];
  timeoutMs?: VerificationRunRequestType['timeoutMs'];
}

/**
 * Parse webview message with strict validation.
 * Rejects unknown commands and malformed payloads.
 */
export function parseWebviewMessage(input: unknown): WebviewMessage | { error: string } {
  if (typeof input !== 'object' || input === null) {
    return { error: 'Message must be an object' };
  }

  const msg = input as Record<string, unknown>;

  if (typeof msg.command !== 'string') {
    return { error: 'Message must have string command' };
  }

  switch (msg.command) {
    case 'selectContext':
      return { command: 'selectContext' };

    case 'submit':
      if (typeof msg.data !== 'object' || msg.data === null) {
        return { error: 'Submit message must have data object' };
      }
      const data = msg.data as Record<string, unknown>;
      if (typeof data.problemDescription !== 'string') {
        return { error: 'Submit data must have problemDescription string' };
      }
      if (typeof data.preset !== 'string') {
        return { error: 'Submit data must have preset string' };
      }
      if (!isPresetName(data.preset)) {
        return { error: `Invalid preset: ${data.preset}` };
      }
      if (data.idempotencyKey !== undefined && typeof data.idempotencyKey !== 'string') {
        return { error: 'Idempotency key must be string if provided' };
      }
      return {
        command: 'submit',
        data: {
          problemDescription: data.problemDescription,
          preset: data.preset,
          idempotencyKey: data.idempotencyKey as string | undefined
        }
      };

    case 'cancel':
      return { command: 'cancel' };

    case 'submitVerificationRun':
      return parseSubmitVerificationRun(msg);

    default:
      return { error: `Unknown command: ${msg.command}` };
  }
}

/**
 * Hand-rolled runtime guard for the submitVerificationRun message variant.
 * Consistent with the parseWebviewMessage pattern — no Zod safeParse.
 * Law 2: Validates at the untrusted webview boundary before constructing
 * VerificationRunRequest.
 */
function parseSubmitVerificationRun(
  msg: Record<string, unknown>
): { command: 'submitVerificationRun'; data: VerificationRunFormData } | { error: string } {
  if (typeof msg.data !== 'object' || msg.data === null) {
    return { error: 'submitVerificationRun message must have data object' };
  }

  const data = msg.data as Record<string, unknown>;

  // Validate decisionArtifactId: must be a non-empty UUID string
  if (typeof data.decisionArtifactId !== 'string' || data.decisionArtifactId.trim().length === 0) {
    return { error: 'submitVerificationRun data must have non-empty decisionArtifactId string' };
  }

  // Validate UUID format for decisionArtifactId
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(data.decisionArtifactId)) {
    return { error: 'submitVerificationRun data.decisionArtifactId must be a valid UUID' };
  }

  // Validate decisionVersion: must be a positive integer >= 1
  if (
    typeof data.decisionVersion !== 'number' ||
    !Number.isInteger(data.decisionVersion) ||
    data.decisionVersion < 1
  ) {
    return { error: 'submitVerificationRun data.decisionVersion must be a positive integer' };
  }

  // Validate commands: must be a non-empty array (1–10) of non-empty strings
  if (!Array.isArray(data.commands)) {
    return { error: 'submitVerificationRun data.commands must be an array' };
  }
  if (data.commands.length < 1 || data.commands.length > 10) {
    return { error: 'submitVerificationRun data.commands must have 1 to 10 entries' };
  }
  for (let i = 0; i < data.commands.length; i++) {
    if (typeof data.commands[i] !== 'string' || (data.commands[i] as string).trim().length === 0) {
      return { error: `submitVerificationRun data.commands[${i}] must be a non-empty string` };
    }
  }

  // Validate optional timeoutMs: integer in range [1000, 300000]
  if (data.timeoutMs !== undefined) {
    if (
      typeof data.timeoutMs !== 'number' ||
      !Number.isInteger(data.timeoutMs) ||
      data.timeoutMs < 1000 ||
      data.timeoutMs > 300000
    ) {
      return { error: 'submitVerificationRun data.timeoutMs must be an integer between 1000 and 300000' };
    }
  }

  return {
    command: 'submitVerificationRun',
    data: {
      decisionArtifactId: data.decisionArtifactId,
      decisionVersion: data.decisionVersion,
      commands: data.commands as string[],
      timeoutMs: data.timeoutMs as number | undefined
    }
  };
}

function isPresetName(value: string): value is PresetName {
  return value === 'conservative' || value === 'balanced' || value === 'creative';
}
