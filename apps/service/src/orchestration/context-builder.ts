// apps/service/src/orchestration/context-builder.ts

import type { Artifact, UuidType } from '@ai-collab/protocol';
import type { SessionType } from '@ai-collab/protocol';
import type {
  PromptContext,
  ArtifactContext,
  WorkspaceFile,
  WorkspaceContext,
  SessionContext,
} from '@ai-collab/prompts';
import { sanitizeContext } from '@ai-collab/prompts';
import type {
  ArtifactRepository,
  SessionRepository,
} from '../repository/index.js';
import type { ServiceResult } from '../service/types.js';
import { mapRepositoryError } from '../service/shared.js';
import { redactContext } from './redaction.js';
import type { RedactionOptions, ContextSizeOptions } from './types.js';

// ============================================================================
// Constants
// ============================================================================

/** Default maximum total context size in UTF-8 bytes */
const DEFAULT_MAX_TOTAL_BYTES = 200_000;

/** Default maximum bytes for workspace content tier (files + problemDescription + constraints) */
const DEFAULT_MAX_WORKSPACE_BYTES = 100_000;

/** Default maximum bytes for artifact content tier */
const DEFAULT_MAX_ARTIFACT_BYTES = 80_000;

/** Truncation marker appended when content is trimmed by size enforcement */
const TRUNCATION_MARKER = '\n[TRUNCATED]';

// ============================================================================
// Types
// ============================================================================

/**
 * Input parameters for buildContext().
 */
export interface BuildContextInput {
  /** Session ID to build context for (UuidType from protocol) */
  readonly sessionId: UuidType;
  /** Workspace context provided by the orchestration request */
  readonly workspace: WorkspaceContext;
  /** Optional redaction options (custom patterns) */
  readonly redactionOptions?: RedactionOptions;
  /** Optional size enforcement options */
  readonly sizeOptions?: ContextSizeOptions;
}

/**
 * Dependencies injected into buildContext() for testability.
 * Follows the dependency injection pattern from existing service functions.
 */
export interface BuildContextDeps {
  readonly sessionRepository: SessionRepository;
  readonly artifactRepository: ArtifactRepository;
}

// ============================================================================
// Byte measurement utilities
// ============================================================================

/**
 * Measure UTF-8 byte size of a JSON-serializable value.
 */
function measureBytes(value: unknown): number {
  return Buffer.byteLength(JSON.stringify(value), 'utf-8');
}

/**
 * Measure UTF-8 byte size of a string.
 */
function measureStringBytes(value: string): number {
  return Buffer.byteLength(value, 'utf-8');
}

// ============================================================================
// Artifact projection with explicit field whitelists (WBS 9.1.2)
// ============================================================================

/**
 * Project a full protocol Artifact into the lighter ArtifactContext shape
 * expected by prompt templates.
 *
 * Uses explicit discriminated union to whitelist fields per artifact type:
 * - Plan: title, goals, steps, hypotheses
 * - Critique: findings, verdict
 * - Decision: decision, rationale, requirements
 * - Patch: files, description
 *
 * This ensures deterministic boundaries and prevents unknown field propagation.
 *
 * @param artifact - Full protocol artifact from repository
 * @returns ArtifactContext for prompt template consumption
 */
export function toArtifactContext(artifact: Artifact): ArtifactContext {
  const { artifactId, artifactType, version } = artifact;

  let content: Record<string, unknown>;

  switch (artifact.artifactType) {
    case 'plan':
      content = {
        problemSummary: artifact.problemSummary,
        assumptions: artifact.assumptions,
        unknowns: artifact.unknowns,
        hypotheses: artifact.hypotheses,
        steps: artifact.steps,
      };
      break;
    case 'critique':
      content = {
        target: artifact.target,
        summary: artifact.summary,
        findings: artifact.findings,
      };
      break;
    case 'decision':
      content = {
        decision: artifact.decision,
        rationale: artifact.rationale,
        considered: artifact.considered,
        closesSession: artifact.closesSession,
      };
      break;
    case 'patch':
      content = {
        appliesTo: artifact.appliesTo,
        summary: artifact.summary,
        targetFiles: artifact.targetFiles,
      };
      break;
    default:
      // Exhaustiveness check: should never reach here if all artifact types handled
      const _exhaustive: never = artifact;
      throw new Error(
        `Unknown artifact type: ${(_exhaustive as Artifact).artifactType}`,
      );
  }

  return {
    artifactId,
    artifactType,
    version,
    content,
  };
}

