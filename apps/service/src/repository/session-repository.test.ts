import { describe, it, expect, beforeEach } from 'vitest';
import type { Session as SessionType } from '@ai-collab/protocol';
import { InMemorySessionRepository } from './in-memory-session-repository.js';

function makeSession(overrides: Partial<SessionType> = {}): SessionType {
  return {
    sessionId: 'sess-1',
    state: 'open',
    createdAt: '2026-01-26T00:00:00.000Z',
    ...overrides,
  } as SessionType;
}

describe('InMemorySessionRepository', () => {
  let repo: InMemorySessionRepository;

  beforeEach(() => {
    repo = new InMemorySessionRepository();
  });

  describe('create', () => {
    it('creates a new session and returns ok with data', async () => {
      const session = makeSession();
      const result = await repo.create(session);
      expect(result.ok).toBe(true);
      expect(result.ok && result.data).toEqual(session);
    });

    it('returns the exact session data that was passed in', async () => {
      const session = makeSession({ metadata: { key: 'value' } });
      const result = await repo.create(session);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.sessionId).toBe(session.sessionId);
        expect(result.data.state).toBe(session.state);
        expect(result.data.createdAt).toBe(session.createdAt);
        expect(result.data.metadata).toEqual({ key: 'value' });
      }
    });

    it('supports creating multiple sessions', async () => {
      const s1 = makeSession({ sessionId: 'sess-1' });
      const s2 = makeSession({ sessionId: 'sess-2' });
      const r1 = await repo.create(s1);
      const r2 = await repo.create(s2);
      expect(r1.ok).toBe(true);
      expect(r2.ok).toBe(true);
    });

    it('returns CONFLICT for duplicate sessionId', async () => {
      const session = makeSession();
      await repo.create(session);
      const result = await repo.create(session);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe('CONFLICT');
        expect(result.error.message.length).toBeGreaterThan(0);
      }
    });

    it('does not mutate the input session object', async () => {
      const session = makeSession();
      const original = { ...session };
      await repo.create(session);
      expect(session).toEqual(original);
    });
  });

  describe('findById', () => {
    it('returns NOT_FOUND when session does not exist', async () => {
      const result = await repo.findById('nonexistent');
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe('NOT_FOUND');
        expect(result.error.message.length).toBeGreaterThan(0);
      }
    });

    it('returns stored session when present', async () => {
      const session = makeSession();
      await repo.create(session);
      const result = await repo.findById('sess-1');
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data).toEqual(session);
      }
    });

    it('round-trip: create then findById returns same data', async () => {
      const session = makeSession({ metadata: { x: 1 } });
      await repo.create(session);
      const result = await repo.findById(session.sessionId);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data).toEqual(session);
      }
    });

    it('returns a copy that does not share identity with internal storage', async () => {
      const session = makeSession();
      await repo.create(session);
      const r1 = await repo.findById('sess-1');
      const r2 = await repo.findById('sess-1');
      expect(r1.ok && r2.ok).toBe(true);
      if (r1.ok && r2.ok) {
        expect(r1.data).toEqual(r2.data);
        expect(r1.data).not.toBe(r2.data);
      }
    });
  });

  describe('save', () => {
    it('updates an existing session', async () => {
      const session = makeSession();
      await repo.create(session);
      const updated: SessionType = {
        ...session,
        state: 'closed',
        closedAt: '2026-01-26T01:00:00.000Z',
      };
      const result = await repo.save(updated);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.state).toBe('closed');
        expect(result.data.closedAt).toBe('2026-01-26T01:00:00.000Z');
      }
    });

    it('upserts when session does not already exist', async () => {
      const session = makeSession({ sessionId: 'new-sess' });
      const result = await repo.save(session);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data).toEqual(session);
      }
      const found = await repo.findById('new-sess');
      expect(found.ok).toBe(true);
    });

    it('overwrites existing session with same sessionId', async () => {
      const session = makeSession();
      await repo.create(session);
      const replaced: SessionType = {
        ...session,
        state: 'closed',
        closedAt: '2026-01-26T02:00:00.000Z',
      };
      await repo.save(replaced);
      const result = await repo.findById('sess-1');
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.state).toBe('closed');
        expect(result.data.closedAt).toBe('2026-01-26T02:00:00.000Z');
      }
    });

    it('does not mutate the input session object', async () => {
      const session = makeSession();
      const original = { ...session };
      await repo.save(session);
      expect(session).toEqual(original);
    });

    it('round-trip reflects latest value after save', async () => {
      const session = makeSession();
      await repo.create(session);
      const v1: SessionType = { ...session, metadata: { rev: 1 } };
      await repo.save(v1);
      const v2: SessionType = { ...session, metadata: { rev: 2 } };
      await repo.save(v2);
      const result = await repo.findById('sess-1');
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.metadata).toEqual({ rev: 2 });
      }
    });
  });

  describe('isolation', () => {
    it('separate repository instances do not share state', async () => {
      const other = new InMemorySessionRepository();
      await repo.create(makeSession());
      const result = await other.findById('sess-1');
      expect(result.ok).toBe(false);
    });

    it('operations on one session do not affect others', async () => {
      const s1 = makeSession({ sessionId: 'sess-1' });
      const s2 = makeSession({ sessionId: 'sess-2' });
      await repo.create(s1);
      await repo.create(s2);
      const updated: SessionType = { ...s1, state: 'closed', closedAt: '2026-01-26T01:00:00.000Z' };
      await repo.save(updated);
      const result = await repo.findById('sess-2');
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.state).toBe('open');
      }
    });
  });
});
