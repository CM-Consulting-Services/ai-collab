import { describe, it, expect } from 'vitest';
import {
  truncateSessionId,
  getSessionStatePresentation,
  isSessionActionAvailable,
  formatUnknownError
} from '../../../shared/session-ui.js';

describe('session-ui helpers', () => {
  describe('truncateSessionId', () => {
    it('truncates long session IDs', () => {
      const result = truncateSessionId('sess_abc123456789');
      expect(result).toBe('sess_abc...');
    });

    it('handles short session IDs', () => {
      const result = truncateSessionId('sess_ab');
      expect(result).toBe('sess_ab...');
    });

    it('handles exactly 8 character IDs', () => {
      const result = truncateSessionId('sess_abc');
      expect(result).toBe('sess_abc...');
    });
  });

  describe('getSessionStatePresentation', () => {
    it('returns Active presentation for open state', () => {
      const result = getSessionStatePresentation('open');
      expect(result).toEqual({
        label: 'Active',
        icon: 'circle-filled',
        tooltip: 'Session is active'
      });
    });

    it('returns Closed presentation for closed state', () => {
      const result = getSessionStatePresentation('closed');
      expect(result).toEqual({
        label: 'Closed',
        icon: 'circle-outline',
        tooltip: 'Session is closed'
      });
    });

    it('returns Unknown presentation for unknown state', () => {
      const result = getSessionStatePresentation('invalid');
      expect(result).toEqual({
        label: 'Unknown',
        icon: 'question',
        tooltip: 'Unknown state: invalid'
      });
    });

    it('handles empty string state', () => {
      const result = getSessionStatePresentation('');
      expect(result).toEqual({
        label: 'Unknown',
        icon: 'question',
        tooltip: 'Unknown state: '
      });
    });
  });

  describe('isSessionActionAvailable', () => {
    const openSession = { state: 'open' };
    const closedSession = { state: 'closed' };

    describe('copyId action', () => {
      it('is always available when online', () => {
        expect(isSessionActionAvailable('copyId', openSession, true)).toBe(true);
        expect(isSessionActionAvailable('copyId', closedSession, true)).toBe(true);
      });

      it('is always available when offline', () => {
        expect(isSessionActionAvailable('copyId', openSession, false)).toBe(true);
        expect(isSessionActionAvailable('copyId', closedSession, false)).toBe(true);
      });
    });

    describe('viewDetails action', () => {
      it('is available when online', () => {
        expect(isSessionActionAvailable('viewDetails', openSession, true)).toBe(true);
        expect(isSessionActionAvailable('viewDetails', closedSession, true)).toBe(true);
      });

      it('is not available when offline', () => {
        expect(isSessionActionAvailable('viewDetails', openSession, false)).toBe(false);
        expect(isSessionActionAvailable('viewDetails', closedSession, false)).toBe(false);
      });
    });

    describe('closeSession action', () => {
      it('is available for open sessions when online', () => {
        expect(isSessionActionAvailable('closeSession', openSession, true)).toBe(true);
      });

      it('is not available for closed sessions when online', () => {
        expect(isSessionActionAvailable('closeSession', closedSession, true)).toBe(false);
      });

      it('is not available when offline', () => {
        expect(isSessionActionAvailable('closeSession', openSession, false)).toBe(false);
        expect(isSessionActionAvailable('closeSession', closedSession, false)).toBe(false);
      });
    });
  });

  describe('formatUnknownError', () => {
    it('formats Error instances', () => {
      const error = new Error('Test error message');
      expect(formatUnknownError(error)).toBe('Test error message');
    });

    it('formats string errors', () => {
      expect(formatUnknownError('String error')).toBe('String error');
    });

    it('formats empty string errors', () => {
      expect(formatUnknownError('')).toBe('');
    });

    it('formats null as unknown error', () => {
      expect(formatUnknownError(null)).toBe('An unknown error occurred');
    });

    it('formats undefined as unknown error', () => {
      expect(formatUnknownError(undefined)).toBe('An unknown error occurred');
    });

    it('formats numbers as unknown error', () => {
      expect(formatUnknownError(42)).toBe('An unknown error occurred');
    });

    it('formats objects as unknown error', () => {
      expect(formatUnknownError({ code: 'TEST' })).toBe('An unknown error occurred');
    });

    it('formats arrays as unknown error', () => {
      expect(formatUnknownError(['error'])).toBe('An unknown error occurred');
    });
  });
});