// ============================================================================
// Context size enforcement with byte measurement (WBS 9.1.3)
// ============================================================================

/**
 * Recursively truncate string fields within an object to fit a byte budget.
 * Preserves object shape; appends [TRUNCATED] marker to trimmed strings.
 * Always includes all keys, truncating values as needed.
 */
function truncateObjectFields(
  obj: Record<string, unknown>,
  maxBytes: number,
): Record<string, unknown> {
  let currentBytes = measureBytes(obj);
  if (currentBytes <= maxBytes) {
    return obj;
  }

  const result: Record<string, unknown> = {};
  let budgetRemaining = maxBytes;

  // First pass: include all keys with their types
  for (const [key, value] of Object.entries(obj)) {
    if (budgetRemaining <= 0) {
      // Out of budget - set minimal values
      if (typeof value === 'string') {
        result[key] = TRUNCATION_MARKER;
      } else if (Array.isArray(value)) {
        result[key] = [];
      } else if (typeof value === 'object' && value !== null) {
        result[key] = {};
      } else {
        result[key] = value; // Include primitives as-is
      }
      continue;
    }

    if (typeof value === 'string') {
      const valueBytes = measureStringBytes(value);
      if (valueBytes <= budgetRemaining) {
        result[key] = value;
        budgetRemaining -= valueBytes;
      } else {
        // Truncate this string to fit remaining budget
        const markerBytes = measureStringBytes(TRUNCATION_MARKER);
        const availableBytes = Math.max(0, budgetRemaining - markerBytes);
        let truncated = '';
        for (let i = 0; i < value.length; i++) {
          const candidate = value.slice(0, i + 1);
          if (measureStringBytes(candidate) > availableBytes) {
            break;
          }
          truncated = candidate;
        }
        result[key] = truncated + TRUNCATION_MARKER;
        budgetRemaining = 0;
      }
    } else if (Array.isArray(value)) {
      // For arrays, include as many elements as fit
      const arr: unknown[] = [];
      for (const item of value) {
        if (budgetRemaining <= 0) break;
        const itemBytes = measureBytes(item);
        if (itemBytes <= budgetRemaining) {
          arr.push(item);
          budgetRemaining -= itemBytes;
        } else {
          break;
        }
      }
      result[key] = arr;
    } else if (typeof value === 'object' && value !== null) {
      // Recursively truncate nested objects
      result[key] = truncateObjectFields(
        value as Record<string, unknown>,
        budgetRemaining,
      );
      budgetRemaining -= measureBytes(result[key]);
    } else {
      // Primitive values (number, boolean, null) — include if budget allows
      const valBytes = measureBytes(value);
      if (valBytes <= budgetRemaining) {
        result[key] = value;
        budgetRemaining -= valBytes;
      } else {
        result[key] = value; // Include primitives anyway (small)
      }
    }
  }

  return result;
}

/**
 * Truncate a string to fit within a byte budget, appending a marker if truncation occurs.
 * If the marker itself doesn't fit, returns empty string.
 */
function truncateStringToBytes(content: string, maxBytes: number): string {
  const contentBytes = measureStringBytes(content);
  if (contentBytes <= maxBytes) {
    return content;
  }

  const markerBytes = measureStringBytes(TRUNCATION_MARKER);
  if (markerBytes > maxBytes) {
    // Even the marker doesn't fit - return empty string
    return '';
  }

  const budget = maxBytes - markerBytes;
  let truncated = '';
  for (let i = 0; i < content.length; i++) {
    const candidate = content.slice(0, i + 1);
    if (measureStringBytes(candidate) > budget) {
      break;
    }
    truncated = candidate;
  }
  return truncated + TRUNCATION_MARKER;
}

/**
 * Enforce maximum context size with priority-based truncation using UTF-8 byte measurement.
 *
 * Truncation priority (per WBS 9.1.3):
 * 1. Workspace constraints (lowest priority, can omit entirely)
 * 2. Workspace problemDescription (can trim)
 * 3. Workspace files (can truncate)
 * 4. Artifact content (medium priority, truncate fields preserving shape)
 * 5. Session metadata (highest priority, always preserved)
 *
 * This function is pure: it returns a new PromptContext without mutating the input.
 *
 * @param context - Assembled PromptContext to enforce size on
 * @param options - Size limit overrides
 * @returns Size-enforced PromptContext
 */
