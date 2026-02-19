import { describe, it, expect } from 'vitest';
import {
  FlowPolicy,
  ProviderAssignments,
  ModelConfigOverrides,
  WorkspaceContext,
  OrchestrationRequest,
  ArtifactSummary,
  StepError,
  TokenUsage,
  OrchestrationResponse,
  OrchestrationStreamEvent,
  RunState,
  VerificationRunRequest,
  RunResult,
} from './orchestration.js';

describe('FlowPolicy', () => {
  it('validates with default values', () => {
    const result = FlowPolicy.safeParse({});
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.allowConcurrentFlows).toBe(false);
      expect(result.data.onDisconnect).toBe('continue');
    }
  });

  it('validates with all fields', () => {
    const result = FlowPolicy.safeParse({
      allowConcurrentFlows: true,
      onDisconnect: 'cancel',
      maxFlowTokens: 100000,
      maxFlowDurationSec: 300,
    });
    expect(result.success).toBe(true);
  });

  it('rejects negative maxFlowTokens', () => {
    const result = FlowPolicy.safeParse({
      maxFlowTokens: -100,
    });
    expect(result.success).toBe(false);
  });

  it('rejects invalid onDisconnect value', () => {
    const result = FlowPolicy.safeParse({
      onDisconnect: 'invalid',
    });
    expect(result.success).toBe(false);
  });

  it('rejects unknown fields', () => {
    const result = FlowPolicy.safeParse({
      unknownField: 'value',
    });
    expect(result.success).toBe(false);
  });
});

describe('ProviderAssignments', () => {
  it('validates empty assignments', () => {
    const result = ProviderAssignments.safeParse({});
    expect(result.success).toBe(true);
  });

  it('validates with partial assignments', () => {
    const result = ProviderAssignments.safeParse({
      plan: { vendor: 'anthropic', name: 'claude-3-5-sonnet-20241022' },
      critique: { vendor: 'openai', name: 'gpt-4' },
    });
    expect(result.success).toBe(true);
  });

  it('rejects invalid model ref', () => {
    const result = ProviderAssignments.safeParse({
      plan: { vendor: '', name: 'claude-3-5-sonnet-20241022' },
    });
    expect(result.success).toBe(false);
  });

  it('rejects unknown artifact types', () => {
    const result = ProviderAssignments.safeParse({
      unknownArtifact: { vendor: 'anthropic', name: 'claude' },
    });
    expect(result.success).toBe(false);
  });
});

describe('ModelConfigOverrides', () => {
  it('validates empty config', () => {
    const result = ModelConfigOverrides.safeParse({});
    expect(result.success).toBe(true);
  });

  it('validates with all fields', () => {
    const result = ModelConfigOverrides.safeParse({
      temperature: 0.7,
      maxTokens: 8000,
    });
    expect(result.success).toBe(true);
  });

  it('rejects temperature below 0', () => {
    const result = ModelConfigOverrides.safeParse({
      temperature: -0.1,
    });
    expect(result.success).toBe(false);
  });

  it('rejects temperature above 2', () => {
    const result = ModelConfigOverrides.safeParse({
      temperature: 2.1,
    });
    expect(result.success).toBe(false);
  });

  it('rejects negative maxTokens', () => {
    const result = ModelConfigOverrides.safeParse({
      maxTokens: -1,
    });
    expect(result.success).toBe(false);
  });
});

describe('WorkspaceContext', () => {
  it('validates empty context', () => {
    const result = WorkspaceContext.safeParse({});
    expect(result.success).toBe(true);
  });

  it('validates with files', () => {
    const result = WorkspaceContext.safeParse({
      files: [
        { path: 'src/index.ts', content: 'console.log("hello");', language: 'typescript' },
        { path: 'README.md', content: '# Project' },
      ],
    });
    expect(result.success).toBe(true);
  });

  it('validates with metadata', () => {
    const result = WorkspaceContext.safeParse({
      metadata: { projectName: 'test', version: '1.0.0' },
    });
    expect(result.success).toBe(true);
  });

  it('rejects empty file path', () => {
    const result = WorkspaceContext.safeParse({
      files: [{ path: '', content: 'test' }],
    });
    expect(result.success).toBe(false);
  });

  it('rejects unknown fields', () => {
    const result = WorkspaceContext.safeParse({
      unknownField: 'value',
    });
    expect(result.success).toBe(false);
  });
});

