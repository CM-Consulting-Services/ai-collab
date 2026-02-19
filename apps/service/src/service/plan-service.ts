import { PlanArtifact } from '@ai-collab/protocol';
import type { PlanArtifactType } from '@ai-collab/protocol';
import type { SessionRepository, ArtifactRepository } from '../repository/index.js';
import type { ServiceResult, Logger } from './types.js';
import { noopLogger } from './types.js';
import { assertSessionOpen } from './session-service.js';
import { validateVersioning } from './version-service.js';
import { mapRepositoryError } from './shared.js';

export interface CreatePlanInput {
  sessionId: string;
  artifactId: string;
  version: number;
  supersedesVersion?: number;
  model: { vendor: string; name: string; version?: string };
  problemSummary: string;
  assumptions?: string[];
  unknowns?: string[];
  hypotheses: Array<{
    id: string;
    statement: string;
    falsification: {
      test: string;
      expectedIfTrue: string;
      expectedIfFalse: string;
    };
  }>;
  steps?: Array<{
    id: string;
    title: string;
    details?: string;
    produces?: string[];
  }>;
  tags?: string[];
  metadata?: Record<string, unknown>;
}

export interface CreatePlanDeps {
  sessionRepo: SessionRepository;
  artifactRepo: ArtifactRepository;
  now?: () => string;
  logger?: Logger;
}

export async function createPlan(
  deps: CreatePlanDeps,
  input: CreatePlanInput
): Promise<ServiceResult<PlanArtifactType>> {
  const log = deps.logger ?? noopLogger;

  log.info(
    { sessionId: input.sessionId, artifactId: input.artifactId, artifactType: 'plan', event: 'artifact.create.attempt' },
    'Attempting to create plan artifact'
  );

  // 1. Session existence and open-state gate (precedence tier 2-3)
  const sessionCheck = await assertSessionOpen(deps.sessionRepo, input.sessionId);
  if (!sessionCheck.ok) {
    log.warn(
      { sessionId: input.sessionId, artifactId: input.artifactId, artifactType: 'plan', event: 'artifact.create.failed', errorCode: sessionCheck.error.errorCode },
      'Plan artifact creation failed: session check'
    );
    return sessionCheck;
  }

  // 2. Merge server-set fields with client input
  const generateNow = deps.now ?? (() => new Date().toISOString());
  const candidateArtifact = {
    ...input,
    artifactType: 'plan' as const,
    createdAt: generateNow(),
  };

  // 3. Validate full artifact against protocol schema (precedence tier 4)
  const parseResult = PlanArtifact.safeParse(candidateArtifact);
  if (!parseResult.success) {
    log.warn(
      { sessionId: input.sessionId, artifactId: input.artifactId, artifactType: 'plan', event: 'artifact.create.failed', errorCode: 'VALIDATION_ERROR' },
      'Plan artifact validation failed'
    );
    return {
      ok: false,
      error: {
        errorCode: 'VALIDATION_ERROR',
        message: parseResult.error.issues.map(i => i.message).join('; '),
      },
    };
  }

  // 4. Version validation (precedence tier 5)
  const versionCheck = await validateVersioning(
    deps.artifactRepo,
    parseResult.data.artifactId,
    parseResult.data.version,
    parseResult.data.supersedesVersion,
  );
  if (!versionCheck.ok) {
    log.warn(
      { sessionId: input.sessionId, artifactId: input.artifactId, artifactType: 'plan', event: 'artifact.create.failed', errorCode: versionCheck.error.errorCode },
      'Plan artifact creation failed: version validation'
    );
    return versionCheck;
  }

  // 5. Persist the validated artifact (precedence tier 6)
  const persistResult = await deps.artifactRepo.create(parseResult.data);
  if (!persistResult.ok) {
    const error = mapRepositoryError(persistResult.error);
    log.warn(
      { sessionId: input.sessionId, artifactId: input.artifactId, artifactType: 'plan', event: 'artifact.create.failed', errorCode: error.errorCode },
      'Plan artifact creation failed: persistence'
    );
    return { ok: false, error };
  }

  // 6. Re-validate the repository's return value.
  //    ArtifactRepository.create() returns Artifact (discriminated union).
  //    Re-parsing proves the stored data conforms to PlanArtifact schema
  //    and narrows the type from Artifact to PlanArtifactType without
  //    an unsafe cast. If the repository transforms or corrupts data,
  //    this catches it.
  const revalidated = PlanArtifact.safeParse(persistResult.data);
  if (!revalidated.success) {
    log.error(
      { sessionId: input.sessionId, artifactId: input.artifactId, artifactType: 'plan', event: 'artifact.create.failed', errorCode: 'INTERNAL_ERROR' },
      'Plan artifact creation failed: repository returned invalid data'
    );
    return {
      ok: false,
      error: {
        errorCode: 'INTERNAL_ERROR',
        message: 'Repository returned an artifact that does not conform to PlanArtifact schema',
      },
    };
  }

  log.info(
    { sessionId: input.sessionId, artifactId: revalidated.data.artifactId, artifactType: 'plan', event: 'artifact.create.success' },
    'Plan artifact created'
  );

  return { ok: true, data: revalidated.data };
}
