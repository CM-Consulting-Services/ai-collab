/**
 * Formats an ISO 8601 timestamp for human-readable display.
 *
 * @param isoString - ISO 8601 timestamp string
 * @returns Formatted timestamp (locale-aware)
 */
export function formatTimestamp(isoString: string): string {
  try {
    const date = new Date(isoString);
    if (isNaN(date.getTime())) {
      return isoString; // Return original if invalid
    }
    return date.toLocaleString();
  } catch {
    return isoString;
  }
}
