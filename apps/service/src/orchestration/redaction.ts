// apps/service/src/orchestration/redaction.ts

import type { WorkspaceFile } from '@ai-collab/prompts';
import type {
  RedactionPattern,
  RedactionOptions,
  RedactionResult,
} from './types.js';

/** Marker used to replace detected secrets */
const REDACTION_MARKER = '[REDACTED]';

/**
 * Default redaction patterns for common secret formats.
 *
 * These patterns target high-confidence secret formats with minimum length
 * constraints to minimize false positives on legitimate code content.
 *
 * Patterns bias toward:
 * - Known prefixes (sk-ant-, AKIA, ghp_)
 * - Structured formats (connection strings, PEM blocks)
 * - Minimum value length (16+ characters after prefix/assignment)
 *
 * Defense-in-depth: redaction is best-effort; WorkspaceFile.redacted flag
 * signals the pipeline ran, not that all secrets are guaranteed removed.
 */
export const DEFAULT_REDACTION_PATTERNS: readonly RedactionPattern[] = [
  // AWS Access Key IDs (AKIA/ASIA prefix, 20 alphanumeric chars)
  {
    name: 'aws-access-key',
    pattern: /(?:AKIA|ASIA)[A-Z0-9]{16}/g,
  },
  // AWS Secret Access Keys (40 base64-ish chars after known assignment patterns)
  {
    name: 'aws-secret-key',
    pattern:
      /(?:aws_secret_access_key|AWS_SECRET_ACCESS_KEY)\s*[=:]\s*['"]?[A-Za-z0-9/+=]{40}['"]?/g,
  },
  // Anthropic API keys (sk-ant- prefix, 20+ chars)
  {
    name: 'anthropic-api-key',
    pattern: /sk-ant-[A-Za-z0-9_-]{20,}/g,
  },
  // OpenAI API keys (sk- prefix not followed by ant-, 40+ chars)
  {
    name: 'openai-api-key',
    pattern: /sk-(?!ant-)[A-Za-z0-9]{40,}/g,
  },
  // Generic Bearer tokens in authorization headers (20+ chars)
  {
    name: 'bearer-token',
    pattern: /Bearer\s+[A-Za-z0-9._~+/=-]{20,}/g,
  },
  // Connection strings (various database URL formats with credentials)
  {
    name: 'connection-string',
    pattern:
      /(?:mongodb|postgres|postgresql|mysql|redis|amqp|amqps):\/\/[^:\/]+:([^\s'"]){8,}@[^\s'"]+/g,
  },
  // Passwords in URIs (user:password@host pattern, 8+ char password)
  {
    name: 'uri-password',
    pattern: /(?:https?|ftp):\/\/[^:]+:[^@]{8,}@[^\s'"]+/g,
  },
  // PEM private keys (full block with headers)
  {
    name: 'private-key-pem',
    pattern:
      /-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/g,
  },
  // GitHub personal access tokens (ghp_, gho_, ghs_, ghr_ prefixes, 36+ chars)
  {
    name: 'github-token',
    pattern: /gh[posh]_[A-Za-z0-9_]{36,}/g,
  },
  // Generic API key assignments with minimum 20-char value
  // (Excludes short test placeholders like "test-secret-123")
  {
    name: 'api-key-assignment',
    pattern:
      /(?:api_key|apikey|api-key|API_KEY|APIKEY)\s*[=:]\s*['"](?!test-|YOUR_|REPLACE_)[A-Za-z0-9_-]{20,}['"]/gi,
  },
  // Generic access token assignments with minimum 20-char value
  {
    name: 'access-token-assignment',
    pattern:
      /(?:access_token|accessToken|ACCESS_TOKEN)\s*[=:]\s*['"](?!test-|YOUR_|REPLACE_)[A-Za-z0-9._~+/=-]{20,}['"]/gi,
  },
];

/**
 * Apply redaction patterns to a single string, counting replacements.
 * Returns the redacted string and the number of replacements made.
 */
function redactString(
  content: string,
  patterns: readonly RedactionPattern[],
): { redacted: string; count: number } {
  let result = content;
  let totalCount = 0;

  for (const { pattern } of patterns) {
    // Create a new RegExp from the pattern to reset lastIndex
    const regex = new RegExp(pattern.source, pattern.flags);
    const matches = result.match(regex);
    if (matches) {
      totalCount += matches.length;
      result = result.replace(regex, REDACTION_MARKER);
    }
  }

  return { redacted: result, count: totalCount };
}

/**
 * Redact secrets from workspace file contents.
 *
 * This is a stateless, pure function. It scans each file's content against
 * high-confidence regex patterns and replaces matches with [REDACTED] markers.
 *
 * Patterns are biased toward known prefixes and structured formats with
 * minimum length constraints to reduce false positives on:
 * - Test fixtures ("test-secret-123")
 * - Placeholder text ("YOUR_API_KEY_HERE")
 * - Short prefix examples ("sk-")
 *
 * Relationship to sanitizeContext():
 * - sanitizeContext() in @ai-collab/prompts handles structural sanitization
 *   (binary stripping, per-file size enforcement).
 * - redactContext() handles security redaction (secret detection and replacement).
 * - The context builder (9.1.2) composes both: redaction first, then structural sanitization.
 *
 * @param files - Workspace files to scan for secrets
 * @param options - Optional custom patterns (replaces defaults if provided)
 * @returns RedactionResult with redacted files and total redaction count
 */
export function redactContext(
  files: readonly WorkspaceFile[],
  options?: RedactionOptions,
): RedactionResult {
  const patterns = options?.patterns ?? DEFAULT_REDACTION_PATTERNS;

  let totalRedactionCount = 0;
  const redactedFiles: WorkspaceFile[] = [];

  for (const file of files) {
    const { redacted, count } = redactString(file.content, patterns);
    totalRedactionCount += count;

    redactedFiles.push({
      ...file,
      content: redacted,
      redacted: true, // Signal that the redaction pipeline ran (UF-4)
    });
  }

  return {
    files: redactedFiles,
    redactionCount: totalRedactionCount,
  };
}
