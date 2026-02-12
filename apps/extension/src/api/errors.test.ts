import { describe, it, expect } from 'vitest';
import { mapStatusToErrorCode, createApiError, type ApiResult } from './errors.js';

describe('errors', () => {
  describe('mapStatusToErrorCode', () => {
    it('maps 400 to VALIDATION_ERROR', () => {
      expect(mapStatusToErrorCode(400)).toBe('VALIDATION_ERROR');
    });

    it('maps 404 to NOT_FOUND', () => {
      expect(mapStatusToErrorCode(404)).toBe('NOT_FOUND');
    });

    it('maps 409 to CONFLICT', () => {
      expect(mapStatusToErrorCode(409)).toBe('CONFLICT');
    });

    it('maps 504 to ORCHESTRATION_TIMEOUT', () => {
      expect(mapStatusToErrorCode(504)).toBe('ORCHESTRATION_TIMEOUT');
    });

    it('maps 500 to INTERNAL_ERROR', () => {
      expect(mapStatusToErrorCode(500)).toBe('INTERNAL_ERROR');
    });

    it('maps 503 to INTERNAL_ERROR (conservative)', () => {
      expect(mapStatusToErrorCode(503)).toBe('INTERNAL_ERROR');
    });

    it('maps unknown status codes to INTERNAL_ERROR', () => {
      expect(mapStatusToErrorCode(418)).toBe('INTERNAL_ERROR');
      expect(mapStatusToErrorCode(599)).toBe('INTERNAL_ERROR');
    });
  });

  describe('createApiError', () => {
    it('creates error with all fields', () => {
      const error = createApiError(
        'VALIDATION_ERROR',
        'Invalid request',
        400,
        { field: 'name' }
      );

      expect(error).toEqual({
        errorCode: 'VALIDATION_ERROR',
        message: 'Invalid request',
        statusCode: 400,
        details: { field: 'name' }
      });
    });

    it('creates error with minimal fields', () => {
      const error = createApiError('INTERNAL_ERROR', 'Server error');

      expect(error).toEqual({
        errorCode: 'INTERNAL_ERROR',
        message: 'Server error',
        statusCode: undefined,
        details: undefined
      });
    });

    it('creates error with statusCode but no details', () => {
      const error = createApiError('NOT_FOUND', 'Resource not found', 404);

      expect(error).toEqual({
        errorCode: 'NOT_FOUND',
        message: 'Resource not found',
        statusCode: 404,
        details: undefined
      });
    });
  });

  describe('ApiResult discriminated union', () => {
    it('allows success result with data', () => {
      const result: ApiResult<string> = { ok: true, data: 'test' };

      if (result.ok) {
        expect(result.data).toBe('test');
      } else {
        throw new Error('Should not reach here');
      }
    });

    it('allows error result with ApiError', () => {
      const result: ApiResult<string> = {
        ok: false,
        error: createApiError('NOT_FOUND', 'Not found', 404)
      };

      if (!result.ok) {
        expect(result.error.errorCode).toBe('NOT_FOUND');
        expect(result.error.message).toBe('Not found');
        expect(result.error.statusCode).toBe(404);
      } else {
        throw new Error('Should not reach here');
      }
    });
  });
});