export function enforceContextSize(
  context: PromptContext,
  options?: ContextSizeOptions,
): PromptContext {
  const maxWorkspaceBytes =
    options?.maxWorkspaceBytes ?? DEFAULT_MAX_WORKSPACE_BYTES;
  const maxArtifactBytes =
    options?.maxArtifactBytes ?? DEFAULT_MAX_ARTIFACT_BYTES;
  const maxTotalBytes = options?.maxTotalBytes ?? DEFAULT_MAX_TOTAL_BYTES;

  // Measure session size (always preserved)
  const sessionBytes = measureBytes(context.session);

  // Tier 1: Workspace truncation with priority order
  // Priority for retention: files (highest) > problemDescription > constraints (lowest)
  // Truncation order: omit constraints first, then truncate files, then truncate problemDescription

  const problemDescription = context.workspace.problemDescription || '';
  const problemBytes = measureStringBytes(problemDescription);
  const constraintsBytes = context.workspace.constraints
    ? measureBytes(context.workspace.constraints)
    : 0;
  const filesBytes = context.workspace.files.reduce(
    (sum, f) => sum + measureStringBytes(f.content),
    0,
  );
  const totalWorkspaceBytes = filesBytes + problemBytes + constraintsBytes;

  let workspaceBudget = maxWorkspaceBytes;
  let finalConstraints: readonly string[] | undefined = undefined;
  let truncatedProblem = problemDescription;
  let truncatedFiles: WorkspaceFile[] = [];

  if (totalWorkspaceBytes <= workspaceBudget) {
    // Everything fits
    finalConstraints = context.workspace.constraints;
    truncatedProblem = problemDescription;
    truncatedFiles = [...context.workspace.files];
  } else {
    // Need to apply priority truncation
    // Step 1: Omit constraints (lowest priority)
    finalConstraints = undefined;
    let remaining = workspaceBudget;

    // Step 2: Try to fit problem + files within remaining budget
    const problemPlusFiles = problemBytes + filesBytes;
    if (problemPlusFiles <= remaining) {
      // Both fit
      truncatedProblem = problemDescription;
      truncatedFiles = [...context.workspace.files];
    } else {
      // Step 3: Allocate budget proportionally between problem and files
      // This ensures both get some content when possible
      const problemRatio = problemBytes / problemPlusFiles;
      const filesRatio = filesBytes / problemPlusFiles;

      const problemBudget = Math.floor(remaining * problemRatio);
      const filesBudget = remaining - problemBudget;

      // Truncate problem to its budget
      if (problemBytes <= problemBudget) {
        truncatedProblem = problemDescription;
      } else {
        truncatedProblem = truncateStringToBytes(
          problemDescription,
          problemBudget,
        );
      }

      // Truncate files to their budget
      let filesBudgetRemaining = filesBudget;
      for (const file of context.workspace.files) {
        if (filesBudgetRemaining <= 0) {
          break;
        }
        const fileBytes = measureStringBytes(file.content);
        if (fileBytes <= filesBudgetRemaining) {
          truncatedFiles.push(file);
          filesBudgetRemaining -= fileBytes;
        } else {
          // Partially truncate this file
          const truncatedContent = truncateStringToBytes(
            file.content,
            filesBudgetRemaining,
          );
          // Always include the file, even if content is empty (budget exhausted)
          truncatedFiles.push({
            ...file,
            content: truncatedContent,
          });
          filesBudgetRemaining = 0;
        }
      }
    }
  }

  // Tier 2: Artifact truncation (preserving object shape)
  let artifactBudget = maxArtifactBytes;
  const truncatedArtifacts: ArtifactContext[] = [];
  for (const artifact of context.artifacts) {
    if (artifactBudget <= 0) {
      break;
    }
    const artifactBytes = measureBytes(artifact.content);
    if (artifactBytes <= artifactBudget) {
      truncatedArtifacts.push(artifact);
      artifactBudget -= artifactBytes;
    } else {
      // Truncate artifact content fields preserving shape
      const truncatedContent = truncateObjectFields(
        artifact.content,
        artifactBudget,
      );
      truncatedArtifacts.push({
        ...artifact,
        content: truncatedContent,
      });
      artifactBudget = 0;
    }
  }

  // Assemble result
  const assembledContext: PromptContext = {
    session: context.session,
    artifacts: truncatedArtifacts,
    workspace: {
      files: truncatedFiles,
      problemDescription: truncatedProblem,
      constraints: finalConstraints,
    },
  };

  // Final total check
  const totalBytes = measureBytes(assembledContext);
  if (totalBytes > maxTotalBytes) {
    // Further trim workspace to meet total budget
    const excessBytes = totalBytes - maxTotalBytes;
    const currentWorkspaceBytes =
      truncatedFiles.reduce((s, f) => s + measureStringBytes(f.content), 0) +
      measureStringBytes(truncatedProblem) +
      (finalConstraints ? measureBytes(finalConstraints) : 0);
    const newWorkspaceBudget = Math.max(0, currentWorkspaceBytes - excessBytes);

    // Re-allocate workspace budget (omit constraints, trim problemDescription, truncate files)
    let remainingBudget = newWorkspaceBudget;
    const furtherTruncatedProblem =
      remainingBudget > 0
        ? truncateStringToBytes(truncatedProblem, remainingBudget)
        : '';
    remainingBudget = Math.max(
      0,
      remainingBudget - measureStringBytes(furtherTruncatedProblem),
    );

    const furtherTruncatedFiles: WorkspaceFile[] = [];
    for (const file of truncatedFiles) {
      if (remainingBudget <= 0) break;
      const fileBytes = measureStringBytes(file.content);
      if (fileBytes <= remainingBudget) {
        furtherTruncatedFiles.push(file);
        remainingBudget -= fileBytes;
      } else {
        furtherTruncatedFiles.push({
          ...file,
          content: truncateStringToBytes(file.content, remainingBudget),
        });
        remainingBudget = 0;
      }
    }

    return {
      session: context.session,
      artifacts: truncatedArtifacts,
      workspace: {
        files: furtherTruncatedFiles,
        problemDescription: furtherTruncatedProblem,
        constraints: undefined, // Omit constraints when over total budget
      },
    };
  }

  return assembledContext;
}

