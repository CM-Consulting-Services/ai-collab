import { describe, it, expect, beforeEach } from 'vitest';
import { SessionClient } from './session-client.js';
import { HttpClient } from './http-client.js';
import { TransportAdapter, RequestOptions } from './transport-adapter.js';
import type { SessionType } from '@ai-collab/protocol';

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

describe('SessionClient', () => {
  let mockTransport: MockTransportAdapter;
  let httpClient: HttpClient;
  let client: SessionClient;

  beforeEach(() => {
    mockTransport = new MockTransportAdapter();
    httpClient = new HttpClient('http://localhost:3000', mockTransport);
    client = new SessionClient(httpClient);
  });

  const mockSession: SessionType = {
    sessionId: 'test-session-id',
    state: 'open',
    createdAt: '2024-01-01T00:00:00Z',
  };

  describe('createSession', () => {
    it('creates a new session successfully', async () => {
      mockTransport.setResponses([
        createResponse(200, { ok: true, data: mockSession })
      ]);

      const result = await client.createSession();

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.sessionId).toBe('test-session-id');
        expect(result.data.state).toBe('open');
      }

      expect(mockTransport.requestCalls[0].method).toBe('POST');
      expect(mockTransport.requestCalls[0].url).toContain('/sessions');
    });

    it('returns error on server failure', async () => {
      mockTransport.setResponses([
        createResponse(500, {
          ok: false,
          error: {
            errorCode: 'INTERNAL_ERROR',
            message: 'Server error'
          }
        }, false)
      ]);

      const result = await client.createSession();

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('INTERNAL_ERROR');
      }
    });
  });

  describe('getSession', () => {
    it('retrieves session by ID (SESSION-CLIENT-ID-1)', async () => {
      mockTransport.setResponses([
        createResponse(200, { ok: true, data: mockSession })
      ]);

      const result = await client.getSession('test-session-id');

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.sessionId).toBe('test-session-id');
      }

      expect(mockTransport.requestCalls[0].method).toBe('GET');
      expect(mockTransport.requestCalls[0].url).toContain('/sessions/test-session-id');
    });

    it('returns validation error for empty session ID', async () => {
      const result = await client.getSession('');

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('VALIDATION_ERROR');
        expect(result.error.message).toContain('sessionId is required');
      }

      expect(mockTransport.requestCalls.length).toBe(0); // No request made
    });

    it('returns NOT_FOUND for non-existent session (SESSION-CLIENT-NOT-FOUND-1)', async () => {
      mockTransport.setResponses([
        createResponse(404, {
          ok: false,
          error: {
            errorCode: 'NOT_FOUND',
            message: 'Session not found'
          }
        }, false)
      ]);

      const result = await client.getSession('non-existent');

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('NOT_FOUND');
      }
    });
  });

  describe('listSessions', () => {
    it('lists all sessions successfully', async () => {
      const mockSessions: SessionType[] = [
        mockSession,
        {
          sessionId: 'test-session-id-2',
          state: 'closed',
          createdAt: '2024-01-02T00:00:00Z',
          closedAt: '2024-01-02T01:00:00Z',
        }
      ];

      mockTransport.setResponses([
        createResponse(200, { ok: true, data: mockSessions })
      ]);

      const result = await client.listSessions();

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data).toHaveLength(2);
        expect(result.data[0].sessionId).toBe('test-session-id');
        expect(result.data[1].sessionId).toBe('test-session-id-2');
      }
    });

    it('returns empty array when no sessions exist', async () => {
      mockTransport.setResponses([
        createResponse(200, { ok: true, data: [] })
      ]);

      const result = await client.listSessions();

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data).toHaveLength(0);
      }
    });
  });

  describe('closeSession', () => {
    it('closes a session successfully', async () => {
      const closedSession: SessionType = {
        ...mockSession,
        state: 'closed',
        closedAt: '2024-01-01T01:00:00Z',
      };

      mockTransport.setResponses([
        createResponse(200, { ok: true, data: closedSession })
      ]);

      const result = await client.closeSession('test-session-id');

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.state).toBe('closed');
        expect(result.data.closedAt).toBeDefined();
      }

      expect(mockTransport.requestCalls[0].method).toBe('POST');
      expect(mockTransport.requestCalls[0].url).toContain('/sessions/test-session-id/close');
    });

    it('returns validation error for empty session ID', async () => {
      const result = await client.closeSession('');

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('VALIDATION_ERROR');
      }

      expect(mockTransport.requestCalls.length).toBe(0);
    });

    it('returns CONFLICT for already closed session (SESSION-CLIENT-CONFLICT-1)', async () => {
      mockTransport.setResponses([
        createResponse(409, {
          ok: false,
          error: {
            errorCode: 'SESSION_CLOSED',
            message: 'Session already closed'
          }
        }, false)
      ]);

      const result = await client.closeSession('test-session-id');

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('SESSION_CLOSED');
      }
    });
  });

  describe('validation tests (SESSION-CLIENT-VALIDATION-1)', () => {
    it('validates all session ID inputs', async () => {
      const testCases = [
        { input: '', shouldFail: true },
        { input: '   ', shouldFail: true },
        { input: 'valid-id', shouldFail: false },
      ];

      for (const testCase of testCases) {
        const result = await client.getSession(testCase.input);

        if (testCase.shouldFail) {
          expect(result.ok).toBe(false);
          if (!result.ok) {
            expect(result.error.errorCode).toBe('VALIDATION_ERROR');
          }
        } else {
          // For valid ID, the request will be made (we need a mock response)
          mockTransport.setResponses([
            createResponse(200, { ok: true, data: mockSession })
          ]);
          mockTransport.reset();
          mockTransport.setResponses([
            createResponse(200, { ok: true, data: mockSession })
          ]);

          const validResult = await client.getSession(testCase.input);
          expect(validResult.ok).toBe(true);
        }
      }
    });
  });
});
