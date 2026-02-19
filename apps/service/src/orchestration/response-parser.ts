// apps/service/src/orchestration/response-parser.ts

import type { ArtifactType } from '@ai-collab/protocol';
import type { ParseResult, ParsedModelResponse } from './types.js';

/**
 * Parse raw model response text into structured artifact data.
 * Supports:
 * - Direct JSON responses
 * - Markdown-wrapped JSON (case-insensitive: ```json, ```JSON, ```Json)
 * - Unlabeled code blocks (```)
 * - JSON embedded in text (extracts first valid JSON object)
 *
 * @param response - Raw model response string
 * @param artifactType - Expected artifact type (for metadata)
 * @returns ParseResult with parsed data or error message
 */
export function parseModelResponse(
  response: string,
  artifactType: ArtifactType
): ParseResult {
  // Strategy 1: Try direct JSON parse
  const directJson = tryParseJson(response);
  if (directJson !== null) {
    return { ok: true, data: { artifactType, payload: directJson } };
  }

  // Strategy 2: Extract from labeled markdown fences (case-insensitive)
  const labeledExtracted = extractJsonFromLabeledFence(response);
  if (labeledExtracted !== null) {
    const fencedJson = tryParseJson(labeledExtracted);
    if (fencedJson !== null) {
      return { ok: true, data: { artifactType, payload: fencedJson } };
    }
  }

  // Strategy 3: Extract from unlabeled markdown fences
  const unlabeledExtracted = extractJsonFromUnlabeledFence(response);
  if (unlabeledExtracted !== null) {
    const unlabeledJson = tryParseJson(unlabeledExtracted);
    if (unlabeledJson !== null) {
      return { ok: true, data: { artifactType, payload: unlabeledJson } };
    }
  }

  // Strategy 4: Find JSON object in text (extract substring between { and })
  const embeddedJson = extractJsonFromText(response);
  if (embeddedJson !== null) {
    const textJson = tryParseJson(embeddedJson);
    if (textJson !== null) {
      return { ok: true, data: { artifactType, payload: textJson } };
    }
  }

  // Failure: No valid JSON found
  return {
    ok: false,
    error: `Model response is not valid JSON and does not contain extractable JSON`,
  };
}

/** Try parsing JSON, return object or null */
function tryParseJson(text: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(text.trim());
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

/** Extract content between labeled markdown fences (case-insensitive) */
function extractJsonFromLabeledFence(text: string): string | null {
  // Match ```json or ```JSON or ```Json (case-insensitive)
  const match = /```json\s*([\s\S]*?)\s*```/i.exec(text);
  return match ? match[1] : null;
}

/** Extract content between unlabeled markdown fences */
function extractJsonFromUnlabeledFence(text: string): string | null {
  // Match ``` without a language label
  const match = /```\s*([\s\S]*?)\s*```/.exec(text);
  return match ? match[1] : null;
}

/** Extract first JSON object from text (finds outermost {...}) */
function extractJsonFromText(text: string): string | null {
  const start = text.indexOf('{');
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escape = false;

  for (let i = start; i < text.length; i++) {
    const char = text[i];

    if (escape) {
      escape = false;
      continue;
    }

    if (char === '\\') {
      escape = true;
      continue;
    }

    if (char === '"') {
      inString = !inString;
      continue;
    }

    if (inString) continue;

    if (char === '{') {
      depth++;
    } else if (char === '}') {
      depth--;
      if (depth === 0) {
        return text.substring(start, i + 1);
      }
    }
  }

  return null;
}
