import { describe, test, expect, beforeEach, afterEach } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../app.js';
import { InMemorySessionRepository, InMemoryArtifactRepository } from '../repository/index.js';

describe('GET /health', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = await buildApp({ sessionRepo: new InMemorySessionRepository(), artifactRepo: new InMemoryArtifactRepository() });
  });

  afterEach(async () => {
    await app.close();
  });

  test('returns 200', async () => {
    const response = await app.inject({ method: 'GET', url: '/health' });
    expect(response.statusCode).toBe(200);
  });

  test('returns status ok', async () => {
    const response = await app.inject({ method: 'GET', url: '/health' });
    const body = response.json();
    expect(body).toEqual({ status: 'ok' });
  });
});