describe('OrchestrationRequest', () => {
  const validRequest = {
    sessionId: 'session-123',
    problemDescription: 'Fix the authentication bug',
  };

  it('validates minimal valid request', () => {
    const result = OrchestrationRequest.safeParse(validRequest);
    expect(result.success).toBe(true);
  });

  it('validates complete request with all optional fields', () => {
    const result = OrchestrationRequest.safeParse({
      ...validRequest,
      workspaceContext: {
        files: [{ path: 'src/auth.ts', content: 'export function auth() {}' }],
        metadata: { branch: 'main' },
      },
      modelConfig: {
        temperature: 0.5,
        maxTokens: 4000,
      },
      providers: {
        plan: { vendor: 'anthropic', name: 'claude-3-5-sonnet-20241022' },
      },
      idempotencyKey: 'req-abc-123',
      flowPolicy: {
        allowConcurrentFlows: false,
        onDisconnect: 'continue',
        maxFlowTokens: 50000,
      },
    });
    expect(result.success).toBe(true);
  });

  it('rejects empty sessionId', () => {
    const result = OrchestrationRequest.safeParse({
      ...validRequest,
      sessionId: '',
    });
    expect(result.success).toBe(false);
  });

  it('rejects empty problemDescription', () => {
    const result = OrchestrationRequest.safeParse({
      ...validRequest,
      problemDescription: '',
    });
    expect(result.success).toBe(false);
  });

  it('rejects whitespace-only problemDescription', () => {
    const result = OrchestrationRequest.safeParse({
      ...validRequest,
      problemDescription: '   ',
    });
    expect(result.success).toBe(false);
  });

  it('rejects empty idempotencyKey', () => {
    const result = OrchestrationRequest.safeParse({
      ...validRequest,
      idempotencyKey: '',
    });
    expect(result.success).toBe(false);
  });

  it('rejects unknown fields', () => {
    const result = OrchestrationRequest.safeParse({
      ...validRequest,
      unknownField: 'value',
    });
    expect(result.success).toBe(false);
  });

  it('rejects invalid nested objects', () => {
    const result = OrchestrationRequest.safeParse({
      ...validRequest,
      modelConfig: {
        temperature: 3.0, // exceeds max
      },
    });
    expect(result.success).toBe(false);
  });
});

describe('ArtifactSummary', () => {
  it('validates valid artifact summary', () => {
    const result = ArtifactSummary.safeParse({
      artifactId: '123e4567-e89b-12d3-a456-426614174000',
      artifactType: 'plan',
      version: 1,
    });
    expect(result.success).toBe(true);
  });

  it('rejects invalid UUID', () => {
    const result = ArtifactSummary.safeParse({
      artifactId: 'not-a-uuid',
      artifactType: 'plan',
      version: 1,
    });
    expect(result.success).toBe(false);
  });

  it('rejects invalid artifact type', () => {
    const result = ArtifactSummary.safeParse({
      artifactId: '123e4567-e89b-12d3-a456-426614174000',
      artifactType: 'unknown',
      version: 1,
    });
    expect(result.success).toBe(false);
  });

  it('rejects version 0', () => {
    const result = ArtifactSummary.safeParse({
      artifactId: '123e4567-e89b-12d3-a456-426614174000',
      artifactType: 'plan',
      version: 0,
    });
    expect(result.success).toBe(false);
  });

  it('rejects negative version', () => {
    const result = ArtifactSummary.safeParse({
      artifactId: '123e4567-e89b-12d3-a456-426614174000',
      artifactType: 'plan',
      version: -1,
    });
    expect(result.success).toBe(false);
  });
});

