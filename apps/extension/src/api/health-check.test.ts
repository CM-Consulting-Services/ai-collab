import { describe, it, expect, beforeEach } from 'vitest';
import { HealthCheck, HealthStatus } from './health-check.js';
import { HttpClient } from './http-client.js';
import { TransportAdapter, RequestOptions } from './transport-adapter.js';

// Mock transport for testing
class MockTransportAdapter implements TransportAdapter {
  private responses: Response[] = [];
  private currentIndex = 0;
  public requestCalls: RequestOptions[] = [];

  setResponses(responses: Response[]) {
    this.responses = responses;
    this.currentIndex = 0;
  }

  async request(options: RequestOptions): Promise<Response> {
    this.requestCalls.push(options);
    if (this.currentIndex >= this.responses.length) {
      throw new Error('No more mock responses available');
    }
    return this.responses[this.currentIndex++];
  }

  reset() {
    this.responses = [];
    this.currentIndex = 0;
    this.requestCalls = [];
  }
}

// Helper to create mock Response
function createResponse(
  status: number,
  body: unknown,
  ok: boolean = status >= 200 && status < 300
): Response {
  return {
    ok,
    status,
    statusText: status === 200 ? 'OK' : 'Error',
    json: async () => body,
  } as Response;
}

describe('HealthCheck', () => {
  let mockTransport: MockTransportAdapter;
  let httpClient: HttpClient;
  let healthCheck: HealthCheck;

  beforeEach(() => {
    mockTransport = new MockTransportAdapter();
    httpClient = new HttpClient('http://localhost:3000', mockTransport);
    healthCheck = new HealthCheck(httpClient);
  });

  describe('check (HEALTH-CLIENT-1, UF-6)', () => {
    it('returns ApiResult<HealthStatus> with healthy status', async () => {
      const mockHealthStatus: HealthStatus = {
        healthy: true,
        timestamp: '2024-01-01T00:00:00Z',
        details: { uptime: 12345 }
      };

      mockTransport.setResponses([
        createResponse(200, { ok: true, data: mockHealthStatus })
      ]);

      const result = await healthCheck.check();

      // UF-6: Verify uniform result wrapper
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.healthy).toBe(true);
        expect(result.data.timestamp).toBe('2024-01-01T00:00:00Z');
        expect(result.data.details?.uptime).toBe(12345);
      }

      expect(mockTransport.requestCalls[0].method).toBe('GET');
      expect(mockTransport.requestCalls[0].url).toContain('/health');
    });

    it('returns ApiResult<HealthStatus> with unhealthy status', async () => {
      const mockHealthStatus: HealthStatus = {
        healthy: false,
        timestamp: '2024-01-01T00:00:00Z',
        details: { error: 'Database connection failed' }
      };

      mockTransport.setResponses([
        createResponse(200, { ok: true, data: mockHealthStatus })
      ]);

      const result = await healthCheck.check();

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.healthy).toBe(false);
        expect(result.data.details?.error).toBe('Database connection failed');
      }
    });

    it('returns ApiResult error on network failure', async () => {
      const failingTransport: TransportAdapter = {
        request: async () => {
          throw new TypeError('Network error');
        }
      };

      const failingClient = new HttpClient('http://localhost:3000', failingTransport);
      const failingHealthCheck = new HealthCheck(failingClient);

      const result = await failingHealthCheck.check();

      // UF-6: Even on failure, returns ApiResult with error
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('INTERNAL_ERROR');
        expect(result.error.details?.retriesExhausted).toBe(true);
      }
    });

    it('returns ApiResult error on service unavailable', async () => {
      mockTransport.setResponses([
        createResponse(503, 'Service Unavailable', false),
        createResponse(503, 'Service Unavailable', false),
        createResponse(503, 'Service Unavailable', false)
      ]);

      const result = await healthCheck.check();

      // UF-6: Service unavailable handled via uniform error result
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('INTERNAL_ERROR');
        expect(result.error.statusCode).toBe(503);
      }
    });

    it('handles minimal health status (only healthy field)', async () => {
      const minimalHealthStatus: HealthStatus = {
        healthy: true
      };

      mockTransport.setResponses([
        createResponse(200, { ok: true, data: minimalHealthStatus })
      ]);

      const result = await healthCheck.check();

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.healthy).toBe(true);
        expect(result.data.timestamp).toBeUndefined();
        expect(result.data.details).toBeUndefined();
      }
    });

    it('consistent error handling with other API clients (UF-6)', async () => {
      mockTransport.setResponses([
        createResponse(500, {
          ok: false,
          error: {
            errorCode: 'INTERNAL_ERROR',
            message: 'Server error'
          }
        }, false)
      ]);

      const result = await healthCheck.check();

      // UF-6: Same error shape as other API clients
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toHaveProperty('errorCode');
        expect(result.error).toHaveProperty('message');
        expect(result.error.errorCode).toBe('INTERNAL_ERROR');
      }
    });
  });
});
