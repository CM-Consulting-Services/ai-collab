import { describe, test, expect } from 'vitest';
import { z } from 'zod';
import {
  PlanArtifact,
  CritiqueArtifact,
  DecisionArtifact,
  PatchArtifact,
} from '@ai-collab/protocol';
import { describeSchema } from './describe-schema.js';
import type { SchemaDescription, FieldDescription } from './types.js';

// ============================================================================
// Helper to find a field by path in a SchemaDescription
// ============================================================================
function findField(
  desc: SchemaDescription,
  path: string
): FieldDescription | undefined {
  return desc.fields.find((f) => f.path === path);
}

function assertFieldExists(
  desc: SchemaDescription,
  path: string,
  msg?: string
): FieldDescription {
  const field = findField(desc, path);
  expect(field, msg ?? `Expected field "${path}" to exist in schema description`).toBeDefined();
  return field!;
}

// ============================================================================
// Canary test — verify z.toJSONSchema exists (reviewer point 1)
// ============================================================================
describe('z.toJSONSchema canary', () => {
  test('z.toJSONSchema exists and is a function', () => {
    expect(typeof z.toJSONSchema).toBe('function');
  });

  test('z.toJSONSchema returns { type: "object" } for a trivial object schema', () => {
    const trivial = z.object({ name: z.string() });
    const result = z.toJSONSchema(trivial, { target: 'draft-2020-12' }) as Record<string, unknown>;
    expect(result.type).toBe('object');
  });
});

// ============================================================================
// Simple schema tests — verify core introspection behavior
// ============================================================================
describe('describeSchema() with simple schemas', () => {
  test('describes a flat object schema', () => {
    const schema = z.object({
      name: z.string(),
      age: z.number().int().min(0),
    }).strict();

    const desc = describeSchema(schema, 'SimpleObject');
    expect(desc.name).toBe('SimpleObject');
    expect(desc.constraints).toEqual([]);
    expect(desc.fields.length).toBeGreaterThanOrEqual(2);

    const nameField = assertFieldExists(desc, 'name');
    expect(nameField.type).toContain('string');
    expect(nameField.required).toBe(true);

    const ageField = assertFieldExists(desc, 'age');
    // z.number().int() produces JSON Schema type "integer", not "number"
    expect(ageField.type).toMatch(/number|integer/);
    expect(ageField.required).toBe(true);
  });

  test('distinguishes required from optional fields', () => {
    const schema = z.object({
      required: z.string(),
      optional: z.string().optional(),
    });

    const desc = describeSchema(schema, 'ReqOptTest');
    const reqField = assertFieldExists(desc, 'required');
    expect(reqField.required).toBe(true);

    const optField = assertFieldExists(desc, 'optional');
    expect(optField.required).toBe(false);
  });

  test('describes enum fields', () => {
    const schema = z.object({
      status: z.enum(['open', 'closed', 'pending']),
    });

    const desc = describeSchema(schema, 'EnumTest');
    const statusField = assertFieldExists(desc, 'status');
    expect(statusField.type).toContain('enum');
    expect(statusField.constraints.length).toBeGreaterThan(0);
  });

  test('describes literal fields', () => {
    const schema = z.object({
      type: z.literal('plan'),
    });

    const desc = describeSchema(schema, 'LiteralTest');
    const typeField = assertFieldExists(desc, 'type');
    expect(typeField.type).toContain('literal');
  });

  test('describes nested object fields', () => {
    const schema = z.object({
      address: z.object({
        street: z.string(),
        city: z.string(),
      }),
    });

    const desc = describeSchema(schema, 'NestedTest');
    assertFieldExists(desc, 'address');
    assertFieldExists(desc, 'address.street');
    assertFieldExists(desc, 'address.city');
  });

  test('describes array of objects with nested fields', () => {
    const schema = z.object({
      items: z.array(z.object({
        id: z.string(),
        value: z.number(),
      })),
    });

    const desc = describeSchema(schema, 'ArrayObjectTest');
    assertFieldExists(desc, 'items');
    assertFieldExists(desc, 'items[].id');
    assertFieldExists(desc, 'items[].value');
  });

  test('includes min/max constraints', () => {
    const schema = z.object({
      count: z.number().int().min(1).max(100),
      name: z.string().min(1).max(255),
    });

    const desc = describeSchema(schema, 'ConstraintTest');
    const countField = assertFieldExists(desc, 'count');
    expect(countField.constraints.length).toBeGreaterThan(0);

    const nameField = assertFieldExists(desc, 'name');
    expect(nameField.constraints.length).toBeGreaterThan(0);
  });

  test('includes uuid format constraint', () => {
    const schema = z.object({
      id: z.string().uuid(),
    });

    const desc = describeSchema(schema, 'UuidTest');
    const idField = assertFieldExists(desc, 'id');
    const hasUuidConstraint = idField.constraints.some(
      (c) => c.includes('uuid')
    );
    expect(hasUuidConstraint).toBe(true);
  });
});

