/**
 * Tests for verification-output-buffer.ts — bounded output capture.
 *
 * Coverage requirements (plan §C):
 * - Output bounds enforced at 50,000 characters per stream
 * - Truncated output sets truncated: true
 * - Non-truncated output leaves truncated: false
 * - Append semantics: character-level, not byte-level
 *
 * UF-17.2-2: Output truncation policy — bounded capture with truncation metadata.
 */
import { describe, test, expect } from 'vitest';
import {
  OUTPUT_CHAR_LIMIT,
  createOutputBuffer,
  appendChunk,
  finalizeBuffer,
} from './verification-output-buffer.js';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

describe('OUTPUT_CHAR_LIMIT', () => {
  test('is exactly 50,000', () => {
    expect(OUTPUT_CHAR_LIMIT).toBe(50_000);
  });
});

// ---------------------------------------------------------------------------
// createOutputBuffer
// ---------------------------------------------------------------------------

describe('createOutputBuffer', () => {
  test('creates empty buffer with truncated=false', () => {
    const buf = createOutputBuffer();
    expect(buf.content).toBe('');
    expect(buf.truncated).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// appendChunk — no truncation
// ---------------------------------------------------------------------------

describe('appendChunk — within limit', () => {
  test('appends a small chunk to an empty buffer', () => {
    const buf = appendChunk(createOutputBuffer(), 'hello');
    expect(buf.content).toBe('hello');
    expect(buf.truncated).toBe(false);
  });

  test('appends multiple chunks sequentially', () => {
    let buf = createOutputBuffer();
    buf = appendChunk(buf, 'foo');
    buf = appendChunk(buf, 'bar');
    buf = appendChunk(buf, 'baz');
    expect(buf.content).toBe('foobarbaz');
    expect(buf.truncated).toBe(false);
  });

  test('appends chunk that fills buffer exactly to the limit', () => {
    const chunk = 'a'.repeat(OUTPUT_CHAR_LIMIT);
    const buf = appendChunk(createOutputBuffer(), chunk);
    expect(buf.content.length).toBe(OUTPUT_CHAR_LIMIT);
    expect(buf.truncated).toBe(false);
  });

  test('appending empty string is a no-op', () => {
    const buf = appendChunk(createOutputBuffer(), '');
    expect(buf.content).toBe('');
    expect(buf.truncated).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// appendChunk — truncation
// ---------------------------------------------------------------------------

describe('appendChunk — truncation enforcement', () => {
  test('chunk that exceeds limit is truncated at character boundary', () => {
    const over = 'x'.repeat(OUTPUT_CHAR_LIMIT + 100);
    const buf = appendChunk(createOutputBuffer(), over);
    expect(buf.content.length).toBe(OUTPUT_CHAR_LIMIT);
    expect(buf.truncated).toBe(true);
  });

  test('chunk that exactly hits limit is NOT truncated', () => {
    const exactly = 'y'.repeat(OUTPUT_CHAR_LIMIT);
    const buf = appendChunk(createOutputBuffer(), exactly);
    expect(buf.content.length).toBe(OUTPUT_CHAR_LIMIT);
    expect(buf.truncated).toBe(false);
  });

  test('chunk that would exceed limit by 1 char is truncated', () => {
    const overByOne = 'z'.repeat(OUTPUT_CHAR_LIMIT + 1);
    const buf = appendChunk(createOutputBuffer(), overByOne);
    expect(buf.content.length).toBe(OUTPUT_CHAR_LIMIT);
    expect(buf.truncated).toBe(true);
  });

  test('buffer already at limit — subsequent chunk is fully discarded', () => {
    const full = appendChunk(createOutputBuffer(), 'a'.repeat(OUTPUT_CHAR_LIMIT));
    expect(full.truncated).toBe(false);

    const afterMore = appendChunk(full, 'extra content');
    expect(afterMore.content.length).toBe(OUTPUT_CHAR_LIMIT);
    expect(afterMore.truncated).toBe(true);
    // Content unchanged
    expect(afterMore.content).toBe(full.content);
  });

  test('buffer already truncated — truncated flag stays true on further appends', () => {
    const over = appendChunk(createOutputBuffer(), 'a'.repeat(OUTPUT_CHAR_LIMIT + 1));
    expect(over.truncated).toBe(true);

    const again = appendChunk(over, 'more');
    expect(again.truncated).toBe(true);
  });

  test('partial chunks filling buffer: last chunk partially accepted', () => {
    // First chunk fills 49,990 chars
    let buf = appendChunk(createOutputBuffer(), 'a'.repeat(49_990));
    expect(buf.content.length).toBe(49_990);
    expect(buf.truncated).toBe(false);

    // Second chunk of 20 chars — only first 10 fit
    buf = appendChunk(buf, 'b'.repeat(20));
    expect(buf.content.length).toBe(OUTPUT_CHAR_LIMIT);
    expect(buf.truncated).toBe(true);
    // The accepted portion is 'b'.repeat(10) appended to the 49,990 'a's
    expect(buf.content.slice(49_990)).toBe('b'.repeat(10));
  });

  test('large output stress test — 200k char input truncated to 50k', () => {
    const huge = 'X'.repeat(200_000);
    const buf = appendChunk(createOutputBuffer(), huge);
    expect(buf.content.length).toBe(OUTPUT_CHAR_LIMIT);
    expect(buf.truncated).toBe(true);
    // All retained chars are 'X'
    expect(buf.content).toBe('X'.repeat(OUTPUT_CHAR_LIMIT));
  });
});

// ---------------------------------------------------------------------------
// finalizeBuffer
// ---------------------------------------------------------------------------

describe('finalizeBuffer', () => {
  test('returns value and truncated=false for non-truncated buffer', () => {
    const buf = appendChunk(createOutputBuffer(), 'hello world');
    const result = finalizeBuffer(buf);
    expect(result.value).toBe('hello world');
    expect(result.truncated).toBe(false);
  });

  test('returns value and truncated=true for truncated buffer', () => {
    const buf = appendChunk(createOutputBuffer(), 'a'.repeat(OUTPUT_CHAR_LIMIT + 5));
    const result = finalizeBuffer(buf);
    expect(result.value.length).toBe(OUTPUT_CHAR_LIMIT);
    expect(result.truncated).toBe(true);
  });

  test('finalize empty buffer returns empty string and truncated=false', () => {
    const result = finalizeBuffer(createOutputBuffer());
    expect(result.value).toBe('');
    expect(result.truncated).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Schema alignment check (schema uses z.string().max(50000))
// ---------------------------------------------------------------------------

describe('schema alignment', () => {
  test('finalized buffer content never exceeds schema max (50,000 chars)', () => {
    // Simulate: 5 chunks of 15,000 chars each (total 75,000)
    let buf = createOutputBuffer();
    for (let i = 0; i < 5; i++) {
      buf = appendChunk(buf, 'a'.repeat(15_000));
    }
    const result = finalizeBuffer(buf);
    expect(result.value.length).toBeLessThanOrEqual(50_000);
    expect(result.truncated).toBe(true);
  });
});
