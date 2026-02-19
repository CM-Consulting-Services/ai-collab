import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { OrchestrationService } from './orchestration-service.js';
import type { OrchestrationRequestType, OrchestrationStreamEventType } from '@ai-collab/protocol';

describe('OrchestrationService', () => {
  let mockClient: any;
  let mockConfig: any;
  let service: OrchestrationService;

  beforeEach(() => {
    mockConfig = {
      getOrchestrationTimeout: vi.fn().mockReturnValue(5000)
    };
  });

  afterEach(() => {
    vi.clearAllTimers();
  });

  const mockRequest: OrchestrationRequestType = {
    sessionId: 'test-session-123',
    problemDescription: 'Test problem'
  };

  test('FM-SUCCESS: Returns success on done event with success=true', async () => {
    mockClient = {
      startOrchestrationSSE: async function* () {
        yield {
          kind: 'progress',
          seq: 0,
          ts: '2026-02-12T10:00:00Z',
          flowId: '11111111-1111-1111-1111-111111111111',
          sessionId: 'test-session-123',
          data: { phase: 'planning', message: 'Starting' }
        } as OrchestrationStreamEventType;
        yield {
          kind: 'artifact',
          seq: 1,
          ts: '2026-02-12T10:00:01Z',
          flowId: '11111111-1111-1111-1111-111111111111',
          sessionId: 'test-session-123',
          data: { artifactId: '22222222-2222-2222-2222-222222222222', artifactType: 'plan' as const }
        } as OrchestrationStreamEventType;
        yield {
          kind: 'done',
          seq: 2,
          ts: '2026-02-12T10:00:02Z',
          flowId: '11111111-1111-1111-1111-111111111111',
          sessionId: 'test-session-123',
          data: { success: true }
        } as OrchestrationStreamEventType;
      }
    };
    service = new OrchestrationService(mockClient, mockConfig);

    const result = await service.startOrchestration(mockRequest);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.status).toBe('completed');
      expect(result.data.artifacts).toHaveLength(1);
      expect(result.data.artifacts[0].artifactId).toBe('22222222-2222-2222-2222-222222222222');
    }
  });

  test('FM-3: Returns error on error event', async () => {
    mockClient = {
      startOrchestrationSSE: async function* () {
        yield {
          kind: 'error',
          seq: 0,
          ts: '2026-02-12T10:00:00Z',
          flowId: '11111111-1111-1111-1111-111111111111',
          sessionId: 'test-session-123',
          data: { errorCode: 'PROVIDER_UNAVAILABLE', message: 'Model unavailable' }
        } as OrchestrationStreamEventType;
      }
    };
    service = new OrchestrationService(mockClient, mockConfig);

    const result = await service.startOrchestration(mockRequest);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.errorCode).toBe('PROVIDER_UNAVAILABLE');
      expect(result.error.message).toBe('Model unavailable');
    }
  });

  test('FM-1: Returns timeout error when timeout reached', async () => {
    vi.useFakeTimers();

    mockClient = {
      startOrchestrationSSE: async function* () {
        yield {
          kind: 'progress',
          seq: 0,
          ts: '2026-02-12T10:00:00Z',
          flowId: '11111111-1111-1111-1111-111111111111',
          sessionId: 'test-session-123',
          data: { phase: 'planning', message: 'Starting' }
        } as OrchestrationStreamEventType;
        // Never yield terminal event - simulate hang
        await new Promise(resolve => setTimeout(resolve, 100000));
      }
    };
    mockConfig.getOrchestrationTimeout.mockReturnValue(1000);
    service = new OrchestrationService(mockClient, mockConfig);

    const resultPromise = service.startOrchestration(mockRequest);

    // Advance timers to trigger timeout
    await vi.advanceTimersByTimeAsync(1000);

    const result = await resultPromise;

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.errorCode).toBe('ORCHESTRATION_TIMEOUT');
      expect(result.error.message).toContain('timed out after 1000ms');
    }

    vi.useRealTimers();
  });

  test('FM-2: Returns error when stream ends without terminal event', async () => {
    mockClient = {
      startOrchestrationSSE: async function* () {
        yield {
          kind: 'progress',
          seq: 0,
          ts: '2026-02-12T10:00:00Z',
          flowId: '11111111-1111-1111-1111-111111111111',
          sessionId: 'test-session-123',
          data: { phase: 'planning', message: 'Starting' }
        } as OrchestrationStreamEventType;
        // Stream ends without done or error event
      }
    };
    service = new OrchestrationService(mockClient, mockConfig);

    const result = await service.startOrchestration(mockRequest);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.errorCode).toBe('INTERNAL_ERROR');
      expect(result.error.message).toContain('without terminal event');
    }
  });

  test('FM-4: Returns error when done event has success=false', async () => {
    mockClient = {
      startOrchestrationSSE: async function* () {
        yield {
          kind: 'done',
          seq: 0,
          ts: '2026-02-12T10:00:00Z',
          flowId: '11111111-1111-1111-1111-111111111111',
          sessionId: 'test-session-123',
          data: { success: false }
        } as OrchestrationStreamEventType;
      }
    };
    service = new OrchestrationService(mockClient, mockConfig);

    const result = await service.startOrchestration(mockRequest);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.errorCode).toBe('INTERNAL_ERROR');
      expect(result.error.message).toContain('flow failed');
    }
  });

  test('F-008: Timeout is cleared on success', async () => {
    const clearTimeoutSpy = vi.spyOn(global, 'clearTimeout');

    mockClient = {
      startOrchestrationSSE: async function* () {
        yield {
          kind: 'done',
          seq: 0,
          ts: '2026-02-12T10:00:00Z',
          flowId: '11111111-1111-1111-1111-111111111111',
          sessionId: 'test-session-123',
          data: { success: true }
        } as OrchestrationStreamEventType;
      }
    };
    service = new OrchestrationService(mockClient, mockConfig);

    await service.startOrchestration(mockRequest);

    expect(clearTimeoutSpy).toHaveBeenCalled();
    clearTimeoutSpy.mockRestore();
  });

  test('F-008: Timeout is cleared on error', async () => {
    const clearTimeoutSpy = vi.spyOn(global, 'clearTimeout');

    mockClient = {
      startOrchestrationSSE: async function* () {
        yield {
          kind: 'error',
          seq: 0,
          ts: '2026-02-12T10:00:00Z',
          flowId: '11111111-1111-1111-1111-111111111111',
          sessionId: 'test-session-123',
          data: { errorCode: 'INTERNAL_ERROR', message: 'Test error' }
        } as OrchestrationStreamEventType;
      }
    };
    service = new OrchestrationService(mockClient, mockConfig);

    await service.startOrchestration(mockRequest);

    expect(clearTimeoutSpy).toHaveBeenCalled();
    clearTimeoutSpy.mockRestore();
  });

  test('F-009: Builds response with multiple artifacts', async () => {
    mockClient = {
      startOrchestrationSSE: async function* () {
        yield {
          kind: 'artifact',
          seq: 0,
          ts: '2026-02-12T10:00:00Z',
          flowId: '11111111-1111-1111-1111-111111111111',
          sessionId: 'test-session-123',
          data: { artifactId: '22222222-2222-2222-2222-222222222222', artifactType: 'plan' as const }
        } as OrchestrationStreamEventType;
        yield {
          kind: 'artifact',
          seq: 1,
          ts: '2026-02-12T10:00:01Z',
          flowId: '11111111-1111-1111-1111-111111111111',
          sessionId: 'test-session-123',
          data: { artifactId: '33333333-3333-3333-3333-333333333333', artifactType: 'critique' as const }
        } as OrchestrationStreamEventType;
        yield {
          kind: 'done',
          seq: 2,
          ts: '2026-02-12T10:00:02Z',
          flowId: '11111111-1111-1111-1111-111111111111',
          sessionId: 'test-session-123',
          data: { success: true }
        } as OrchestrationStreamEventType;
      }
    };
    service = new OrchestrationService(mockClient, mockConfig);

    const result = await service.startOrchestration(mockRequest);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.artifacts).toHaveLength(2);
      expect(result.data.artifacts[0].artifactType).toBe('plan');
      expect(result.data.artifacts[1].artifactType).toBe('critique');
    }
  });
});
