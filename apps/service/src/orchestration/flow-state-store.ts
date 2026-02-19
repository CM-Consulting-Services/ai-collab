// Flow state tracking for WBS 9.4.6

import type { ServiceResult } from '../service/types.js';
import type { FlowResult } from './flow-executor.js';
import type { OrchestrationRequestType, OrchestrationResponseType } from '@ai-collab/protocol';

/**
 * Flow lifecycle state.
 * State machine: created → running → (completed | failed | cancelled)
 */
export type FlowState = 'created' | 'running' | 'completed' | 'failed' | 'cancelled';

/**
 * Terminal states are final; no further transitions allowed.
 */
const TERMINAL_STATES: ReadonlySet<FlowState> = new Set<FlowState>(['completed', 'failed', 'cancelled']);

/**
 * Allowed state transitions.
 * created → running
 * running → completed | failed | cancelled
 */
const ALLOWED_TRANSITIONS: ReadonlyMap<FlowState, ReadonlySet<FlowState>> = new Map<FlowState, ReadonlySet<FlowState>>([
  ['created', new Set<FlowState>(['running'])],
  ['running', new Set<FlowState>(['completed', 'failed', 'cancelled'])],
  // Terminal states have no allowed transitions
  ['completed', new Set<FlowState>()],
  ['failed', new Set<FlowState>()],
  ['cancelled', new Set<FlowState>()],
]);

/**
 * Flow state record.
 * WBS 13.4.x: Added request field to support re-orchestration.
 * WBS 13.4.x: Changed result type to OrchestrationResponseType for consistency.
 */
export interface FlowStateRecord {
  readonly flowId: string;
  readonly sessionId: string;
  readonly state: FlowState;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly idempotencyKey?: string;
  readonly result?: FlowResult | OrchestrationResponseType; // Support both internal and protocol types
  readonly request?: OrchestrationRequestType; // WBS 13.4.x: Original request for re-orchestration
}

/**
 * Idempotency index entry.
 * Maps (sessionId, idempotencyKey) -> flowId
 */
interface IdempotencyIndexKey {
  readonly sessionId: string;
  readonly idempotencyKey: string;
}

/**
 * In-memory flow state store.
 * Tracks flow lifecycle with explicit state machine.
 * Interface designed for future durable persistence.
 */
export class FlowStateStore {
  // Map: flowId -> FlowStateRecord
  private readonly states = new Map<string, FlowStateRecord>();

  // Idempotency index: Map<sessionId:idempotencyKey, flowId>
  private readonly idempotencyIndex = new Map<string, string>();

  /**
   * Build idempotency index key.
   */
  private buildIdempotencyKey(sessionId: string, idempotencyKey: string): string {
    return `${sessionId}:${idempotencyKey}`;
  }

  /**
   * Creates a new flow state record in 'created' state.
   * Returns CONFLICT if flowId already exists.
   *
   * @param flowId - Flow identifier
   * @param sessionId - Session identifier
   * @returns Success result with created record, or CONFLICT if flowId exists
   */
  create(flowId: string, sessionId: string): ServiceResult<FlowStateRecord> {
    // UF-2 fix: Check if flowId already exists
    if (this.states.has(flowId)) {
      return {
        ok: false,
        error: {
          errorCode: 'CONFLICT',
          message: `Flow ${flowId} already exists`,
          details: { flowId },
        },
      };
    }

    const now = new Date();
    const record: FlowStateRecord = {
      flowId,
      sessionId,
      state: 'created',
      createdAt: now,
      updatedAt: now,
    };
    this.states.set(flowId, record);
    return { ok: true, data: record };
  }

