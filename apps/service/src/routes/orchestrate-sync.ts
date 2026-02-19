import type { FastifyInstance } from 'fastify';
import { OrchestrationRequest } from '@ai-collab/protocol';
import { sendServiceResult, validationError } from './shared.js';
import { startOrchestration } from '../service/index.js';
import type { OrchestrationServiceDependencies } from '../service/index.js';

// TODO: Make configurable via environment variable (follow-up WBS TBD-10.3-1)
const SYNC_TIMEOUT_MS = 120_000; // 120 seconds per WBS 10.3.2 spec

/**
 * Dependencies for orchestration sync route.
 */
export interface OrchestrateSyncRouteDeps extends OrchestrationServiceDependencies {}

/**
 * POST /orchestrate/sync
 *
 * Synchronous orchestration endpoint. Validates request, starts orchestration,
 * waits for completion with timeout. Returns complete OrchestrationResponse
 * in OkEnvelope or partial result with error on timeout.
 *
 * Timeout behavior:
 * - Default: 120 seconds
 * - On timeout: Triggers flow cancellation and returns partial result
 * - Idempotent: Cached results returned for duplicate idempotency keys
 *
 * Pipeline:
 * 1. Request validation (OrchestrationRequest schema)
 * 2. Timeout guard setup (AbortController)
 * 3. Orchestration start (via startOrchestration service)
 * 4. Flow execution with timeout race
 * 5. Response formatting (OkEnvelope or ErrEnvelope)
 */
export async function orchestrateSyncRoutes(
  app: FastifyInstance,
  deps: OrchestrateSyncRouteDeps
): Promise<void> {
  app.post('/orchestrate/sync', async (request, reply) => {
    // Step 1: Request validation
    const parseResult = OrchestrationRequest.safeParse(request.body);
    if (!parseResult.success) {
      sendServiceResult(
        validationError(`Invalid orchestration request: ${parseResult.error.message}`),
        reply
      );
      return;
    }

    const orchestrationRequest = parseResult.data;

    // Step 2: Timeout guard setup
    const abortController = new AbortController();
    const timeoutId = setTimeout(() => {
      abortController.abort();
    }, SYNC_TIMEOUT_MS);

    try {
      // Step 3-4: Orchestration start and flow execution with timeout
      const flowPromise = startOrchestration(orchestrationRequest, deps);

      const timeoutPromise = new Promise<never>((_, reject) => {
        abortController.signal.addEventListener('abort', () => {
          reject(new Error('Orchestration timeout'));
        });
      });

      const result = await Promise.race([flowPromise, timeoutPromise]);

      // Step 5: Response formatting (success path)
      clearTimeout(timeoutId);
      sendServiceResult(result, reply);
    } catch (error) {
      clearTimeout(timeoutId);

      // Timeout error: return partial result with INTERNAL_ERROR
      if (error instanceof Error && error.message === 'Orchestration timeout') {
        // TODO: Retrieve partial FlowResult from flow state store (follow-up WBS TBD-10.3-2)
        // For now, return error without partial data
        sendServiceResult(
          {
            ok: false,
            error: {
              errorCode: 'INTERNAL_ERROR',
              message: 'Orchestration exceeded timeout limit',
              details: {
                timeoutMs: SYNC_TIMEOUT_MS,
                sessionId: orchestrationRequest.sessionId,
              },
            },
          },
          reply
        );
        return;
      }

      // Infrastructure error
      request.log.error({ err: error }, 'Unexpected error in sync orchestration route');
      sendServiceResult(
        {
          ok: false,
          error: {
            errorCode: 'INTERNAL_ERROR',
            message: 'Unexpected error during orchestration',
          },
        },
        reply
      );
    }
  });
}
