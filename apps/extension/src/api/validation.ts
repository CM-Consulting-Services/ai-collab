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
 * Validates that a flow ID is non-empty.
 * WBS 13.4.x: Flow history validation (UF-13.4-15)
 * @param flowId - The flow ID to validate
 * @returns null if valid, ApiResult error if invalid
 */
export function validateFlowId(flowId: string): ApiResult<never> | null {
  if (!flowId || flowId.trim().length === 0) {
    return {
      ok: false,
      error: createApiError(
        'VALIDATION_ERROR',
        'flowId is required and must not be empty'
      ),
    };
  }
  return null; // Valid
}

/**
 * Validates that a version is a positive integer.
 * @param v - The value to check
 * @returns true if v is a finite positive integer
 */
export function validateVersion(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && Number.isInteger(v) && v >= 1;
}

/**
 * Validates a version number for use in API client calls.
 * @param version - The version number to validate
 * @returns null if valid, ApiResult error if invalid
 */
export function validateVersionInput(version: number): ApiResult<never> | null {
  if (!validateVersion(version)) {
    return {
      ok: false,
      error: createApiError(
        'VALIDATION_ERROR',
        'version must be a positive integer'
      ),
    };
  }
  return null;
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