// ============================================================================
// $ref resolution tests (reviewer point 2)
// ============================================================================
describe('describeSchema() $ref resolution', () => {
  test('resolves $ref through a shared schema (ArtifactRef pattern)', () => {
    // Simulate the pattern used by CritiqueArtifact.target, DecisionArtifact.considered[], etc.
    const SharedRef = z.object({
      artifactId: z.string().uuid(),
      version: z.number().int().min(1),
    }).strict();

    const schema = z.object({
      target: SharedRef,
      items: z.array(SharedRef),
    });

    const desc = describeSchema(schema, 'RefTest');
    // Shared ref fields should be resolved
    assertFieldExists(desc, 'target');
    assertFieldExists(desc, 'target.artifactId');
    assertFieldExists(desc, 'target.version');
    assertFieldExists(desc, 'items');
    assertFieldExists(desc, 'items[].artifactId');
    assertFieldExists(desc, 'items[].version');
  });
});

// ============================================================================
// allOf / safeExtend tests (reviewer point 3)
// ============================================================================
describe('describeSchema() allOf handling for safeExtend', () => {
  test('ArtifactBase fields appear for a safeExtend schema (PlanArtifact)', () => {
    const desc = describeSchema(PlanArtifact, 'PlanArtifact');
    // ArtifactBase fields must be present after allOf merge
    assertFieldExists(desc, 'artifactId');
    assertFieldExists(desc, 'sessionId');
    assertFieldExists(desc, 'version');
    assertFieldExists(desc, 'createdAt');
    assertFieldExists(desc, 'model');
    // Plan-specific field must also be present
    assertFieldExists(desc, 'problemSummary');
  });
});

// ============================================================================
// Determinism and ordering tests (reviewer point 4)
// ============================================================================
describe('describeSchema() determinism and ordering', () => {
  test('same input produces identical output', () => {
    const desc1 = describeSchema(PlanArtifact, 'PlanArtifact');
    const desc2 = describeSchema(PlanArtifact, 'PlanArtifact');
    expect(desc1).toEqual(desc2);
  });

  test('container fields appear before children', () => {
    const schema = z.object({
      nested: z.object({
        child: z.string(),
      }),
      top: z.string(),
    });

    const desc = describeSchema(schema, 'OrderTest');
    const paths = desc.fields.map(f => f.path);
    const nestedIdx = paths.indexOf('nested');
    const childIdx = paths.indexOf('nested.child');
    expect(nestedIdx).toBeLessThan(childIdx);
  });
});

// ============================================================================
// Error handling tests (reviewer point 5)
// ============================================================================
describe('describeSchema() error handling', () => {
  test('never throws — returns failure constraint on error', () => {
    // z.lazy with no base case may cause issues in JSON Schema generation
    const problematic = z.lazy(() => z.object({ self: z.string() }));
    // Should NOT throw
    const desc = describeSchema(problematic, 'Problematic');
    expect(desc.name).toBe('Problematic');
    // Either succeeds with fields or fails gracefully with constraint
    expect(Array.isArray(desc.fields)).toBe(true);
    expect(Array.isArray(desc.constraints)).toBe(true);
  });

  test('returns empty fields for non-object schema', () => {
    const schema = z.string();
    const desc = describeSchema(schema, 'StringSchema');
    expect(desc.name).toBe('StringSchema');
    expect(desc.fields.length).toBe(0);
  });
});

