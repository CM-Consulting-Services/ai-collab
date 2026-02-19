import * as vscode from 'vscode';
import type { ErrorCodeType } from '@ai-collab/protocol';
import type { ApiError } from '../api/errors.js';
import type { ErrorContext } from './types.js';
import { getUserMessage, isRetryable } from './error-messages.js';
import { getErrorsChannel } from './output-channel.js';

/**
 * Severity levels for error display.
 */
type Severity = 'info' | 'warning' | 'error';

/**
 * Displays an API error to the user with appropriate UI.
 * UF-12.4-2: Imports from independent types and message catalog (no circular deps).
 * UF-12.4-3: Uses singleton output channel for error details.
 *
 * @param error - API error to display
 * @param context - Error context for user-friendly messaging
 */
export async function displayError(
  error: ApiError,
  context: ErrorContext
): Promise<void> {
  const message = getUserMessage(error.errorCode, context);

  const actions: string[] = ['Details'];
  if (isRetryable(error.errorCode) && context.retryAction) {
    actions.unshift('Retry');
  }

  const severity = toSeverity(error.errorCode);
  const showFn = pickShowFn(severity);

  const choice = await showFn(message, ...actions);

  if (choice === 'Retry' && context.retryAction) {
    await context.retryAction();
    return;
  }

  if (choice === 'Details') {
    const ch = getErrorsChannel();  // UF-12.4-3: SINGLETON
    ch.appendLine(`Operation: ${context.operation}`);
    ch.appendLine(`ErrorCode: ${error.errorCode}`);
    ch.appendLine(`Message: ${error.message}`);
    if (error.statusCode) {
      ch.appendLine(`HTTP Status: ${error.statusCode}`);
    }
    if (error.details) {
      ch.appendLine(`Details: ${JSON.stringify(error.details, null, 2)}`);
    }
    ch.appendLine('');
    ch.show();
  }
}

/**
 * Maps error code to display severity.
 * @param errorCode - Protocol error code
 * @returns Display severity level
 */
function toSeverity(errorCode: ErrorCodeType): Severity {
  switch (errorCode) {
    case 'VALIDATION_ERROR':
      return 'info';
    case 'NOT_FOUND':
    case 'CONFLICT':
    case 'SESSION_CLOSED':
    case 'PROVIDER_UNAVAILABLE':
    case 'REFERENCE_INVALID':
    case 'VERSION_CONFLICT':
    case 'ORCHESTRATION_IN_PROGRESS':
    case 'BUDGET_EXCEEDED':
      return 'warning';
    case 'INTERNAL_ERROR':
    case 'ORCHESTRATION_TIMEOUT':
    case 'BACKPRESSURE_EXCEEDED':
    case 'EXECUTION_FAILED':
    case 'EVIDENCE_WRITE_ERROR':
      return 'error';
    case 'POLICY_DENIED':
    case 'RUN_NOT_FOUND':
      return 'warning';
    default:
      // Exhaustive check — TypeScript will error if new code added
      const _exhaustive: never = errorCode;
      return 'warning';
  }
}

/**
 * Picks the appropriate VS Code notification function for the severity.
 * @param severity - Display severity level
 * @returns VS Code notification function
 */
function pickShowFn(severity: Severity) {
  switch (severity) {
    case 'info':
      return vscode.window.showInformationMessage;
    case 'warning':
      return vscode.window.showWarningMessage;
    case 'error':
      return vscode.window.showErrorMessage;
  }
}
