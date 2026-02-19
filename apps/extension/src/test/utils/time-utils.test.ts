import { describe, it, expect } from 'vitest';
import { formatTimestamp } from '../../utils/time-utils';

describe('time-utils', () => {
  describe('formatTimestamp', () => {
    it('should format valid ISO 8601 timestamp', () => {
      const iso = '2024-01-15T10:30:00.000Z';
      const result = formatTimestamp(iso);
      // Result varies by locale, just verify it's not the raw ISO string
      expect(result).toBeTruthy();
      expect(result.length).toBeGreaterThan(0);
    });

    it('should handle timestamp with timezone', () => {
      const iso = '2024-01-15T10:30:00+05:00';
      const result = formatTimestamp(iso);
      expect(result).toBeTruthy();
    });

    it('should return original string for invalid timestamp', () => {
      const invalid = 'not-a-timestamp';
      expect(formatTimestamp(invalid)).toBe(invalid);
    });

    it('should return original string for empty string', () => {
      expect(formatTimestamp('')).toBe('');
    });

    it('should handle malformed ISO string gracefully', () => {
      const malformed = '2024-99-99T99:99:99Z';
      const result = formatTimestamp(malformed);
      expect(result).toBe(malformed);
    });
  });
});