describe('StepError', () => {
  it('validates valid step error', () => {
    const result = StepError.safeParse({
      stepId: 'plan',
      artifactType: 'plan',
      errorCode: 'VALIDATION_ERROR',
      message: 'Invalid input',
    });
    expect(result.success).toBe(true);
  });

  it('validates with details', () => {
    const result = StepError.safeParse({
      stepId: 'critique',
      artifactType: 'critique',
      errorCode: 'INTERNAL_ERROR',
      message: 'Provider failed',
      details: { provider: 'openai', statusCode: 500 },
    });
    expect(result.success).toBe(true);
  });

  it('rejects empty stepId', () => {
    const result = StepError.safeParse({
      stepId: '',
      artifactType: 'plan',
      errorCode: 'VALIDATION_ERROR',
      message: 'Error',
    });
    expect(result.success).toBe(false);
  });

  it('rejects empty message', () => {
    const result = StepError.safeParse({
      stepId: 'plan',
      artifactType: 'plan',
      errorCode: 'VALIDATION_ERROR',
      message: '',
    });
    expect(result.success).toBe(false);
  });
});

describe('TokenUsage', () => {
  it('validates valid token usage', () => {
    const result = TokenUsage.safeParse({
      totalInputTokens: 1000,
      totalOutputTokens: 500,
      totalLatencyMs: 2500,
    });
    expect(result.success).toBe(true);
  });

  it('validates zero values', () => {
    const result = TokenUsage.safeParse({
      totalInputTokens: 0,
      totalOutputTokens: 0,
      totalLatencyMs: 0,
    });
    expect(result.success).toBe(true);
  });

  it('rejects negative totalInputTokens', () => {
    const result = TokenUsage.safeParse({
      totalInputTokens: -1,
      totalOutputTokens: 500,
      totalLatencyMs: 2500,
    });
    expect(result.success).toBe(false);
  });

  it('rejects negative totalOutputTokens', () => {
    const result = TokenUsage.safeParse({
      totalInputTokens: 1000,
      totalOutputTokens: -1,
      totalLatencyMs: 2500,
    });
    expect(result.success).toBe(false);
  });

  it('rejects negative totalLatencyMs', () => {
    const result = TokenUsage.safeParse({
      totalInputTokens: 1000,
      totalOutputTokens: 500,
      totalLatencyMs: -1,
    });
    expect(result.success).toBe(false);
  });
});

describe('OrchestrationResponse', () => {
  const validResponse = {
    flowId: '123e4567-e89b-12d3-a456-426614174000',
    sessionId: 'session-123',
    status: 'completed' as const,
    artifacts: [
      {
        artifactId: '223e4567-e89b-12d3-a456-426614174000',
        artifactType: 'plan' as const,
        version: 1,
      },
    ],
    usage: {
      totalInputTokens: 1000,
      totalOutputTokens: 500,
      totalLatencyMs: 2500,
    },
  };

  it('validates valid completed response', () => {
    const result = OrchestrationResponse.safeParse(validResponse);
    expect(result.success).toBe(true);
  });

  it('validates partial response with errors', () => {
    const result = OrchestrationResponse.safeParse({
      ...validResponse,
      status: 'partial',
      errors: [
        {
          stepId: 'critique',
          artifactType: 'critique',
          errorCode: 'INTERNAL_ERROR',
          message: 'Provider failed',
        },
      ],
    });
    expect(result.success).toBe(true);
  });

  it('validates failed response with no artifacts', () => {
    const result = OrchestrationResponse.safeParse({
      ...validResponse,
      status: 'failed',
      artifacts: [],
      errors: [
        {
          stepId: 'plan',
          artifactType: 'plan',
          errorCode: 'VALIDATION_ERROR',
          message: 'Invalid input',
        },
      ],
    });
    expect(result.success).toBe(true);
  });

  it('validates cancelled response', () => {
    const result = OrchestrationResponse.safeParse({
      ...validResponse,
      status: 'cancelled',
      artifacts: [],
    });
    expect(result.success).toBe(true);
  });

  it('rejects invalid flowId', () => {
    const result = OrchestrationResponse.safeParse({
      ...validResponse,
      flowId: 'not-a-uuid',
    });
    expect(result.success).toBe(false);
  });

  it('rejects invalid status', () => {
    const result = OrchestrationResponse.safeParse({
      ...validResponse,
      status: 'unknown',
    });
    expect(result.success).toBe(false);
  });

  it('rejects missing required fields', () => {
    const result = OrchestrationResponse.safeParse({
      flowId: '123e4567-e89b-12d3-a456-426614174000',
      sessionId: 'session-123',
      status: 'completed',
      // missing artifacts and usage
    });
    expect(result.success).toBe(false);
  });

  it('rejects unknown fields', () => {
    const result = OrchestrationResponse.safeParse({
      ...validResponse,
      unknownField: 'value',
    });
    expect(result.success).toBe(false);
  });
});

