import * as path from 'path';
import type { WorkspaceContextType } from '@ai-collab/protocol';
import type { ConfigManager } from '../config/config-manager.js';
import type { FilesystemPort } from './ports.js';
import type { CaptureResult } from '../types/context-capture.js';
import type { ContextCaptureSettings } from '../config/context-settings.js';
import { ErrorTracker } from './context-error-tracker.js';
import { withTimeout, TimeoutError } from '../utils/timeout-controller.js';

/**
 * Local type alias for WorkspaceFile.
 * The protocol package does not export WorkspaceFile as a standalone named type.
 * Access via WorkspaceContextType['files'] with NonNullable to handle the optional field.
 */
type WorkspaceFile = NonNullable<WorkspaceContextType['files']>[number];

/**
 * Workspace context builder.
 * Runs in extension host with injected filesystem port.
 * Implements deterministic truncation strategy.
 *
 * F-002 Fix: Does NOT populate metadata field (uses z.unknown()).
 * F-006 Fix: Uses injected FilesystemPort instead of direct vscode import.
 * F-007 Fix: Uses Buffer.byteLength for byte-safe truncation.
 *
 * WBS 15.2.x: Extended with file discovery, active-editor-first prioritization,
 * and new truncation strategy (active-editor-first + lexical sort for remaining files).
 *
 * WBS 15.3.x: Extended with optional ContextCaptureSettings parameter for configurable
 * include extensions, exclude patterns, file size cap, and capture timeout with
 * ErrorTracker integration for warning threshold detection.
 *
 * Deterministic: Same input -> same output
 * Testable: All I/O is injected via ports
 */
export class WorkspaceContextBuilder {
  constructor(
    private readonly config: ConfigManager,
    private readonly filesystem: FilesystemPort
  ) {}

  /**
   * Build workspace context by discovering, reading, and assembling files.
   *
   * WBS 15.2.x: Full orchestration of the three-phase capture pipeline:
   *   1. discoverFiles -- find matching files via FilesystemPort
   *   2. readFileContents -- read files with per-file size limits
   *   3. assembleContext -- sort and truncate with active-editor-first strategy
   *
   * WBS 15.3.x: Extended signature accepts optional ContextCaptureSettings and AbortSignal.
   *   - settings.includeExtensions used for file discovery filtering
   *   - settings.excludePatterns used for file discovery exclusion
   *   - settings.maxFileSizeBytes used as per-file size cap (overrides config getter)
   *   - settings.captureTimeoutMs enforced via withTimeout()
   *   - caller AbortSignal checked at entry point
   *   - ErrorTracker accumulates per-file errors for warning threshold detection
   *
   * Truncation strategy (WBS 15.2.4):
   *   - Active editor file placed first (regardless of lexical order)
   *   - Remaining files sorted lexically
   *   - Files removed from lexical tail if total size exceeds limit
   *   - Active editor file preserved during truncation
   *
   * F-002: WorkspaceContext.metadata is always left undefined.
   * F-007: Uses byte-safe slicing, not character slicing.
   * Deterministic: Same input -> same output
   */
  async build(
    workspaceRoot: string,
    activeEditorPath?: string,
    settings?: ContextCaptureSettings,
    signal?: AbortSignal
  ): Promise<CaptureResult<WorkspaceContextType>> {
    if (!workspaceRoot) {
      return {
        ok: false,
        error: { code: 'NO_WORKSPACE', message: 'No workspace root provided' }
      };
    }

    // Abort early if caller signal already fired.
    if (signal?.aborted) {
      return {
        ok: false,
        error: { code: 'CAPTURE_TIMEOUT', message: 'Context capture aborted before start' }
      };
    }

    const maxBytesPerFile = settings?.maxFileSizeBytes ?? this.config.getMaxBytesPerFile();
    const captureTimeoutMs = settings?.captureTimeoutMs ?? 5000;
    const errorTracker = new ErrorTracker();

    try {
      return await withTimeout(async (timeoutSignal) => {
        // Step 1: Discover files (using settings for include extensions and exclude patterns)
        const discoveryResult = await this.discoverFiles(workspaceRoot, settings);
        if (!discoveryResult.ok) return discoveryResult;

        // Step 2: Read file contents (with per-file size limits and error tracking)
        const readResult = await this.readFileContentsWithTracking(
          discoveryResult.data,
          workspaceRoot,
          maxBytesPerFile,
          errorTracker,
          timeoutSignal
        );

        // Step 3: Assemble context in priority order
        const { context, metadata } = this.assembleContext(
          readResult.files,
          activeEditorPath,
          workspaceRoot
        );

        // Thread filesHitCap from reading phase into metadata
        return {
          ok: true,
          data: context,
          metadata: {
            totalFilesDiscovered: discoveryResult.data.length,
            filesIncluded: metadata.includedFiles,
            filesExcluded: readResult.excluded,
            filesHitCap: readResult.filesHitCap,
            capturedAt: new Date().toISOString(),
            errorTracker
          }
        } as CaptureResult<WorkspaceContextType>;
      }, captureTimeoutMs);
    } catch (err) {
      if (err instanceof TimeoutError) {
        return {
          ok: false,
          error: { code: 'CAPTURE_TIMEOUT', message: err.message }
        };
      }
      return {
        ok: false,
        error: { code: 'FILE_READ_ERROR', message: String(err) }
      };
    }
  }

