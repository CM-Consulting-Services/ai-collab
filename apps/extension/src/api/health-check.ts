import type { ApiResult } from './errors.js';
import { HttpClient } from './http-client.js';
import { z } from 'zod';

/**
 * HealthStatus type (UF-6): Minimal typed object.
 * Represents the health status of the orchestration service.
 */
export interface HealthStatus {
  healthy: boolean;
  timestamp?: string;
  details?: Record<string, unknown>;
}

const HealthStatusSchema = z.object({
  healthy: z.boolean(),
  timestamp: z.string().optional(),
  details: z.record(z.string(), z.unknown()).optional(),
});

/**
 * Health check client.
 * Provides service health monitoring.
 */
export class HealthCheck {
  constructor(private readonly http: HttpClient) {}

  /**
   * Checks service health.
   * UF-6: Returns ApiResult<HealthStatus> for uniform result wrapper.
   * This allows callers to handle errors consistently with other API methods.
   * @returns ApiResult with health status
   */
  async check(): Promise<ApiResult<HealthStatus>> {
    return this.http.get('/health', HealthStatusSchema);
  }
}
