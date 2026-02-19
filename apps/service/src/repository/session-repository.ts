import type { Session as SessionType } from '@ai-collab/protocol';
import type { NonEmptyStringType } from '@ai-collab/protocol';
import type { RepositoryResult } from './types.js';

export interface SessionRepository {
  create(session: SessionType): Promise<RepositoryResult<SessionType>>;
  findById(sessionId: NonEmptyStringType): Promise<RepositoryResult<SessionType>>;
  save(session: SessionType): Promise<RepositoryResult<SessionType>>;
}
