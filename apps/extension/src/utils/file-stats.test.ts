import { describe, it, expect, vi } from 'vitest';
import { getFileStats } from './file-stats.js';
import type { FilesystemPort } from '../services/ports.js';

describe('getFileStats (ORC-CTX-PREVIEW-SAFE-1)', () => {
  it('should get file stats without reading content', async () => {
    const mockFilesystem: FilesystemPort = {
      stat: vi.fn().mockResolvedValue({ size: 1024 }),
      readFileAsString: vi.fn(), // Should NOT be called
      discoverFiles: vi.fn().mockResolvedValue([])
    };

    const result = await getFileStats(
      ['/workspace/src/file.ts'],
      '/workspace',
      100000,
      mockFilesystem
    );

    // stat should be called
    expect(mockFilesystem.stat).toHaveBeenCalledWith('/workspace/src/file.ts');

    // readFileAsString should NOT be called (preview safety)
    expect(mockFilesystem.readFileAsString).not.toHaveBeenCalled();

    expect(result.fileStats).toHaveLength(1);
    expect(result.fileStats[0]).toEqual({
      relativePath: 'src/file.ts',
      sizeBytes: 1024,
      language: 'typescript'
    });
  });

  it('should calculate summary correctly', async () => {
    const mockFilesystem: FilesystemPort = {
      stat: vi.fn()
        .mockResolvedValueOnce({ size: 1024 })
        .mockResolvedValueOnce({ size: 2048 })
        .mockResolvedValueOnce({ size: 512 }),
      readFileAsString: vi.fn(),
      discoverFiles: vi.fn().mockResolvedValue([])
    };

    const result = await getFileStats(
      ['/workspace/a.ts', '/workspace/b.ts', '/workspace/c.ts'],
      '/workspace',
      5000,
      mockFilesystem
    );

    expect(result.summary).toEqual({
      fileCount: 3,
      totalBytes: 3584,
      maxContextBytes: 5000,
      willTruncate: false
    });
  });

  it('should set willTruncate flag when over limit', async () => {
    const mockFilesystem: FilesystemPort = {
      stat: vi.fn().mockResolvedValue({ size: 3000 }),
      readFileAsString: vi.fn(),
      discoverFiles: vi.fn().mockResolvedValue([])
    };

    const result = await getFileStats(
      ['/workspace/a.ts', '/workspace/b.ts'],
      '/workspace',
      5000,
      mockFilesystem
    );

    expect(result.summary.totalBytes).toBe(6000);
    expect(result.summary.willTruncate).toBe(true);
  });

  it('should skip unreadable files', async () => {
    const mockFilesystem: FilesystemPort = {
      stat: vi.fn()
        .mockResolvedValueOnce({ size: 1024 })
        .mockRejectedValueOnce(new Error('Permission denied'))
        .mockResolvedValueOnce({ size: 2048 }),
      readFileAsString: vi.fn(),
      discoverFiles: vi.fn().mockResolvedValue([])
    };

    const result = await getFileStats(
      ['/workspace/a.ts', '/workspace/b.ts', '/workspace/c.ts'],
      '/workspace',
      10000,
      mockFilesystem
    );

    // Only 2 files should succeed
    expect(result.fileStats).toHaveLength(2);
    expect(result.summary.fileCount).toBe(2);
    expect(result.summary.totalBytes).toBe(3072);
  });

  it('should infer language from file extension', async () => {
    const mockFilesystem: FilesystemPort = {
      stat: vi.fn().mockResolvedValue({ size: 100 }),
      readFileAsString: vi.fn(),
      discoverFiles: vi.fn().mockResolvedValue([])
    };

    const files = [
      '/workspace/file.ts',
      '/workspace/file.js',
      '/workspace/file.json',
      '/workspace/file.md',
      '/workspace/file.py',
      '/workspace/file.unknown'
    ];

    const result = await getFileStats(files, '/workspace', 10000, mockFilesystem);

    expect(result.fileStats[0].language).toBe('typescript');
    expect(result.fileStats[1].language).toBe('javascript');
    expect(result.fileStats[2].language).toBe('json');
    expect(result.fileStats[3].language).toBe('markdown');
    expect(result.fileStats[4].language).toBe('python');
    expect(result.fileStats[5].language).toBe('plaintext');
  });

  it('should handle empty file list', async () => {
    const mockFilesystem: FilesystemPort = {
      stat: vi.fn(),
      readFileAsString: vi.fn(),
      discoverFiles: vi.fn().mockResolvedValue([])
    };

    const result = await getFileStats([], '/workspace', 10000, mockFilesystem);

    expect(result.fileStats).toHaveLength(0);
    expect(result.summary).toEqual({
      fileCount: 0,
      totalBytes: 0,
      maxContextBytes: 10000,
      willTruncate: false
    });
  });
});
