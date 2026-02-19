import { CritiqueArtifact } from '@ai-collab/protocol';
import type {
  CritiqueArtifactType,
  ArtifactRefType,
  CritiqueFindingType,
  ModelRefType,
} from '@ai-collab/protocol';
import type { SessionRepository, ArtifactRepository } from '../repository/index.js';
import type { ServiceResult, Logger } from './types.js';
import { noopLogger } from './types.js';
import { assertSessionOpen } from './session-service.js';
import { validateReferencesInSession } from './reference-service.js';
import { validateVersioning } from './version-service.js';
import { mapRepositoryError } from './shared.js';

export interface CreateCritiqueInput {
  sessionId: string;
  artifactId: string;
  version: number;
  supersedesVersion?: number;
  model: ModelRefType;
  target: ArtifactRefType;
  summary: string;
  findings: CritiqueFindingType[];
  tags?: string[];
  metadata?: Record<string, unknown>;
}

export interface CreateCritiqueDeps {
  sessionRepo: SessionRepository;
  artifactRepo: ArtifactRepository;
  now?: () => string;
  logger?: Logger;
}

export async function createCritique(
  deps: CreateCritiqueDeps,
  input: CreateCritiqueInput
): Promise<ServiceResult<CritiqueArtifactType>> {
  const log = deps.logger ?? noopLogger;

  log.info(
    { sessionId: input.sessionId, artifactId: input.artifactId, artifactType: 'critique', event: 'artifact.create.attempt' },
    'Attempting to create critique artifact'
  );

  // Step 1: Session gate
  const sessionCheck = await assertSessionOpen(deps.sessionRepo, input.sessionId);
  if (!sessionCheck.ok) {
    log.warn(
      { sessionId: input.sessionId, artifactId: input.artifactId, artifactType: 'critique', event: 'artifact.create.failed', errorCode: sessionCheck.error.errorCode },
      'Critique artifact creation failed: session check'
    );
    return sessionCheck;
  }

  // Step 2: Target reference validation
  const refCheck = await validateReferencesInSession(
    deps.artifactRepo, [input.target], input.sessionId
  );
  if (!refCheck.ok) {
    log.warn(
      { sessionId: input.sessionId, artifactId: input.artifactId, artifactType: 'critique', event: 'artifact.create.failed', errorCode: refCheck.error.errorCode },
      'Critique artifact creation failed: reference validation'
    );
    return refCheck;
  }

  // Step 3: Merge server-set fields
  const generateNow = deps.now ?? (() => new Date().toISOString());
  const candidateArtifact = {
    ...input,
    artifactType: 'critique' as const,
    createdAt: generateNow(),
  };

  // Step 4: Full schema validation
  const parseResult = CritiqueArtifact.safeParse(candidateArtifact);
  if (!parseResult.success) {
    log.warn(
      { sessionId: input.sessionId, artifactId: input.artifactId, artifactType: 'critique', event: 'artifact.create.failed', errorCode: 'VALIDATION_ERROR' },
      'Critique artifact validation failed'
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
      { sessionId: input.sessionId, artifactId: input.artifactId, artifactType: 'critique', event: 'artifact.create.failed', errorCode: versionCheck.error.errorCode },
      'Critique artifact creation failed: version validation'
    );
    return versionCheck;
  }

  // Step 6: Persist
  const persistResult = await deps.artifactRepo.create(parseResult.data);
  if (!persistResult.ok) {
    const error = mapRepositoryError(persistResult.error);
    log.warn(
      { sessionId: input.sessionId, artifactId: input.artifactId, artifactType: 'critique', event: 'artifact.create.failed', errorCode: error.errorCode },
      'Critique artifact creation failed: persistence'
    );
    return { ok: false, error };
  }

  // Step 7: Re-validate repository return
  const revalidated = CritiqueArtifact.safeParse(persistResult.data);
  if (!revalidated.success) {
    log.error(
      { sessionId: input.sessionId, artifactId: input.artifactId, artifactType: 'critique', event: 'artifact.create.failed', errorCode: 'INTERNAL_ERROR' },
      'Critique artifact creation failed: repository returned invalid data'
    );
    return {
      ok: false,
      error: {
        errorCode: 'INTERNAL_ERROR',
        message: 'Repository returned an artifact that does not conform to CritiqueArtifact schema',
      },
    };
  }

  log.info(
    { sessionId: input.sessionId, artifactId: revalidated.data.artifactId, artifactType: 'critique', event: 'artifact.create.success' },
    'Critique artifact created'
  );

  return { ok: true, data: revalidated.data };
}
