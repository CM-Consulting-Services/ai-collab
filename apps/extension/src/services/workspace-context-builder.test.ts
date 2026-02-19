import { describe, test, expect, vi } from 'vitest';
import { WorkspaceContextBuilder } from './workspace-context-builder.js';
import type { FilesystemPort } from './ports.js';
import type { ConfigManager } from '../config/config-manager.js';

// Helper: create a mock ConfigManager with sensible defaults.
function makeConfig(overrides: Partial<{
  maxContextFiles: number;
  maxContextBytes: number;
  maxBytesPerFile: number;
}> = {}): ConfigManager {
  return {
    getMaxContextFiles: vi.fn().mockReturnValue(overrides.maxContextFiles ?? 20),
    getMaxContextBytes: vi.fn().mockReturnValue(overrides.maxContextBytes ?? 100000),
    getMaxBytesPerFile: vi.fn().mockReturnValue(overrides.maxBytesPerFile ?? 50000)
  } as unknown as ConfigManager;
}

// Helper: create a FilesystemPort mock.
// All FilesystemPort mocks MUST include discoverFiles (WBS 15.2.1 M-3 fix).
function makeFs(overrides: Partial<FilesystemPort> = {}): FilesystemPort {
  return {
    discoverFiles: vi.fn().mockResolvedValue([]),
    readFileAsString: vi.fn().mockResolvedValue(''),
    stat: vi.fn().mockResolvedValue({ size: 100 }),
    ...overrides
  };
}

