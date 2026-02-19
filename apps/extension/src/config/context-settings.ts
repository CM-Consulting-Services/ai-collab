/**
 * Context capture configuration settings.
 *
 * NOTE: maxFiles is sourced from ConfigManager.getMaxContextFiles() (ai-collab.maxContextFiles).
 * NOTE: maxFileSizeBytes is sourced from ConfigManager.getMaxBytesPerFile() (ai-collab.maxBytesPerFile).
 * These settings already exist in package.json and must not be duplicated.
 */
export interface ContextCaptureSettings {
  /** Maximum number of files to include in context (from existing ai-collab.maxContextFiles) */
  maxFiles: number;
  /** Maximum file size in bytes (from existing ai-collab.maxBytesPerFile) */
  maxFileSizeBytes: number;
  /** File extensions to include (e.g., ['.ts', '.js']) */
  includeExtensions: string[];
  /** Glob patterns to exclude */
  excludePatterns: string[];
  /** Context capture timeout in milliseconds */
  captureTimeoutMs: number;
}

const DEFAULT_INCLUDE_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.json', '.md', '.py', '.rs', '.go'];
const DEFAULT_EXCLUDE_PATTERNS = ['**/node_modules/**', '**/dist/**', '**/.git/**'];
const DEFAULT_CAPTURE_TIMEOUT_MS = 5000;

/**
 * Default context capture settings.
 * maxFiles and maxFileSizeBytes are populated from existing ConfigManager getters.
 */
export function createDefaultContextSettings(maxFiles: number, maxFileSizeBytes: number): ContextCaptureSettings {
  return {
    maxFiles,
    maxFileSizeBytes,
    includeExtensions: DEFAULT_INCLUDE_EXTENSIONS,
    excludePatterns: DEFAULT_EXCLUDE_PATTERNS,
    captureTimeoutMs: DEFAULT_CAPTURE_TIMEOUT_MS,
  };
}

/**
 * Validate and normalize an assembled ContextCaptureSettings value object.
 *
 * Accepts a fully-assembled settings object (not a vscode.WorkspaceConfiguration).
 * Filters out invalid extension strings (those not starting with '.').
 * Falls back to defaults for invalid or empty extension list.
 */
export function validateContextSettings(settings: ContextCaptureSettings): ContextCaptureSettings {
  const validExtensions = settings.includeExtensions.filter(
    ext => typeof ext === 'string' && ext.length > 0 && ext.startsWith('.')
  );

  return {
    maxFiles: settings.maxFiles,
    maxFileSizeBytes: settings.maxFileSizeBytes,
    includeExtensions: validExtensions.length > 0 ? validExtensions : DEFAULT_INCLUDE_EXTENSIONS,
    excludePatterns: settings.excludePatterns,
    captureTimeoutMs: settings.captureTimeoutMs,
  };
}
