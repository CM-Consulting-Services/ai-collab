// WBS 13.4.x: Flow query service for flow history UI

import type { ServiceResult } from './types.js';
import type { FlowStateStore } from '../orchestration/flow-state-store.js';
import type { SessionRepository } from '../repository/session-repository.js';
import { mapRepositoryError } from './shared.js';
import type { OrchestrationRequestType } from '@ai-collab/protocol';

/**
 * Flow summary for list view
 * Compact representation for session flow history
 */
export interface OrchestrationFlowSummary {
  flowId: string;
  sessionId: string;
  status: 'running' | 'completed' | 'partial' | 'failed' | 'cancelled';
  startTime: string; // ISO 8601
  endTime?: string | null; // ISO 8601, null if running
  problemDescription?: string | null;
  artifactCount?: number;
  errorMessage?: string | null;
}

/**
 * Flow detail for re-orchestration
 * Includes original request (minus idempotencyKey)
 */
export interface OrchestrationFlowDetail extends OrchestrationFlowSummary {
  request: Omit<OrchestrationRequestType, 'idempotencyKey'>; // Exclude idempotencyKey for security
}

/**
 * Flow service dependencies
 */
export interface FlowServiceDeps {
  flowStateStore: FlowStateStore;
  sessionRepository: SessionRepository;
}

/**
 * Get all flows for a session
 *
 * @param sessionId - Session to query
 * @param deps - Service dependencies
 * @returns Array of flow summaries
 */
export async function getSessionFlows(
  sessionId: string,
  deps: FlowServiceDeps
): Promise<ServiceResult<OrchestrationFlowSummary[]>> {
  // Validate session exists
  const sessionResult = await deps.sessionRepository.findById(sessionId);
  if (!sessionResult.ok) {
    return { ok: false, error: mapRepositoryError(sessionResult.error) };
  }

  // Query flows
  const flowRecords = deps.flowStateStore.queryBySession(sessionId);

  // Map to summaries
  const summaries: OrchestrationFlowSummary[] = flowRecords.map(record => {
    // Determine status
    let status: OrchestrationFlowSummary['status'];
    if (record.result) {
      // Use result status if available (handles 'partial')
      status = record.result.status;
    } else {
      // Map FlowState to status
      if (record.state === 'created' || record.state === 'running') {
        status = 'running';
      } else {
        status = record.state as 'completed' | 'failed' | 'cancelled';
      }
    }

    // Determine end time (only for terminal states)
    const isTerminal = status !== 'running';
    const endTime = isTerminal ? record.updatedAt.toISOString() : null;

    // Extract problem description from result
    const problemDescription = record.request?.problemDescription ?? null;

    // Extract artifact count from result
    // Handle both FlowResult (has completedSteps) and OrchestrationResponse (has artifacts)
    const artifactCount = 'artifacts' in (record.result || {})
      ? (record.result as any).artifacts?.length
      : undefined;

    // Extract error message from result
    const errorMessage = record.result?.errors?.[0]?.message ?? null;

    return {
      flowId: record.flowId,
      sessionId: record.sessionId,
      status,
      startTime: record.createdAt.toISOString(),
      endTime,
      problemDescription,
      artifactCount,
      errorMessage,
    };
  });

  return { ok: true, data: summaries };
}

/**
 * Get detailed flow information including original request
 *
 * @param flowId - Flow to query
 * @param deps - Service dependencies
 * @returns Flow detail with request
 */
export async function getFlowDetail(
  flowId: string,
  deps: FlowServiceDeps
): Promise<ServiceResult<OrchestrationFlowDetail>> {
  // Query flow
  const record = deps.flowStateStore.get(flowId);
  if (!record) {
    return {
      ok: false,
      error: {
        errorCode: 'NOT_FOUND',
        message: `Flow ${flowId} not found`,
        details: { flowId },
      },
    };
  }

  // Determine status
  let status: OrchestrationFlowDetail['status'];
  if (record.result) {
    status = record.result.status;
  } else {
    if (record.state === 'created' || record.state === 'running') {
      status = 'running';
    } else {
      status = record.state as 'completed' | 'failed' | 'cancelled';
    }
  }

  // Determine end time
  const isTerminal = status !== 'running';
  const endTime = isTerminal ? record.updatedAt.toISOString() : null;

  // Extract problem description
  const problemDescription = record.request?.problemDescription ?? null;

  // Extract artifact count
  // Handle both FlowResult (has completedSteps) and OrchestrationResponse (has artifacts)
  const artifactCount = 'artifacts' in (record.result || {})
    ? (record.result as any).artifacts?.length
    : undefined;

  // Extract error message
  const errorMessage = record.result?.errors?.[0]?.message ?? null;

  // Ensure request exists
  if (!record.request) {
    return {
      ok: false,
      error: {
        errorCode: 'INTERNAL_ERROR',
        message: 'Flow request data not available',
        details: { flowId },
      },
    };
  }

  // Strip idempotencyKey for security
  const { idempotencyKey: _, ...requestWithoutIdempotencyKey } = record.request;

  return {
    ok: true,
    data: {
      flowId: record.flowId,
      sessionId: record.sessionId,
      status,
      startTime: record.createdAt.toISOString(),
      endTime,
      problemDescription,
      artifactCount,
      errorMessage,
      request: requestWithoutIdempotencyKey,
    },
  };
}
