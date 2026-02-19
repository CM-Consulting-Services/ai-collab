import { DecisionArtifact, DecisionUpdateInputSchema, Session } from '@ai-collab/protocol';
import type {
  DecisionArtifactType,
  DecisionUpdateInput,
  ArtifactRefType,
  ModelRefType,
} from '@ai-collab/protocol';
import type { SessionRepository, ArtifactRepository } from '../repository/index.js';
import type { RunResultRepository } from '../repository/run-result-repository.js';
import type { ServiceResult, Logger } from './types.js';
import { noopLogger } from './types.js';
import { assertSessionOpen } from './session-service.js';
import { validateReferencesInSession } from './reference-service.js';
import { validateVersioning } from './version-service.js';
import { mapRepositoryError } from './shared.js';

/**
 * Structured audit event emitted when a decision is superseded.
 *
 * Law 4: Supersession events are logged with full linkage IDs.
 * SRP: AuditLogService is a separate interface — decision-service does not
 *      own audit persistence directly.
 */
export interface DecisionSupersessionEvent {
  readonly eventType: 'DECISION_SUPERSESSION';
  readonly predecessorArtifactId: string;
  readonly successorArtifactId: string;
  readonly predecessorVersion: number;
  readonly successorVersion: number;
  readonly evidenceRunId: string | undefined;
  readonly timestamp: string;
}

/**
 * Minimal interface for emitting structured audit events.
 * Inject a real implementation for persistence; use noopAuditLog in tests
 * when audit side-effects are not under test.
 */
export interface AuditLogService {
  logDecisionSupersession(event: DecisionSupersessionEvent): void;
}

export const noopAuditLog: AuditLogService = {
  logDecisionSupersession: () => {},
};

export interface CreateDecisionInput {
  sessionId: string;
  artifactId: string;
  version: number;
  supersedesVersion?: number;
  model: ModelRefType;
  decision: string;
  rationale: string;
  considered: ArtifactRefType[];
  closesSession?: boolean;
  tags?: string[];
  metadata?: Record<string, unknown>;
}

export interface CreateDecisionDeps {
  sessionRepo: SessionRepository;
  artifactRepo: ArtifactRepository;
  now?: () => string;
  logger?: Logger;
}

export interface UpdateDecisionDeps {
  artifactRepo: ArtifactRepository;
  runResultRepo?: RunResultRepository;
  now?: () => string;
  logger?: Logger;
  auditLog?: AuditLogService;
}