describe('OrchestrationStreamEvent', () => {
  const baseEvent = {
    seq: 1,
    ts: '2024-01-01T12:00:00.000Z',
    flowId: '123e4567-e89b-12d3-a456-426614174000',
    sessionId: '223e4567-e89b-12d3-a456-426614174000',
  };

  describe('progress event', () => {
    it('validates valid progress event', () => {
      const result = OrchestrationStreamEvent.safeParse({
        ...baseEvent,
        kind: 'progress',
        data: {
          phase: 'plan',
          message: 'Generating plan',
        },
      });
      expect(result.success).toBe(true);
    });

    it('rejects missing phase', () => {
      const result = OrchestrationStreamEvent.safeParse({
        ...baseEvent,
        kind: 'progress',
        data: {
          message: 'Generating plan',
        },
      });
      expect(result.success).toBe(false);
    });

    it('rejects missing message', () => {
      const result = OrchestrationStreamEvent.safeParse({
        ...baseEvent,
        kind: 'progress',
        data: {
          phase: 'plan',
        },
      });
      expect(result.success).toBe(false);
    });
  });

  describe('artifact event', () => {
    it('validates valid artifact event', () => {
      const result = OrchestrationStreamEvent.safeParse({
        ...baseEvent,
        kind: 'artifact',
        data: {
          artifactId: '323e4567-e89b-12d3-a456-426614174000',
          artifactType: 'plan',
        },
      });
      expect(result.success).toBe(true);
    });

    it('validates all artifact types', () => {
      const types = ['plan', 'critique', 'decision', 'patch'];
      types.forEach((artifactType) => {
        const result = OrchestrationStreamEvent.safeParse({
          ...baseEvent,
          kind: 'artifact',
          data: {
            artifactId: '323e4567-e89b-12d3-a456-426614174000',
            artifactType,
          },
        });
        expect(result.success).toBe(true);
      });
    });

    it('rejects invalid artifact type', () => {
      const result = OrchestrationStreamEvent.safeParse({
        ...baseEvent,
        kind: 'artifact',
        data: {
          artifactId: '323e4567-e89b-12d3-a456-426614174000',
          artifactType: 'unknown',
        },
      });
      expect(result.success).toBe(false);
    });

    it('rejects invalid artifactId UUID', () => {
      const result = OrchestrationStreamEvent.safeParse({
        ...baseEvent,
        kind: 'artifact',
        data: {
          artifactId: 'not-a-uuid',
          artifactType: 'plan',
        },
      });
      expect(result.success).toBe(false);
    });
  });

  describe('error event', () => {
    it('validates valid error event', () => {
      const result = OrchestrationStreamEvent.safeParse({
        ...baseEvent,
        kind: 'error',
        data: {
          errorCode: 'INTERNAL_ERROR',
          message: 'Something went wrong',
        },
      });
      expect(result.success).toBe(true);
    });

    it('validates error event with details', () => {
      const result = OrchestrationStreamEvent.safeParse({
        ...baseEvent,
        kind: 'error',
        data: {
          errorCode: 'BACKPRESSURE_EXCEEDED',
          message: 'Client consuming events too slowly',
          details: {
            bufferSize: 256,
            bufferBytes: 2097152,
          },
        },
      });
      expect(result.success).toBe(true);
    });

    it('rejects invalid error code', () => {
      const result = OrchestrationStreamEvent.safeParse({
        ...baseEvent,
        kind: 'error',
        data: {
          errorCode: 'UNKNOWN_ERROR',
          message: 'Error',
        },
      });
      expect(result.success).toBe(false);
    });

    it('rejects empty message', () => {
      const result = OrchestrationStreamEvent.safeParse({
        ...baseEvent,
        kind: 'error',
        data: {
          errorCode: 'INTERNAL_ERROR',
          message: '',
        },
      });
      expect(result.success).toBe(false);
    });
  });

  describe('done event', () => {
    it('validates done event with success true', () => {
      const result = OrchestrationStreamEvent.safeParse({
        ...baseEvent,
        kind: 'done',
        data: {
          success: true,
        },
      });
      expect(result.success).toBe(true);
    });

    it('validates done event with success false', () => {
      const result = OrchestrationStreamEvent.safeParse({
        ...baseEvent,
        kind: 'done',
        data: {
          success: false,
        },
      });
      expect(result.success).toBe(true);
    });

    it('rejects missing success field', () => {
      const result = OrchestrationStreamEvent.safeParse({
        ...baseEvent,
        kind: 'done',
        data: {},
      });
      expect(result.success).toBe(false);
    });
  });

  describe('heartbeat event', () => {
    it('validates heartbeat event with empty data', () => {
      const result = OrchestrationStreamEvent.safeParse({
        ...baseEvent,
        kind: 'heartbeat',
        data: {},
      });
      expect(result.success).toBe(true);
    });

    it('rejects heartbeat with extra fields in data', () => {
      const result = OrchestrationStreamEvent.safeParse({
        ...baseEvent,
        kind: 'heartbeat',
        data: {
          extraField: 'value',
        },
      });
      expect(result.success).toBe(false);
    });
  });

  describe('common fields', () => {
    it('rejects negative seq', () => {
      const result = OrchestrationStreamEvent.safeParse({
        ...baseEvent,
        seq: -1,
        kind: 'heartbeat',
        data: {},
      });
      expect(result.success).toBe(false);
    });

    it('rejects invalid timestamp', () => {
      const result = OrchestrationStreamEvent.safeParse({
        ...baseEvent,
        ts: 'not-a-timestamp',
        kind: 'heartbeat',
        data: {},
      });
      expect(result.success).toBe(false);
    });

    it('rejects invalid flowId UUID', () => {
      const result = OrchestrationStreamEvent.safeParse({
        ...baseEvent,
        flowId: 'not-a-uuid',
        kind: 'heartbeat',
        data: {},
      });
      expect(result.success).toBe(false);
    });

    it('rejects invalid sessionId UUID', () => {
      const result = OrchestrationStreamEvent.safeParse({
        ...baseEvent,
        sessionId: 'not-a-uuid',
        kind: 'heartbeat',
        data: {},
      });
      expect(result.success).toBe(false);
    });

    it('rejects unknown kind', () => {
      const result = OrchestrationStreamEvent.safeParse({
        ...baseEvent,
        kind: 'unknown',
        data: {},
      });
      expect(result.success).toBe(false);
    });
  });

  describe('discriminated union', () => {
    it('correctly discriminates by kind field', () => {
      const events = [
        { kind: 'progress', data: { phase: 'plan', message: 'Planning' } },
        { kind: 'artifact', data: { artifactId: '323e4567-e89b-12d3-a456-426614174000', artifactType: 'plan' } },
        { kind: 'error', data: { errorCode: 'INTERNAL_ERROR', message: 'Error' } },
        { kind: 'done', data: { success: true } },
        { kind: 'heartbeat', data: {} },
      ];

      events.forEach((eventData) => {
        const result = OrchestrationStreamEvent.safeParse({
          ...baseEvent,
          ...eventData,
        });
        expect(result.success).toBe(true);
      });
    });

    it('rejects mismatched kind and data shape', () => {
      const result = OrchestrationStreamEvent.safeParse({
        ...baseEvent,
        kind: 'progress',
        data: {
          success: true, // This is for 'done' event, not 'progress'
        },
      });
      expect(result.success).toBe(false);
    });
  });
});

