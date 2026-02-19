import * as path from 'path';
import type { FilesystemPort } from '../services/ports.js';
import type { ContextFileStat, ContextSummary } from '../types/context-file-stat.js';

/**
 * Get file statistics without reading content.
 * Used for context preview to avoid privacy/performance issues.
 *
 * SECURITY: Does NOT read file contents. Stats only.
 */
export async function getFileStats(
  filePaths: string[],
  workspaceRoot: string,
  maxContextBytes: number,
  filesystem: FilesystemPort
): Promise<{ fileStats: ContextFileStat[]; summary: ContextSummary }> {
  const statsPromises = filePaths.map(async (filePath) => {
    try {
      const stat = await filesystem.stat(filePath);
      const relativePath = path.relative(workspaceRoot, filePath);
      const language = inferLanguage(filePath);

      return {
        relativePath,
        sizeBytes: stat.size,
        language
      };
    } catch (error) {
      // Skip unreadable files
      return null;
    }
  });

  const statsResults = await Promise.all(statsPromises);
  const fileStats = statsResults.filter((s): s is ContextFileStat => s !== null);

  const totalBytes = fileStats.reduce((sum, s) => sum + s.sizeBytes, 0);
  const willTruncate = totalBytes > maxContextBytes;

  const summary: ContextSummary = {
    fileCount: fileStats.length,
    totalBytes,
    maxContextBytes,
    willTruncate
  };

  return { fileStats, summary };
}

function inferLanguage(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  const languageMap: Record<string, string> = {
    '.ts': 'typescript',
    '.js': 'javascript',
    '.json': 'json',
    '.md': 'markdown',
    '.py': 'python',
    '.rs': 'rust',
    '.go': 'go',
    '.java': 'java',
    '.css': 'css',
    '.html': 'html'
  };
  return languageMap[ext] || 'plaintext';
}
