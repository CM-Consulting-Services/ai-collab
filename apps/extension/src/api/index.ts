/**
 * API Client Module
 * Provides HTTP client abstractions for communicating with the AI Collab service.
 *
 * Key features:
 * - Fetch-based transport (UF-2: no axios dependency)
 * - Deterministic retry logic (UF-3)
 * - Priority error mapping (UF-4)
 * - Centralized validation (UF-5)
 * - Uniform result wrapper (UF-6)
 * - Node-compatible SSE (UF-1)
 */

// Core types
export type { ApiError, ApiResult } from './errors.js';
export { mapStatusToErrorCode, createApiError } from './errors.js';

// Transport and HTTP client
export type { TransportAdapter, RequestOptions } from './transport-adapter.js';
export { FetchTransportAdapter } from './transport-adapter.js';
export { HttpClient } from './http-client.js';

// Validation helpers
export {
  validateSessionId,
  validateArtifactId,
  validateBaseUrl
} from './validation.js';

// API clients
export { SessionClient } from './session-client.js';
export { ArtifactClient } from './artifact-client.js';
export { OrchestrationClient } from './orchestration-client.js';
export { VerificationRunClient } from './verification-run-client.js';

// Health check
export type { HealthStatus } from './health-check.js';
export { HealthCheck } from './health-check.js';