// UUIDs used as fixtures
const VALID_UUID = '123e4567-e89b-12d3-a456-426614174000';
const VALID_UUID_2 = '223e4567-e89b-12d3-a456-426614174000';

describe('RunState', () => {
  it('accepts all valid states', () => {
    const states = ['queued', 'running', 'success', 'failure', 'timeout', 'cancelled'];
    states.forEach((state) => {
      const result = RunState.safeParse(state);
      expect(result.success).toBe(true);
    });
  });

  it('rejects unknown state strings', () => {
    const result = RunState.safeParse('denied');
    expect(result.success).toBe(false);
  });

  it('rejects empty string', () => {
    const result = RunState.safeParse('');
    expect(result.success).toBe(false);
  });
});

describe('VerificationRunRequest', () => {
  const validRequest = {
    sessionId: 'session-abc',
    decisionArtifactId: VALID_UUID,
    decisionVersion: 1,
    commands: ['npm test'],
  };

  it('validates a valid minimal request', () => {
    const result = VerificationRunRequest.safeParse(validRequest);
    expect(result.success).toBe(true);
  });

  it('validates a request with optional timeoutMs', () => {
    const result = VerificationRunRequest.safeParse({
      ...validRequest,
      timeoutMs: 60000,
    });
    expect(result.success).toBe(true);
  });

  it('validates a request with maximum allowed commands', () => {
    const result = VerificationRunRequest.safeParse({
      ...validRequest,
      commands: Array.from({ length: 10 }, (_, i) => `npm run step-${i}`),
    });
    expect(result.success).toBe(true);
  });

  it('rejects a request with 0 commands', () => {
    const result = VerificationRunRequest.safeParse({
      ...validRequest,
      commands: [],
    });
    expect(result.success).toBe(false);
  });

  it('rejects a request with more than 10 commands', () => {
    const result = VerificationRunRequest.safeParse({
      ...validRequest,
      commands: Array.from({ length: 11 }, (_, i) => `npm run step-${i}`),
    });
    expect(result.success).toBe(false);
  });

  it('rejects decisionVersion of 0', () => {
    const result = VerificationRunRequest.safeParse({
      ...validRequest,
      decisionVersion: 0,
    });
    expect(result.success).toBe(false);
  });

  it('rejects timeoutMs below minimum (999 ms)', () => {
    const result = VerificationRunRequest.safeParse({
      ...validRequest,
      timeoutMs: 999,
    });
    expect(result.success).toBe(false);
  });

  it('rejects timeoutMs above maximum (300001 ms)', () => {
    const result = VerificationRunRequest.safeParse({
      ...validRequest,
      timeoutMs: 300001,
    });
    expect(result.success).toBe(false);
  });

  it('rejects an invalid decisionArtifactId (non-UUID)', () => {
    const result = VerificationRunRequest.safeParse({
      ...validRequest,
      decisionArtifactId: 'not-a-uuid',
    });
    expect(result.success).toBe(false);
  });

  it('rejects unknown fields', () => {
    const result = VerificationRunRequest.safeParse({
      ...validRequest,
      unknownField: 'value',
    });
    expect(result.success).toBe(false);
  });
});

