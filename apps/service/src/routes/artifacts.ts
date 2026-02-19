import { z } from 'zod';
import {
  NonEmptyString, Uuid, ModelRef, ArtifactRef, CritiqueFinding,
  PlanHypothesis, PlanStep, PatchFile, DecisionUpdateInputSchema
} from '@ai-collab/protocol';
import type { FastifyInstance } from 'fastify';
import type { SessionRepository, ArtifactRepository } from '../repository/index.js';
import type { RunResultRepository } from '../repository/run-result-repository.js';
import { createPlan, createCritique, createDecision, createPatch, getArtifact, getArtifactVersion, updateDecision } from '../service/index.js';
import { sendServiceResult, validationError } from './shared.js';
import { mapOrchestrationErrorToHttp } from './error-mapping.js';

const CreatePlanBody = z.object({
  sessionId: NonEmptyString,
  artifactId: Uuid,
  version: z.number().int().min(1),
  supersedesVersion: z.number().int().min(1).optional(),
  model: ModelRef,
  problemSummary: NonEmptyString,
  assumptions: z.array(NonEmptyString).default([]),
  unknowns: z.array(NonEmptyString).default([]),
  hypotheses: z.array(PlanHypothesis).min(1),
  steps: z.array(PlanStep).default([]),
  tags: z.array(NonEmptyString).default([]),
  metadata: z.record(z.string(), z.unknown()).optional(),
}).strict();

const CreateCritiqueBody = z.object({
  sessionId: NonEmptyString,
  artifactId: Uuid,
  version: z.number().int().min(1),
  supersedesVersion: z.number().int().min(1).optional(),
  model: ModelRef,
  target: ArtifactRef,
  summary: NonEmptyString,
  findings: z.array(CritiqueFinding).min(1),
  tags: z.array(NonEmptyString).default([]),
  metadata: z.record(z.string(), z.unknown()).optional(),
}).strict();

const CreateDecisionBody = z.object({
  sessionId: NonEmptyString,
  artifactId: Uuid,
  version: z.number().int().min(1),
  supersedesVersion: z.number().int().min(1).optional(),
  model: ModelRef,
  decision: NonEmptyString,
  rationale: NonEmptyString,
  considered: z.array(ArtifactRef).min(1),
  closesSession: z.boolean().default(false),
  tags: z.array(NonEmptyString).default([]),
  metadata: z.record(z.string(), z.unknown()).optional(),
}).strict();

const CreatePatchBody = z.object({
  sessionId: NonEmptyString,
  artifactId: Uuid,
  version: z.number().int().min(1),
  supersedesVersion: z.number().int().min(1).optional(),
  model: ModelRef,
  appliesTo: ArtifactRef,
  summary: NonEmptyString,
  targetFiles: z.array(PatchFile).min(1).max(50),
  tags: z.array(NonEmptyString).default([]),
  metadata: z.record(z.string(), z.unknown()).optional(),
}).strict();

const ArtifactIdParam = z.object({
  artifactId: Uuid,
}).strict();

const ArtifactVersionParams = z.object({
  artifactId: Uuid,
  version: z.coerce.number().int().min(1),
}).strict();

export interface ArtifactRouteDeps {
  sessionRepo: SessionRepository;
  artifactRepo: ArtifactRepository;
  runResultRepo?: RunResultRepository;
}