  /**
   * Updates a flow state.
   * Enforces allowed state transitions:
   * - created → running
   * - running → completed | failed | cancelled
   * - Terminal states (completed, failed, cancelled) cannot transition
   *
   * @param flowId - Flow to update
   * @param newState - Target state
   * @returns Success result with updated record, or error if transition invalid
   */
  update(flowId: string, newState: FlowState): ServiceResult<FlowStateRecord> {
    const record = this.states.get(flowId);
    if (!record) {
      return {
        ok: false,
        error: {
          errorCode: 'NOT_FOUND',
          message: `Flow ${flowId} not found`,
        },
      };
    }

    // UF-2 fix: Enforce state transition rules
    const allowedNext = ALLOWED_TRANSITIONS.get(record.state);
    if (!allowedNext || !allowedNext.has(newState)) {
      const reason = TERMINAL_STATES.has(record.state)
        ? `Cannot transition from terminal state ${record.state}`
        : `Invalid transition from ${record.state} to ${newState}`;
      return {
        ok: false,
        error: {
          errorCode: 'CONFLICT',
          message: reason,
          details: { flowId, currentState: record.state, attemptedState: newState },
        },
      };
    }

    const updated: FlowStateRecord = {
      ...record,
      state: newState,
      updatedAt: new Date(),
    };
    this.states.set(flowId, updated);
    return { ok: true, data: updated };
  }

  /**
   * Gets flow state by flow ID.
   *
   * @param flowId - Flow to query
   * @returns Flow state record or undefined
   */
  get(flowId: string): FlowStateRecord | undefined {
    return this.states.get(flowId);
  }

  /**
   * Queries flows by session ID.
   *
   * @param sessionId - Session to query
   * @returns Array of flow state records for the session
   */
  queryBySession(sessionId: string): readonly FlowStateRecord[] {
    return Array.from(this.states.values()).filter((r) => r.sessionId === sessionId);
  }

  /**
   * Queries flow by idempotency key (session-scoped).
   * Returns existing flow if found, null otherwise.
   *
   * @param idempotencyKey - Idempotency key to query
   * @param sessionId - Session ID (idempotency keys are session-scoped)
   * @returns Flow state record or null
   */
  queryByIdempotencyKey(idempotencyKey: string, sessionId: string): FlowStateRecord | null {
    const indexKey = this.buildIdempotencyKey(sessionId, idempotencyKey);
    const flowId = this.idempotencyIndex.get(indexKey);
    if (!flowId) {
      return null;
    }
    return this.states.get(flowId) ?? null;
  }

  /**
   * Stores flow state with idempotency key and result.
   * Used after flow execution to enable idempotent responses.
   * WBS 13.4.x: Added request parameter to support re-orchestration.
   *
   * @param flowId - Flow identifier
   * @param sessionId - Session identifier
   * @param idempotencyKey - Idempotency key for this flow
   * @param updates - Partial updates to flow state (status, result, request)
   */
  setFlowWithIdempotencyKey(
    flowId: string,
    sessionId: string,
    idempotencyKey: string,
    updates: { status: FlowState; result: FlowResult | OrchestrationResponseType; request?: OrchestrationRequestType }
  ): void {
    const existing = this.states.get(flowId);
    if (!existing) {
      // Flow doesn't exist - create it
      const now = new Date();
      const record: FlowStateRecord = {
        flowId,
        sessionId,
        state: updates.status,
        createdAt: now,
        updatedAt: now,
        idempotencyKey,
        result: updates.result,
        request: updates.request,
      };
      this.states.set(flowId, record);
      const indexKey = this.buildIdempotencyKey(sessionId, idempotencyKey);
      this.idempotencyIndex.set(indexKey, flowId);
    } else {
      // Flow exists - update it
      const updated: FlowStateRecord = {
        ...existing,
        state: updates.status,
        updatedAt: new Date(),
        idempotencyKey,
        result: updates.result,
        request: updates.request ?? existing.request,
      };
      this.states.set(flowId, updated);
      const indexKey = this.buildIdempotencyKey(sessionId, idempotencyKey);
      this.idempotencyIndex.set(indexKey, flowId);
    }
  }
}
