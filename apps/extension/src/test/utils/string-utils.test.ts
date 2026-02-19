import { describe, it, expect } from 'vitest';
import { truncateId } from '../../utils/string-utils';

describe('string-utils', () => {
  describe('truncateId', () => {
    it('should not truncate short strings', () => {
      expect(truncateId('abc', 10)).toBe('abc');
      expect(truncateId('short', 10)).toBe('short');
    });

    it('should not truncate strings at exact length', () => {
      expect(truncateId('exactly10c', 10)).toBe('exactly10c');
    });

    it('should truncate long strings with ellipsis', () => {
      const result = truncateId('this-is-a-very-long-id', 12);
      expect(result).toBe('this-is-a-ve...');
      expect(result.length).toBe(15); // 12 chars + '...'
    });

    it('should handle maxLength of 0', () => {
      expect(truncateId('test', 0)).toBe('...');
    });

    it('should handle empty string', () => {
      expect(truncateId('', 10)).toBe('');
    });

    it('should truncate artifact IDs correctly (WBS 12.2.2 requirement)', () => {
      const longId = 'artifact-1234567890abcdef';
      const result = truncateId(longId, 12);
      expect(result).toBe('artifact-123...');
    });
  });
});
