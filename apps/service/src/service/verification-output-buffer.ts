/**
 * Bounded output capture for verification run stdout/stderr streams.
 *
 * Enforces a 50,000-character limit per stream per command. Truncation is
 * measured in Unicode code points (characters), consistent with Zod's
 * z.string().max(50000) behavior. When output exceeds the limit, the buffer
 * retains the first 50,000 characters and sets truncated=true.
 *
 * Law 2: Raw process output (bytes from stdout/stderr) is translated into
 *         bounded, schema-valid CommandOutput domain objects at the runner
 *         boundary. No raw process output crosses the runner boundary
 *         untranslated.
 * Law 4: Truncation is deterministic and always produces schema-valid output.
 *
 * UF-17.2-2: Output truncation policy — bounded capture with truncation metadata.
 */

/** Maximum number of characters captured per stream. */
export const OUTPUT_CHAR_LIMIT = 50_000;

/**
 * A bounded output buffer for a single stream (stdout or stderr).
 * Accumulates chunks up to OUTPUT_CHAR_LIMIT characters. Further chunks
 * after the limit is reached are discarded and truncated is set to true.
 */
export interface OutputBuffer {
  /** Accumulated captured characters (at most OUTPUT_CHAR_LIMIT). */
  readonly content: string;
  /** True if any chunk was discarded due to the character limit. */
  readonly truncated: boolean;
}

/**
 * Create a new, empty OutputBuffer.
 */
export function createOutputBuffer(): OutputBuffer {
  return { content: '', truncated: false };
}

/**
 * Append a chunk to the output buffer, enforcing the character limit.
 *
 * If the buffer is already at the limit, the chunk is discarded entirely
 * and truncated is set to true. If the chunk would push the buffer over
 * the limit, only the characters up to the limit are retained.
 *
 * @param buffer  The current buffer state.
 * @param chunk   A string chunk to append.
 * @returns       A new buffer with the chunk applied.
 */
export function appendChunk(buffer: OutputBuffer, chunk: string): OutputBuffer {
  if (buffer.content.length >= OUTPUT_CHAR_LIMIT) {
    // Already at limit — discard entire chunk.
    return { content: buffer.content, truncated: true };
  }

  const remaining = OUTPUT_CHAR_LIMIT - buffer.content.length;

  if (chunk.length <= remaining) {
    // Chunk fits entirely — no truncation.
    return { content: buffer.content + chunk, truncated: buffer.truncated };
  }

  // Chunk exceeds remaining capacity — truncate at the character boundary.
  const accepted = chunk.slice(0, remaining);
  return { content: buffer.content + accepted, truncated: true };
}

/**
 * Finalize the buffer and return the captured string and whether it was
 * truncated. The returned values are safe to assign to RunResult.outputs[]
 * fields (stdout/stderr/truncated).
 *
 * @param buffer  The completed output buffer.
 * @returns       Object with `value` (the captured string) and `truncated`
 *                (true if any content was discarded due to the character limit).
 */
export function finalizeBuffer(buffer: OutputBuffer): { readonly value: string; readonly truncated: boolean } {
  return { value: buffer.content, truncated: buffer.truncated };
}