export async function artifactRoutes(
  app: FastifyInstance,
  deps: ArtifactRouteDeps
): Promise<void> {
  app.post('/artifacts/plan', async (request, reply) => {
    const parsed = CreatePlanBody.safeParse(request.body ?? {});
    if (!parsed.success) {
      reply.status(400).send({
        ok: false,
        error: {
          errorCode: 'VALIDATION_ERROR',
          message: parsed.error.issues.map(i => i.message).join('; '),
        },
      });
      return;
    }

    const result = await createPlan(
      { sessionRepo: deps.sessionRepo, artifactRepo: deps.artifactRepo, logger: request.log },
      parsed.data
    );
    sendServiceResult(result, reply, 201);
  });

  app.post('/artifacts/critique', async (request, reply) => {
    const parsed = CreateCritiqueBody.safeParse(request.body ?? {});
    if (!parsed.success) {
      sendServiceResult(
        {
          ok: false as const,
          error: {
            errorCode: 'VALIDATION_ERROR' as const,
            message: parsed.error.issues.map(i => i.message).join('; '),
          },
        },
        reply
      );
      return;
    }

    const result = await createCritique(
      { sessionRepo: deps.sessionRepo, artifactRepo: deps.artifactRepo, logger: request.log },
      parsed.data
    );
    sendServiceResult(result, reply, 201);
  });

  app.post('/artifacts/decision', async (request, reply) => {
    const parsed = CreateDecisionBody.safeParse(request.body ?? {});
    if (!parsed.success) {
      sendServiceResult(
        {
          ok: false as const,
          error: {
            errorCode: 'VALIDATION_ERROR' as const,
            message: parsed.error.issues.map(i => i.message).join('; '),
          },
        },
        reply
      );
      return;
    }

    const result = await createDecision(
      { sessionRepo: deps.sessionRepo, artifactRepo: deps.artifactRepo, logger: request.log },
      parsed.data
    );
    sendServiceResult(result, reply, 201);
  });

  app.post('/artifacts/patch', async (request, reply) => {
    const parsed = CreatePatchBody.safeParse(request.body ?? {});
    if (!parsed.success) {
      sendServiceResult(
        {
          ok: false as const,
          error: {
            errorCode: 'VALIDATION_ERROR' as const,
            message: parsed.error.issues.map(i => i.message).join('; '),
          },
        },
        reply
      );
      return;
    }

    const result = await createPatch(
      { sessionRepo: deps.sessionRepo, artifactRepo: deps.artifactRepo, logger: request.log },
      parsed.data
    );
    sendServiceResult(result, reply, 201);
  });

  // GET /artifacts/:artifactId - retrieve latest version
  app.get('/artifacts/:artifactId', async (request, reply) => {
    const parsed = ArtifactIdParam.safeParse(request.params);
    if (!parsed.success) {
      sendServiceResult(
        validationError(parsed.error.issues.map(i => i.message).join('; ')),
        reply
      );
      return;
    }

    const result = await getArtifact(
      { artifactRepo: deps.artifactRepo },
      parsed.data.artifactId
    );
    sendServiceResult(result, reply);
  });

  // GET /artifacts/:artifactId/versions/:version - retrieve specific version
  app.get('/artifacts/:artifactId/versions/:version', async (request, reply) => {
    const parsed = ArtifactVersionParams.safeParse(request.params);
    if (!parsed.success) {
      sendServiceResult(
        validationError(parsed.error.issues.map(i => i.message).join('; ')),
        reply
      );
      return;
    }

    const result = await getArtifactVersion(
      { artifactRepo: deps.artifactRepo },
      parsed.data.artifactId,
      parsed.data.version
    );
    sendServiceResult(result, reply);
  });

  // PATCH /artifacts/decision - create a new version of a decision artifact with evidence reference
  app.patch('/artifacts/decision', async (request, reply) => {
    const parsed = DecisionUpdateInputSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      const mapped = mapOrchestrationErrorToHttp({
        errorCode: 'VALIDATION_ERROR',
        message: parsed.error.issues.map(i => i.message).join('; '),
      });
      reply.status(mapped.status).send(mapped.body);
      return;
    }

    const result = await updateDecision(
      {
        artifactRepo: deps.artifactRepo,
        runResultRepo: deps.runResultRepo,
        logger: request.log,
      },
      parsed.data
    );

    if (!result.ok) {
      const mapped = mapOrchestrationErrorToHttp(result.error);
      if (mapped.headers) {
        for (const [key, value] of Object.entries(mapped.headers)) {
          reply.header(key, value);
        }
      }
      reply.status(mapped.status).send(mapped.body);
      return;
    }

    reply.status(200).send({ ok: true, data: result.data });
  });
}
