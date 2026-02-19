import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import type { SessionRepository, ArtifactRepository } from '../repository/index.js';
import { createSession, getSession, getSessionArtifacts } from '../service/index.js';
import { sendServiceResult, validationError } from './shared.js';

const CreateSessionBody = z.object({
  metadata: z.record(z.string(), z.unknown()).optional(),
}).strict();

export interface SessionRouteDeps {
  sessionRepo: SessionRepository;
  artifactRepo: ArtifactRepository;
}

export async function sessionRoutes(
  app: FastifyInstance,
  deps: SessionRouteDeps
): Promise<void> {
  app.post('/sessions', async (request, reply) => {
    const parsed = CreateSessionBody.safeParse(request.body ?? {});
    if (!parsed.success) {
      sendServiceResult(
        validationError(parsed.error.issues.map(i => i.message).join('; ')),
        reply
      );
      return;
    }

    const result = await createSession(deps.sessionRepo, {
      metadata: parsed.data.metadata,
      logger: request.log,
    });
    sendServiceResult(result, reply, 201);
  });

  app.get<{ Params: { sessionId: string } }>(
    '/sessions/:sessionId',
    async (request, reply) => {
      const result = await getSession(deps.sessionRepo, request.params.sessionId);
      sendServiceResult(result, reply);
    }
  );

  // GET /sessions/:sessionId/artifacts - list all artifacts in session
  app.get<{ Params: { sessionId: string } }>(
    '/sessions/:sessionId/artifacts',
    async (request, reply) => {
      const result = await getSessionArtifacts(
        { sessionRepo: deps.sessionRepo, artifactRepo: deps.artifactRepo },
        request.params.sessionId
      );
      sendServiceResult(result, reply);
    }
  );
}
