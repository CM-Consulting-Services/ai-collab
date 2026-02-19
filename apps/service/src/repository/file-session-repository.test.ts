import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, rm, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { existsSync } from 'node:fs';
import type { Session as SessionType } from '@ai-collab/protocol';
import { FileSessionRepository } from './file-session-repository.js';

function makeSession(overrides: Partial<SessionType> = {}): SessionType {
  return {
    sessionId: 'sess-1',
    state: 'open',
    createdAt: '2026-01-26T00:00:00.000Z',
    ...overrides,
  } as SessionType;
}

describe('FileSessionRepository', () => {
  let tmpDir: string;
  let repo: FileSessionRepository;

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), 'file-session-repo-'));
    repo = new FileSessionRepository(tmpDir);
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true });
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
      const otherDir = await mkdtemp(join(tmpdir(), 'file-session-repo-other-'));
      try {
        const other = new FileSessionRepository(otherDir);
        await repo.create(makeSession());
        const result = await other.findById('sess-1');
        expect(result.ok).toBe(false);
      } finally {
        await rm(otherDir, { recursive: true, force: true });
      }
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

  describe('INFRA-ERR: non-ENOENT error propagation', () => {
    it('INFRA-ERR-S1: findById throws when file is a directory (EISDIR)', async () => {
      // Create a directory where the session file would be
      const sessionsDir = join(tmpDir, 'sessions');
      await mkdir(sessionsDir, { recursive: true });
      const filePath = join(sessionsDir, `${encodeURIComponent('sess-1')}.json`);
      await mkdir(filePath);

      await expect(repo.findById('sess-1')).rejects.toThrow();
    });

    it('INFRA-ERR-S2: create throws on write failure (not caught as CONFLICT)', async () => {
      // Trigger ensureDir so initialized=true, then replace sessionsDir with a file
      await repo.findById('trigger-init');
      const sessionsDir = join(tmpDir, 'sessions');
      await rm(sessionsDir, { recursive: true, force: true });
      await writeFile(sessionsDir, 'not a directory', 'utf-8');

      // writeFile will fail with ENOTDIR — not EEXIST, so must throw
      await expect(repo.create(makeSession())).rejects.toThrow();
    });

    it('INFRA-ERR-S3: findById throws on corrupt JSON', async () => {
      const sessionsDir = join(tmpDir, 'sessions');
      await mkdir(sessionsDir, { recursive: true });
      const filePath = join(sessionsDir, `${encodeURIComponent('sess-1')}.json`);
      await writeFile(filePath, 'not valid json', 'utf-8');

      await expect(repo.findById('sess-1')).rejects.toThrow();
    });

    it('INFRA-ERR-S4: findById throws on JSON missing required keys', async () => {
      const sessionsDir = join(tmpDir, 'sessions');
      await mkdir(sessionsDir, { recursive: true });
      const filePath = join(sessionsDir, `${encodeURIComponent('sess-1')}.json`);
      await writeFile(filePath, JSON.stringify({ foo: 'bar' }), 'utf-8');

      await expect(repo.findById('sess-1')).rejects.toThrow(/Repository corruption/);
    });
  });

  describe('PATH-TRAV: session filename encoding', () => {
    it('PATH-TRAV-S1: sessionId containing / does not create files outside sessionsDir', async () => {
      const dangerousId = 'evil/../../escape';
      const session = makeSession({ sessionId: dangerousId });
      await repo.create(session);

      // The file should be in sessionsDir, not escaped
      const sessionsDir = join(tmpDir, 'sessions');
      const expectedFile = join(sessionsDir, `${encodeURIComponent(dangerousId)}.json`);
      expect(existsSync(expectedFile)).toBe(true);

      // No files should exist outside sessionsDir
      // The dangerous path would create files at tmpDir level if not encoded
      const escapedPath = join(sessionsDir, 'evil');
      expect(existsSync(escapedPath)).toBe(false);
    });

    it('PATH-TRAV-S2: sessionId containing ../ does not escape baseDir', async () => {
      const dangerousId = '../../../tmp/pwned';
      const session = makeSession({ sessionId: dangerousId });
      await repo.create(session);

      // Should be safely encoded inside sessionsDir
      const sessionsDir = join(tmpDir, 'sessions');
      const expectedFile = join(sessionsDir, `${encodeURIComponent(dangerousId)}.json`);
      expect(existsSync(expectedFile)).toBe(true);

      // The dangerous target should not exist
      expect(existsSync('/tmp/pwned')).toBe(false);
    });

    it('PATH-TRAV-S3: sessionId with path-unsafe characters round-trips correctly', async () => {
      const unsafeId = 'session/with:special\\chars..and spaces';
      const session = makeSession({ sessionId: unsafeId });
      await repo.create(session);

      const result = await repo.findById(unsafeId);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.sessionId).toBe(unsafeId);
        expect(result.data).toEqual(session);
      }
    });
  });

  describe('CONCURRENT-CREATE: exclusive create semantics', () => {
    it('CONCURRENT-CREATE-S1: two concurrent creates for same sessionId — one succeeds, one returns CONFLICT', async () => {
      const session = makeSession({ sessionId: 'race-sess' });

      const [r1, r2] = await Promise.all([
        repo.create(session),
        repo.create(session),
      ]);

      const results = [r1, r2];
      const successes = results.filter(r => r.ok);
      const conflicts = results.filter(r => !r.ok);

      expect(successes).toHaveLength(1);
      expect(conflicts).toHaveLength(1);
      if (!conflicts[0].ok) {
        expect(conflicts[0].error.code).toBe('CONFLICT');
      }
    });
  });
});
