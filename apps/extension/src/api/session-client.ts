import type { SessionType } from '@ai-collab/protocol';
import { Session } from '@ai-collab/protocol';
import { HttpClient } from './http-client.js';
import type { ApiResult } from './errors.js';
import { validateSessionId } from './validation.js';
import { z } from 'zod';

/**
 * Session API client.
 * Provides methods for session lifecycle management.
 */
export class SessionClient {
  constructor(private readonly http: HttpClient) {}

  /**
   * Creates a new session.
   * @returns ApiResult with the created session
   */
  async createSession(): Promise<ApiResult<SessionType>> {
    return this.http.post('/sessions', {}, Session);
  }

  /**
   * Retrieves a session by ID.
   * @param sessionId - The ID of the session to retrieve
   * @returns ApiResult with the session data
   */
  async getSession(sessionId: string): Promise<ApiResult<SessionType>> {
    // UF-5: Centralized validation
    const validationError = validateSessionId(sessionId);
    if (validationError) {
      return validationError;
    }
    return this.http.get(`/sessions/${sessionId}`, Session);
  }

  /**
   * Lists all sessions.
   * @returns ApiResult with an array of sessions
   */
  async listSessions(): Promise<ApiResult<SessionType[]>> {
    return this.http.get('/sessions', z.array(Session));
  }

  /**
   * Closes a session by ID.
   * @param sessionId - The ID of the session to close
   * @returns ApiResult with the closed session
   */
  async closeSession(sessionId: string): Promise<ApiResult<SessionType>> {
    // UF-5: Centralized validation
    const validationError = validateSessionId(sessionId);
    if (validationError) {
      return validationError;
    }
    return this.http.post(`/sessions/${sessionId}/close`, {}, Session);
  }
}