// ============================================================================
// Context builder (WBS 9.1.2)
// ============================================================================

/**
 * Build a complete PromptContext for an orchestration step.
 *
 * Pipeline:
 * 1. Fetch session from repository
 * 2. Fetch session artifacts from repository
 * 3. Apply secret redaction to workspace files
 * 4. Project artifacts to ArtifactContext with explicit field whitelists
 * 5. Assemble PromptContext
 * 6. Apply structural sanitization (via sanitizeContext from @ai-collab/prompts)
 * 7. Apply priority-based byte-measured size enforcement
 *
 * @param input - Context build parameters (sessionId is UuidType)
 * @param deps - Injected repository dependencies
 * @returns ServiceResult containing the assembled PromptContext or an error
 */
export async function buildContext(
  input: BuildContextInput,
  deps: BuildContextDeps,
): Promise<ServiceResult<PromptContext>> {
  // Step 1: Fetch session
  // sessionId is UuidType from protocol; repository accepts string
  // Validation already occurred upstream (route handler)
  const sessionResult = await deps.sessionRepository.findById(
    input.sessionId as string,
  );
  if (!sessionResult.ok) {
    return { ok: false, error: mapRepositoryError(sessionResult.error) };
  }
  const session: SessionType = sessionResult.data;

  // Step 2: Fetch session artifacts
  const artifactsResult = await deps.artifactRepository.findBySessionId(
    input.sessionId as string,
  );
  if (!artifactsResult.ok) {
    return { ok: false, error: mapRepositoryError(artifactsResult.error) };
  }
  const artifacts: Artifact[] = artifactsResult.data;

  // Step 3: Apply secret redaction to workspace files
  const redactionResult = redactContext(
    input.workspace.files,
    input.redactionOptions,
  );

  // Step 4: Project artifacts to ArtifactContext with explicit field whitelists
  const artifactContexts: ArtifactContext[] = artifacts.map(toArtifactContext);

  // Step 5: Assemble PromptContext
  const sessionContext: SessionContext = {
    sessionId: session.sessionId as string, // SessionType.sessionId is UuidType, SessionContext expects string
    state: session.state,
  };

  const assembledContext: PromptContext = {
    session: sessionContext,
    artifacts: artifactContexts,
    workspace: {
      files: redactionResult.files as WorkspaceFile[],
      problemDescription: input.workspace.problemDescription,
      constraints: input.workspace.constraints,
    },
  };

  // Step 6: Apply structural sanitization (binary strip, per-file size)
  const sanitizedContext = sanitizeContext(assembledContext);

  // Step 7: Apply priority-based byte-measured size enforcement
  const sizedContext = enforceContextSize(sanitizedContext, input.sizeOptions);

  return { ok: true, data: sizedContext };
}
