import Fastify from 'fastify';
import type { FastifyInstance, FastifyError } from 'fastify';
import type { SessionRepository, ArtifactRepository } from './repository/index.js';
import type { RunResultRepository } from './repository/run-result-repository.js';
import type { OrchestrationServiceDependencies } from './service/index.js';
import type { OrchestrationStreamPort } from './service/orchestration-stream-port.js';
import { healthRoutes } from './routes/health.js';
import { sessionRoutes } from './routes/sessions.js';
import { artifactRoutes } from './routes/artifacts.js';
import { orchestrateSyncRoutes } from './routes/orchestrate-sync.js';
import { registerSSEOrchestrationRoute } from './routes/orchestrate-sse.js';
import { flowRoutes } from './routes/flows.js';
import { verificationRunRoutes } from './routes/verification-runs.js';
import { OrchestrationStreamService } from './service/orchestration-stream-service.js';

export interface AppDependencies {
  sessionRepo: SessionRepository;
  artifactRepo: ArtifactRepository;
  runResultRepo?: RunResultRepository;
  orchestration?: OrchestrationServiceDependencies;
  streamPort?: OrchestrationStreamPort;
  logger?: boolean | { level: string; stream: import('node:stream').Writable };
}

export async function buildApp(deps: AppDependencies): Promise<FastifyInstance> {
  const app = Fastify({ logger: deps.logger ?? false });

  app.setErrorHandler<FastifyError>((error, _request, reply) => {
    if (error.validation) {
      reply.status(400).send({
        ok: false,
        error: {
          errorCode: 'VALIDATION_ERROR',
          message: error.message,
        },
      });
      return;
    }

    const statusCode = error.statusCode ?? 500;
    reply.status(statusCode).send({
      ok: false,
      error: {
        errorCode: statusCode >= 500 ? 'INTERNAL_ERROR' : 'VALIDATION_ERROR',
        message: error.message,
      },
    });
  });

  app.setNotFoundHandler((_request, reply) => {
    reply.status(404).send({
      ok: false,
      error: {
        errorCode: 'NOT_FOUND',
        message: 'Route not found',
      },
    });
  });

  await app.register(healthRoutes);
  await app.register(sessionRoutes, {
    sessionRepo: deps.sessionRepo,
    artifactRepo: deps.artifactRepo,
  });
  await app.register(artifactRoutes, {
    sessionRepo: deps.sessionRepo,
    artifactRepo: deps.artifactRepo,
  });

  // Register verification run routes if runResultRepo provided
  if (deps.runResultRepo) {
    await app.register(verificationRunRoutes, {
      sessionRepo: deps.sessionRepo,
      artifactRepo: deps.artifactRepo,
      runResultRepo: deps.runResultRepo,
    });
  }

  // Determine SSE port: explicit override takes precedence over deriving from orchestration bundle
  const ssePort: OrchestrationStreamPort | undefined =
    deps.streamPort ??
    (deps.orchestration ? new OrchestrationStreamService(deps.orchestration) : undefined);

  if (ssePort) {
    await registerSSEOrchestrationRoute(
      app,
      ssePort,
      (deps.orchestration ?? {}) as any
    );
  }

  // Register remaining orchestration routes if full dependencies provided
  if (deps.orchestration) {
    await app.register(orchestrateSyncRoutes, deps.orchestration);

    // WBS 13.4.x: Register flow query routes
    await app.register(flowRoutes, {
      flowStateStore: deps.orchestration.flowStateStore,
      sessionRepository: deps.orchestration.sessionRepository,
    });
  }

  return app;
}
