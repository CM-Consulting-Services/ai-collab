import { describe, it, expect } from 'vitest';
import { buildFlowResult } from './result-builder.js';
import { sessionId, validPlan, validCritique } from './test-fixtures.js';
import type { StepError, ChainValidationResult, SchemaValidationResult, FlowTiming, TokenUsage } from './types.js';

describe('Result Builder', () => {
  const flowId = '550e8400-e29b-41d4-a716-446655440100' as const;

  const validChainValidation: ChainValidationResult = {
    valid: true,
    brokenLinks: []
  };

  const invalidChainValidation: ChainValidationResult = {
    valid: false,
    brokenLinks: [
      {
        from: { artifactId: '550e8400-e29b-41d4-a716-446655440011', version: 1 },
        to: { artifactId: '550e8400-e29b-41d4-a716-446655440010', version: 1 },
        reason: 'Test broken link'
      }
    ]
  };

  const validSchemaValidation: SchemaValidationResult = {
    valid: true,
    invalidArtifacts: []
  };

  const invalidSchemaValidation: SchemaValidationResult = {
    valid: false,
    invalidArtifacts: [
      {
        artifactId: '550e8400-e29b-41d4-a716-446655440010',
        artifactType: 'plan',
        errors: ['Test error']
      }
    ]
  };

  const timing: FlowTiming = {
    startedAt: '2026-02-10T12:00:00Z',
    completedAt: '2026-02-10T12:05:00Z',
    durationMs: 300000
  };

  const tokenUsage: TokenUsage = {
    totalInputTokens: 1000,
    totalOutputTokens: 5000,
    totalTokens: 6000
  };

  describe('FR-COMPLETE-1: Complete flow', () => {
    it('should produce completed status when all steps succeeded and validations passed', () => {
      const result = buildFlowResult(
        flowId,
        sessionId,
        [validPlan, validCritique],
        [], // no failed steps
        validChainValidation,
        validSchemaValidation,
        timing,
        tokenUsage
      );

      expect(result.flowId).toBe(flowId);
      expect(result.sessionId).toBe(sessionId);
      expect(result.status).toBe('completed');
      expect(result.completedArtifacts).toHaveLength(2);
      expect(result.failedSteps).toHaveLength(0);
      expect(result.chainValidation.valid).toBe(true);
      expect(result.schemaValidation.valid).toBe(true);
    });
  });

  describe('FR-PARTIAL-1: Partial flow', () => {
    it('should produce partial status when some steps failed but some succeeded', () => {
      const failedSteps: StepError[] = [
        {
          stepId: 'step-3',
          artifactType: 'decision',
          errorCode: 'VALIDATION_ERROR',
          message: 'Test error'
        }
      ];

      const result = buildFlowResult(
        flowId,
        sessionId,
        [validPlan, validCritique],
        failedSteps,
        validChainValidation,
        validSchemaValidation,
        timing,
        tokenUsage
      );

      expect(result.status).toBe('partial');
      expect(result.completedArtifacts).toHaveLength(2);
      expect(result.failedSteps).toHaveLength(1);
    });

    it('should produce partial status when chain validation failed', () => {
      const result = buildFlowResult(
        flowId,
        sessionId,
        [validPlan, validCritique],
        [],
        invalidChainValidation,
        validSchemaValidation,
        timing,
        tokenUsage
      );

      expect(result.status).toBe('partial');
      expect(result.chainValidation.valid).toBe(false);
    });

    it('should produce partial status when schema validation failed', () => {
      const result = buildFlowResult(
        flowId,
        sessionId,
        [validPlan, validCritique],
        [],
        validChainValidation,
        invalidSchemaValidation,
        timing,
        tokenUsage
      );

      expect(result.status).toBe('partial');
      expect(result.schemaValidation.valid).toBe(false);
    });
  });

  describe('FR-FAILED-1: Failed flow', () => {
    it('should produce failed status when all steps failed and no artifacts completed', () => {
      const failedSteps: StepError[] = [
        {
          stepId: 'step-1',
          artifactType: 'plan',
          errorCode: 'INTERNAL_ERROR',
          message: 'Provider failed'
        },
        {
          stepId: 'step-2',
          artifactType: 'critique',
          errorCode: 'INTERNAL_ERROR',
          message: 'Timeout'
        }
      ];

      const result = buildFlowResult(
        flowId,
        sessionId,
        [],
        failedSteps,
        validChainValidation,
        validSchemaValidation,
        timing,
        tokenUsage
      );

      expect(result.status).toBe('failed');
      expect(result.completedArtifacts).toHaveLength(0);
      expect(result.failedSteps).toHaveLength(2);
    });
  });

  describe('FR-CANCELLED-1: Cancelled flow', () => {
    it('should produce cancelled status when cancelled parameter is true', () => {
      const result = buildFlowResult(
        flowId,
        sessionId,
        [validPlan],
        [],
        validChainValidation,
        validSchemaValidation,
        timing,
        tokenUsage,
        true // cancelled
      );

      expect(result.status).toBe('cancelled');
    });

    it('should produce cancelled status even when steps failed', () => {
      const failedSteps: StepError[] = [
        {
          stepId: 'step-2',
          artifactType: 'critique',
          errorCode: 'INTERNAL_ERROR',
          message: 'Timeout'
        }
      ];

      const result = buildFlowResult(
        flowId,
        sessionId,
        [validPlan],
        failedSteps,
        validChainValidation,
        validSchemaValidation,
        timing,
        tokenUsage,
        true // cancelled
      );

      expect(result.status).toBe('cancelled');
    });
  });

  describe('FR-METADATA-1: FlowResult includes all metadata', () => {
    it('should include timing, token usage, and both validation results', () => {
      const result = buildFlowResult(
        flowId,
        sessionId,
        [validPlan],
        [],
        validChainValidation,
        validSchemaValidation,
        timing,
        tokenUsage
      );

      expect(result.timing).toEqual(timing);
      expect(result.tokenUsage).toEqual(tokenUsage);
      expect(result.chainValidation).toEqual(validChainValidation);
      expect(result.schemaValidation).toEqual(validSchemaValidation);
    });
  });

  describe('FR-ARTIFACTS-1: Completed artifacts summarized', () => {
    it('should summarize artifacts with ID, type, and version', () => {
      const result = buildFlowResult(
        flowId,
        sessionId,
        [validPlan, validCritique],
        [],
        validChainValidation,
        validSchemaValidation,
        timing,
        tokenUsage
      );

      expect(result.completedArtifacts).toHaveLength(2);
      expect(result.completedArtifacts[0]).toEqual({
        artifactId: validPlan.artifactId,
        artifactType: 'plan',
        version: 1
      });
      expect(result.completedArtifacts[1]).toEqual({
        artifactId: validCritique.artifactId,
        artifactType: 'critique',
        version: 1
      });
    });
  });

  describe('FR-ERRORS-1: Failed steps included with error details', () => {
    it('should include all failed step details', () => {
      const failedSteps: StepError[] = [
        {
          stepId: 'step-1',
          artifactType: 'plan',
          errorCode: 'INTERNAL_ERROR',
          message: 'Provider failed',
          details: { retryable: true }
        }
      ];

      const result = buildFlowResult(
        flowId,
        sessionId,
        [],
        failedSteps,
        validChainValidation,
        validSchemaValidation,
        timing,
        tokenUsage
      );

      expect(result.failedSteps).toEqual(failedSteps);
    });
  });
});