  /**
   * Discover files using the injected FilesystemPort.
   * Uses settings-provided include extensions and exclude patterns if available;
   * falls back to hardcoded defaults. (WBS 15.3.x configuration integration)
   */
  private async discoverFiles(
    workspaceRoot: string,
    settings?: ContextCaptureSettings
  ): Promise<CaptureResult<string[]>> {
    // Use settings-provided extension list or fall back to defaults (WBS 15.3.x)
    const includeExtensions = settings?.includeExtensions ?? ['.ts', '.tsx', '.js', '.jsx', '.json', '.md', '.py', '.rs', '.go'];
    const includePattern = `**/*.{${includeExtensions.map(e => e.slice(1)).join(',')}}`;

    // Use settings-provided exclude patterns or fall back to defaults (WBS 15.3.x)
    const excludePatterns = settings?.excludePatterns ?? ['**/node_modules/**', '**/dist/**', '**/.git/**', '**/out/**'];

    // Limit discovery to 2x maxContextFiles for prioritization headroom
    const maxFiles = (settings?.maxFiles ?? this.config.getMaxContextFiles()) * 2;

    try {
      const filePaths = await this.filesystem.discoverFiles(
        includePattern,
        excludePatterns,
        maxFiles
      );

      // Log file count (service layer uses console.info, not outputChannel)
      console.info(`Discovered ${filePaths.length} files for context capture`);

      return { ok: true, data: filePaths };
    } catch (err) {
      return {
        ok: false,
        error: { code: 'FILE_DISCOVERY_FAILED', message: String(err) }
      };
    }
  }

  /**
   * Read file contents with ErrorTracker integration (WBS 15.3.x).
   * Sets total files on errorTracker, then delegates to readFileContents.
   */
  private async readFileContentsWithTracking(
    filePaths: string[],
    workspaceRoot: string,
    maxBytesPerFile: number,
    errorTracker: ErrorTracker,
    signal?: AbortSignal
  ): Promise<{ files: WorkspaceFile[]; excluded: number; filesHitCap: number }> {
    errorTracker.setTotalFiles(filePaths.length);
    return this.readFileContents(filePaths, workspaceRoot, maxBytesPerFile, signal, errorTracker);
  }

  /**
   * Read file contents for all discovered paths.
   * Skips files larger than maxBytesPerFile.
   * Skips files that cannot be read (binary, permission errors, etc.).
   * Returns partial results -- does not fail if some files succeed.
   *
   * Service-layer contract: uses this.filesystem.readFileAsString (not workspace.openTextDocument).
   * Uses path.relative (not workspace.asRelativePath).
   */
  private async readFileContents(
    filePaths: string[],
    workspaceRoot: string,
    maxBytesPerFile: number,
    signal?: AbortSignal,
    errorTracker?: ErrorTracker
  ): Promise<{ files: WorkspaceFile[]; excluded: number; filesHitCap: number }> {
    const files: WorkspaceFile[] = [];
    const errors: string[] = [];
    let filesHitCap = 0;

    for (const filePath of filePaths) {
      // Respect abort signal if provided
      if (signal?.aborted) {
        break;
      }

      try {
        // Check file size before reading (use FilesystemPort.stat)
        const stat = await this.filesystem.stat(filePath);
        if (stat.size > maxBytesPerFile) {
          const sizeError = new Error(`File too large: ${stat.size} bytes (max ${maxBytesPerFile} bytes)`);
          errorTracker?.trackError(filePath, sizeError);
          errors.push(`Skipped large file: ${filePath} (${stat.size} bytes)`);
          continue;
        }

        // Read file content via FilesystemPort.
        // Port contract: open-editor content first (unsaved-safe), disk fallback otherwise.
        const fullContent = await this.filesystem.readFileAsString(filePath);

        // Apply per-file byte cap (F-007: byte-safe truncation)
        const content = this.truncateToByteLimit(fullContent, maxBytesPerFile);
        const fullBytes = Buffer.byteLength(fullContent, 'utf-8');
        if (fullBytes > maxBytesPerFile) {
          filesHitCap++;
        }

        // Compute relative path using Node.js built-in (not workspace.asRelativePath)
        const relativePath = path.relative(workspaceRoot, filePath);

        // Infer language from extension (always provide a fallback of 'plaintext')
        const language = this.inferLanguage(filePath);

        const file: WorkspaceFile = {
          path: relativePath,
          language,
          content
        };

        files.push(file);
      } catch (err) {
        // Binary files, encoding errors, or permission errors
        const captureErr = err instanceof Error ? err : new Error(String(err));
        errorTracker?.trackError(filePath, captureErr);
        errors.push(`Skipped unreadable file: ${filePath}`);
      }
    }

    // Log warnings for skipped files (service layer uses console.warn, not outputChannel)
    if (errors.length > 0) {
      console.warn(`Skipped ${errors.length} files during content reading`);
    }

    return { files, excluded: errors.length, filesHitCap };
  }

