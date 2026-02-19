// apps/service/src/orchestration/artifact-builder.ts

import type {
  Artifact,
  ArtifactType,
  PlanArtifact,
  CritiqueArtifact,
  DecisionArtifact,
  PatchArtifact,
} from '@ai-collab/protocol';
import {
  PlanArtifact as PlanArtifactSchema,
  CritiqueArtifact as CritiqueArtifactSchema,
  DecisionArtifact as DecisionArtifactSchema,
  PatchArtifact as PatchArtifactSchema,
} from '@ai-collab/protocol';
import type {
  ParsedModelResponse,
  ArtifactContext,
  ArtifactBuilderDeps,
  ValidationResult,
  ConstructResult,
} from './types.js';
import { assertNever } from './types.js';

/**
 * Construct complete artifact from parsed model response.
 * Adds server-generated fields (artifactId, createdAt, artifactType, model, version).
 * Wires references based on context.
 *
 * @param parsed - Parsed model response payload
 * @param context - Session and reference context
 * @param deps - Injectable dependencies for testing
 * @returns ConstructResult with complete artifact or error message
 */
export function constructArtifact(
  parsed: ParsedModelResponse,
  context: ArtifactContext,
  deps: ArtifactBuilderDeps
): ConstructResult {
  const base = {
    artifactId: deps.generateId(),
    sessionId: context.sessionId,
    createdAt: deps.now(),
    artifactType: context.artifactType,
    model: context.model,
    version: 1, // Initial version; versioning handled by service layer
  };

  // Type-specific construction with reference wiring
  // Exhaustive switch ensures compile-time enforcement
  switch (context.artifactType) {
    case 'plan': {
      const artifact: PlanArtifact = { ...base, ...parsed.payload } as PlanArtifact;
      return { ok: true, data: artifact };
    }

    case 'critique': {
      // Wire target reference from context (prior Plan artifact)
      const targetPlan = context.priorArtifacts?.find(a => a.artifactType === 'plan');
      if (!targetPlan) {
        return { ok: false, error: 'Critique requires prior Plan artifact in context' };
      }
      const artifact: CritiqueArtifact = {
        ...base,
        ...parsed.payload,
        target: { artifactId: targetPlan.artifactId, version: targetPlan.version },
      } as CritiqueArtifact;
      return { ok: true, data: artifact };
    }

    case 'decision': {
      // Wire considered references from context (Plan and Critique)
      const plan = context.priorArtifacts?.find(a => a.artifactType === 'plan');
      const critique = context.priorArtifacts?.find(a => a.artifactType === 'critique');
      const artifacts = [plan, critique].filter((a) => a !== undefined);
      const considered = artifacts.map(a => ({
        artifactId: a!.artifactId,
        version: a!.version,
      }));
      if (considered.length === 0) {
        return { ok: false, error: 'Decision requires prior Plan and/or Critique artifacts in context' };
      }
      const artifact: DecisionArtifact = { ...base, ...parsed.payload, considered } as DecisionArtifact;
      return { ok: true, data: artifact };
    }

    case 'patch': {
      // Wire appliesTo reference from context (prior Decision)
      const decision = context.priorArtifacts?.find(a => a.artifactType === 'decision');
      if (!decision) {
        return { ok: false, error: 'Patch requires prior Decision artifact in context' };
      }
      const artifact: PatchArtifact = {
        ...base,
        ...parsed.payload,
        appliesTo: { artifactId: decision.artifactId, version: decision.version },
      } as PatchArtifact;
      return { ok: true, data: artifact };
    }

    default:
      // assertNever ensures all cases handled at compile time
      return assertNever(context.artifactType);
  }
}

/**
 * Validate constructed artifact against protocol schema.
 * Preserves nested field paths for debuggability (e.g., "hypotheses.0.statement").
 *
 * @param artifact - Artifact to validate
 * @returns ValidationResult with validated artifact or field-level errors
 */
export function validateArtifact(artifact: Artifact): ValidationResult {
  // Map artifact type to schema
  const schema = getSchemaForType(artifact.artifactType);

  const result = schema.safeParse(artifact);

  if (result.success) {
    return { ok: true, data: result.data };
  }

  // Preserve nested field paths using issue.path
  const fieldErrors: Record<string, string> = {};

  for (const issue of result.error.issues) {
    const path = issue.path.length > 0 ? issue.path.join('.') : '_root';
    const message = issue.message;
    fieldErrors[path] = message;
  }

  return {
    ok: false,
    error: {
      message: `Artifact validation failed: ${result.error.issues.length} error(s)`,
      fieldErrors,
    },
  };
}

/**
 * Finalize artifact by recursively freezing to enforce INV-4 immutability.
 * Prevents all mutations including nested objects and arrays.
 *
 * @param artifact - Artifact to freeze
 * @returns Frozen artifact (same reference, now immutable)
 */
export function finalizeArtifact<T extends Artifact>(artifact: T): T {
  return deepFreeze(artifact);
}

/** Recursively freeze an object and all nested objects/arrays */
function deepFreeze<T>(obj: T): T {
  // Freeze the object itself
  Object.freeze(obj);

  // Recursively freeze all properties
  Object.getOwnPropertyNames(obj).forEach((prop) => {
    const value = (obj as any)[prop];
    if (value !== null && (typeof value === 'object' || typeof value === 'function')) {
      deepFreeze(value);
    }
  });

  return obj;
}

function getSchemaForType(type: ArtifactType) {
  switch (type) {
    case 'plan': return PlanArtifactSchema;
    case 'critique': return CritiqueArtifactSchema;
    case 'decision': return DecisionArtifactSchema;
    case 'patch': return PatchArtifactSchema;
    default: return assertNever(type);
  }
}
