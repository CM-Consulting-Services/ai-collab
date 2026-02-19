import { describe, it, expect } from 'vitest';
import { formatTokenCount, formatDuration, formatUsageSummary } from '../../../components/usage-display.js';

describe('Usage Display Component', () => {
  describe('formatTokenCount', () => {
    it('formats token counts with thousands separators', () => {
      expect(formatTokenCount(1234)).toBe('1,234');
      expect(formatTokenCount(1234567)).toBe('1,234,567');
      expect(formatTokenCount(100)).toBe('100');
      expect(formatTokenCount(0)).toBe('0');
    });
  });

  describe('formatDuration', () => {
    it('formats milliseconds for sub-second durations', () => {
      expect(formatDuration(500)).toBe('500ms');
      expect(formatDuration(0)).toBe('0ms');
      expect(formatDuration(999)).toBe('999ms');
    });

    it('formats seconds for sub-minute durations', () => {
      expect(formatDuration(1000)).toBe('1s');
      expect(formatDuration(45000)).toBe('45s');
      expect(formatDuration(59000)).toBe('59s');
    });

    it('formats minutes and seconds for longer durations', () => {
      expect(formatDuration(60000)).toBe('1m 0s');
      expect(formatDuration(90000)).toBe('1m 30s');
      expect(formatDuration(125000)).toBe('2m 5s');
    });
  });

  describe('formatUsageSummary', () => {
    it('formats complete usage summary', () => {
      const usage = {
        totalInputTokens: 1000,
        totalOutputTokens: 500,
        totalLatencyMs: 45000
      };

      const summary = formatUsageSummary(usage);

      expect(summary.totalTokens).toBe('1,500');
      expect(summary.inputTokens).toBe('1,000');
      expect(summary.outputTokens).toBe('500');
      expect(summary.duration).toBe('45s');
    });

    it('handles zero values', () => {
      const usage = {
        totalInputTokens: 0,
        totalOutputTokens: 0,
        totalLatencyMs: 0
      };

      const summary = formatUsageSummary(usage);

      expect(summary.totalTokens).toBe('0');
      expect(summary.inputTokens).toBe('0');
      expect(summary.outputTokens).toBe('0');
      expect(summary.duration).toBe('0ms');
    });
  });
});
