import { describe, test, expect, beforeEach, afterEach } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../app.js';
import { InMemorySessionRepository, InMemoryArtifactRepository } from '../repository/index.js';

describe('POST /sessions', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = await buildApp({ sessionRepo: new InMemorySessionRepository(), artifactRepo: new InMemoryArtifactRepository() });
  });

  afterEach(async () => {
    await app.close();
  });

  test('creates session and returns 201', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/sessions',
      payload: {},
    });
    expect(response.statusCode).toBe(201);
    expect(response.json().ok).toBe(true);
  });

  test('response contains session with open state', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/sessions',
      payload: {},
    });
    const body = response.json();
    expect(body.data.state).toBe('open');
  });

  test('response contains session with valid sessionId', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/sessions',
      payload: {},
    });
    const body = response.json();
    expect(body.data.sessionId).toBeTruthy();
    expect(typeof body.data.sessionId).toBe('string');
  });

  test('response contains session with createdAt', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/sessions',
      payload: {},
    });
    const body = response.json();
    expect(body.data.createdAt).toBeTruthy();
    expect(typeof body.data.createdAt).toBe('string');
  });

  test('response wraps session in OkEnvelope', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/sessions',
      payload: {},
    });
    const body = response.json();
    expect(body.ok).toBe(true);
    expect(body.data).toBeDefined();
    expect(body.data.sessionId).toBeDefined();
    expect(body.data.state).toBeDefined();
    expect(body.data.createdAt).toBeDefined();
  });

  test('accepts empty body', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/sessions',
      payload: {},
    });
    expect(response.statusCode).toBe(201);
  });

  test('passes metadata through', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/sessions',
      payload: { metadata: { key: 'val' } },
    });
    const body = response.json();
    expect(response.statusCode).toBe(201);
    expect(body.data.metadata).toEqual({ key: 'val' });
  });

  test('rejects unknown fields with 400', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/sessions',
      payload: { unknown: true },
    });
    expect(response.statusCode).toBe(400);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('VALIDATION_ERROR');
  });

  test('error response uses ErrEnvelope shape', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/sessions',
      payload: { unknown: true },
    });
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error).toBeDefined();
    expect(typeof body.error.errorCode).toBe('string');
    expect(typeof body.error.message).toBe('string');
  });
});

describe('GET /sessions/:sessionId', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = await buildApp({ sessionRepo: new InMemorySessionRepository(), artifactRepo: new InMemoryArtifactRepository() });
  });

  afterEach(async () => {
    await app.close();
  });

  test('returns existing session with 200', async () => {
    const createResponse = await app.inject({
      method: 'POST',
      url: '/sessions',
      payload: {},
    });
    const sessionId = createResponse.json().data.sessionId;

    const response = await app.inject({
      method: 'GET',
      url: `/sessions/${sessionId}`,
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().ok).toBe(true);
  });

  test('response wraps session in OkEnvelope', async () => {
    const createResponse = await app.inject({
      method: 'POST',
      url: '/sessions',
      payload: {},
    });
    const sessionId = createResponse.json().data.sessionId;

    const response = await app.inject({
      method: 'GET',
      url: `/sessions/${sessionId}`,
    });
    const body = response.json();
    expect(body.ok).toBe(true);
    expect(body.data.sessionId).toBe(sessionId);
  });

  test('returns 404 for non-existent session', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/sessions/non-existent-id',
    });
    expect(response.statusCode).toBe(404);
  });

  test('404 response uses ErrEnvelope', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/sessions/non-existent-id',
    });
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('NOT_FOUND');
  });

  test('404 error message includes sessionId', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/sessions/some-missing-id',
    });
    const body = response.json();
    expect(body.error.message).toContain('some-missing-id');
  });
});

describe('app-level error handling', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = await buildApp({ sessionRepo: new InMemorySessionRepository(), artifactRepo: new InMemoryArtifactRepository() });
  });

  afterEach(async () => {
    await app.close();
  });

  test('returns 404 ErrEnvelope for unknown routes', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/unknown',
    });
    expect(response.statusCode).toBe(404);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('NOT_FOUND');
  });

  test('returns 400 ErrEnvelope for malformed JSON', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/sessions',
      headers: { 'content-type': 'application/json' },
      payload: '{invalid json',
    });
    expect(response.statusCode).toBe(400);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('VALIDATION_ERROR');
  });
});

describe('GET /sessions/:sessionId/artifacts', () => {
  let app: FastifyInstance;
  let sessionId: string;

  beforeEach(async () => {
    app = await buildApp({
      sessionRepo: new InMemorySessionRepository(),
      artifactRepo: new InMemoryArtifactRepository(),
    });
    // Create a session first
    const createResponse = await app.inject({
      method: 'POST',
      url: '/sessions',
      payload: {},
    });
    sessionId = createResponse.json().data.sessionId;
  });

  afterEach(async () => {
    await app.close();
  });

  // EP-SA1: 200 with ordered list
  test('EP-SA1: returns 200 with ordered artifact list', async () => {
    // Create artifacts with varying createdAt (out of order)
    await app.inject({
      method: 'POST',
      url: '/artifacts/plan',
      payload: {
        sessionId,
        artifactId: '550e8400-e29b-41d4-a716-446655440001',
        version: 1,
        model: { vendor: 'anthropic', name: 'claude-3-opus' },
        problemSummary: 'Problem 1',
        hypotheses: [{
          id: 'h1',
          statement: 'Test hypothesis',
          falsification: { test: 'Test', expectedIfTrue: 'True', expectedIfFalse: 'False' },
        }],
      },
    });
    await app.inject({
      method: 'POST',
      url: '/artifacts/plan',
      payload: {
        sessionId,
        artifactId: '550e8400-e29b-41d4-a716-446655440002',
        version: 1,
        model: { vendor: 'anthropic', name: 'claude-3-opus' },
        problemSummary: 'Problem 2',
        hypotheses: [{
          id: 'h1',
          statement: 'Test hypothesis',
          falsification: { test: 'Test', expectedIfTrue: 'True', expectedIfFalse: 'False' },
        }],
      },
    });

    const response = await app.inject({
      method: 'GET',
      url: `/sessions/${sessionId}/artifacts`,
    });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.ok).toBe(true);
    expect(body.data).toHaveLength(2);
    // Verify ordering by createdAt ascending
    expect(body.data[0].createdAt <= body.data[1].createdAt).toBe(true);
  });

  // EP-SA2: 404 for unknown session
  test('EP-SA2: returns 404 NOT_FOUND for unknown session', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/sessions/unknown-session-id/artifacts',
    });

    expect(response.statusCode).toBe(404);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('NOT_FOUND');
  });

  // EP-SA3: 200 with empty list
  test('EP-SA3: returns 200 with empty array for session with no artifacts', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/sessions/${sessionId}/artifacts`,
    });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.ok).toBe(true);
    expect(body.data).toEqual([]);
  });

  // EP-SA4: 400 for invalid sessionId
  test('EP-SA4: returns 400 VALIDATION_ERROR for empty sessionId', async () => {
    // Empty path segment treated as missing route, but whitespace-only is invalid
    const response = await app.inject({
      method: 'GET',
      url: '/sessions/%20/artifacts', // URL-encoded space
    });

    expect(response.statusCode).toBe(400);
    const body = response.json();
    expect(body.ok).toBe(false);
    expect(body.error.errorCode).toBe('VALIDATION_ERROR');
  });
});
