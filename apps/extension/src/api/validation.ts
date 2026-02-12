import { ApiResult } from './errors.js';
import { createApiError } from './errors.js';

/**
 * Centralized argument validation (UF-5).
 * Prevents validation logic drift across client methods.
 * Returns null if valid, or ApiResult error if invalid.
 */

/**
 * Validates that a session ID is non-empty.
 * @param sessionId - The session ID to validate
 * @returns null if valid, ApiResult error if invalid
 */
export function validateSessionId(sessionId: string): ApiResult<never> | null {
  if (!sessionId || sessionId.trim().length === 0) {
    return {
      ok: false,
      error: createApiError(
        'VALIDATION_ERROR',
        'sessionId is required and must not be empty'
      ),
    };
  }
  return null; // Valid
}

/**
 * Validates that an artifact ID is non-empty.
 * @param artifactId - The artifact ID to validate
 * @returns null if valid, ApiResult error if invalid
 */
export function validateArtifactId(artifactId: string): ApiResult<never> | null {
  if (!artifactId || artifactId.trim().length === 0) {
    return {
      ok: false,
      error: createApiError(
        'VALIDATION_ERROR',
        'artifactId is required and must not be empty'
      ),
    };
  }
  return null; // Valid
}

/**
 * Validates that a base URL is a valid URL.
 * @param baseUrl - The base URL to validate
 * @returns null if valid, error message if invalid
 */
export function validateBaseUrl(baseUrl: string): string | null {
  try {
    new URL(baseUrl);
    return null; // Valid
  } catch {
    return `Invalid baseURL: ${baseUrl}`;
  }
}
