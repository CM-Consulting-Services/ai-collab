/**
 * Error context for error display.
 * UF-12.4-2: Independent types file to prevent circular imports.
 */
export interface ErrorContext {
  /** User-facing operation name (e.g., "Create Session", "Close Session") */
  operation: string;
  /** Optional resource identifier (e.g., session ID) */
  resourceId?: string;
  /** Optional retry callback invoked when user clicks retry */
  retryAction?: () => Promise<void>;
}
