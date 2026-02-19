import type { TokenUsage } from '@ai-collab/protocol';

/**
 * Token usage display component.
 *
 * Formats token usage and latency for display in completion views.
 */

/**
 * Format token count with thousands separators.
 *
 * @param tokens - Token count
 * @returns Formatted token count (e.g., "1,234")
 */
export function formatTokenCount(tokens: number): string {
  return tokens.toLocaleString('en-US');
}

/**
 * Format duration in milliseconds as human-readable time.
 *
 * @param ms - Duration in milliseconds
 * @returns Formatted duration (e.g., "1m 23s", "45s", "1.2s")
 */
export function formatDuration(ms: number): string {
  if (ms < 1000) {
    return `${ms}ms`;
  }

  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) {
    return `${seconds}s`;
  }

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}m ${remainingSeconds}s`;
}

/**
 * Format token usage summary for display.
 *
 * @param usage - Token usage from OrchestrationResponse
 * @returns Formatted usage summary
 */
export function formatUsageSummary(usage: TokenUsage): {
  totalTokens: string;
  inputTokens: string;
  outputTokens: string;
  duration: string;
} {
  const totalTokens = usage.totalInputTokens + usage.totalOutputTokens;

  return {
    totalTokens: formatTokenCount(totalTokens),
    inputTokens: formatTokenCount(usage.totalInputTokens),
    outputTokens: formatTokenCount(usage.totalOutputTokens),
    duration: formatDuration(usage.totalLatencyMs)
  };
}
