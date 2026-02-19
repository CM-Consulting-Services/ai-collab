/**
 * Error handling utilities for the AI Collab extension.
 * UF-12.4-2: Barrel exports to simplify imports (no circular dependencies).
 */
export { displayError } from './error-display.js';
export { getUserMessage, isRetryable } from './error-messages.js';
export { getErrorsChannel } from './output-channel.js';
export type { ErrorContext } from './types.js';