  /**
   * Assemble context with active-editor-first prioritization.
   * Replaces previous smallest-file-first strategy (WBS 15.2.4).
   *
   * Strategy:
   *   1. Place active editor file first (by absolute path match)
   *   2. Sort remaining files lexically by relative path
   *   3. Truncate from the lexical tail if total size exceeds limit
   *   4. Active editor file is always preserved during truncation
   *
   * F-002: WorkspaceContext.metadata is always left undefined.
   */
  private assembleContext(
    discoveredFiles: WorkspaceFile[],
    activeEditorPath: string | undefined,
    workspaceRoot: string
  ): { context: WorkspaceContextType; metadata: ContextBuildMetadata } {
    let files: WorkspaceFile[] = [...discoveredFiles];

    // Determine which file (if any) is the active editor file (by absolute path match).
    // activeEditorPath is passed in from the view layer -- no VS Code API calls here.
    let activeFile: WorkspaceFile | undefined;
    if (activeEditorPath) {
      activeFile = files.find(
        f =>
          path.resolve(f.path) === activeEditorPath ||
          path.resolve(workspaceRoot, f.path) === activeEditorPath
      );
      if (activeFile) {
        files = files.filter(f => f !== activeFile);
      }
    }

    // Deterministic ordering: active editor first, then lexical sort for remaining.
    // This replaces the previous smallest-file-first strategy.
    const sorted: WorkspaceFile[] = [
      ...(activeFile ? [activeFile] : []),
      ...files.sort((a, b) => a.path.localeCompare(b.path))
    ];

    // Byte-safe total calculation (F-007)
    let totalBytes = sorted.reduce(
      (sum, f) => sum + Buffer.byteLength(f.content, 'utf8'),
      0
    );

    // Truncate if exceeds configured context size cap.
    // Removes from lexical tail; active editor file is preserved (it is first in array).
    const sizeLimit = this.config.getMaxContextBytes();
    const excludedPaths: string[] = [];
    if (totalBytes > sizeLimit) {
      while (totalBytes > sizeLimit && sorted.length > (activeFile ? 1 : 0)) {
        const removed = sorted.pop()!;
        totalBytes -= Buffer.byteLength(removed.content, 'utf8');
        excludedPaths.push(removed.path);
      }
    }

    // Log summary (service layer uses console.info, not outputChannel)
    console.info(
      `Context assembled: ${sorted.length} files, ${totalBytes} bytes` +
      (excludedPaths.length > 0 ? `, ${excludedPaths.length} files truncated` : '')
    );

    // Return protocol-compliant context.
    // F-002: WorkspaceContext.metadata is always left undefined -- do NOT set it.
    // Truncation/exclusion state is carried in the ContextBuildMetadata side-channel only.
    const context: WorkspaceContextType = {
      files: sorted
      // metadata: intentionally omitted (F-002 preserved)
    };

    const captureMetadata: ContextBuildMetadata = {
      totalFiles: discoveredFiles.length,
      includedFiles: sorted.length,
      excludedFiles: excludedPaths.length,
      excludedPaths,
      totalBytes,
      maxContextBytes: sizeLimit,
      truncated: excludedPaths.length > 0,
      perFileCap: this.config.getMaxBytesPerFile(),
      filesHitCap: 0 // Populated by build() from readFileContents result
    };

    return { context, metadata: captureMetadata };
  }

  /**
   * F-007 Fix: Byte-safe truncation.
   * Truncates string to fit within byte limit when encoded as UTF-8.
   * Avoids splitting multi-byte characters.
   */
  private truncateToByteLimit(content: string, maxBytes: number): string {
    const fullBytes = Buffer.byteLength(content, 'utf-8');

    if (fullBytes <= maxBytes) {
      return content;
    }

    // Binary search for largest substring that fits
    let left = 0;
    let right = content.length;
    let result = '';

    while (left <= right) {
      const mid = Math.floor((left + right) / 2);
      const substr = content.slice(0, mid);
      const bytes = Buffer.byteLength(substr, 'utf-8');

      if (bytes <= maxBytes) {
        result = substr;
        left = mid + 1;
      } else {
        right = mid - 1;
      }
    }

    return result;
  }

  private inferLanguage(filePath: string): string {
    const ext = path.extname(filePath).slice(1).toLowerCase();
    const languageMap: Record<string, string> = {
      'ts': 'typescript',
      'js': 'javascript',
      'tsx': 'typescriptreact',
      'jsx': 'javascriptreact',
      'py': 'python',
      'md': 'markdown',
      'json': 'json',
      'html': 'html',
      'css': 'css',
      'go': 'go',
      'rs': 'rust',
      'java': 'java',
      'cpp': 'cpp',
      'c': 'c',
      'sh': 'shell'
    };
    return languageMap[ext] || 'plaintext';
  }
}

export interface ContextBuildMetadata {
  totalFiles: number;
  includedFiles: number;
  excludedFiles: number;
  excludedPaths: string[];
  totalBytes: number;
  maxContextBytes: number;
  truncated: boolean;
  perFileCap: number;
  filesHitCap: number;
}
