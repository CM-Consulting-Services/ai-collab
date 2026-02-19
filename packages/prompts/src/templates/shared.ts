const MAX_CONTENT_BYTES = 32768; // 32KB per artifact body or file content

/**
 * Truncate content with explicit marker if it exceeds the byte limit.
 * Prevents context window exhaustion from large artifacts or files.
 * Real sanitization is 7.3.4 scope; this is a safety net.
 */
export function truncateContent(content: string, maxBytes = MAX_CONTENT_BYTES): string {
  const encoder = new TextEncoder();
  const bytes = encoder.encode(content);
  if (bytes.length <= maxBytes) return content;
  const truncated = new TextDecoder().decode(bytes.slice(0, maxBytes));
  return `${truncated}\n[TRUNCATED: ${bytes.length - maxBytes} bytes omitted]`;
}

/**
 * Format field descriptions from a SchemaDescription for inclusion in system prompts.
 */
export function formatFieldDescriptions(schema: { fields: readonly { path: string; type: string; required: boolean; constraints: readonly string[] }[] }): string {
  const lines: string[] = [];
  for (const field of schema.fields) {
    const req = field.required ? 'REQUIRED' : 'optional';
    const constraints = field.constraints.length > 0
      ? ` [${field.constraints.join('; ')}]`
      : '';
    lines.push(`- ${field.path} (${field.type}, ${req})${constraints}`);
  }
  return lines.join('\n');
}

/**
 * Render workspace files using neutral delimiters (not markdown fenced blocks)
 * to reduce accidental instruction-following by models.
 */
export function renderWorkspaceFiles(files: readonly { path: string; content: string; language?: string }[]): string {
  const parts: string[] = [];
  for (const file of files) {
    const langSuffix = file.language ? ` language=${file.language}` : '';
    parts.push(`BEGIN_FILE path=${file.path}${langSuffix}\n${truncateContent(file.content)}\nEND_FILE`);
  }
  return parts.join('\n\n');
}

/**
 * Render an artifact body as truncated JSON.
 */
export function renderArtifactBody(content: Record<string, unknown>): string {
  return truncateContent(JSON.stringify(content, null, 2));
}
