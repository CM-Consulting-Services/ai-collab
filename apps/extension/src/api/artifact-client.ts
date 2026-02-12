import type { Artifact } from '@ai-collab/protocol';
import { Artifact as ArtifactSchema } from '@ai-collab/protocol';
import { HttpClient } from './http-client.js';
import type { ApiResult } from './errors.js';
import { validateArtifactId, validateSessionId } from './validation.js';
import { z } from 'zod';

/**
 * Artifact API client.
 * Provides methods for artifact retrieval.
 * Artifacts are immutable and created by the orchestration service.
 */
export class ArtifactClient {
  constructor(private readonly http: HttpClient) {}

  /**
   * Retrieves an artifact by ID.
   * @param artifactId - The ID of the artifact to retrieve
   * @returns ApiResult with the artifact data (discriminated union)
   */
  async getArtifact(artifactId: string): Promise<ApiResult<Artifact>> {
    // UF-5: Centralized validation
    const validationError = validateArtifactId(artifactId);
    if (validationError) {
      return validationError;
    }
    return this.http.get(`/artifacts/${artifactId}`, ArtifactSchema);
  }

  /**
   * Lists all artifacts in a session.
   * @param sessionId - The ID of the session
   * @returns ApiResult with an array of artifacts
   */
  async listSessionArtifacts(sessionId: string): Promise<ApiResult<Artifact[]>> {
    // UF-5: Centralized validation
    const validationError = validateSessionId(sessionId);
    if (validationError) {
      return validationError;
    }
    return this.http.get(`/sessions/${sessionId}/artifacts`, z.array(ArtifactSchema));
  }

  /**
   * Lists all artifacts (across all sessions).
   * @returns ApiResult with an array of artifacts
   */
  async listArtifacts(): Promise<ApiResult<Artifact[]>> {
    return this.http.get('/artifacts', z.array(ArtifactSchema));
  }
}
