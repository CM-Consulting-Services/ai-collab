/**
 * Extension configuration interface.
 * Maps setting names to TypeScript types.
 */
export interface ExtensionConfig {
  /** URL of the AI Code Collaboration service */
  serviceUrl: string;
  /** Request timeout in milliseconds */
  timeout: number;
  /** Automatically refresh session and artifact lists */
  autoRefresh: boolean;
  /** Maximum number of context files to include in orchestration requests */
  maxContextFiles: number;
}

/**
 * Setting key constants for type safety.
 */
export const SettingKeys = {
  SERVICE_URL: 'ai-collab.serviceUrl',
  TIMEOUT: 'ai-collab.timeout',
  AUTO_REFRESH: 'ai-collab.autoRefresh',
  MAX_CONTEXT_FILES: 'ai-collab.maxContextFiles',
  MAX_BYTES_PER_FILE: 'ai-collab.maxBytesPerFile',
  // Context capture settings (added by WBS 15.3.x)
  CONTEXT_INCLUDE_EXTENSIONS: 'ai-collab.contextIncludeExtensions',
  CONTEXT_EXCLUDE_PATTERNS: 'ai-collab.contextExcludePatterns',
  CONTEXT_CAPTURE_TIMEOUT_MS: 'ai-collab.contextCaptureTimeoutMs',
} as const;
