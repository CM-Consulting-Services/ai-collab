import { randomUUID } from 'node:crypto';
import { Session, NonEmptyString } from '@ai-collab/protocol';
import type { SessionType, Artifact, NonEmptyStringType } from '@ai-collab/protocol';
import type { SessionRepository, ArtifactRepository } from '../repository/index.js';
import type { ServiceResult, Logger } from './types.js';
import { noopLogger } from './types.js';
import { mapRepositoryError } from './shared.js';

export interface CreateSessionOptions {
  metadata?: Record<string, unknown>;
  uuid?: () => string;
  now?: () => string;
  logger?: Logger;
}

export async function createSession(
  repo: SessionRepository,
  options?: CreateSessionOptions
): Promise<ServiceResult<SessionType>> {
  const log = options?.logger ?? noopLogger;
  const generateUuid = options?.uuid ?? randomUUID;
  const generateNow = options?.now ?? (() => new Date().toISOString());

  const session = Session.parse({
    sessionId: generateUuid(),
    state: 'open',
    createdAt: generateNow(),
    ...(options?.metadata !== undefined ? { metadata: options.metadata } : {})
  });

  const result = await repo.create(session);
  if (!result.ok) {
    log.warn(
      { sessionId: session.sessionId, event: 'session.create.failed', errorCode: 'CONFLICT' },
      'Session creation failed: already exists'
    );
    return {
      ok: false,
      error: { errorCode: 'CONFLICT', message: `Session ${session.sessionId} already exists` }
    };
  }

  log.info(
    { sessionId: result.data.sessionId, event: 'session.create.success' },
    'Session created'
  );

  return { ok: true, data: result.data };
}

export async function getSession(
  repo: SessionRepository,
  sessionId: string
): Promise<ServiceResult<SessionType>> {
  const parsed = NonEmptyString.safeParse(sessionId);
  if (!parsed.success) {
    return {
      ok: false,
      error: { errorCode: 'NOT_FOUND', message: `Session ${sessionId} not found` }
    };
  }

  const result = await repo.findById(sessionId);
  if (!result.ok) {
    return {
      ok: false,
      error: { errorCode: 'NOT_FOUND', message: `Session ${sessionId} not found` }
    };
  }
  return { ok: true, data: result.data };
}

export async function assertSessionOpen(
  repo: SessionRepository,
  sessionId: string
): Promise<ServiceResult<SessionType>> {
  const result = await getSession(repo, sessionId);
  if (!result.ok) {
    return result;
  }
  if (result.data.state === 'closed') {
    return {
      ok: false,
      error: {
        errorCode: 'SESSION_CLOSED',
        message: `Session ${sessionId} is closed`
      }
    };
  }
  return result;
}

export interface GetSessionArtifactsDeps {
  sessionRepo: SessionRepository;
  artifactRepo: ArtifactRepository;
}

/**
 * Retrieve all artifacts for a session, ordered by createdAt ascending.
 * Returns NOT_FOUND if session does not exist.
 * Returns empty array if session exists but has no artifacts.
 */
export async function getSessionArtifacts(
  deps: GetSessionArtifactsDeps,
  sessionIdRaw: string
): Promise<ServiceResult<Artifact[]>> {
  // Step 1: Validate sessionId format (service owns validation)
  const parsed = NonEmptyString.safeParse(sessionIdRaw);
  if (!parsed.success) {
    return {
      ok: false,
      error: { errorCode: 'VALIDATION_ERROR', message: 'Invalid sessionId format' },
    };
  }
  const sessionId: NonEmptyStringType = parsed.data;

  // Step 2: Check session exists
  const sessionRes = await deps.sessionRepo.findById(sessionId);
  if (!sessionRes.ok) {
    return { ok: false, error: mapRepositoryError(sessionRes.error) };
  }

  // Step 3: Fetch artifacts
  const artifactsRes = await deps.artifactRepo.findBySessionId(sessionId);
  if (!artifactsRes.ok) {
    return { ok: false, error: mapRepositoryError(artifactsRes.error) };
  }

  // Step 4: Sort by createdAt ascending (service enforces ordering)
  const ordered = [...artifactsRes.data].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt)
  );

  // Step 5: Return list (may be empty)
  return { ok: true, data: ordered };
}