export async function createDecision(
  deps: CreateDecisionDeps,
  input: CreateDecisionInput
): Promise<ServiceResult<DecisionArtifactType>> {
  const log = deps.logger ?? noopLogger;

  log.info(
    { sessionId: input.sessionId, artifactId: input.artifactId, artifactType: 'decision', event: 'artifact.create.attempt' },
    'Attempting to create decision artifact'
  );

  // Step 1: Session gate
  const sessionCheck = await assertSessionOpen(deps.sessionRepo, input.sessionId);
  if (!sessionCheck.ok) {
    log.warn(
      { sessionId: input.sessionId, artifactId: input.artifactId, artifactType: 'decision', event: 'artifact.create.failed', errorCode: sessionCheck.error.errorCode },
      'Decision artifact creation failed: session check'
    );
    return sessionCheck;
  }

  // Step 2: Considered reference validation
  const refCheck = await validateReferencesInSession(
    deps.artifactRepo, input.considered, input.sessionId
  );
  if (!refCheck.ok) {
    log.warn(
      { sessionId: input.sessionId, artifactId: input.artifactId, artifactType: 'decision', event: 'artifact.create.failed', errorCode: refCheck.error.errorCode },
      'Decision artifact creation failed: reference validation'
    );
    return refCheck;
  }

  // Step 3: Merge server-set fields
  const generateNow = deps.now ?? (() => new Date().toISOString());
  const now = generateNow();
  const candidateArtifact = {
    ...input,
    artifactType: 'decision' as const,
    createdAt: now,
  };

  // Step 4: Full schema validation
  const parseResult = DecisionArtifact.safeParse(candidateArtifact);
  if (!parseResult.success) {
    log.warn(
      { sessionId: input.sessionId, artifactId: input.artifactId, artifactType: 'decision', event: 'artifact.create.failed', errorCode: 'VALIDATION_ERROR' },
      'Decision artifact validation failed'
    );
    return {
      ok: false,
      error: {
        errorCode: 'VALIDATION_ERROR',
        message: parseResult.error.issues.map(i => i.message).join('; '),
      },
    };
  }

  // Step 5: Version validation
  const versionCheck = await validateVersioning(
    deps.artifactRepo,
    parseResult.data.artifactId,
    parseResult.data.version,
    parseResult.data.supersedesVersion,
  );
  if (!versionCheck.ok) {
    log.warn(
      { sessionId: input.sessionId, artifactId: input.artifactId, artifactType: 'decision', event: 'artifact.create.failed', errorCode: versionCheck.error.errorCode },
      'Decision artifact creation failed: version validation'
    );
    return versionCheck;
  }

  // Step 6: Persist
  const persistResult = await deps.artifactRepo.create(parseResult.data);
  if (!persistResult.ok) {
    const error = mapRepositoryError(persistResult.error);
    log.warn(
      { sessionId: input.sessionId, artifactId: input.artifactId, artifactType: 'decision', event: 'artifact.create.failed', errorCode: error.errorCode },
      'Decision artifact creation failed: persistence'
    );
    return { ok: false, error };
  }

  // Step 7: Re-validate repository return
  const revalidated = DecisionArtifact.safeParse(persistResult.data);
  if (!revalidated.success) {
    log.error(
      { sessionId: input.sessionId, artifactId: input.artifactId, artifactType: 'decision', event: 'artifact.create.failed', errorCode: 'INTERNAL_ERROR' },
      'Decision artifact creation failed: repository returned invalid data'
    );
    return {
      ok: false,
      error: {
        errorCode: 'INTERNAL_ERROR',
        message: 'Repository returned an artifact that does not conform to DecisionArtifact schema',
      },
    };
  }

  log.info(
    { sessionId: input.sessionId, artifactId: revalidated.data.artifactId, artifactType: 'decision', event: 'artifact.create.success' },
    'Decision artifact created'
  );

  // Step 8: Conditional session closure
  // Atomic under in-memory v1 (save() cannot fail). Persistent store requires transaction (UF-1).
  if (revalidated.data.closesSession) {
    const closedSession = Session.safeParse({
      sessionId: input.sessionId,
      state: 'closed',
      createdAt: sessionCheck.data.createdAt,
      closedAt: now,
      ...(sessionCheck.data.metadata !== undefined
        ? { metadata: sessionCheck.data.metadata }
        : {}),
    });
    if (!closedSession.success) {
      log.error(
        { sessionId: input.sessionId, artifactId: revalidated.data.artifactId, event: 'session.close.failed', errorCode: 'INTERNAL_ERROR' },
        'Session closure failed: invalid session object'
      );
      return {
        ok: false,
        error: {
          errorCode: 'INTERNAL_ERROR',
          message: 'Failed to construct closed session object',
        },
      };
    }
    const saveResult = await deps.sessionRepo.save(closedSession.data);
    if (!saveResult.ok) {
      log.error(
        { sessionId: input.sessionId, artifactId: revalidated.data.artifactId, event: 'session.close.failed', errorCode: 'INTERNAL_ERROR' },
        'Session closure failed: save failed'
      );
      return {
        ok: false,
        error: {
          errorCode: 'INTERNAL_ERROR',
          message: 'Failed to close session after decision creation',
        },
      };
    }
    log.info(
      { sessionId: input.sessionId, artifactId: revalidated.data.artifactId, event: 'session.close.success' },
      'Session closed by decision'
    );
  }

  return { ok: true, data: revalidated.data };
}

