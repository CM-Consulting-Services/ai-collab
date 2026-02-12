import { describe, it, expect, vi, beforeEach } from 'vitest';
import { z } from 'zod';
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

describe('HttpClient', () => {
  let mockTransport: MockTransportAdapter;
  let client: HttpClient;

  beforeEach(() => {
    mockTransport = new MockTransportAdapter();
    client = new HttpClient('http://localhost:3000', mockTransport);
  });

  describe('constructor', () => {
    it('validates baseURL (HTTP-CLIENT-URL-1)', () => {
      expect(() => new HttpClient('http://localhost:3000')).not.toThrow();
      expect(() => new HttpClient('https://api.example.com')).not.toThrow();
    });

    it('throws on invalid baseURL', () => {
      expect(() => new HttpClient('not-a-url')).toThrow('Invalid baseURL');
    });
  });

  describe('envelope parsing (HTTP-CLIENT-ENV-1)', () => {
    const TestSchema = z.object({ value: z.string() });

    it('parses valid OkEnvelope', async () => {
      mockTransport.setResponses([
        createResponse(200, { ok: true, data: { value: 'test' } })
      ]);

      const result = await client.get('/test', TestSchema);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data).toEqual({ value: 'test' });
      }
    });

    it('returns error for invalid envelope shape', async () => {
      mockTransport.setResponses([
        createResponse(200, { data: { value: 'test' } }) // Missing 'ok' field
      ]);

      const result = await client.get('/test', TestSchema);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('INTERNAL_ERROR');
        expect(result.error.message).toContain('Invalid response envelope');
        expect(result.error.details?.envelopeMismatch).toBe(true);
      }
    });

    it('returns error for envelope with wrong data schema', async () => {
      mockTransport.setResponses([
        createResponse(200, { ok: true, data: { wrong: 'field' } })
      ]);

      const result = await client.get('/test', TestSchema);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('INTERNAL_ERROR');
        expect(result.error.details?.envelopeMismatch).toBe(true);
      }
    });
  });

  describe('error envelope parsing (UF-4 priority order)', () => {
    const TestSchema = z.object({ value: z.string() });

    it('trusts ErrEnvelope.errorCode when present (HTTP-CLIENT-400-1)', async () => {
      mockTransport.setResponses([
        createResponse(400, {
          ok: false,
          error: {
            errorCode: 'VALIDATION_ERROR',
            message: 'Invalid request',
            details: { field: 'name' }
          }
        }, false)
      ]);

      const result = await client.get('/test', TestSchema);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('VALIDATION_ERROR');
        expect(result.error.message).toBe('Invalid request');
        expect(result.error.statusCode).toBe(400);
        expect(result.error.details?.field).toBe('name');
      }
    });

    it('maps status code when no envelope present (HTTP-CLIENT-404-1)', async () => {
      mockTransport.setResponses([
        createResponse(404, 'Not Found', false)
      ]);

      const result = await client.get('/test', TestSchema);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('NOT_FOUND');
        expect(result.error.statusCode).toBe(404);
      }
    });

    it('maps 409 to CONFLICT (HTTP-CLIENT-409-1)', async () => {
      mockTransport.setResponses([
        createResponse(409, {
          ok: false,
          error: {
            errorCode: 'CONFLICT',
            message: 'State conflict'
          }
        }, false)
      ]);

      const result = await client.get('/test', TestSchema);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('CONFLICT');
      }
    });

    it('maps 500 to INTERNAL_ERROR (HTTP-CLIENT-500-1)', async () => {
      mockTransport.setResponses([
        createResponse(500, {
          ok: false,
          error: {
            errorCode: 'INTERNAL_ERROR',
            message: 'Server error'
          }
        }, false)
      ]);

      const result = await client.get('/test', TestSchema);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('INTERNAL_ERROR');
        expect(result.error.statusCode).toBe(500);
      }
    });

    it('maps 504 to ORCHESTRATION_TIMEOUT', async () => {
      mockTransport.setResponses([
        createResponse(504, {
          ok: false,
          error: {
            errorCode: 'ORCHESTRATION_TIMEOUT',
            message: 'Timeout'
          }
        }, false)
      ]);

      const result = await client.get('/test', TestSchema);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('ORCHESTRATION_TIMEOUT');
      }
    });
  });

  describe('retry logic (HTTP-CLIENT-RETRY-1, UF-3)', () => {
    const TestSchema = z.object({ value: z.string() });

    it('retries on 503 up to maxAttempts', async () => {
      mockTransport.setResponses([
        createResponse(503, 'Service Unavailable', false),
        createResponse(503, 'Service Unavailable', false),
        createResponse(200, { ok: true, data: { value: 'success' } })
      ]);

      const result = await client.get('/test', TestSchema);

      expect(mockTransport.requestCalls.length).toBe(3); // UF-3: Exact attempt count
      expect(result.ok).toBe(true);
    });

    it('exhausts retries after maxAttempts on 503', async () => {
      mockTransport.setResponses([
        createResponse(503, 'Service Unavailable', false),
        createResponse(503, 'Service Unavailable', false),
        createResponse(503, 'Service Unavailable', false)
      ]);

      const result = await client.get('/test', TestSchema);

      expect(mockTransport.requestCalls.length).toBe(3); // UF-3: Exact maxAttempts
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('INTERNAL_ERROR');
        expect(result.error.statusCode).toBe(503);
      }
    });

    it('does not retry on 4xx errors', async () => {
      mockTransport.setResponses([
        createResponse(400, {
          ok: false,
          error: { errorCode: 'VALIDATION_ERROR', message: 'Bad request' }
        }, false)
      ]);

      const result = await client.get('/test', TestSchema);

      expect(mockTransport.requestCalls.length).toBe(1); // No retry
      expect(result.ok).toBe(false);
    });

    it('does not retry on 500 errors', async () => {
      mockTransport.setResponses([
        createResponse(500, {
          ok: false,
          error: { errorCode: 'INTERNAL_ERROR', message: 'Server error' }
        }, false)
      ]);

      const result = await client.get('/test', TestSchema);

      expect(mockTransport.requestCalls.length).toBe(1); // No retry
      expect(result.ok).toBe(false);
    });
  });

  describe('network error handling (HTTP-CLIENT-NETWORK-1)', () => {
    const TestSchema = z.object({ value: z.string() });

    it('returns error on network failure with retry exhaustion', async () => {
      const failingTransport: TransportAdapter = {
        request: vi.fn().mockRejectedValue(new TypeError('Network error'))
      };

      const failingClient = new HttpClient('http://localhost:3000', failingTransport);
      const result = await failingClient.get('/test', TestSchema);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('INTERNAL_ERROR');
        expect(result.error.details?.retriesExhausted).toBe(true);
        expect(result.error.details?.attempts).toBe(3); // UF-3: Exact attempt count
      }

      expect(failingTransport.request).toHaveBeenCalledTimes(3); // UF-3: maxAttempts
    });
  });

  describe('POST requests', () => {
    const RequestSchema = z.object({ name: z.string() });
    const ResponseSchema = z.object({ id: z.string() });

    it('sends POST with body', async () => {
      mockTransport.setResponses([
        createResponse(200, { ok: true, data: { id: 'test-id' } })
      ]);

      const result = await client.post('/create', { name: 'test' }, ResponseSchema);

      expect(result.ok).toBe(true);
      expect(mockTransport.requestCalls[0].method).toBe('POST');
      expect(mockTransport.requestCalls[0].body).toEqual({ name: 'test' });
    });
  });
});
