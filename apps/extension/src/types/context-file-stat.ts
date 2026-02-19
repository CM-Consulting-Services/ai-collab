/**
 * File metadata for context preview.
 * Used in extension-to-webview messages (no unknown[]).
 */
export interface ContextFileStat {
  relativePath: string;
  sizeBytes: number;
  language: string;
}

/**
 * Context summary for webview display.
 * Derived from file stats (not full build).
 */
export interface ContextSummary {
  fileCount: number;
  totalBytes: number;
  maxContextBytes: number;
  willTruncate: boolean;
}

/**
 * Extension-to-webview messages (strict types).
 */
export type ExtensionMessage =
  | { command: 'updateContextPreview'; fileStats: ContextFileStat[]; summary: ContextSummary }
  | { command: 'validationErrors'; errors: ValidationError[] }
  | { command: 'submissionError'; error: string };

export interface ValidationError {
  field: string;
  message: string;
}
