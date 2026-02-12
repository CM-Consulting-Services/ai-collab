/**
 * Integration test smoke test.
 * Verifies that the test service can start and respond to health checks.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { setupTestService, teardownTestService } from './setup';
import axios from 'axios';

describe('Integration Test Smoke', () => {
  let serviceUrl: string;

  beforeAll(async () => {
    serviceUrl = await setupTestService();
  }, 60000); // 60s timeout for service startup

  afterAll(async () => {
    await teardownTestService();
  });

  it('should start test service and respond to health check', async () => {
    // FIX UF-11.4-5: URL polling (not log text matching)
    const response = await axios.get(`${serviceUrl}/health`);
    expect(response.status).toBe(200);
    expect(response.data).toHaveProperty('status');
  });
});
