import { describe, test, expect } from 'vitest';
import { ChainNodeSchema, CausalChainResponseSchema } from './traceability.js';

const VALID_UUID_1 = '550e8400-e29b-41d4-a716-446655440001';
const VALID_UUID_2 = '550e8400-e29b-41d4-a716-446655440002';
const VALID_UUID_RUN = 'aaaaaaaa-0000-4000-a000-000000000001';

// ─── ChainNodeSchema ─────────────────────────────────────────────────────────

describe('ChainNodeSchema', () => {
  test('valid node with all fields accepted', () => {
    const result = ChainNodeSchema.safeParse({
      artifactId: VALID_UUID_1,
      artifactType: 'decision',
      version: 1,
      runId: VALID_UUID_RUN,
    });
    expect(result.success).toBe(true);
  });

  test('valid node without optional runId accepted', () => {
    const result = ChainNodeSchema.safeParse({
      artifactId: VALID_UUID_1,
      artifactType: 'plan',
      version: 2,
    });
    expect(result.success).toBe(true);
  });

  test('missing artifactId rejected', () => {
    const result = ChainNodeSchema.safeParse({
      artifactType: 'decision',
      version: 1,
    });
    expect(result.success).toBe(false);
  });

  test('invalid artifactType rejected', () => {
    const result = ChainNodeSchema.safeParse({
      artifactId: VALID_UUID_1,
      artifactType: 'unknown-type',
      version: 1,
    });
    expect(result.success).toBe(false);
  });

  test('version less than 1 rejected', () => {
    const result = ChainNodeSchema.safeParse({
      artifactId: VALID_UUID_1,
      artifactType: 'critique',
      version: 0,
    });
    expect(result.success).toBe(false);
  });

  test('version = 1 accepted (boundary)', () => {
    const result = ChainNodeSchema.safeParse({
      artifactId: VALID_UUID_1,
      artifactType: 'patch',
      version: 1,
    });
    expect(result.success).toBe(true);
  });

  test('runId optional — omitting it is still valid', () => {
    const result = ChainNodeSchema.safeParse({
      artifactId: VALID_UUID_1,
      artifactType: 'decision',
      version: 3,
    });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.runId).toBeUndefined();
  });

  test('non-UUID artifactId rejected', () => {
    const result = ChainNodeSchema.safeParse({
      artifactId: 'not-a-uuid',
      artifactType: 'decision',
      version: 1,
    });
    expect(result.success).toBe(false);
  });

  test('all valid artifactType values accepted', () => {
    for (const artifactType of ['plan', 'critique', 'decision', 'patch'] as const) {
      const result = ChainNodeSchema.safeParse({
        artifactId: VALID_UUID_1,
        artifactType,
        version: 1,
      });
      expect(result.success, `expected ${artifactType} to be accepted`).toBe(true);
    }
  });
});

// ─── CausalChainResponseSchema ────────────────────────────────────────────────

describe('CausalChainResponseSchema', () => {
  test('valid response with nodes accepted', () => {
    const result = CausalChainResponseSchema.safeParse({
      sessionId: VALID_UUID_1,
      nodes: [
        { artifactId: VALID_UUID_2, artifactType: 'decision', version: 1 },
      ],
      retrievedAt: '2026-02-19T10:00:00.000Z',
    });
    expect(result.success).toBe(true);
  });

  test('empty nodes array accepted', () => {
    const result = CausalChainResponseSchema.safeParse({
      sessionId: VALID_UUID_1,
      nodes: [],
      retrievedAt: '2026-02-19T10:00:00.000Z',
    });
    expect(result.success).toBe(true);
  });

  test('invalid sessionId UUID rejected', () => {
    const result = CausalChainResponseSchema.safeParse({
      sessionId: 'not-a-uuid',
      nodes: [],
      retrievedAt: '2026-02-19T10:00:00.000Z',
    });
    expect(result.success).toBe(false);
  });

  test('retrievedAt not datetime string rejected', () => {
    const result = CausalChainResponseSchema.safeParse({
      sessionId: VALID_UUID_1,
      nodes: [],
      retrievedAt: 'not-a-datetime',
    });
    expect(result.success).toBe(false);
  });

  test('missing sessionId rejected', () => {
    const result = CausalChainResponseSchema.safeParse({
      nodes: [],
      retrievedAt: '2026-02-19T10:00:00.000Z',
    });
    expect(result.success).toBe(false);
  });

  test('missing nodes rejected', () => {
    const result = CausalChainResponseSchema.safeParse({
      sessionId: VALID_UUID_1,
      retrievedAt: '2026-02-19T10:00:00.000Z',
    });
    expect(result.success).toBe(false);
  });

  test('missing retrievedAt rejected', () => {
    const result = CausalChainResponseSchema.safeParse({
      sessionId: VALID_UUID_1,
      nodes: [],
    });
    expect(result.success).toBe(false);
  });

  test('multiple nodes with runId accepted', () => {
    const result = CausalChainResponseSchema.safeParse({
      sessionId: VALID_UUID_1,
      nodes: [
        { artifactId: VALID_UUID_2, artifactType: 'decision', version: 1 },
        { artifactId: VALID_UUID_2, artifactType: 'decision', version: 2, runId: VALID_UUID_RUN },
      ],
      retrievedAt: '2026-02-19T12:00:00.000Z',
    });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.nodes).toHaveLength(2);
    expect(result.data.nodes[1].runId).toBe(VALID_UUID_RUN);
  });
});
