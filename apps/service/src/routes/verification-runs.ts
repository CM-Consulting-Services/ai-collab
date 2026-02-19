/**
 * Routes for verification run submission and result retrieval.
 *
 * Law 2: All request bodies and path params are validated via Zod safeParse before
 *        reaching service layer.
 * Law 3: Route layer orchestrates only — all policy and domain logic lives in services.
 *
 * URL patterns:
 *   POST   /sessions/:sessionId/runs         — Submit a verification run
 *   GET    /sessions/:sessionId/runs/:runId  — Retrieve a single run result
 *   GET    /sessions/:sessionId/runs         — List all run results for a session
 */
import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import { VerificationRunRequest, NonEmptyString, Uuid, CausalChainResponseSchema } from '@ai-collab/protocol';
import type { RunResultType } from '@ai-collab/protocol';
import type { RunResultRepository } from '../repository/run-result-repository.js';
import type { ArtifactRepository } from '../repository/artifact-repository.js';
import type { SessionRepository } from '../repository/session-repository.js';
import { getRunResult, listRunResults, getCausalChain } from '../service/verification-result-service.js';
import { sendServiceResult, validationError } from './shared.js';

// ─── Path param schemas (Law 2) ──────────────────────────────────────────────

const SessionIdParam = z.object({
  sessionId: NonEmptyString,
}).strict();

const RunParams = z.object({
  sessionId: NonEmptyString,
  runId: Uuid,
}).strict();

// ─── Dependencies ────────────────────────────────────────────────────────────

export interface VerificationRunRouteDeps {
  sessionRepo: SessionRepository;
  artifactRepo: ArtifactRepository;
  runResultRepo: RunResultRepository;
}

// ─── Route registration ──────────────────────────────────────────────────────

