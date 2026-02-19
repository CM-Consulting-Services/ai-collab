import { describe, it, expect, beforeEach } from 'vitest';
import { ArtifactClient } from './artifact-client.js';
import { HttpClient } from './http-client.js';
import { TransportAdapter, RequestOptions } from './transport-adapter.js';
import type { Artifact, PlanArtifactType } from '@ai-collab/protocol';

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

describe('ArtifactClient', () => {
  let mockTransport: MockTransportAdapter;
  let httpClient: HttpClient;
  let client: ArtifactClient;

  beforeEach(() => {
    mockTransport = new MockTransportAdapter();
    httpClient = new HttpClient('http://localhost:3000', mockTransport);
    client = new ArtifactClient(httpClient);
  });

  const mockPlanArtifact: PlanArtifactType = {
    artifactId: '550e8400-e29b-41d4-a716-446655440001',
    artifactType: 'plan',
    sessionId: '550e8400-e29b-41d4-a716-446655440000',
    version: 1,
    createdAt: '2024-01-01T00:00:00Z',
    model: { vendor: 'test', name: 'model' },
    tags: [],
    problemSummary: 'Test problem',
    assumptions: [],
    unknowns: [],
    hypotheses: [
      {
        id: 'h1',
        statement: 'Test hypothesis',
        falsification: {
          test: 'Test it',
          expectedIfTrue: 'Success',
          expectedIfFalse: 'Failure'
        }
      }
    ],
    steps: []
  };

  describe('getArtifact', () => {
    it('retrieves artifact by ID successfully', async () => {
      mockTransport.setResponses([
        createResponse(200, { ok: true, data: mockPlanArtifact })
      ]);

      const result = await client.getArtifact('550e8400-e29b-41d4-a716-446655440001');

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.artifactId).toBe('550e8400-e29b-41d4-a716-446655440001');
        expect(result.data.artifactType).toBe('plan');
      }

      expect(mockTransport.requestCalls[0].method).toBe('GET');
      expect(mockTransport.requestCalls[0].url).toContain('/artifacts/');
    });

    it('returns validation error for empty artifact ID', async () => {
      const result = await client.getArtifact('');

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('VALIDATION_ERROR');
        expect(result.error.message).toContain('artifactId is required');
      }

      expect(mockTransport.requestCalls.length).toBe(0); // No request made
    });

    it('returns NOT_FOUND for non-existent artifact', async () => {
      mockTransport.setResponses([
        createResponse(404, {
          ok: false,
          error: {
            errorCode: 'NOT_FOUND',
            message: 'Artifact not found'
          }
        }, false)
      ]);

      const result = await client.getArtifact('non-existent');

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('NOT_FOUND');
      }
    });

    it('handles discriminated union artifacts (plan)', async () => {
      mockTransport.setResponses([
        createResponse(200, { ok: true, data: mockPlanArtifact })
      ]);

      const result = await client.getArtifact('550e8400-e29b-41d4-a716-446655440001');

      expect(result.ok).toBe(true);
      if (result.ok) {
        // Type guard on discriminated union
        if (result.data.artifactType === 'plan') {
          expect(result.data.hypotheses).toBeDefined();
          expect(result.data.steps).toBeDefined();
        }
      }
    });
  });

  describe('getArtifactVersion', () => {
    it('retrieves artifact by ID and version — calls correct URL path (14.1.3-url-path)', async () => {
      mockTransport.setResponses([
        createResponse(200, { ok: true, data: mockPlanArtifact })
      ]);

      const result = await client.getArtifactVersion('550e8400-e29b-41d4-a716-446655440001', 2);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.artifactId).toBe('550e8400-e29b-41d4-a716-446655440001');
      }

      // Assert exact URL path
      expect(mockTransport.requestCalls[0].url).toContain(
        '/artifacts/550e8400-e29b-41d4-a716-446655440001/versions/2'
      );
    });

    it('returns validation error for empty artifactId without fetching (14.1.3-empty-id)', async () => {
      const result = await client.getArtifactVersion('', 1);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('VALIDATION_ERROR');
        expect(result.error.message).toContain('artifactId is required');
      }

      expect(mockTransport.requestCalls.length).toBe(0); // No request made
    });

    it('returns validation error for version=0 without fetching (14.1.3-version-zero)', async () => {
      const result = await client.getArtifactVersion('550e8400-e29b-41d4-a716-446655440001', 0);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('VALIDATION_ERROR');
        expect(result.error.message).toContain('version must be a positive integer');
      }

      expect(mockTransport.requestCalls.length).toBe(0); // No request made
    });

    it('returns validation error for negative version without fetching (14.1.3-version-negative)', async () => {
      const result = await client.getArtifactVersion('550e8400-e29b-41d4-a716-446655440001', -1);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('VALIDATION_ERROR');
      }

      expect(mockTransport.requestCalls.length).toBe(0); // No request made
    });

    it('handles NOT_FOUND for non-existent version (14.1.3-not-found)', async () => {
      mockTransport.setResponses([
        createResponse(404, {
          ok: false,
          error: {
            errorCode: 'NOT_FOUND',
            message: 'Artifact version not found'
          }
        }, false)
      ]);

      const result = await client.getArtifactVersion('550e8400-e29b-41d4-a716-446655440001', 99);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('NOT_FOUND');
      }
    });
  });

  describe('listSessionArtifacts', () => {
    it('lists artifacts for a session successfully', async () => {
      const mockArtifacts: Artifact[] = [mockPlanArtifact];

      mockTransport.setResponses([
        createResponse(200, { ok: true, data: mockArtifacts })
      ]);

      const result = await client.listSessionArtifacts('550e8400-e29b-41d4-a716-446655440000');

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data).toHaveLength(1);
        expect(result.data[0].artifactId).toBe('550e8400-e29b-41d4-a716-446655440001');
      }

      expect(mockTransport.requestCalls[0].url).toContain('/sessions/');
    });

    it('returns validation error for empty session ID', async () => {
      const result = await client.listSessionArtifacts('');

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.errorCode).toBe('VALIDATION_ERROR');
      }

      expect(mockTransport.requestCalls.length).toBe(0);
    });

    it('returns empty array when session has no artifacts', async () => {
      mockTransport.setResponses([
        createResponse(200, { ok: true, data: [] })
      ]);

      const result = await client.listSessionArtifacts('550e8400-e29b-41d4-a716-446655440000');

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data).toHaveLength(0);
      }
    });
  });

  describe('listArtifacts', () => {
    it('lists all artifacts successfully', async () => {
      const mockArtifacts: Artifact[] = [
        mockPlanArtifact,
        {
          ...mockPlanArtifact,
          artifactId: '550e8400-e29b-41d4-a716-446655440002',
          sessionId: '550e8400-e29b-41d4-a716-446655440003'
        }
      ];

      mockTransport.setResponses([
        createResponse(200, { ok: true, data: mockArtifacts })
      ]);

      const result = await client.listArtifacts();

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data).toHaveLength(2);
        expect(result.data[0].artifactId).toBe('550e8400-e29b-41d4-a716-446655440001');
        expect(result.data[1].artifactId).toBe('550e8400-e29b-41d4-a716-446655440002');
      }

      expect(mockTransport.requestCalls[0].url).toContain('/artifacts');
      expect(mockTransport.requestCalls[0].url).not.toContain('/sessions/');
    });

    it('returns empty array when no artifacts exist', async () => {
      mockTransport.setResponses([
        createResponse(200, { ok: true, data: [] })
      ]);

      const result = await client.listArtifacts();

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data).toHaveLength(0);
      }
    });
  });
});