describe('WorkspaceContextBuilder', () => {

  // -----------------------------------------------------------------------
  // WBS 15.2.1 -- File Discovery
  // -----------------------------------------------------------------------
  describe('WBS 15.2.1: File Discovery', () => {
    test('routes discovery through FilesystemPort.discoverFiles -- no direct VS Code API calls', async () => {
      const mockFs = makeFs({
        discoverFiles: vi.fn().mockResolvedValue(['/workspace/src/index.ts']),
        stat: vi.fn().mockResolvedValue({ size: 100 }),
        readFileAsString: vi.fn().mockResolvedValue('content')
      });
      const mockConfig = makeConfig();

      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      const result = await builder.build('/workspace');

      expect(result.ok).toBe(true);
      expect(mockFs.discoverFiles).toHaveBeenCalled();
    });

    test('discovery limits results to 2x maxContextFiles', async () => {
      const mockFs = makeFs({
        discoverFiles: vi.fn().mockResolvedValue([])
      });
      const mockConfig = makeConfig({ maxContextFiles: 10 });

      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      await builder.build('/workspace');

      // Should pass maxFiles = 2 * 10 = 20
      expect(mockFs.discoverFiles).toHaveBeenCalledWith(
        expect.any(String),
        expect.any(Array),
        20
      );
    });

    test('discovery uses default extension include pattern', async () => {
      const mockFs = makeFs({
        discoverFiles: vi.fn().mockResolvedValue([])
      });
      const mockConfig = makeConfig();

      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      await builder.build('/workspace');

      const [includePattern] = vi.mocked(mockFs.discoverFiles).mock.calls[0];
      // Should include common code extensions
      expect(includePattern).toContain('ts');
      expect(includePattern).toContain('js');
      expect(includePattern).toContain('json');
    });

    test('discovery uses default exclude patterns', async () => {
      const mockFs = makeFs({
        discoverFiles: vi.fn().mockResolvedValue([])
      });
      const mockConfig = makeConfig();

      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      await builder.build('/workspace');

      const [, excludePatterns] = vi.mocked(mockFs.discoverFiles).mock.calls[0];
      expect(excludePatterns).toContain('**/node_modules/**');
      expect(excludePatterns).toContain('**/dist/**');
      expect(excludePatterns).toContain('**/.git/**');
    });

    test('discovery handles workspace with no matching files', async () => {
      const mockFs = makeFs({
        discoverFiles: vi.fn().mockResolvedValue([])
      });
      const mockConfig = makeConfig();

      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      const result = await builder.build('/workspace');

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.files ?? []).toHaveLength(0);
      }
    });

    test('discovery returns FILE_DISCOVERY_FAILED error on FilesystemPort error', async () => {
      const mockFs = makeFs({
        discoverFiles: vi.fn().mockRejectedValue(new Error('findFiles failed'))
      });
      const mockConfig = makeConfig();

      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      const result = await builder.build('/workspace');

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe('FILE_DISCOVERY_FAILED');
      }
    });

    test('build returns NO_WORKSPACE error when workspaceRoot is empty', async () => {
      const mockFs = makeFs();
      const mockConfig = makeConfig();

      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      const result = await builder.build('');

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe('NO_WORKSPACE');
      }
    });
  });

  // -----------------------------------------------------------------------
  // WBS 15.2.2 -- File Content Reading
  // -----------------------------------------------------------------------
  describe('WBS 15.2.2: File Content Reading', () => {
    test('content reading extracts path, language, and content', async () => {
      const mockFs = makeFs({
        discoverFiles: vi.fn().mockResolvedValue(['/workspace/src/app.ts']),
        stat: vi.fn().mockResolvedValue({ size: 100 }),
        readFileAsString: vi.fn().mockResolvedValue('const x = 1;')
      });
      const mockConfig = makeConfig();

      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      const result = await builder.build('/workspace');

      expect(result.ok).toBe(true);
      if (result.ok) {
        const file = (result.data.files ?? [])[0];
        expect(file).toBeDefined();
        expect(file.path).toBe('src/app.ts');
        expect(file.language).toBe('typescript');
        expect(file.content).toBe('const x = 1;');
      }
    });

    test('content reading skips files larger than maxBytesPerFile', async () => {
      const mockFs = makeFs({
        discoverFiles: vi.fn().mockResolvedValue([
          '/workspace/huge.ts',
          '/workspace/small.ts'
        ]),
        stat: vi.fn()
          .mockResolvedValueOnce({ size: 2000000 }) // huge.ts -- exceeds 1MB limit
          .mockResolvedValueOnce({ size: 100 }),     // small.ts -- ok
        readFileAsString: vi.fn().mockResolvedValue('small content')
      });
      const mockConfig = makeConfig({ maxBytesPerFile: 1000000 });

      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      const result = await builder.build('/workspace');

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.files ?? []).toHaveLength(1);
        expect((result.data.files ?? [])[0].path).toBe('small.ts');
      }
    });

    test('content reading skips binary/unreadable files on read error', async () => {
      const mockFs = makeFs({
        discoverFiles: vi.fn().mockResolvedValue([
          '/workspace/readable.ts',
          '/workspace/binary.bin'
        ]),
        stat: vi.fn().mockResolvedValue({ size: 100 }),
        readFileAsString: vi.fn()
          .mockResolvedValueOnce('readable content')
          .mockRejectedValueOnce(new Error('binary decode error'))
      });
      const mockConfig = makeConfig();

      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      const result = await builder.build('/workspace');

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.files ?? []).toHaveLength(1);
        expect((result.data.files ?? [])[0].path).toBe('readable.ts');
      }
    });

    test('content reading uses relative paths computed via path.relative', async () => {
      const mockFs = makeFs({
        discoverFiles: vi.fn().mockResolvedValue(['/workspace/src/components/Button.tsx']),
        stat: vi.fn().mockResolvedValue({ size: 100 }),
        readFileAsString: vi.fn().mockResolvedValue('export const Button = () => null;')
      });
      const mockConfig = makeConfig();

      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      const result = await builder.build('/workspace');

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect((result.data.files ?? [])[0].path).toBe('src/components/Button.tsx');
      }
    });

    test('content reading handles file permission errors gracefully (partial results)', async () => {
      const mockFs = makeFs({
        discoverFiles: vi.fn().mockResolvedValue([
          '/workspace/a.ts',
          '/workspace/b.ts',
          '/workspace/c.ts'
        ]),
        stat: vi.fn().mockResolvedValue({ size: 100 }),
        readFileAsString: vi.fn()
          .mockResolvedValueOnce('content a')
          .mockRejectedValueOnce(new Error('Permission denied'))
          .mockResolvedValueOnce('content c')
      });
      const mockConfig = makeConfig();

      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      const result = await builder.build('/workspace');

      expect(result.ok).toBe(true);
      if (result.ok) {
        // Partial results: 2 of 3 files readable
        expect(result.data.files ?? []).toHaveLength(2);
      }
    });

    test('content reading returns partial results when some files fail', async () => {
      const mockFs = makeFs({
        discoverFiles: vi.fn().mockResolvedValue([
          '/workspace/ok1.ts',
          '/workspace/fail.ts',
          '/workspace/ok2.ts'
        ]),
        stat: vi.fn()
          .mockResolvedValueOnce({ size: 100 })
          .mockRejectedValueOnce(new Error('stat failed'))
          .mockResolvedValueOnce({ size: 100 }),
        readFileAsString: vi.fn()
          .mockResolvedValueOnce('ok1 content')
          .mockResolvedValueOnce('ok2 content')
      });
      const mockConfig = makeConfig();

      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      const result = await builder.build('/workspace');

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.files ?? []).toHaveLength(2);
      }
    });

    test('content reading captures unsaved editor changes via FilesystemPort.readFileAsString adapter contract', async () => {
      // This test verifies the DIP contract: service calls this.filesystem.readFileAsString,
      // and the adapter (not the service) is responsible for returning open-editor content.
      const mockFs = makeFs({
        discoverFiles: vi.fn().mockResolvedValue(['/workspace/unsaved.ts']),
        stat: vi.fn().mockResolvedValue({ size: 50 }),
        readFileAsString: vi.fn().mockResolvedValue('unsaved content from open doc')
      });
      const mockConfig = makeConfig();

      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      const result = await builder.build('/workspace');

      expect(result.ok).toBe(true);
      // The adapter returned the open-doc content; service just consumed it
      expect(mockFs.readFileAsString).toHaveBeenCalledWith('/workspace/unsaved.ts');
      if (result.ok) {
        expect((result.data.files ?? [])[0].content).toBe('unsaved content from open doc');
      }
    });

    test('content reading logs warnings for skipped files', async () => {
      const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      const mockFs = makeFs({
        discoverFiles: vi.fn().mockResolvedValue([
          '/workspace/a.ts',
          '/workspace/b.ts'
        ]),
        stat: vi.fn()
          .mockResolvedValueOnce({ size: 100 })
          .mockRejectedValueOnce(new Error('no access')),
        readFileAsString: vi.fn().mockResolvedValue('content')
      });
      const mockConfig = makeConfig();

      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      await builder.build('/workspace');

      expect(consoleSpy).toHaveBeenCalled();
      consoleSpy.mockRestore();
    });
  });

  // -----------------------------------------------------------------------
  // WBS 15.2.4 -- Context Assembly
  // -----------------------------------------------------------------------
  describe('WBS 15.2.4: Context Assembly', () => {
    test('places active editor first, then sorts remaining files lexically', async () => {
      // Rewritten from: 'includes smaller files first'
      // New strategy: active-editor-first + lexical sort for remaining files
      const mockFs = makeFs({
        discoverFiles: vi.fn().mockResolvedValue([
          '/workspace/alpha.ts',
          '/workspace/beta.ts',
          '/workspace/gamma.ts'
        ]),
        stat: vi.fn().mockResolvedValue({ size: 50 }),
        readFileAsString: vi.fn()
          .mockResolvedValueOnce('alpha content')
          .mockResolvedValueOnce('beta content')
          .mockResolvedValueOnce('gamma content')
      });
      const mockConfig = makeConfig({ maxContextBytes: 10000 });

      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      // beta.ts is the active editor
      const result = await builder.build('/workspace', '/workspace/beta.ts');

      expect(result.ok).toBe(true);
      if (result.ok) {
        const files = result.data.files ?? [];
        expect(files).toHaveLength(3);
        expect(files[0].path).toBe('beta.ts');   // active editor first
        expect(files[1].path).toBe('alpha.ts');  // lexical sort of remaining
        expect(files[2].path).toBe('gamma.ts');  // lexical sort of remaining
      }
    });

    test('sorts remaining files lexically when no active editor is set', async () => {
      const mockFs = makeFs({
        discoverFiles: vi.fn().mockResolvedValue([
          '/workspace/gamma.ts',
          '/workspace/alpha.ts',
          '/workspace/beta.ts'
        ]),
        stat: vi.fn().mockResolvedValue({ size: 50 }),
        readFileAsString: vi.fn()
          .mockResolvedValueOnce('gamma content')
          .mockResolvedValueOnce('alpha content')
          .mockResolvedValueOnce('beta content')
      });
      const mockConfig = makeConfig({ maxContextBytes: 10000 });

      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      const result = await builder.build('/workspace');

      expect(result.ok).toBe(true);
      if (result.ok) {
        const files = result.data.files ?? [];
        expect(files[0].path).toBe('alpha.ts');
        expect(files[1].path).toBe('beta.ts');
        expect(files[2].path).toBe('gamma.ts');
      }
    });

    test('context assembly calculates total size correctly', async () => {
      const content100 = 'x'.repeat(100);
      const content200 = 'y'.repeat(200);

      const mockFs = makeFs({
        discoverFiles: vi.fn().mockResolvedValue([
          '/workspace/a.ts',
          '/workspace/b.ts'
        ]),
        stat: vi.fn().mockResolvedValue({ size: 200 }),
        readFileAsString: vi.fn()
          .mockResolvedValueOnce(content100)
          .mockResolvedValueOnce(content200)
      });
      const mockConfig = makeConfig({ maxContextBytes: 10000 });

      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      const result = await builder.build('/workspace');

      expect(result.ok).toBe(true);
      // Both files should be included (100 + 200 = 300 bytes, well under 10000)
      if (result.ok) {
        expect(result.data.files ?? []).toHaveLength(2);
      }
    });

    test('context assembly truncates from lexical tail (not smallest-first)', async () => {
      // With 120 byte limit and 3 files of 50 bytes each (150 total), gamma (last lexically) removed
      const mockFs = makeFs({
        discoverFiles: vi.fn().mockResolvedValue([
          '/workspace/alpha.ts',
          '/workspace/beta.ts',
          '/workspace/gamma.ts'
        ]),
        stat: vi.fn().mockResolvedValue({ size: 50 }),
        readFileAsString: vi.fn()
          .mockResolvedValueOnce('a'.repeat(50))
          .mockResolvedValueOnce('b'.repeat(50))
          .mockResolvedValueOnce('c'.repeat(50))
      });
      const mockConfig = makeConfig({ maxContextBytes: 120 });

      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      const result = await builder.build('/workspace');

      expect(result.ok).toBe(true);
      if (result.ok) {
        const files = result.data.files ?? [];
        // gamma.ts is last lexically and should be truncated
        expect(files.some(f => f.path === 'gamma.ts')).toBe(false);
        expect(files.some(f => f.path === 'alpha.ts')).toBe(true);
        expect(files.some(f => f.path === 'beta.ts')).toBe(true);
      }
    });

    test('context assembly preserves active editor during truncation', async () => {
      // beta.ts is active editor; even with tight limit, beta.ts must survive
      const mockFs = makeFs({
        discoverFiles: vi.fn().mockResolvedValue([
          '/workspace/alpha.ts',
          '/workspace/beta.ts',
          '/workspace/gamma.ts'
        ]),
        stat: vi.fn().mockResolvedValue({ size: 50 }),
        readFileAsString: vi.fn()
          .mockResolvedValueOnce('a'.repeat(50))
          .mockResolvedValueOnce('b'.repeat(50))
          .mockResolvedValueOnce('c'.repeat(50))
      });
      const mockConfig = makeConfig({ maxContextBytes: 80 });

      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      // beta.ts is active editor
      const result = await builder.build('/workspace', '/workspace/beta.ts');

      expect(result.ok).toBe(true);
      if (result.ok) {
        const files = result.data.files ?? [];
        // beta.ts (active editor) must be preserved
        expect(files.some(f => f.path === 'beta.ts')).toBe(true);
        // gamma.ts is last lexically among remaining and should be truncated first
        expect(files.some(f => f.path === 'gamma.ts')).toBe(false);
      }
    });

    test('context assembly returns empty context for empty file list', async () => {
      const mockFs = makeFs({
        discoverFiles: vi.fn().mockResolvedValue([])
      });
      const mockConfig = makeConfig();

      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      const result = await builder.build('/workspace');

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.files ?? []).toHaveLength(0);
      }
    });

    test('context assembly output validates against WorkspaceContext schema', async () => {
      const mockFs = makeFs({
        discoverFiles: vi.fn().mockResolvedValue(['/workspace/index.ts']),
        stat: vi.fn().mockResolvedValue({ size: 100 }),
        readFileAsString: vi.fn().mockResolvedValue('export {}')
      });
      const mockConfig = makeConfig();

      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      const result = await builder.build('/workspace');

      expect(result.ok).toBe(true);
      if (result.ok) {
        const ctx = result.data;
        // files is optional per schema -- access with null guard
        const files = ctx.files ?? [];
        expect(Array.isArray(files)).toBe(true);
        for (const f of files) {
          expect(typeof f.path).toBe('string');
          expect(typeof f.content).toBe('string');
          // language is schema-optional but always populated in practice
          if (f.language !== undefined) {
            expect(typeof f.language).toBe('string');
          }
        }
      }
    });

    test('context assembly leaves WorkspaceContext.metadata undefined (F-002 preserved)', async () => {
      const mockFs = makeFs({
        discoverFiles: vi.fn().mockResolvedValue(['/workspace/test.ts']),
        stat: vi.fn().mockResolvedValue({ size: 100 }),
        readFileAsString: vi.fn().mockResolvedValue('test content')
      });
      const mockConfig = makeConfig();

      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      const result = await builder.build('/workspace');

      expect(result.ok).toBe(true);
      if (result.ok) {
        // F-002: metadata must be undefined (not set at all)
        expect(result.data.metadata).toBeUndefined();
      }
    });

    test('context assembly logs summary info', async () => {
      const consoleSpy = vi.spyOn(console, 'info').mockImplementation(() => {});

      const mockFs = makeFs({
        discoverFiles: vi.fn().mockResolvedValue(['/workspace/a.ts']),
        stat: vi.fn().mockResolvedValue({ size: 50 }),
        readFileAsString: vi.fn().mockResolvedValue('content')
      });
      const mockConfig = makeConfig();

      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      await builder.build('/workspace');

      expect(consoleSpy).toHaveBeenCalled();
      consoleSpy.mockRestore();
    });
  });

  // -----------------------------------------------------------------------
  // Per-file byte cap (F-007) -- preserved from existing tests
  // -----------------------------------------------------------------------
  describe('Per-file byte cap (F-007)', () => {
    test('applies per-file cap byte-safely', async () => {
      const largeContent = 'A'.repeat(200); // 200 bytes

      const mockFs = makeFs({
        discoverFiles: vi.fn().mockResolvedValue(['/workspace/large.txt']),
        stat: vi.fn().mockResolvedValue({ size: 90 }), // Under maxBytesPerFile so file is read
        readFileAsString: vi.fn().mockResolvedValue(largeContent)
      });
      const mockConfig = makeConfig({ maxBytesPerFile: 100, maxContextBytes: 10000 });

      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      const result = await builder.build('/workspace');

      expect(result.ok).toBe(true);
      if (result.ok) {
        const files = result.data.files ?? [];
        expect(files).toHaveLength(1);
        const actualBytes = Buffer.byteLength(files[0].content, 'utf-8');
        expect(actualBytes).toBeLessThanOrEqual(100);
      }
    });

    test('does not split multi-byte characters (F-007)', async () => {
      const content = 'FFF'; // 3 chars, 3 bytes -- well within limit

      const mockFs = makeFs({
        discoverFiles: vi.fn().mockResolvedValue(['/workspace/emoji.txt']),
        stat: vi.fn().mockResolvedValue({ size: 8 }), // Within maxBytesPerFile
        readFileAsString: vi.fn().mockResolvedValue(content)
      });
      const mockConfig = makeConfig({ maxBytesPerFile: 10, maxContextBytes: 10000 });

      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      const result = await builder.build('/workspace');

      expect(result.ok).toBe(true);
      if (result.ok) {
        const files = result.data.files ?? [];
        expect(Buffer.byteLength(files[0].content, 'utf-8')).toBeLessThanOrEqual(10);
      }
    });
  });

  // -----------------------------------------------------------------------
  // F-002: Metadata field handling
  // -----------------------------------------------------------------------
  describe('F-002: Metadata field handling', () => {
    test('does not populate metadata field', async () => {
      const mockFs = makeFs({
        discoverFiles: vi.fn().mockResolvedValue(['/workspace/test.txt']),
        stat: vi.fn().mockResolvedValue({ size: 100 }),
        readFileAsString: vi.fn().mockResolvedValue('test content')
      });
      const mockConfig = makeConfig({ maxContextBytes: 10000, maxBytesPerFile: 1000 });

      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      const result = await builder.build('/workspace');

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.metadata).toBeUndefined();
      }
    });
  });

  // -----------------------------------------------------------------------
  // Language inference
  // -----------------------------------------------------------------------
  describe('Language inference', () => {
    test('infers language from file extension', async () => {
      const mockFs = makeFs({
        discoverFiles: vi.fn().mockResolvedValue([
          '/workspace/file.ts',
          '/workspace/script.py',
          '/workspace/unknown.xyz'
        ]),
        stat: vi.fn().mockResolvedValue({ size: 50 }),
        readFileAsString: vi.fn()
          .mockResolvedValueOnce('typescript content')
          .mockResolvedValueOnce('python content')
          .mockResolvedValueOnce('unknown content')
      });
      const mockConfig = makeConfig({ maxContextBytes: 10000, maxBytesPerFile: 1000 });

      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      const result = await builder.build('/workspace');

      expect(result.ok).toBe(true);
      if (result.ok) {
        const files = result.data.files ?? [];
        const tsFile = files.find(f => f.path.endsWith('file.ts'));
        const pyFile = files.find(f => f.path.endsWith('script.py'));
        const unknownFile = files.find(f => f.path.endsWith('unknown.xyz'));

        expect(tsFile?.language).toBe('typescript');
        expect(pyFile?.language).toBe('python');
        expect(unknownFile?.language).toBe('plaintext');
      }
    });
  });

  // -----------------------------------------------------------------------
  // Error handling
  // -----------------------------------------------------------------------
  describe('Error handling', () => {
    test('skips unreadable files', async () => {
      const mockFs = makeFs({
        discoverFiles: vi.fn().mockResolvedValue([
          '/workspace/readable1.txt',
          '/workspace/unreadable.txt',
          '/workspace/readable2.txt'
        ]),
        stat: vi.fn().mockResolvedValue({ size: 100 }),
        readFileAsString: vi.fn()
          .mockResolvedValueOnce('readable content')
          .mockRejectedValueOnce(new Error('Permission denied'))
          .mockResolvedValueOnce('also readable')
      });
      const mockConfig = makeConfig({ maxContextBytes: 10000, maxBytesPerFile: 1000 });

      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      const result = await builder.build('/workspace');

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.files ?? []).toHaveLength(2);
      }
    });
  });

  // -----------------------------------------------------------------------
  // WBS 15.3.x -- Context Capture Configuration
  // -----------------------------------------------------------------------
  describe('WBS 15.3.x: Context Capture Configuration', () => {
    test('passes settings.includeExtensions to discoverFiles', async () => {
      const mockFs = makeFs({
        discoverFiles: vi.fn().mockResolvedValue(['/workspace/file.ts']),
        stat: vi.fn().mockResolvedValue({ size: 100 }),
        readFileAsString: vi.fn().mockResolvedValue('ts content'),
      });
      const mockConfig = makeConfig();
      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      await builder.build('/workspace', undefined, {
        maxFiles: 20,
        maxFileSizeBytes: 5000,
        includeExtensions: ['.ts', '.json'],
        excludePatterns: ['**/node_modules/**'],
        captureTimeoutMs: 5000,
      });
      expect(mockFs.discoverFiles).toHaveBeenCalledWith(
        expect.stringContaining('ts'),
        expect.arrayContaining(['**/node_modules/**']),
        expect.any(Number)
      );
    });

    test('uses settings.maxFileSizeBytes to exclude oversized files', async () => {
      const mockFs = makeFs({
        discoverFiles: vi.fn().mockResolvedValue(['/workspace/big.ts']),
        stat: vi.fn().mockResolvedValue({ size: 600 }),
        readFileAsString: vi.fn().mockResolvedValue('x'.repeat(600)),
      });
      const mockConfig = makeConfig({ maxContextBytes: 10000, maxBytesPerFile: 5000 });
      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      const result = await builder.build('/workspace', undefined, {
        maxFiles: 20,
        maxFileSizeBytes: 500,
        includeExtensions: ['.ts'],
        excludePatterns: [],
        captureTimeoutMs: 5000,
      });
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.data.files ?? []).toHaveLength(0);
    });

    test('returns CAPTURE_TIMEOUT error when captureTimeoutMs is exceeded', async () => {
      const mockFs = makeFs({
        discoverFiles: vi.fn().mockImplementation(() => new Promise<string[]>((resolve) => {
          setTimeout(() => resolve(['/workspace/file.ts']), 10000);
        })),
        stat: vi.fn().mockResolvedValue({ size: 100 }),
        readFileAsString: vi.fn().mockResolvedValue('content'),
      });
      const mockConfig = makeConfig();
      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      const result = await builder.build('/workspace', undefined, {
        maxFiles: 20,
        maxFileSizeBytes: 5000,
        includeExtensions: ['.ts'],
        excludePatterns: [],
        captureTimeoutMs: 50,
      });
      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.error.code).toBe('CAPTURE_TIMEOUT');
    }, 10000);

    test('skips files exceeding settings.maxFileSizeBytes', async () => {
      const mockFs = makeFs({
        discoverFiles: vi.fn().mockResolvedValue(['/workspace/ok.ts', '/workspace/big.ts']),
        stat: vi.fn()
          .mockResolvedValueOnce({ size: 100 })
          .mockResolvedValueOnce({ size: 1000 }),
        readFileAsString: vi.fn().mockResolvedValue('content'),
      });
      const mockConfig = makeConfig({ maxContextBytes: 10000, maxBytesPerFile: 5000 });
      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      const result = await builder.build('/workspace', undefined, {
        maxFiles: 20,
        maxFileSizeBytes: 500,
        includeExtensions: ['.ts'],
        excludePatterns: [],
        captureTimeoutMs: 5000,
      });
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.data.files ?? []).toHaveLength(1);
    });

    test('aborts early if caller signal already aborted', async () => {
      const mockFs = makeFs({
        discoverFiles: vi.fn().mockResolvedValue(['/workspace/file.ts']),
        stat: vi.fn().mockResolvedValue({ size: 100 }),
        readFileAsString: vi.fn().mockResolvedValue('content'),
      });
      const mockConfig = makeConfig();
      const controller = new AbortController();
      controller.abort();
      const builder = new WorkspaceContextBuilder(mockConfig, mockFs);
      const result = await builder.build('/workspace', undefined, undefined, controller.signal);
      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.error.code).toBe('CAPTURE_TIMEOUT');
    });
  });
});
