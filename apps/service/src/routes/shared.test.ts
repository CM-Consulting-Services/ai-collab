import { describe, it, expect } from 'vitest';
import type { FastifyReply } from 'fastify';
import { errorCodeToHttpStatus, sendServiceResult, validationError } from './shared.js';
import type { ServiceResult } from '../service/index.js';

describe('errorCodeToHttpStatus', () => {
  it('maps every protocol error code to its documented HTTP status', () => {
    expect(errorCodeToHttpStatus('VALIDATION_ERROR')).toBe(400);
    expect(errorCodeToHttpStatus('REFERENCE_INVALID')).toBe(400);
    expect(errorCodeToHttpStatus('NOT_FOUND')).toBe(404);
    expect(errorCodeToHttpStatus('CONFLICT')).toBe(409);
    expect(errorCodeToHttpStatus('SESSION_CLOSED')).toBe(409);
    expect(errorCodeToHttpStatus('VERSION_CONFLICT')).toBe(409);
    expect(errorCodeToHttpStatus('INTERNAL_ERROR')).toBe(500);
  });

  it('falls back to 500 for unrecognized error codes', () => {
    // Type cast required to test the fallback path with a non-enum value
    expect(errorCodeToHttpStatus('UNKNOWN_CODE' as any)).toBe(500);
  });
});

// Lightweight mock capturing reply.status() and reply.send() calls
function mockReply(): { reply: FastifyReply; captured: { statusCode: number; body: unknown } } {
  const captured = { statusCode: 0, body: undefined as unknown };
  const reply = {
    status(code: number) { captured.statusCode = code; return reply; },
    send(body: unknown) { captured.body = body; return reply; },
  } as unknown as FastifyReply;
  return { reply, captured };
}

describe('validationError', () => {
  it('constructs a ServiceResult error with VALIDATION_ERROR code', () => {
    const result = validationError('Invalid input');
    expect(result.ok).toBe(false);
    expect(result.error.errorCode).toBe('VALIDATION_ERROR');
    expect(result.error.message).toBe('Invalid input');
  });

  it('works with sendServiceResult to produce 400 status', () => {
    const { reply, captured } = mockReply();
    sendServiceResult(validationError('Bad param'), reply);
    expect(captured.statusCode).toBe(400);
    expect(captured.body).toEqual({
      ok: false,
      error: { errorCode: 'VALIDATION_ERROR', message: 'Bad param' },
    });
  });
});

describe('sendServiceResult', () => {
  it('serializes ok results as OkEnvelope { ok: true, data: T }', () => {
    const { reply, captured } = mockReply();
    const result: ServiceResult<{ name: string }> = { ok: true, data: { name: 'test' } };
    sendServiceResult(result, reply, 201);
    expect(captured.statusCode).toBe(201);
    expect(captured.body).toEqual({ ok: true, data: { name: 'test' } });
  });

  it('serializes error results as ErrEnvelope { ok: false, error: { errorCode, message } }', () => {
    const { reply, captured } = mockReply();
    const result: ServiceResult<unknown> = {
      ok: false,
      error: { errorCode: 'NOT_FOUND', message: 'Session not-found not found' },
    };
    sendServiceResult(result, reply);
    expect(captured.body).toEqual({
      ok: false,
      error: { errorCode: 'NOT_FOUND', message: 'Session not-found not found' },
    });
    // details key must be absent (not present as undefined)
    expect(Object.keys((captured.body as any).error)).toEqual(['errorCode', 'message']);
  });

  it('uses errorCodeToHttpStatus for reply status on error results', () => {
    // Three representative codes spanning distinct HTTP statuses: 400, 404, 500
    const codes = [
      { errorCode: 'VALIDATION_ERROR' as const, expectedStatus: 400 },
      { errorCode: 'NOT_FOUND' as const, expectedStatus: 404 },
      { errorCode: 'INTERNAL_ERROR' as const, expectedStatus: 500 },
    ];
    for (const { errorCode, expectedStatus } of codes) {
      const { reply, captured } = mockReply();
      const result: ServiceResult<unknown> = {
        ok: false,
        error: { errorCode, message: `test ${errorCode}` },
      };
      sendServiceResult(result, reply);
      expect(captured.statusCode).toBe(expectedStatus);
    }
  });
});