export async function verificationRunRoutes(
  app: FastifyInstance,
  deps: VerificationRunRouteDeps
): Promise<void> {
  /**
   * POST /sessions/:sessionId/runs
   *
   * Submit a verification run request for a decision artifact.
   *
   * Note: The actual execution engine (17.2.x VerificationRunner) is not yet
   * integrated in 17.3.x. This route validates the request, verifies the decision
   * artifact exists, and returns a stub 201 with queued state.
   * Full runner integration is wired in 17.4.x.
   *
   * Success: 201 { runId: string, state: 'queued' }
   * Errors:  400 VALIDATION_ERROR, 404 NOT_FOUND (session not found),
   *          409 REFERENCE_INVALID (artifact not found)
   */
  app.post<{ Params: { sessionId: string } }>(
    '/sessions/:sessionId/runs',
    async (request, reply) => {
      // Validate path param
      const paramsParsed = SessionIdParam.safeParse(request.params);
      if (!paramsParsed.success) {
        sendServiceResult(
          validationError(paramsParsed.error.issues.map(i => i.message).join('; ')),
          reply
        );
        return;
      }

      const { sessionId } = paramsParsed.data;

      // Validate request body (Law 2)
      const bodyParsed = VerificationRunRequest.safeParse(request.body ?? {});
      if (!bodyParsed.success) {
        sendServiceResult(
          validationError(bodyParsed.error.issues.map(i => i.message).join('; ')),
          reply
        );
        return;
      }

      const runRequest = bodyParsed.data;

      // Confirm sessionId in path matches sessionId in body
      if (runRequest.sessionId !== sessionId) {
        sendServiceResult(
          validationError('sessionId in path must match sessionId in request body'),
          reply
        );
        return;
      }

      // Verify the session exists
      const sessionResult = await deps.sessionRepo.findById(sessionId);
      if (!sessionResult.ok) {
        sendServiceResult(
          {
            ok: false,
            error: {
              errorCode: 'NOT_FOUND',
              message: `Session ${sessionId} not found`,
            },
          },
          reply
        );
        return;
      }

      // Verify the decision artifact exists at the requested version (INV-6)
      const artifactCheck = await deps.artifactRepo.findById(
        runRequest.decisionArtifactId,
        runRequest.decisionVersion
      );
      if (!artifactCheck.ok) {
        sendServiceResult(
          {
            ok: false,
            error: {
              errorCode: 'REFERENCE_INVALID',
              message: `Decision artifact ${runRequest.decisionArtifactId} version ${runRequest.decisionVersion} does not exist`,
              details: {
                decisionArtifactId: runRequest.decisionArtifactId,
                decisionVersion: runRequest.decisionVersion,
              },
            },
          },
          reply
        );
        return;
      }

      // Return queued state — runner integration in 17.4.x
      // The runId is reserved for future use by the runner
      const { randomUUID } = await import('node:crypto');
      const runId = randomUUID();

      reply.status(201).send({
        ok: true,
        data: {
          runId,
          state: 'queued' as const,
        },
      });
    }
  );

  /**
   * GET /sessions/:sessionId/runs/:runId
   *
   * Retrieve a single RunResult by session and run ID.
   *
   * Success: 200 { ok: true, data: RunResultType }
   * Errors:  404 SESSION_NOT_FOUND, 404 RUN_NOT_FOUND
   */
  app.get<{ Params: { sessionId: string; runId: string } }>(
    '/sessions/:sessionId/runs/:runId',
    async (request, reply) => {
      const paramsParsed = RunParams.safeParse(request.params);
      if (!paramsParsed.success) {
        sendServiceResult(
          validationError(paramsParsed.error.issues.map(i => i.message).join('; ')),
          reply
        );
        return;
      }

      const { sessionId, runId } = paramsParsed.data;

      // Verify session exists first (returns SESSION_NOT_FOUND, not RUN_NOT_FOUND)
      const sessionResult = await deps.sessionRepo.findById(sessionId);
      if (!sessionResult.ok) {
        sendServiceResult(
          {
            ok: false,
            error: {
              errorCode: 'NOT_FOUND',
              message: `Session ${sessionId} not found`,
            },
          },
          reply
        );
        return;
      }

      const result = await getRunResult({ runResultRepo: deps.runResultRepo }, sessionId, runId);
      sendServiceResult(result, reply);
    }
  );

  /**
   * GET /sessions/:sessionId/runs
   *
   * List all RunResults for a session, ordered by startedAt ascending.
   * Returns empty array if no runs exist — 404 is NOT returned for empty lists.
   *
   * Success: 200 { ok: true, data: RunResultType[] }
   * Errors:  404 SESSION_NOT_FOUND
   */
  app.get<{ Params: { sessionId: string } }>(
    '/sessions/:sessionId/runs',
    async (request, reply) => {
      const paramsParsed = SessionIdParam.safeParse(request.params);
      if (!paramsParsed.success) {
        sendServiceResult(
          validationError(paramsParsed.error.issues.map(i => i.message).join('; ')),
          reply
        );
        return;
      }

      const { sessionId } = paramsParsed.data;

      // Verify session exists
      const sessionResult = await deps.sessionRepo.findById(sessionId);
      if (!sessionResult.ok) {
        sendServiceResult(
          {
            ok: false,
            error: {
              errorCode: 'NOT_FOUND',
              message: `Session ${sessionId} not found`,
            },
          },
          reply
        );
        return;
      }

      const result = await listRunResults({ runResultRepo: deps.runResultRepo }, sessionId);
      sendServiceResult(result, reply);
    }
  );

  /**
   * GET /verification-runs/causal-chain/:sessionId
   *
   * Retrieve the causal chain (ordered decision + run nodes) for a session.
   *
   * Law 2: Response is validated with CausalChainResponseSchema.safeParse before returning.
   * M-1 (Fail Closed): Partial chains are never returned — REFERENCE_INVALID if any
   *                    referenced run artifact is unresolvable.
   *
   * Success: 200 { ok: true, data: CausalChainResponse }
   * Errors:  400 VALIDATION_ERROR (invalid sessionId UUID),
   *          400 REFERENCE_INVALID (unresolvable run reference),
   *          404 NOT_FOUND (session not found),
   *          500 INTERNAL_ERROR
   */
  app.get<{ Params: { sessionId: string } }>(
    '/verification-runs/causal-chain/:sessionId',
    async (request, reply) => {
      // Validate sessionId is a UUID (Law 2)
      const CausalChainParams = z.object({ sessionId: Uuid }).strict();
      const paramsParsed = CausalChainParams.safeParse(request.params);
      if (!paramsParsed.success) {
        sendServiceResult(
          validationError(paramsParsed.error.issues.map(i => i.message).join('; ')),
          reply
        );
        return;
      }

      const { sessionId } = paramsParsed.data;

      // Verify session exists
      const sessionResult = await deps.sessionRepo.findById(sessionId);
      if (!sessionResult.ok) {
        sendServiceResult(
          {
            ok: false,
            error: {
              errorCode: 'NOT_FOUND',
              message: `Session ${sessionId} not found`,
            },
          },
          reply
        );
        return;
      }

      // Delegate to service (Law 3 — service owns lineage semantics)
      const result = await getCausalChain(
        { runResultRepo: deps.runResultRepo, artifactRepo: deps.artifactRepo },
        sessionId
      );

      if (!result.ok) {
        sendServiceResult(result, reply);
        return;
      }

      // Law 2: Validate response with safeParse before returning
      const validated = CausalChainResponseSchema.safeParse(result.data);
      if (!validated.success) {
        sendServiceResult(
          {
            ok: false,
            error: {
              errorCode: 'INTERNAL_ERROR',
              message: `Causal chain response failed schema validation: ${validated.error.issues.map((i: { message: string }) => i.message).join('; ')}`,
            },
          },
          reply
        );
        return;
      }

      reply.status(200).send({ ok: true, data: validated.data });
    }
  );
}

// Re-export for use in app.ts
export type { RunResultType };
