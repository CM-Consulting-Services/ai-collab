// WBS 13.4.x: Flow query routes for flow history UI

import type { FastifyInstance } from 'fastify';
import type { FlowStateStore } from '../orchestration/flow-state-store.js';
import type { SessionRepository } from '../repository/session-repository.js';
import { getSessionFlows, getFlowDetail } from '../service/flow-service.js';
import { sendServiceResult } from './shared.js';

export interface FlowRouteDeps {
  flowStateStore: FlowStateStore;
  sessionRepository: SessionRepository;
}

/**
 * Register flow query routes
 * WBS 13.4.x: Supports flow history UI
 */
export async function flowRoutes(
  app: FastifyInstance,
  deps: FlowRouteDeps
): Promise<void> {
  // GET /sessions/:sessionId/flows - List all flows for a session
  app.get<{ Params: { sessionId: string } }>(
    '/sessions/:sessionId/flows',
    async (request, reply) => {
      const result = await getSessionFlows(request.params.sessionId, {
        flowStateStore: deps.flowStateStore,
        sessionRepository: deps.sessionRepository,
      });
      sendServiceResult(result, reply);
    }
  );

  // GET /flows/:flowId - Get detailed flow information
  app.get<{ Params: { flowId: string } }>(
    '/flows/:flowId',
    async (request, reply) => {
      const result = await getFlowDetail(request.params.flowId, {
        flowStateStore: deps.flowStateStore,
        sessionRepository: deps.sessionRepository,
      });
      sendServiceResult(result, reply);
    }
  );
}