describe('RunResult', () => {
  const validOutput = {
    command: 'npm test',
    exitCode: 0,
    stdout: 'All tests passed',
    stderr: '',
    durationMs: 4200,
  };

  const validResult = {
    sessionId: 'session-abc',
    decisionArtifactId: VALID_UUID,
    runId: VALID_UUID_2,
    state: 'success' as const,
    commands: ['npm test'],
    outputs: [validOutput],
    startedAt: '2026-02-19T10:00:00.000Z',
  };

  it('validates a valid successful RunResult', () => {
    const result = RunResult.safeParse(validResult);
    expect(result.success).toBe(true);
  });

  it('validates a RunResult with state "failure" and no errorCode (errorCode is optional)', () => {
    const result = RunResult.safeParse({
      ...validResult,
      state: 'failure',
      completedAt: '2026-02-19T10:01:00.000Z',
    });
    expect(result.success).toBe(true);
  });

  it('validates a RunResult with state "failure" and an errorCode', () => {
    const result = RunResult.safeParse({
      ...validResult,
      state: 'failure',
      completedAt: '2026-02-19T10:01:00.000Z',
      errorCode: 'ORCHESTRATION_TIMEOUT',
    });
    expect(result.success).toBe(true);
  });

  it('validates a RunResult with state "timeout" and completedAt', () => {
    const result = RunResult.safeParse({
      ...validResult,
      state: 'timeout',
      completedAt: '2026-02-19T10:06:00.000Z',
      errorCode: 'ORCHESTRATION_TIMEOUT',
    });
    expect(result.success).toBe(true);
  });

  it('rejects an invalid errorCode (unregistered string)', () => {
    const result = RunResult.safeParse({
      ...validResult,
      state: 'failure',
      errorCode: 'UNKNOWN_RUNNER_ERROR',
    });
    expect(result.success).toBe(false);
  });

  it('rejects stdout exceeding 50000 characters', () => {
    const result = RunResult.safeParse({
      ...validResult,
      outputs: [{
        ...validOutput,
        stdout: 'x'.repeat(50001),
      }],
    });
    expect(result.success).toBe(false);
  });

  it('rejects stderr exceeding 50000 characters', () => {
    const result = RunResult.safeParse({
      ...validResult,
      outputs: [{
        ...validOutput,
        stderr: 'e'.repeat(50001),
      }],
    });
    expect(result.success).toBe(false);
  });

  it('accepts stdout exactly at the 50000 character bound', () => {
    const result = RunResult.safeParse({
      ...validResult,
      outputs: [{
        ...validOutput,
        stdout: 'x'.repeat(50000),
      }],
    });
    expect(result.success).toBe(true);
  });

  it('rejects a negative durationMs', () => {
    const result = RunResult.safeParse({
      ...validResult,
      outputs: [{
        ...validOutput,
        durationMs: -1,
      }],
    });
    expect(result.success).toBe(false);
  });

  it('rejects an invalid runId (non-UUID)', () => {
    const result = RunResult.safeParse({
      ...validResult,
      runId: 'not-a-uuid',
    });
    expect(result.success).toBe(false);
  });

  it('rejects an invalid state', () => {
    const result = RunResult.safeParse({
      ...validResult,
      state: 'denied',
    });
    expect(result.success).toBe(false);
  });

  it('rejects unknown fields', () => {
    const result = RunResult.safeParse({
      ...validResult,
      unknownField: 'value',
    });
    expect(result.success).toBe(false);
  });

  it('validates a RunResult output entry with truncated: true', () => {
    const result = RunResult.safeParse({
      ...validResult,
      outputs: [{ ...validOutput, truncated: true }],
    });
    expect(result.success).toBe(true);
  });

  it('validates a RunResult output entry with truncated: false', () => {
    const result = RunResult.safeParse({
      ...validResult,
      outputs: [{ ...validOutput, truncated: false }],
    });
    expect(result.success).toBe(true);
  });

  it('validates a RunResult output entry with truncated omitted', () => {
    const result = RunResult.safeParse(validResult);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.outputs[0].truncated).toBeUndefined();
    }
  });

  it('validates a RunResult with state "cancelled"', () => {
    const result = RunResult.safeParse({
      ...validResult,
      state: 'cancelled',
      completedAt: '2026-02-19T10:01:00.000Z',
    });
    expect(result.success).toBe(true);
  });
});
