// Flow state store tests for WBS 9.4.6

import { describe, it, expect } from 'vitest';
import { FlowStateStore } from './flow-state-store.js';

describe('flow-state-store', () => {
  describe('FlowStateStore', () => {
    describe('create', () => {
      it('FST-CREATE-1: creates flow in created state', () => {
        const store = new FlowStateStore();
        const result = store.create('flow-1', 'session-1');

        expect(result.ok).toBe(true);
        if (result.ok) {
          expect(result.data.flowId).toBe('flow-1');
          expect(result.data.sessionId).toBe('session-1');
          expect(result.data.state).toBe('created');
          expect(result.data.createdAt).toBeInstanceOf(Date);
          expect(result.data.updatedAt).toBeInstanceOf(Date);
        }
      });

      it('FST-CREATE-CONFLICT-1: returns CONFLICT if flowId exists', () => {
        const store = new FlowStateStore();
        store.create('flow-1', 'session-1');

        const result = store.create('flow-1', 'session-2');

        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect((result as Extract<typeof result, { ok: false }>).error.errorCode).toBe('CONFLICT');
          expect((result as Extract<typeof result, { ok: false }>).error.message).toContain('already exists');
          expect((result as Extract<typeof result, { ok: false }>).error.details?.flowId).toBe('flow-1');
        }
      });
    });

    describe('update', () => {
      it('FST-STATE-1: transitions from created to running', () => {
        const store = new FlowStateStore();
        store.create('flow-1', 'session-1');

        const result = store.update('flow-1', 'running');

        expect(result.ok).toBe(true);
        if (result.ok) {
          expect(result.data.state).toBe('running');
        }
      });

      it('FST-TRANSITIONS-1: enforces allowed transitions', () => {
        const store = new FlowStateStore();
        store.create('flow-1', 'session-1');

        // Cannot go directly from created to completed
        const result = store.update('flow-1', 'completed');

        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect((result as Extract<typeof result, { ok: false }>).error.errorCode).toBe('CONFLICT');
          expect((result as Extract<typeof result, { ok: false }>).error.message).toContain('Invalid transition');
        }
      });

      it('FST-TERMINAL-1: terminal states cannot transition', () => {
        const store = new FlowStateStore();
        store.create('flow-1', 'session-1');
        store.update('flow-1', 'running');
        store.update('flow-1', 'completed');

        // Cannot transition from completed
        const result = store.update('flow-1', 'running');

        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect((result as Extract<typeof result, { ok: false }>).error.errorCode).toBe('CONFLICT');
          expect((result as Extract<typeof result, { ok: false }>).error.message).toContain('terminal state');
        }
      });

      it('transitions from running to completed', () => {
        const store = new FlowStateStore();
        store.create('flow-1', 'session-1');
        store.update('flow-1', 'running');

        const result = store.update('flow-1', 'completed');

        expect(result.ok).toBe(true);
        if (result.ok) {
          expect(result.data.state).toBe('completed');
        }
      });

      it('transitions from running to failed', () => {
        const store = new FlowStateStore();
        store.create('flow-1', 'session-1');
        store.update('flow-1', 'running');

        const result = store.update('flow-1', 'failed');

        expect(result.ok).toBe(true);
        if (result.ok) {
          expect(result.data.state).toBe('failed');
        }
      });

      it('transitions from running to cancelled', () => {
        const store = new FlowStateStore();
        store.create('flow-1', 'session-1');
        store.update('flow-1', 'running');

        const result = store.update('flow-1', 'cancelled');

        expect(result.ok).toBe(true);
        if (result.ok) {
          expect(result.data.state).toBe('cancelled');
        }
      });

      it('returns NOT_FOUND for unknown flowId', () => {
        const store = new FlowStateStore();

        const result = store.update('nonexistent', 'running');

        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect((result as Extract<typeof result, { ok: false }>).error.errorCode).toBe('NOT_FOUND');
        }
      });

      it('updates timestamp on state change', () => {
        const store = new FlowStateStore();
        const createResult = store.create('flow-1', 'session-1');
        expect(createResult.ok).toBe(true);
        if (!createResult.ok) return;

        const createdAt = createResult.data.createdAt;

        const updateResult = store.update('flow-1', 'running');
        expect(updateResult.ok).toBe(true);
        if (!updateResult.ok) return;

        expect(updateResult.data.updatedAt.getTime()).toBeGreaterThanOrEqual(createdAt.getTime());
      });

      it('failed is terminal', () => {
        const store = new FlowStateStore();
        store.create('flow-1', 'session-1');
        store.update('flow-1', 'running');
        store.update('flow-1', 'failed');

        const result = store.update('flow-1', 'running');

        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect((result as Extract<typeof result, { ok: false }>).error.errorCode).toBe('CONFLICT');
          expect((result as Extract<typeof result, { ok: false }>).error.message).toContain('terminal state');
        }
      });

      it('cancelled is terminal', () => {
        const store = new FlowStateStore();
        store.create('flow-1', 'session-1');
        store.update('flow-1', 'running');
        store.update('flow-1', 'cancelled');

        const result = store.update('flow-1', 'running');

        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect((result as Extract<typeof result, { ok: false }>).error.errorCode).toBe('CONFLICT');
          expect((result as Extract<typeof result, { ok: false }>).error.message).toContain('terminal state');
        }
      });
    });

    describe('get', () => {
      it('FST-QUERY-1: returns flow state by ID', () => {
        const store = new FlowStateStore();
        store.create('flow-1', 'session-1');

        const record = store.get('flow-1');

        expect(record).toBeDefined();
        expect(record?.flowId).toBe('flow-1');
      });

      it('returns undefined for unknown flowId', () => {
        const store = new FlowStateStore();

        const record = store.get('nonexistent');

        expect(record).toBeUndefined();
      });
    });

    describe('queryBySession', () => {
      it('returns flows for session', () => {
        const store = new FlowStateStore();
        store.create('flow-1', 'session-1');
        store.create('flow-2', 'session-1');
        store.create('flow-3', 'session-2');

        const flows = store.queryBySession('session-1');

        expect(flows).toHaveLength(2);
        expect(flows.map(f => f.flowId).sort()).toEqual(['flow-1', 'flow-2']);
      });

      it('returns empty array if no flows for session', () => {
        const store = new FlowStateStore();

        const flows = store.queryBySession('session-1');

        expect(flows).toEqual([]);
      });

      it('FST-PERSIST-SEAM-1: queryBySession works across state changes', () => {
        const store = new FlowStateStore();
        store.create('flow-1', 'session-1');
        store.update('flow-1', 'running');
        store.update('flow-1', 'completed');

        const flows = store.queryBySession('session-1');

        expect(flows).toHaveLength(1);
        expect(flows[0].state).toBe('completed');
      });
    });
  });
});