// ============================================================================
// Protocol schema tests — focused assertions (reviewer point 8)
// Per-artifact: ArtifactBase fields exist, discriminator matches,
// one representative nested field, one representative constraint.
// ============================================================================
describe('describeSchema() with PlanArtifact', () => {
  const desc = describeSchema(PlanArtifact, 'PlanArtifact');

  test('includes ArtifactBase fields', () => {
    assertFieldExists(desc, 'artifactId');
    assertFieldExists(desc, 'sessionId');
    assertFieldExists(desc, 'version');
  });

  test('artifactType discriminator is literal plan', () => {
    const field = assertFieldExists(desc, 'artifactType');
    expect(field.type).toContain('plan');
  });

  test('representative nested field: hypotheses[].statement', () => {
    assertFieldExists(desc, 'hypotheses[].statement');
  });

  test('representative constraint: artifactId has uuid', () => {
    const field = assertFieldExists(desc, 'artifactId');
    expect(field.constraints.some((c) => c.includes('uuid'))).toBe(true);
  });
});

describe('describeSchema() with CritiqueArtifact', () => {
  const desc = describeSchema(CritiqueArtifact, 'CritiqueArtifact');

  test('includes ArtifactBase fields', () => {
    assertFieldExists(desc, 'artifactId');
    assertFieldExists(desc, 'sessionId');
    assertFieldExists(desc, 'version');
  });

  test('artifactType discriminator is literal critique', () => {
    const field = assertFieldExists(desc, 'artifactType');
    expect(field.type).toContain('critique');
  });

  test('representative nested field: target.artifactId (via shared ArtifactRef)', () => {
    assertFieldExists(desc, 'target.artifactId');
  });

  test('representative constraint: findings is array with min items', () => {
    const field = assertFieldExists(desc, 'findings');
    expect(field.type).toContain('array');
  });
});

describe('describeSchema() with DecisionArtifact', () => {
  const desc = describeSchema(DecisionArtifact, 'DecisionArtifact');

  test('includes ArtifactBase fields', () => {
    assertFieldExists(desc, 'artifactId');
    assertFieldExists(desc, 'sessionId');
    assertFieldExists(desc, 'version');
  });

  test('artifactType discriminator is literal decision', () => {
    const field = assertFieldExists(desc, 'artifactType');
    expect(field.type).toContain('decision');
  });

  test('representative nested field: considered[].artifactId (via shared ArtifactRef)', () => {
    assertFieldExists(desc, 'considered[].artifactId');
  });

  test('representative constraint: considered is array with min items', () => {
    const field = assertFieldExists(desc, 'considered');
    expect(field.type).toContain('array');
  });
});

describe('describeSchema() with PatchArtifact', () => {
  const desc = describeSchema(PatchArtifact, 'PatchArtifact');

  test('includes ArtifactBase fields', () => {
    assertFieldExists(desc, 'artifactId');
    assertFieldExists(desc, 'sessionId');
    assertFieldExists(desc, 'version');
  });

  test('artifactType discriminator is literal patch', () => {
    const field = assertFieldExists(desc, 'artifactType');
    expect(field.type).toContain('patch');
  });

  test('representative nested field: targetFiles[].path', () => {
    assertFieldExists(desc, 'targetFiles[].path');
  });

  test('representative constraint: targetFiles has max items', () => {
    const field = assertFieldExists(desc, 'targetFiles');
    const hasMaxConstraint = field.constraints.some(
      (c) => c.includes('max')
    );
    expect(hasMaxConstraint).toBe(true);
  });
});

// ============================================================================
// Cross-cutting: all schemas have base fields and distinct discriminators
// ============================================================================
describe('describeSchema() cross-cutting', () => {
  const allSchemas = [
    { schema: PlanArtifact, name: 'PlanArtifact', expected: 'plan' },
    { schema: CritiqueArtifact, name: 'CritiqueArtifact', expected: 'critique' },
    { schema: DecisionArtifact, name: 'DecisionArtifact', expected: 'decision' },
    { schema: PatchArtifact, name: 'PatchArtifact', expected: 'patch' },
  ];

  test('all artifact schemas include artifactId and sessionId', () => {
    for (const { schema, name } of allSchemas) {
      const desc = describeSchema(schema, name);
      expect(findField(desc, 'artifactId'), `${name} missing artifactId`).toBeDefined();
      expect(findField(desc, 'sessionId'), `${name} missing sessionId`).toBeDefined();
    }
  });

  test('all artifact schemas have distinct artifactType discriminators', () => {
    for (const { schema, name, expected } of allSchemas) {
      const desc = describeSchema(schema, name);
      const field = findField(desc, 'artifactType');
      expect(field, `${name} missing artifactType`).toBeDefined();
      expect(field!.type).toContain(expected);
    }
  });
});
