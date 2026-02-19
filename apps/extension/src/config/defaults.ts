/**
 * Default configuration values.
 * Single source of truth for defaults used by code and tests.
 */

import type { ProviderAssignmentsType, ModelConfigOverridesType } from '@ai-collab/protocol';

/** Default service URL (verified against service default at port 3333) */
export const SERVICE_URL_DEFAULT = 'http://localhost:3333';

/** Default request timeout in milliseconds */
export const TIMEOUT_DEFAULT = 30000;

/** Default auto-refresh setting */
export const AUTO_REFRESH_DEFAULT = true;

/** Default maximum context files */
export const MAX_CONTEXT_FILES_DEFAULT = 20;

/** Default orchestration timeout in milliseconds (60 seconds) */
export const ORCHESTRATION_TIMEOUT_DEFAULT = 60000;

/** Default max context bytes (1 MB) */
export const MAX_CONTEXT_BYTES_DEFAULT = 1048576;

/** Default max bytes per file (512 KB) */
export const MAX_BYTES_PER_FILE_DEFAULT = 524288;

/** Default provider assignments per artifact type */
export const DEFAULT_PROVIDERS: ProviderAssignmentsType = {
  plan: { vendor: 'anthropic', name: 'claude-3-5-sonnet' },
  critique: { vendor: 'openai', name: 'gpt-4-turbo' },
  decision: { vendor: 'anthropic', name: 'claude-3-5-sonnet' },
  patch: { vendor: 'anthropic', name: 'claude-3-5-sonnet' }
};

/** Default model configuration overrides */
export const DEFAULT_MODEL_CONFIG: ModelConfigOverridesType = {
  temperature: 0.7,
  maxTokens: 4000
};
