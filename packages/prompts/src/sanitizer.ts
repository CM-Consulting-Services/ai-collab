import type { PromptContext, WorkspaceFile, SanitizeOptions } from './types.js';

/** Default maximum bytes per individual file content */
const DEFAULT_MAX_FILE_BYTES = 50_000; // 50KB

/** Default maximum total bytes across all file contents */
const DEFAULT_MAX_TOTAL_BYTES = 500_000; // 500KB

/** Truncation marker appended when file content is trimmed */
const TRUNCATION_MARKER = '\n[TRUNCATED]';

/**
 * Portable UTF-8 byte length calculation.
 * Prefers TextEncoder when available; falls back to manual counting.
 */
function utf8ByteLength(s: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(s).length;
  }
  let bytes = 0;
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code <= 0x7f) bytes += 1;
    else if (code <= 0x7ff) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i += 1;
    } else bytes += 3;
  }
  return bytes;
}

/** Byte length of TRUNCATION_MARKER, cached to avoid recomputation */
const MARKER_BYTES = utf8ByteLength(TRUNCATION_MARKER);

/**
 * Truncate a string to fit within the given byte limit, including the
 * truncation marker. The total output (content + marker) is guaranteed
 * to be <= maxBytes.
 *
 * If the content already fits within maxBytes, it is returned as-is
 * (no marker appended).
 */
function truncateToBytes(content: string, maxBytes: number): string {
  if (utf8ByteLength(content) <= maxBytes) {
    return content;
  }

  // Reserve space for the marker within the byte budget
  const contentBudget = maxBytes - MARKER_BYTES;
  if (contentBudget <= 0) {
    // Budget too small to fit any content + marker; return marker only
    return TRUNCATION_MARKER.slice(0, maxBytes);
  }

  // Approximate: start at contentBudget characters, refine downward
  let end = Math.min(content.length, contentBudget);
  while (end > 0 && utf8ByteLength(content.slice(0, end)) > contentBudget) {
    end = Math.floor(end * 0.9);
  }

  return content.slice(0, end) + TRUNCATION_MARKER;
}

/**
 * Detect binary content in a string.
 * Returns true if the content contains null bytes or common binary signatures.
 */
function isBinaryContent(content: string): boolean {
  // Check for null bytes
  if (content.includes('\0')) {
    return true;
  }

  // Check for common binary file signatures (magic bytes as string representations)
  // These are unlikely to appear in legitimate source code
  const binaryPatterns = [
    '\x89PNG',    // PNG
    'GIF87a',     // GIF
    'GIF89a',     // GIF
    '\xFF\xD8',   // JPEG
    'PK\x03\x04', // ZIP/JAR
    '\x7FELF',    // ELF
    '%PDF',       // PDF
  ];

  for (const pattern of binaryPatterns) {
    if (content.startsWith(pattern)) {
      return true;
    }
  }

  return false;
}

/**
 * Sanitize a single workspace file entry.
 * - Strips binary content (replaces with marker)
 * - Truncates oversized content
 */
function sanitizeFile(
  file: WorkspaceFile,
  maxFileBytes: number
): WorkspaceFile {
  // Strip binary content
  if (isBinaryContent(file.content)) {
    return {
      ...file,
      content: '[BINARY CONTENT REMOVED]',
    };
  }

  // Truncate oversized content
  const truncated = truncateToBytes(file.content, maxFileBytes);
  if (truncated !== file.content) {
    return {
      ...file,
      content: truncated,
    };
  }

  return file;
}

/**
 * Sanitize prompt context for structural compliance (size and shape).
 *
 * This function performs:
 * 1. Per-file: Strip binary content markers (null bytes, binary signatures)
 * 2. Per-file: Truncate excessively long file contents
 * 3. Total: Enforce maximum total context length across all files
 *
 * This is structural sanitization only. Security redaction (secret detection
 * and replacement) is handled by the redaction service in Phase 9 (WBS 9.1.1).
 *
 * Returns a new PromptContext object; does not mutate the input.
 *
 * @param context - The prompt context to sanitize
 * @param options - Optional size limit overrides
 * @returns A sanitized copy of the prompt context
 */
export function sanitizeContext(
  context: PromptContext,
  options?: SanitizeOptions
): PromptContext {
  const maxFileBytes = options?.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES;
  const maxTotalBytes = options?.maxTotalBytes ?? DEFAULT_MAX_TOTAL_BYTES;

  // Phase 1: Per-file sanitization (binary strip + individual truncation)
  const sanitizedFiles: WorkspaceFile[] = context.workspace.files.map(
    (file) => sanitizeFile(file, maxFileBytes)
  );

  // Phase 2: Total context enforcement
  let totalBytes = 0;
  const boundedFiles: WorkspaceFile[] = [];

  for (const file of sanitizedFiles) {
    const fileBytes = utf8ByteLength(file.content);
    if (totalBytes + fileBytes > maxTotalBytes) {
      // Truncate this file to fit within remaining budget
      const remainingBytes = maxTotalBytes - totalBytes;
      if (remainingBytes > 100) {
        // Only include if meaningful content can fit
        boundedFiles.push({
          ...file,
          content: truncateToBytes(file.content, remainingBytes),
        });
      }
      // Skip remaining files
      break;
    }
    totalBytes += fileBytes;
    boundedFiles.push(file);
  }

  return {
    ...context,
    workspace: {
      ...context.workspace,
      files: boundedFiles,
    },
  };
}
