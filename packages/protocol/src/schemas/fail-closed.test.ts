import { describe, test, expect } from 'vitest';
import {
  PlanArtifact, CritiqueArtifact, DecisionArtifact,
  Session, Artifact, ArtifactBase,
  ModelRef, ArtifactRef, ErrorBody, OkEnvelope, ErrEnvelope,
  PlanHypothesis, PlanStep, CritiqueFinding,
  NonEmptyString,
} from '../index.js';
import type { ZodTypeAny } from 'zod';

// ---------------------------------------------------------------------------
// Maintained Schema Registry (INV-12)
//
// When a new schema with .strict() is added to the protocol package,
// add it here with a valid fixture. FC-P-1 and FC-P-4 iterate this list.
// ---------------------------------------------------------------------------

const validUuid = '550e8400-e29b-41d4-a716-446655440000';
const validTimestamp = '2026-01-01T00:00:00.000Z';
const validModel = { vendor: 'test', name: 'model' };

const SCHEMA_REGISTRY: Array<{ name: string; schema: ZodTypeAny; valid: unknown }> = [
  // Artifact schemas
  {
    name: 'PlanArtifact',
    schema: PlanArtifact,
    valid: {
      artifactId: validUuid, artifactType: 'plan', sessionId: validUuid,
      version: 1, createdAt: validTimestamp, model: validModel,
      problemSummary: 'Test problem',
      hypotheses: [{ id: 'h1', statement: 'H', falsification: { test: 't', expectedIfTrue: 'y', expectedIfFalse: 'n' } }],
    },
  },
  {
    name: 'CritiqueArtifact',
    schema: CritiqueArtifact,
    valid: {
      artifactId: validUuid, artifactType: 'critique', sessionId: validUuid,
      version: 1, createdAt: validTimestamp, model: validModel,
      target: { artifactId: validUuid, version: 1 },
      summary: 'Test summary',
      findings: [{ id: 'f1', statement: 'F', category: 'gap' }],
    },
  },
  {
    name: 'DecisionArtifact',
    schema: DecisionArtifact,
    valid: {
      artifactId: validUuid, artifactType: 'decision', sessionId: validUuid,
      version: 1, createdAt: validTimestamp, model: validModel,
      decision: 'Test decision', rationale: 'Test rationale',
      considered: [{ artifactId: validUuid, version: 1 }],
    },
  },
  // Base and session schemas
  {
    name: 'ArtifactBase',
    schema: ArtifactBase,
    valid: {
      artifactId: validUuid, artifactType: 'plan', sessionId: validUuid,
      version: 1, createdAt: validTimestamp, model: validModel,
    },
  },
  {
    name: 'Session',
    schema: Session,
    valid: { sessionId: validUuid, state: 'open', createdAt: validTimestamp },
  },
  // Component schemas
  { name: 'ModelRef', schema: ModelRef, valid: { vendor: 'v', name: 'n' } },
  { name: 'ArtifactRef', schema: ArtifactRef, valid: { artifactId: validUuid, version: 1 } },
  { name: 'ErrorBody', schema: ErrorBody, valid: { errorCode: 'NOT_FOUND', message: 'not found' } },
  {
    name: 'PlanHypothesis',
    schema: PlanHypothesis,
    valid: { id: 'h1', statement: 's', falsification: { test: 't', expectedIfTrue: 'y', expectedIfFalse: 'n' } },
  },
  { name: 'PlanStep', schema: PlanStep, valid: { id: 's1', title: 'step' } },
  { name: 'CritiqueFinding', schema: CritiqueFinding, valid: { id: 'f1', statement: 's', category: 'gap' } },
  // Error envelope
  { name: 'ErrEnvelope', schema: ErrEnvelope, valid: { ok: false, error: { errorCode: 'NOT_FOUND', message: 'not found' } } },
];

// ---------------------------------------------------------------------------

