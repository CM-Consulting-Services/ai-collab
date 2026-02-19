import type { Session as SessionType, NonEmptyStringType } from '@ai-collab/protocol';
import type { SessionRepository } from './session-repository.js';
import type { RepositoryResult } from './types.js';

export class InMemorySessionRepository implements SessionRepository {
  private readonly sessions = new Map<string, SessionType>();

  async create(session: SessionType): Promise<RepositoryResult<SessionType>> {
    if (this.sessions.has(session.sessionId)) {
      return {
        ok: false,
        error: { code: 'CONFLICT', message: `Session ${session.sessionId} already exists` }
      };
    }
    const stored = { ...session };
    this.sessions.set(session.sessionId, stored);
    return { ok: true, data: { ...stored } };
  }

  async findById(sessionId: NonEmptyStringType): Promise<RepositoryResult<SessionType>> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return {
        ok: false,
        error: { code: 'NOT_FOUND', message: `Session ${sessionId} not found` }
      };
    }
    return { ok: true, data: { ...session } };
  }

  async save(session: SessionType): Promise<RepositoryResult<SessionType>> {
    const stored = { ...session };
    this.sessions.set(session.sessionId, stored);
    return { ok: true, data: { ...stored } };
  }
}
