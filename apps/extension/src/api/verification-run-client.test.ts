/**
 * Tests for VerificationRunClient
 *
 * Verifies the HttpClient.get(path, RunResult) validation pattern.
 * Covers success and error response shapes.
 *
 * Law 2: Validation happens inside HttpClient (OkEnvelope(RunResult).safeParse).
 *         The client never casts responses directly.
 *
 * WBS 18.2.x
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { VerificationRunClient } from './verification-run-client.js';
import { HttpClient } from './http-client.js';
import type { TransportAdapter, RequestOptions } from './transport-adapter.js';
import type { RunResultType } from '@ai-collab/protocol';

// ---------------------------------------------------------------------------
// Mock transport
// ---------------------------------------------------------------------------

class MockTransportAdapter implements TransportAdapter {
  private responses: Response[] = [];
  private currentIndex = 0;
  public requestCalls: RequestOptions[] = [];

  setResponses(responses: Response[]): void {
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

  reset(): void {
    this.responses = [];
    this.currentIndex = 0;
    this.requestCalls = [];
  }
}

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

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const SESSION_ID = '550e8400-e29b-41d4-a716-446655440000';
const DECISION_ARTIFACT_ID = '550e8400-e29b-41d4-a716-446655440001';
const RUN_ID = '550e8400-e29b-41d4-a716-446655440002';

const MOCK_RUN: RunResultType = {
  sessionId: SESSION_ID,
  decisionArtifactId: DECISION_ARTIFACT_ID,
  runId: RUN_ID,
  state: 'success',
  commands: ['npm test'],
  outputs: [
    {
      command: 'npm test',
      exitCode: 0,
      stdout: 'All tests passed.',
      stderr: '',
      durationMs: 3200,
      truncated: false,
    },
  ],
  startedAt: '2026-02-19T10:00:00.000Z',
  completedAt: '2026-02-19T10:00:03.200Z',
};

const MOCK_RUN_TRUNCATED: RunResultType = {
  ...MOCK_RUN,
  runId: '550e8400-e29b-41d4-a716-446655440003',
  outputs: [
    {
      command: 'npm test',
      exitCode: 0,
      stdout: 'A'.repeat(1000),
      stderr: '',
      durationMs: 5000,
      truncated: true,  // Law 2: set by service, not inferred
    },
  ],
};

const MOCK_RUN_FAILURE: RunResultType = {
  ...MOCK_RUN,
  runId: '550e8400-e29b-41d4-a716-446655440004',
  state: 'failure',
  outputs: [
    {
      command: 'npm test',
      exitCode: 1,
      stdout: '',
      stderr: 'Test suite failed.',
      durationMs: 100,
    },
  ],
  errorCode: 'EXECUTION_FAILED',
  completedAt: '2026-02-19T10:00:00.100Z',
};

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('VerificationRunClient', () => {
  let mockTransport: MockTransportAdapter;
  let httpClient: HttpClient;
  let client: VerificationRunClient;

  beforeEach(() => {
    mockTransport = new MockTransportAdapter();
    httpClient = new HttpClient('http://localhost:3000', mockTransport);
    client = new VerificationRunClient(httpClient);
  });

  // -------------------------------------------------------------------------
  // getRun
  // -------------------------------------------------------------------------

  describe('getRun', () => {
    it('retrieves a run result successfully using HttpClient.get(path, RunResult)', async () => {
      mockTransport.setResponses([
        createResponse(200, { ok: true, data: MOCK_RUN }),
      ]);

      const result = await client.getRun(RUN_ID);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.runId).toBe(RUN_ID);
        expect(result.data.state).toBe('success');
        expect(result.data.outputs).toHaveLength(1);
      }

      // Verify correct path was used
      expect(mockTransport.requestCalls).toHaveLength(1);
      expect(mockTransport.requestCalls[0].method).toBe('GET');
      expect(mockTransport.requestCalls[0].url).toContain(`/runs/${RUN_ID}`);
    });

    it('returns validation error for empty runId', async () => {
      const result = await client.getRun('');

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('VALIDATION_ERROR');
        expect(result.error.message).toContain('runId');
      }

      // No HTTP request should have been made
      expect(mockTransport.requestCalls).toHaveLength(0);
    });

    it('returns validation error for whitespace-only runId', async () => {
      const result = await client.getRun('   ');

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('VALIDATION_ERROR');
      }
      expect(mockTransport.requestCalls).toHaveLength(0);
    });

    it('returns RUN_NOT_FOUND when service returns 404 with error envelope', async () => {
      mockTransport.setResponses([
        createResponse(
          404,
          { ok: false, error: { errorCode: 'RUN_NOT_FOUND', message: 'Run not found' } },
          false
        ),
      ]);

      const result = await client.getRun(RUN_ID);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('RUN_NOT_FOUND');
      }
    });

    it('returns EXECUTION_FAILED error code from failure run result', async () => {
      mockTransport.setResponses([
        createResponse(200, { ok: true, data: MOCK_RUN_FAILURE }),
      ]);

      const result = await client.getRun(RUN_ID);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.state).toBe('failure');
        expect(result.data.errorCode).toBe('EXECUTION_FAILED');
      }
    });

    it('returns POLICY_DENIED error when service returns 403 with error envelope', async () => {
      mockTransport.setResponses([
        createResponse(
          403,
          { ok: false, error: { errorCode: 'POLICY_DENIED', message: 'Command not on allowlist' } },
          false
        ),
      ]);

      const result = await client.getRun(RUN_ID);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        // UF-4: Trust ErrEnvelope.errorCode when present
        expect(result.error.errorCode).toBe('POLICY_DENIED');
      }
    });

    it('returns INTERNAL_ERROR on 500 without error envelope', async () => {
      mockTransport.setResponses([
        createResponse(500, null, false),
      ]);

      const result = await client.getRun(RUN_ID);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('INTERNAL_ERROR');
      }
    });

    it('returns INTERNAL_ERROR when response envelope shape is invalid (Law 2: fail closed)', async () => {
      // Service returns 200 but invalid envelope — safeParse rejects it
      mockTransport.setResponses([
        createResponse(200, { ok: true, data: { invalid: 'shape' } }),
      ]);

      const result = await client.getRun(RUN_ID);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('INTERNAL_ERROR');
      }
    });

    it('preserves truncated flag from protocol (Law 2: not inferred from string length)', async () => {
      mockTransport.setResponses([
        createResponse(200, { ok: true, data: MOCK_RUN_TRUNCATED }),
      ]);

      const result = await client.getRun(RUN_ID);

      expect(result.ok).toBe(true);
      if (result.ok) {
        // Law 2: truncated flag is from protocol — client must not strip or alter it
        expect(result.data.outputs[0].truncated).toBe(true);
      }
    });
  });

  // -------------------------------------------------------------------------
  // listRunsForSession
  // -------------------------------------------------------------------------

  describe('listRunsForSession', () => {
    it('lists runs for a session successfully', async () => {
      mockTransport.setResponses([
        createResponse(200, { ok: true, data: [MOCK_RUN, MOCK_RUN_FAILURE] }),
      ]);

      const result = await client.listRunsForSession(SESSION_ID);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data).toHaveLength(2);
      }

      expect(mockTransport.requestCalls[0].url).toContain(
        `/sessions/${SESSION_ID}/runs`
      );
    });

    it('returns validation error for empty sessionId', async () => {
      const result = await client.listRunsForSession('');

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('VALIDATION_ERROR');
      }
      expect(mockTransport.requestCalls).toHaveLength(0);
    });

    it('returns empty array when no runs exist', async () => {
      mockTransport.setResponses([
        createResponse(200, { ok: true, data: [] }),
      ]);

      const result = await client.listRunsForSession(SESSION_ID);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data).toHaveLength(0);
      }
    });

    it('returns NOT_FOUND when session does not exist', async () => {
      mockTransport.setResponses([
        createResponse(
          404,
          { ok: false, error: { errorCode: 'NOT_FOUND', message: 'Session not found' } },
          false
        ),
      ]);

      const result = await client.listRunsForSession(SESSION_ID);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('NOT_FOUND');
      }
    });
  });

  // -------------------------------------------------------------------------
  // listRunsForDecision
  // -------------------------------------------------------------------------

  describe('listRunsForDecision', () => {
    it('lists runs for a decision artifact successfully', async () => {
      mockTransport.setResponses([
        createResponse(200, { ok: true, data: [MOCK_RUN] }),
      ]);

      const result = await client.listRunsForDecision(SESSION_ID, DECISION_ARTIFACT_ID);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data).toHaveLength(1);
        expect(result.data[0].decisionArtifactId).toBe(DECISION_ARTIFACT_ID);
      }

      expect(mockTransport.requestCalls[0].url).toContain(
        `/sessions/${SESSION_ID}/decisions/${DECISION_ARTIFACT_ID}/runs`
      );
    });

    it('returns validation error for empty sessionId', async () => {
      const result = await client.listRunsForDecision('', DECISION_ARTIFACT_ID);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('VALIDATION_ERROR');
      }
    });

    it('returns validation error for empty decisionArtifactId', async () => {
      const result = await client.listRunsForDecision(SESSION_ID, '');

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('VALIDATION_ERROR');
        expect(result.error.message).toContain('decisionArtifactId');
      }
    });

    it('returns validation error for whitespace decisionArtifactId', async () => {
      const result = await client.listRunsForDecision(SESSION_ID, '   ');

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('VALIDATION_ERROR');
      }
    });
  });
});
