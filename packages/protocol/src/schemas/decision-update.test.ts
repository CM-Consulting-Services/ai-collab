import { describe, test, expect } from 'vitest';
import { DecisionUpdateInputSchema } from './decision-update.js';

const VALID_UUID = '550e8400-e29b-41d4-a716-446655440000';
const OTHER_UUID = '660e8400-e29b-41d4-a716-446655440000';

describe('DecisionUpdateInputSchema', () => {
  // DU-1: valid payload with required fields only
  test('DU-1: valid payload with required fields only is accepted', () => {
    const result = DecisionUpdateInputSchema.safeParse({
      targetArtifactId: VALID_UUID,
      targetVersion: 1,
    });
    expect(result.success).toBe(true);
  });

  // DU-2: valid payload with all optional fields
  test('DU-2: valid payload with all fields is accepted', () => {
    const result = DecisionUpdateInputSchema.safeParse({
      targetArtifactId: VALID_UUID,
      targetVersion: 2,
      evidenceRunId: OTHER_UUID,
      evidenceRunVersion: 1,
    });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.targetArtifactId).toBe(VALID_UUID);
    expect(result.data.targetVersion).toBe(2);
    expect(result.data.evidenceRunId).toBe(OTHER_UUID);
    expect(result.data.evidenceRunVersion).toBe(1);
  });

  // DU-3: missing targetArtifactId is rejected
  test('DU-3: missing targetArtifactId is rejected', () => {
    const result = DecisionUpdateInputSchema.safeParse({
      targetVersion: 1,
    });
    expect(result.success).toBe(false);
  });

  // DU-4: missing targetVersion is rejected
  test('DU-4: missing targetVersion is rejected', () => {
    const result = DecisionUpdateInputSchema.safeParse({
      targetArtifactId: VALID_UUID,
    });
    expect(result.success).toBe(false);
  });

  // DU-5: targetVersion = 0 is rejected
  test('DU-5: targetVersion = 0 is rejected', () => {
    const result = DecisionUpdateInputSchema.safeParse({
      targetArtifactId: VALID_UUID,
      targetVersion: 0,
    });
    expect(result.success).toBe(false);
  });

  // DU-6: negative targetVersion is rejected
  test('DU-6: negative targetVersion is rejected', () => {
    const result = DecisionUpdateInputSchema.safeParse({
      targetArtifactId: VALID_UUID,
      targetVersion: -1,
    });
    expect(result.success).toBe(false);
  });

  // DU-7: non-integer targetVersion is rejected
  test('DU-7: non-integer targetVersion is rejected', () => {
    const result = DecisionUpdateInputSchema.safeParse({
      targetArtifactId: VALID_UUID,
      targetVersion: 1.5,
    });
    expect(result.success).toBe(false);
  });

  // DU-8: invalid UUID for targetArtifactId is rejected
  test('DU-8: invalid UUID for targetArtifactId is rejected', () => {
    const result = DecisionUpdateInputSchema.safeParse({
      targetArtifactId: 'not-a-uuid',
      targetVersion: 1,
    });
    expect(result.success).toBe(false);
  });

  // DU-9: optional evidenceRunId and evidenceRunVersion omitted → still valid
  test('DU-9: omitting optional evidenceRunId/evidenceRunVersion is valid', () => {
    const result = DecisionUpdateInputSchema.safeParse({
      targetArtifactId: VALID_UUID,
      targetVersion: 1,
    });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.evidenceRunId).toBeUndefined();
    expect(result.data.evidenceRunVersion).toBeUndefined();
  });

  // DU-10: invalid UUID for evidenceRunId is rejected
  test('DU-10: invalid UUID for evidenceRunId is rejected', () => {
    const result = DecisionUpdateInputSchema.safeParse({
      targetArtifactId: VALID_UUID,
      targetVersion: 1,
      evidenceRunId: 'not-a-uuid',
    });
    expect(result.success).toBe(false);
  });

  // DU-11: evidenceRunVersion < 1 is rejected
  test('DU-11: evidenceRunVersion = 0 is rejected', () => {
    const result = DecisionUpdateInputSchema.safeParse({
      targetArtifactId: VALID_UUID,
      targetVersion: 1,
      evidenceRunId: OTHER_UUID,
      evidenceRunVersion: 0,
    });
    expect(result.success).toBe(false);
  });

  // DU-12: evidenceRunVersion negative is rejected
  test('DU-12: negative evidenceRunVersion is rejected', () => {
    const result = DecisionUpdateInputSchema.safeParse({
      targetArtifactId: VALID_UUID,
      targetVersion: 1,
      evidenceRunId: OTHER_UUID,
      evidenceRunVersion: -5,
    });
    expect(result.success).toBe(false);
  });

  // DU-13: evidenceRunId provided without evidenceRunVersion → valid (optional)
  test('DU-13: evidenceRunId without evidenceRunVersion is valid', () => {
    const result = DecisionUpdateInputSchema.safeParse({
      targetArtifactId: VALID_UUID,
      targetVersion: 1,
      evidenceRunId: OTHER_UUID,
    });
    expect(result.success).toBe(true);
  });

  // DU-14: large valid targetVersion accepted
  test('DU-14: large targetVersion is accepted', () => {
    const result = DecisionUpdateInputSchema.safeParse({
      targetArtifactId: VALID_UUID,
      targetVersion: 999,
    });
    expect(result.success).toBe(true);
  });
});