describe('Fail-Closed: Protocol Layer (INV-12, SR-8.1, TR-6.1)', () => {

  describe('FC-P-1: Maintained schema registry — strict mode rejects unknown fields', () => {
    test.each(
      SCHEMA_REGISTRY.map(({ name, schema, valid }) => [name, schema, valid])
    )('%s rejects extra field', (_name, schema, valid) => {
      // Confirm valid fixture passes first
      const baseline = (schema as ZodTypeAny).safeParse(valid);
      expect(baseline.success).toBe(true);

      // Then confirm extra field causes rejection
      const result = (schema as ZodTypeAny).safeParse({ ...(valid as object), extraField: 'should-be-rejected' });
      expect(result.success).toBe(false);
    });

    test('OkEnvelope rejects extra field', () => {
      const envelope = OkEnvelope(PlanArtifact);
      const planValid = SCHEMA_REGISTRY.find(s => s.name === 'PlanArtifact')!.valid;
      const result = envelope.safeParse({ ok: true, data: planValid, extraField: 'x' });
      expect(result.success).toBe(false);
    });
  });

  describe('FC-P-2: Missing required fields produce success: false, not partial data', () => {
    test.each([
      ['PlanArtifact without hypotheses', PlanArtifact, 'hypotheses'],
      ['PlanArtifact without problemSummary', PlanArtifact, 'problemSummary'],
      ['CritiqueArtifact without findings', CritiqueArtifact, 'findings'],
      ['CritiqueArtifact without target', CritiqueArtifact, 'target'],
      ['DecisionArtifact without decision', DecisionArtifact, 'decision'],
      ['DecisionArtifact without considered', DecisionArtifact, 'considered'],
    ])('%s returns success: false', (label, schema, fieldToRemove) => {
      const entry = SCHEMA_REGISTRY.find(s => s.schema === schema)!;
      const { [fieldToRemove]: _, ...incomplete } = entry.valid as Record<string, unknown>;
      const result = schema.safeParse(incomplete);
      expect(result.success).toBe(false);
    });

    test('empty string in NonEmptyString field rejected', () => {
      expect(NonEmptyString.safeParse('').success).toBe(false);
    });

    test('whitespace-only string rejected by regex /\\S/ rule', () => {
      // NonEmptyString requires regex(/\S/) — rejects whitespace-only, but does NOT trim
      expect(NonEmptyString.safeParse('   ').success).toBe(false);
    });

    test('custom superRefine: ArtifactBase v1 with supersedesVersion rejected', () => {
      const result = ArtifactBase.safeParse({
        artifactId: validUuid, artifactType: 'plan', sessionId: validUuid,
        version: 1, supersedesVersion: 0, createdAt: validTimestamp, model: validModel,
      });
      expect(result.success).toBe(false);
    });

    test('custom superRefine: Session closed without closedAt rejected', () => {
      const result = Session.safeParse({
        sessionId: validUuid, state: 'closed', createdAt: validTimestamp,
      });
      expect(result.success).toBe(false);
    });
  });

  describe('FC-P-3: Discriminated union rejects invalid artifactType', () => {
    test('invalid artifactType returns success: false', () => {
      const planEntry = SCHEMA_REGISTRY.find(s => s.name === 'PlanArtifact')!;
      const result = Artifact.safeParse({ ...(planEntry.valid as object), artifactType: 'patch' });
      expect(result.success).toBe(false);
    });

    test('missing artifactType returns success: false', () => {
      const planEntry = SCHEMA_REGISTRY.find(s => s.name === 'PlanArtifact')!;
      const { artifactType: _, ...noType } = planEntry.valid as Record<string, unknown>;
      const result = Artifact.safeParse(noType);
      expect(result.success).toBe(false);
    });
  });

  describe('FC-P-4: safeParse does not throw even for hostile inputs', () => {
    const hostileInputs = [null, undefined, 42, true, [], 'raw string', { ok: 'not a boolean' }];

    test.each(
      SCHEMA_REGISTRY.map(({ name, schema }) => [name, schema])
    )('%s.safeParse does not throw for any hostile input', (_name, schema) => {
      for (const input of hostileInputs) {
        expect(() => (schema as ZodTypeAny).safeParse(input)).not.toThrow();
      }
    });
  });
});