/**
 * Create a new version of a decision artifact, optionally citing a verification run as evidence.
 *
 * Steps:
 *   1. Validate input via DecisionUpdateInputSchema.safeParse (Law 2)
 *   2. Look up prior version (targetVersion - 1) to copy content (NOT_FOUND if missing)
 *   3. Validate evidence run exists if evidenceRunId provided (RUN_NOT_FOUND if missing)
 *   4. Validate version chain via validateVersioning (VERSION_CONFLICT if violated)
 *   5. Build candidate with runResultId set to evidenceRunId
 *   6. Pre-persist validation via DecisionArtifact.safeParse
 *   7. Persist via artifactRepo.create
 *   8. Post-persist validation via DecisionArtifact.safeParse (INTERNAL_ERROR if fails)
 *
 * Law 1: DecisionUpdateInput type from @ai-collab/protocol
 * Law 2: DecisionUpdateInputSchema.safeParse at boundary
 * Law 3: Service owns supersession — no branching, no skipping versions
 * Law 4: Evidence reference explicit via evidenceRunId
 */
export async function updateDecision(
  deps: UpdateDecisionDeps,
  rawInput: DecisionUpdateInput
): Promise<ServiceResult<DecisionArtifactType>> {
  const log = deps.logger ?? noopLogger;

  // Step 1: Validate input at service boundary (Law 2)
  const inputResult = DecisionUpdateInputSchema.safeParse(rawInput);
  if (!inputResult.success) {
    log.warn(
      { event: 'decision.update.failed', errorCode: 'VALIDATION_ERROR' },
      'Decision update failed: invalid input'
    );
    return {
      ok: false,
      error: {
        errorCode: 'VALIDATION_ERROR',
        message: inputResult.error.issues.map(i => i.message).join('; '),
      },
    };
  }

  const input = inputResult.data;

  log.info(
    { artifactId: input.targetArtifactId, targetVersion: input.targetVersion, event: 'decision.update.attempt' },
    'Attempting to update decision artifact'
  );

  // Step 2: Look up prior version (targetVersion - 1) to copy content
  const priorVersion = input.targetVersion - 1;
  if (priorVersion < 1) {
    log.warn(
      { artifactId: input.targetArtifactId, targetVersion: input.targetVersion, event: 'decision.update.failed', errorCode: 'VERSION_CONFLICT' },
      'Decision update failed: targetVersion must be >= 2 (no prior version to supersede)'
    );
    return {
      ok: false,
      error: {
        errorCode: 'VERSION_CONFLICT',
        message: `Cannot update to version ${input.targetVersion}: no prior version exists to supersede`,
        details: { artifactId: input.targetArtifactId, targetVersion: input.targetVersion },
      },
    };
  }

  const priorResult = await deps.artifactRepo.findById(input.targetArtifactId, priorVersion);
  if (!priorResult.ok) {
    log.warn(
      { artifactId: input.targetArtifactId, targetVersion: input.targetVersion, event: 'decision.update.failed', errorCode: 'NOT_FOUND' },
      'Decision update failed: prior version not found'
    );
    return {
      ok: false,
      error: {
        errorCode: 'NOT_FOUND',
        message: `Artifact ${input.targetArtifactId} version ${priorVersion} does not exist`,
        details: { artifactId: input.targetArtifactId, priorVersion },
      },
    };
  }

  // Verify the prior artifact is a decision
  const priorDecision = DecisionArtifact.safeParse(priorResult.data);
  if (!priorDecision.success) {
    log.warn(
      { artifactId: input.targetArtifactId, event: 'decision.update.failed', errorCode: 'VALIDATION_ERROR' },
      'Decision update failed: prior artifact is not a valid decision'
    );
    return {
      ok: false,
      error: {
        errorCode: 'VALIDATION_ERROR',
        message: `Artifact ${input.targetArtifactId} version ${priorVersion} is not a valid decision artifact`,
      },
    };
  }

  // Step 3: Validate evidence run exists if evidenceRunId provided (Law 4)
  if (input.evidenceRunId !== undefined) {
    if (!deps.runResultRepo) {
      log.warn(
        { artifactId: input.targetArtifactId, event: 'decision.update.failed', errorCode: 'INTERNAL_ERROR' },
        'Decision update failed: evidenceRunId provided but no run result repository available'
      );
      return {
        ok: false,
        error: {
          errorCode: 'INTERNAL_ERROR',
          message: 'Evidence run validation requires a run result repository',
        },
      };
    }

    // Use the sessionId from the prior decision for run lookup
    const runResult = await deps.runResultRepo.getRunResult(
      priorDecision.data.sessionId,
      input.evidenceRunId
    );
    if (!runResult.ok) {
      log.warn(
        { artifactId: input.targetArtifactId, evidenceRunId: input.evidenceRunId, event: 'decision.update.failed', errorCode: 'RUN_NOT_FOUND' },
        'Decision update failed: evidence run not found'
      );
      return {
        ok: false,
        error: {
          errorCode: 'RUN_NOT_FOUND',
          message: `Evidence run ${input.evidenceRunId} does not exist in session ${priorDecision.data.sessionId}`,
          details: { evidenceRunId: input.evidenceRunId, sessionId: priorDecision.data.sessionId },
        },
      };
    }
  }

  // Step 4: Delegate version chain linearity check to version-service (mi-2 SRP)
  const versionCheck = await validateVersioning(
    deps.artifactRepo,
    input.targetArtifactId,
    input.targetVersion,
    priorVersion,
  );
  if (!versionCheck.ok) {
    log.warn(
      { artifactId: input.targetArtifactId, targetVersion: input.targetVersion, event: 'decision.update.failed', errorCode: versionCheck.error.errorCode },
      'Decision update failed: version validation'
    );
    return versionCheck;
  }

  // Step 5: Build candidate artifact with runResultId set
  const generateNow = deps.now ?? (() => new Date().toISOString());
  const now = generateNow();
  const candidateArtifact = {
    ...priorDecision.data,
    version: input.targetVersion,
    supersedesVersion: priorVersion,
    createdAt: now,
    ...(input.evidenceRunId !== undefined ? { runResultId: input.evidenceRunId } : {}),
  };

  // Step 6: Pre-persist validation
  const preParseResult = DecisionArtifact.safeParse(candidateArtifact);
  if (!preParseResult.success) {
    log.warn(
      { artifactId: input.targetArtifactId, event: 'decision.update.failed', errorCode: 'VALIDATION_ERROR' },
      'Decision update failed: candidate artifact validation'
    );
    return {
      ok: false,
      error: {
        errorCode: 'VALIDATION_ERROR',
        message: preParseResult.error.issues.map(i => i.message).join('; '),
      },
    };
  }

  // Step 7: Persist
  const persistResult = await deps.artifactRepo.create(preParseResult.data);
  if (!persistResult.ok) {
    const error = mapRepositoryError(persistResult.error);
    log.warn(
      { artifactId: input.targetArtifactId, event: 'decision.update.failed', errorCode: error.errorCode },
      'Decision update failed: persistence'
    );
    return { ok: false, error };
  }

  // Step 8: Post-persist validation
  const revalidated = DecisionArtifact.safeParse(persistResult.data);
  if (!revalidated.success) {
    log.error(
      { artifactId: input.targetArtifactId, event: 'decision.update.failed', errorCode: 'INTERNAL_ERROR' },
      'Decision update failed: repository returned invalid data'
    );
    return {
      ok: false,
      error: {
        errorCode: 'INTERNAL_ERROR',
        message: 'Repository returned an artifact that does not conform to DecisionArtifact schema',
      },
    };
  }

  log.info(
    { artifactId: revalidated.data.artifactId, version: revalidated.data.version, event: 'decision.update.success' },
    'Decision artifact updated'
  );

  // Law 4: Emit structured audit event for decision supersession (SRP — via injected AuditLogService)
  const audit = deps.auditLog ?? noopAuditLog;
  audit.logDecisionSupersession({
    eventType: 'DECISION_SUPERSESSION',
    predecessorArtifactId: input.targetArtifactId,
    successorArtifactId: revalidated.data.artifactId,
    predecessorVersion: priorVersion,
    successorVersion: revalidated.data.version,
    evidenceRunId: input.evidenceRunId,
    timestamp: generateNow(),
  });

  return { ok: true, data: revalidated.data };
}
