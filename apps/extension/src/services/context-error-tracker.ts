/**
 * Track context capture errors and determine if warning should be shown.
 */
export class ErrorTracker {
  private errors: Map<string, Error> = new Map();
  private totalFiles: number = 0;

  /**
   * Set total files being processed.
   */
  setTotalFiles(count: number): void {
    this.totalFiles = count;
  }

  /**
   * Track error for a specific file.
   */
  trackError(fileName: string, error: Error): void {
    this.errors.set(fileName, error);
  }

  /**
   * Check if error rate exceeds warning threshold (25%).
   */
  shouldWarn(): boolean {
    if (this.totalFiles === 0) {
      return false;
    }
    const errorRate = this.errors.size / this.totalFiles;
    return errorRate > 0.25;
  }

  /**
   * Get formatted error summary for notification.
   */
  getErrorSummary(): string {
    const errorCount = this.errors.size;
    const errorRate = this.totalFiles > 0
      ? Math.round((errorCount / this.totalFiles) * 100)
      : 0;

    const errorsByType = new Map<string, number>();
    for (const error of this.errors.values()) {
      const errorType = error.message.includes('EACCES') ? 'Permission denied'
        : error.message.includes('ENOENT') ? 'File not found'
        : error.message.includes('EISDIR') ? 'Is directory'
        : error.message.includes('File too large') ? 'File too large'
        : 'Other error';

      errorsByType.set(errorType, (errorsByType.get(errorType) || 0) + 1);
    }

    const errorDetails = Array.from(errorsByType.entries())
      .map(([type, count]) => `${count} ${type}`)
      .join(', ');

    return `Context capture encountered errors for ${errorCount}/${this.totalFiles} files (${errorRate}%). ${errorDetails}. See output for details.`;
  }

  /**
   * Get individual error details for logging.
   */
  getErrorDetails(): Array<{ fileName: string; error: string }> {
    return Array.from(this.errors.entries()).map(([fileName, error]) => ({
      fileName,
      error: error.message
    }));
  }

  /**
   * Reset error tracking for new capture operation.
   */
  reset(): void {
    this.errors.clear();
    this.totalFiles = 0;
  }
}
