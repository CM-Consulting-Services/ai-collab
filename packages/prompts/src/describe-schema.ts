import { z } from 'zod';
import type { FieldDescription, SchemaDescription } from './types.js';

/**
 * Resolve a JSON Schema $ref to its definition.
 * Supports both #/$defs/ (draft-2020-12) and #/definitions/ (draft-07 and earlier).
 */
function resolveRef(
  ref: string,
  defs: Record<string, Record<string, unknown>>
): Record<string, unknown> | undefined {
  // Handle #/$defs/Name and #/definitions/Name
  const match = ref.match(/^#\/(?:\$defs|definitions)\/(.+)$/);
  if (match) {
    return defs[match[1]];
  }
  return undefined;
}

/**
 * Recursively resolve a property that may be a $ref, or may contain
 * $ref inside anyOf/allOf/oneOf compositions.
 */
function resolveProperty(
  prop: Record<string, unknown>,
  defs: Record<string, Record<string, unknown>>
): Record<string, unknown> {
  // Direct $ref
  if (typeof prop.$ref === 'string') {
    const resolved = resolveRef(prop.$ref, defs);
    if (resolved) return resolved;
  }

  // allOf — merge all sub-schemas
  if (Array.isArray(prop.allOf)) {
    return mergeAllOf(prop.allOf as Record<string, unknown>[], defs);
  }

  return prop;
}

/**
 * Merge multiple allOf sub-schemas into a single object schema.
 * Combines properties and required arrays from all sub-schemas.
 * Resolves $ref within each sub-schema before merging.
 */
function mergeAllOf(
  schemas: Record<string, unknown>[],
  defs: Record<string, Record<string, unknown>>
): Record<string, unknown> {
  const mergedProperties: Record<string, Record<string, unknown>> = {};
  const mergedRequired: string[] = [];

  for (let sub of schemas) {
    // Resolve $ref in each sub-schema
    if (typeof sub.$ref === 'string') {
      const resolved = resolveRef(sub.$ref, defs);
      if (resolved) sub = resolved;
    }

    // Recurse if this sub-schema itself has allOf
    if (Array.isArray(sub.allOf)) {
      sub = mergeAllOf(sub.allOf as Record<string, unknown>[], defs);
    }

    const props = sub.properties as Record<string, Record<string, unknown>> | undefined;
    if (props) {
      for (const [key, value] of Object.entries(props)) {
        mergedProperties[key] = value;
      }
    }

    const req = sub.required as string[] | undefined;
    if (req) {
      for (const r of req) {
        if (!mergedRequired.includes(r)) {
          mergedRequired.push(r);
        }
      }
    }
  }

  return {
    type: 'object',
    properties: mergedProperties,
    required: mergedRequired,
  };
}

/**
 * Convert a JSON Schema type + format/constraints to a human-readable type string.
 */
function jsonSchemaTypeToString(
  prop: Record<string, unknown>,
  defs: Record<string, Record<string, unknown>>
): string {
  // Resolve before inspecting
  const resolved = resolveProperty(prop, defs);

  const type = resolved.type as string | string[] | undefined;
  const format = resolved.format as string | undefined;
  const enumValues = resolved.enum as unknown[] | undefined;
  const constValue = resolved.const as unknown | undefined;
  const items = resolved.items as Record<string, unknown> | undefined;

  // Const (literal)
  if (constValue !== undefined) {
    return `literal(${JSON.stringify(constValue)})`;
  }

  // Enum
  if (enumValues !== undefined) {
    return `enum(${enumValues.join('|')})`;
  }

  // Array
  if (type === 'array' && items) {
    const itemType = jsonSchemaTypeToString(items, defs);
    return `array of ${itemType}`;
  }

  // Object
  if (type === 'object') {
    return 'object';
  }

  // String with format
  if (type === 'string' && format) {
    return `string (${format})`;
  }

  // Basic types
  if (typeof type === 'string') {
    return type;
  }

  // Union types (e.g., ["string", "null"])
  if (Array.isArray(type)) {
    return type.join(' | ');
  }

  // anyOf — pick first non-null type for display
  if (Array.isArray(resolved.anyOf)) {
    const anyOf = resolved.anyOf as Record<string, unknown>[];
    for (const sub of anyOf) {
      const subResolved = resolveProperty(sub, defs);
      if (subResolved.type !== 'null') {
        return jsonSchemaTypeToString(subResolved, defs);
      }
    }
  }

  return 'unknown';
}

/**
 * Extract constraints from a JSON Schema property definition.
 */
function extractConstraints(
  prop: Record<string, unknown>,
  defs: Record<string, Record<string, unknown>>
): string[] {
  const resolved = resolveProperty(prop, defs);
  const constraints: string[] = [];

  if (typeof resolved.minLength === 'number') {
    constraints.push(`min length: ${resolved.minLength}`);
  }
  if (typeof resolved.maxLength === 'number') {
    constraints.push(`max length: ${resolved.maxLength}`);
  }
  if (typeof resolved.minimum === 'number') {
    constraints.push(`minimum: ${resolved.minimum}`);
  }
  if (typeof resolved.maximum === 'number') {
    constraints.push(`maximum: ${resolved.maximum}`);
  }
  if (typeof resolved.exclusiveMinimum === 'number') {
    constraints.push(`exclusive minimum: ${resolved.exclusiveMinimum}`);
  }
  if (typeof resolved.exclusiveMaximum === 'number') {
    constraints.push(`exclusive maximum: ${resolved.exclusiveMaximum}`);
  }
  if (typeof resolved.minItems === 'number') {
    constraints.push(`min items: ${resolved.minItems}`);
  }
  if (typeof resolved.maxItems === 'number') {
    constraints.push(`max items: ${resolved.maxItems}`);
  }
  if (typeof resolved.pattern === 'string') {
    constraints.push(`pattern: ${resolved.pattern}`);
  }
  if (resolved.format === 'uuid') {
    constraints.push('uuid format');
  }
  if (resolved.format === 'date-time') {
    constraints.push('ISO 8601 datetime');
  }

  const constValue = resolved.const as unknown | undefined;
  if (constValue !== undefined) {
    constraints.push(`must be: ${JSON.stringify(constValue)}`);
  }

  const enumValues = resolved.enum as unknown[] | undefined;
  if (enumValues !== undefined) {
    constraints.push(`allowed values: ${enumValues.join(', ')}`);
  }

  // Check for constraints on array items
  const items = resolved.items as Record<string, unknown> | undefined;
  if (items) {
    const resolvedItems = resolveProperty(items, defs);
    if (typeof resolvedItems.minLength === 'number') {
      constraints.push(`item min length: ${resolvedItems.minLength}`);
    }
  }

  return constraints;
}

/**
 * Recursively extract field descriptions from a JSON Schema object.
 * Resolves $ref in properties, items, and compositions.
 */
function extractFields(
  schema: Record<string, unknown>,
  prefix: string,
  required: ReadonlySet<string>,
  defs: Record<string, Record<string, unknown>>
): FieldDescription[] {
  const fields: FieldDescription[] = [];
  const properties = schema.properties as Record<string, Record<string, unknown>> | undefined;

  if (!properties) {
    return fields;
  }

  for (const [key, rawProp] of Object.entries(properties)) {
    const path = prefix ? `${prefix}.${key}` : key;
    const isRequired = required.has(key);

    // Resolve $ref and compositions
    const resolvedProp = resolveProperty(rawProp, defs);

    const fieldType = jsonSchemaTypeToString(rawProp, defs);
    const constraints = extractConstraints(rawProp, defs);

    const description = resolvedProp.description as string | undefined;

    fields.push({
      path,
      type: fieldType,
      required: isRequired,
      constraints,
      ...(description ? { description } : {}),
    });

    // Recurse into nested objects
    if (resolvedProp.type === 'object' && resolvedProp.properties) {
      const nestedRequired = new Set<string>(
        (resolvedProp.required as string[] | undefined) ?? []
      );
      const nestedFields = extractFields(
        resolvedProp as Record<string, unknown>,
        path,
        nestedRequired,
        defs
      );
      fields.push(...nestedFields);
    }

    // Handle allOf at property level (e.g., a nested safeExtend result)
    if (Array.isArray(resolvedProp.allOf)) {
      const merged = mergeAllOf(resolvedProp.allOf as Record<string, unknown>[], defs);
      if (merged.properties) {
        const nestedRequired = new Set<string>(
          (merged.required as string[] | undefined) ?? []
        );
        const nestedFields = extractFields(
          merged,
          path,
          nestedRequired,
          defs
        );
        fields.push(...nestedFields);
      }
    }

    // Recurse into array items if they are objects
    const items = resolvedProp.items as Record<string, unknown> | undefined;
    if (resolvedProp.type === 'array' && items) {
      const resolvedItems = resolveProperty(items, defs);
      if (resolvedItems.type === 'object' && resolvedItems.properties) {
        const itemRequired = new Set<string>(
          (resolvedItems.required as string[] | undefined) ?? []
        );
        const itemFields = extractFields(
          resolvedItems as Record<string, unknown>,
          `${path}[]`,
          itemRequired,
          defs
        );
        fields.push(...itemFields);
      }
    }
  }

  return fields;
}

/**
 * Sort fields deterministically: by path depth (ascending), then lexicographic.
 * Container fields appear before their children.
 */
function sortFields(fields: FieldDescription[]): FieldDescription[] {
  return [...fields].sort((a, b) => {
    const depthA = a.path.split('.').length + (a.path.match(/\[\]/g) || []).length;
    const depthB = b.path.split('.').length + (b.path.match(/\[\]/g) || []).length;
    if (depthA !== depthB) return depthA - depthB;
    return a.path.localeCompare(b.path);
  });
}

/**
 * Collect $defs and definitions from JSON Schema into a single lookup.
 */
function collectDefs(
  jsonSchema: Record<string, unknown>
): Record<string, Record<string, unknown>> {
  const defs: Record<string, Record<string, unknown>> = {};

  const $defs = jsonSchema.$defs as Record<string, Record<string, unknown>> | undefined;
  if ($defs) {
    for (const [key, value] of Object.entries($defs)) {
      defs[key] = value;
    }
  }

  const definitions = jsonSchema.definitions as Record<string, Record<string, unknown>> | undefined;
  if (definitions) {
    for (const [key, value] of Object.entries(definitions)) {
      defs[key] = value;
    }
  }

  return defs;
}

/**
 * Generate a human-readable description of a Zod schema's structure.
 *
 * Uses Zod 4's z.toJSONSchema() for introspection, then converts
 * the JSON Schema output to a flat array of field descriptions.
 *
 * **Never throws.** On failure, returns a SchemaDescription with empty fields
 * and a constraints entry describing the failure.
 *
 * @param schema - A Zod schema (e.g., PlanArtifact, CritiqueArtifact)
 * @param name - Human-readable name for the schema
 * @returns SchemaDescription with ordered field descriptions and schema-level constraints
 *
 * Limitations:
 * - superRefine() cross-field validations are not represented (opaque functions).
 *   Use SchemaDescription.constraints to add them manually in templates.
 * - Recursive schemas may not be fully expanded
 * - Default values are not included (JSON Schema does not always preserve Zod defaults)
 */
export function describeSchema(
  schema: z.ZodType,
  name: string
): SchemaDescription {
  // Guard: z.toJSONSchema must exist
  if (typeof z.toJSONSchema !== 'function') {
    return {
      name,
      fields: [],
      constraints: ['introspection failed: z.toJSONSchema is not available in this Zod version'],
    };
  }

  try {
    const jsonSchema = z.toJSONSchema(schema, { target: 'draft-2020-12' }) as Record<string, unknown>;

    const defs = collectDefs(jsonSchema);

    // Handle top-level allOf (produced by safeExtend in some configurations)
    let rootSchema = jsonSchema;
    if (Array.isArray(jsonSchema.allOf)) {
      rootSchema = mergeAllOf(jsonSchema.allOf as Record<string, unknown>[], defs);
    }

    const requiredFields = new Set<string>(
      (rootSchema.required as string[] | undefined) ?? []
    );

    const fields = extractFields(rootSchema, '', requiredFields, defs);
    const sorted = sortFields(fields);

    return {
      name,
      fields: sorted,
      constraints: [],
    };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      name,
      fields: [],
      constraints: [`introspection failed: ${message}`],
    };
  }
}
