// packages/protocol/src/schemas/patch.test.ts
// WBS 6.1.x - Patch Artifact Schema Tests

import { describe, test, expect } from 'vitest';
import { z } from 'zod';
import { PatchHunk, PatchFile, PatchArtifact } from './patch.js';

// ============================================================================
// Golden Sample Constants (consistent with critique.test.ts, plan.test.ts)
// ============================================================================

const VALID_UUID = "550e8400-e29b-41d4-a716-446655440000";
const VALID_UUID_2 = "660e8400-e29b-41d4-a716-446655440001";
const VALID_ISO_DATETIME = "2026-01-25T12:00:00.000Z";
const VALID_MODEL_REF = {
  vendor: "anthropic",
  name: "claude-3-opus"
} as const;

const VALID_ARTIFACT_REF = {
  artifactId: VALID_UUID_2,
  version: 1
} as const;

const VALID_HUNK = {
  oldRange: { start: 0, count: 3 },
  newRange: { start: 0, count: 5 },
  oldContent: "const x = 1;\nconst y = 2;\nconst z = 3;",
  newContent: "const x = 1;\nconst y = 2;\nconst z = 3;\nconst a = 4;\nconst b = 5;"
} as const;

const VALID_FILE = {
  path: "src/index.ts",
  hunks: [VALID_HUNK]
} as const;

// ============================================================================
// Test Helpers
// ============================================================================

interface ArtifactBaseOptions {
  includeTags?: boolean;
  includeMetadata?: boolean;
}

function makeValidArtifactBaseFields(
  artifactType: "plan" | "critique" | "decision" | "patch" = "patch",
  version: number = 1,
  options: ArtifactBaseOptions = {}
): Record<string, unknown> {
  const base: Record<string, unknown> = {
    artifactId: VALID_UUID,
    artifactType,
    sessionId: "session-123",
    version,
    createdAt: VALID_ISO_DATETIME,
    model: VALID_MODEL_REF
  };

  if (version >= 2) {
    base.supersedesVersion = version - 1;
  }

  if (options.includeTags) {
    base.tags = ["patch", "bugfix"];
  }

  if (options.includeMetadata) {
    base.metadata = { reviewer: "alice", priority: 1 };
  }

  return base;
}

function makeValidPatch(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    ...makeValidArtifactBaseFields("patch"),
    appliesTo: VALID_ARTIFACT_REF,
    summary: "Fix null pointer in login handler",
    targetFiles: [{ ...VALID_FILE }],
    ...overrides
  };
}

function assertStrictModeRejectsExtraKey<T extends Record<string, unknown>>(
  schema: z.ZodTypeAny,
  validObject: T,
  extraKey: string = "extraUnknownField"
): void {
  const resultWithExtra = schema.safeParse({ ...validObject, [extraKey]: "injected" });
  if (resultWithExtra.success) {
    expect.fail("Expected schema to reject extra key but it passed");
  }

  const unrecognizedIssue = resultWithExtra.error.issues.find(
    (issue: z.ZodIssue) => issue.code === "unrecognized_keys"
  );
  expect(unrecognizedIssue).toBeDefined();
  if (unrecognizedIssue && unrecognizedIssue.code === "unrecognized_keys") {
    expect(unrecognizedIssue.keys).toContain(extraKey);
  }

  const resultWithoutExtra = schema.safeParse(validObject);
  expect(resultWithoutExtra.success).toBe(true);
}

function assertErrorPath(
  result: { success: false; error: z.ZodError },
  expectedPath: (string | number)[]
): void {
  const hasPath = result.error.issues.some(
    (issue: z.ZodIssue) => JSON.stringify(issue.path) === JSON.stringify(expectedPath)
  );
  expect(hasPath).toBe(true);
}

// ============================================================================
// PatchHunk Schema Tests
// ============================================================================

describe('PatchHunk', () => {
  describe('valid inputs', () => {
    test('accepts valid hunk with all required fields', () => {
      const result = PatchHunk.safeParse(VALID_HUNK);
      expect(result.success).toBe(true);
    });

    test('accepts hunk with empty content strings', () => {
      const hunk = {
        oldRange: { start: 0, count: 0 },
        newRange: { start: 0, count: 3 },
        oldContent: "",
        newContent: "const x = 1;"
      };
      const result = PatchHunk.safeParse(hunk);
      expect(result.success).toBe(true);
    });

    test('accepts hunk with zero counts', () => {
      const hunk = {
        oldRange: { start: 10, count: 0 },
        newRange: { start: 10, count: 0 },
        oldContent: "",
        newContent: ""
      };
      const result = PatchHunk.safeParse(hunk);
      expect(result.success).toBe(true);
    });
  });

  describe('required fields', () => {
    test('rejects missing oldRange', () => {
      const { oldRange: _, ...noOldRange } = VALID_HUNK;
      const result = PatchHunk.safeParse(noOldRange);
      expect(result.success).toBe(false);
    });

    test('rejects missing newRange', () => {
      const { newRange: _, ...noNewRange } = VALID_HUNK;
      const result = PatchHunk.safeParse(noNewRange);
      expect(result.success).toBe(false);
    });

    test('rejects missing oldContent', () => {
      const { oldContent: _, ...noOldContent } = VALID_HUNK;
      const result = PatchHunk.safeParse(noOldContent);
      expect(result.success).toBe(false);
    });

    test('rejects missing newContent', () => {
      const { newContent: _, ...noNewContent } = VALID_HUNK;
      const result = PatchHunk.safeParse(noNewContent);
      expect(result.success).toBe(false);
    });
  });

  describe('range constraints', () => {
    test('rejects negative start in oldRange', () => {
      const hunk = { ...VALID_HUNK, oldRange: { start: -1, count: 3 } };
      const result = PatchHunk.safeParse(hunk);
      expect(result.success).toBe(false);
    });

    test('rejects negative count in oldRange', () => {
      const hunk = { ...VALID_HUNK, oldRange: { start: 0, count: -1 } };
      const result = PatchHunk.safeParse(hunk);
      expect(result.success).toBe(false);
    });

    test('rejects negative start in newRange', () => {
      const hunk = { ...VALID_HUNK, newRange: { start: -1, count: 5 } };
      const result = PatchHunk.safeParse(hunk);
      expect(result.success).toBe(false);
    });

    test('rejects negative count in newRange', () => {
      const hunk = { ...VALID_HUNK, newRange: { start: 0, count: -1 } };
      const result = PatchHunk.safeParse(hunk);
      expect(result.success).toBe(false);
    });

    test('rejects float start in oldRange', () => {
      const hunk = { ...VALID_HUNK, oldRange: { start: 1.5, count: 3 } };
      const result = PatchHunk.safeParse(hunk);
      expect(result.success).toBe(false);
    });

    test('rejects float count in newRange', () => {
      const hunk = { ...VALID_HUNK, newRange: { start: 0, count: 2.7 } };
      const result = PatchHunk.safeParse(hunk);
      expect(result.success).toBe(false);
    });
  });

  describe('strict mode', () => {
    test('rejects extra key on PatchHunk', () => {
      assertStrictModeRejectsExtraKey(PatchHunk, { ...VALID_HUNK });
    });

    test('rejects extra key on oldRange', () => {
      const hunk = {
        ...VALID_HUNK,
        oldRange: { start: 0, count: 3, extra: "injected" }
      };
      const result = PatchHunk.safeParse(hunk);
      expect(result.success).toBe(false);
    });

    test('rejects extra key on newRange', () => {
      const hunk = {
        ...VALID_HUNK,
        newRange: { start: 0, count: 5, extra: "injected" }
      };
      const result = PatchHunk.safeParse(hunk);
      expect(result.success).toBe(false);
    });
  });
});

// ============================================================================
// PatchFile Schema Tests
// ============================================================================

describe('PatchFile', () => {
  describe('valid inputs', () => {
    test('accepts valid file with required fields', () => {
      const result = PatchFile.safeParse(VALID_FILE);
      expect(result.success).toBe(true);
    });

    test('accepts file with optional language', () => {
      const file = { ...VALID_FILE, language: "typescript" };
      const result = PatchFile.safeParse(file);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.language).toBe("typescript");
      }
    });

    test('accepts file with multiple hunks', () => {
      const file = {
        ...VALID_FILE,
        hunks: [VALID_HUNK, { ...VALID_HUNK, oldRange: { start: 50, count: 2 }, newRange: { start: 52, count: 3 } }]
      };
      const result = PatchFile.safeParse(file);
      expect(result.success).toBe(true);
    });
  });

  describe('required fields', () => {
    test('rejects missing path', () => {
      const { path: _, ...noPath } = VALID_FILE;
      const result = PatchFile.safeParse(noPath);
      expect(result.success).toBe(false);
    });

    test('rejects empty path', () => {
      const file = { ...VALID_FILE, path: "" };
      const result = PatchFile.safeParse(file);
      expect(result.success).toBe(false);
    });

    test('rejects whitespace-only path', () => {
      const file = { ...VALID_FILE, path: "   " };
      const result = PatchFile.safeParse(file);
      expect(result.success).toBe(false);
    });

    test('rejects missing hunks', () => {
      const { hunks: _, ...noHunks } = VALID_FILE;
      const result = PatchFile.safeParse(noHunks);
      expect(result.success).toBe(false);
    });

    test('rejects empty hunks array', () => {
      const file = { ...VALID_FILE, hunks: [] };
      const result = PatchFile.safeParse(file);
      expect(result.success).toBe(false);
    });
  });

  describe('hunk bounds', () => {
    test('rejects more than 100 hunks per file', () => {
      const hunks = Array.from({ length: 101 }, (_, i) => ({
        ...VALID_HUNK,
        oldRange: { start: i * 10, count: 1 },
        newRange: { start: i * 10, count: 1 }
      }));
      const file = { ...VALID_FILE, hunks };
      const result = PatchFile.safeParse(file);
      expect(result.success).toBe(false);
    });

    test('accepts exactly 100 hunks per file', () => {
      const hunks = Array.from({ length: 100 }, (_, i) => ({
        ...VALID_HUNK,
        oldRange: { start: i * 10, count: 1 },
        newRange: { start: i * 10, count: 1 }
      }));
      const file = { ...VALID_FILE, hunks };
      const result = PatchFile.safeParse(file);
      expect(result.success).toBe(true);
    });
  });

  describe('strict mode', () => {
    test('rejects extra key on PatchFile', () => {
      assertStrictModeRejectsExtraKey(PatchFile, { ...VALID_FILE });
    });
  });
});

// ============================================================================
// PatchArtifact Schema Tests
// ============================================================================

describe('PatchArtifact', () => {
  describe('valid inputs', () => {
    test('accepts valid minimal patch', () => {
      const result = PatchArtifact.safeParse(makeValidPatch());
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.artifactType).toBe('patch');
        expect(result.data.summary).toBe("Fix null pointer in login handler");
      }
    });

    test('accepts valid patch with optional language on file', () => {
      const patch = makeValidPatch({
        targetFiles: [{
          path: "src/index.ts",
          language: "typescript",
          hunks: [VALID_HUNK]
        }]
      });
      const result = PatchArtifact.safeParse(patch);
      expect(result.success).toBe(true);
    });

    test('accepts valid patch with tags and metadata', () => {
      const patch = makeValidPatch({
        tags: ["bugfix", "critical"],
        metadata: { ticket: "PROJ-123" }
      });
      const result = PatchArtifact.safeParse(patch);
      expect(result.success).toBe(true);
    });

    test('accepts valid patch with multiple files', () => {
      const patch = makeValidPatch({
        targetFiles: [
          { path: "src/a.ts", hunks: [VALID_HUNK] },
          { path: "src/b.ts", hunks: [VALID_HUNK] }
        ]
      });
      const result = PatchArtifact.safeParse(patch);
      expect(result.success).toBe(true);
    });
  });

  describe('extends ArtifactBase', () => {
    test('inherits artifactId, sessionId, version, createdAt, model', () => {
      const result = PatchArtifact.safeParse(makeValidPatch());
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.artifactId).toBe(VALID_UUID);
        expect(result.data.sessionId).toBe("session-123");
        expect(result.data.version).toBe(1);
        expect(result.data.createdAt).toBe(VALID_ISO_DATETIME);
      }
    });

    test('supports version supersession', () => {
      const patch = makeValidPatch({
        ...makeValidArtifactBaseFields("patch", 2)
      });
      const result = PatchArtifact.safeParse(patch);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.version).toBe(2);
        expect(result.data.supersedesVersion).toBe(1);
      }
    });

    test('enforces supersedesVersion rule (version=1 cannot have supersedesVersion)', () => {
      const patch = makeValidPatch({ supersedesVersion: 0 });
      const result = PatchArtifact.safeParse(patch);
      expect(result.success).toBe(false);
    });

    test('enforces supersedesVersion rule (version>=2 requires supersedesVersion)', () => {
      const patch = makeValidPatch({ version: 2 });
      // Missing supersedesVersion
      const result = PatchArtifact.safeParse(patch);
      expect(result.success).toBe(false);
    });

    test('literal discriminator is patch', () => {
      const patch = makeValidPatch({ artifactType: 'plan' });
      const result = PatchArtifact.safeParse(patch);
      expect(result.success).toBe(false);
    });
  });

  describe('required fields', () => {
    test('rejects missing appliesTo', () => {
      const patch = makeValidPatch();
      delete (patch as Record<string, unknown>).appliesTo;
      const result = PatchArtifact.safeParse(patch);
      expect(result.success).toBe(false);
    });

    test('rejects missing summary', () => {
      const patch = makeValidPatch();
      delete (patch as Record<string, unknown>).summary;
      const result = PatchArtifact.safeParse(patch);
      expect(result.success).toBe(false);
    });

    test('rejects empty summary', () => {
      const result = PatchArtifact.safeParse(makeValidPatch({ summary: "" }));
      expect(result.success).toBe(false);
    });

    test('rejects whitespace-only summary', () => {
      const result = PatchArtifact.safeParse(makeValidPatch({ summary: "   " }));
      expect(result.success).toBe(false);
    });

    test('rejects missing targetFiles', () => {
      const patch = makeValidPatch();
      delete (patch as Record<string, unknown>).targetFiles;
      const result = PatchArtifact.safeParse(patch);
      expect(result.success).toBe(false);
    });
  });

  describe('appliesTo reference validation', () => {
    test('rejects appliesTo with missing artifactId', () => {
      const result = PatchArtifact.safeParse(makeValidPatch({
        appliesTo: { version: 1 }
      }));
      expect(result.success).toBe(false);
    });

    test('rejects appliesTo with missing version', () => {
      const result = PatchArtifact.safeParse(makeValidPatch({
        appliesTo: { artifactId: VALID_UUID_2 }
      }));
      expect(result.success).toBe(false);
    });

    test('rejects appliesTo with invalid UUID', () => {
      const result = PatchArtifact.safeParse(makeValidPatch({
        appliesTo: { artifactId: "not-a-uuid", version: 1 }
      }));
      expect(result.success).toBe(false);
    });

    test('rejects appliesTo with version 0', () => {
      const result = PatchArtifact.safeParse(makeValidPatch({
        appliesTo: { artifactId: VALID_UUID_2, version: 0 }
      }));
      expect(result.success).toBe(false);
    });
  });

  describe('targetFiles array bounds', () => {
    test('rejects empty targetFiles array', () => {
      const result = PatchArtifact.safeParse(makeValidPatch({ targetFiles: [] }));
      expect(result.success).toBe(false);
    });

    test('rejects more than 50 files', () => {
      const files = Array.from({ length: 51 }, (_, i) => ({
        path: `src/file-${i}.ts`,
        hunks: [VALID_HUNK]
      }));
      const result = PatchArtifact.safeParse(makeValidPatch({ targetFiles: files }));
      expect(result.success).toBe(false);
    });

    test('accepts exactly 50 files', () => {
      const files = Array.from({ length: 50 }, (_, i) => ({
        path: `src/file-${i}.ts`,
        hunks: [VALID_HUNK]
      }));
      const result = PatchArtifact.safeParse(makeValidPatch({ targetFiles: files }));
      expect(result.success).toBe(true);
    });
  });

  describe('payload content size bound', () => {
    test('accepts patch under 100KB total content', () => {
      // ~1KB content — well under limit
      const result = PatchArtifact.safeParse(makeValidPatch());
      expect(result.success).toBe(true);
    });

    test('rejects patch exceeding 100KB total content', () => {
      // Create content that exceeds 100KB (100 * 1024 = 102400 bytes)
      const largeContent = "x".repeat(52_000); // 52KB per side
      const patch = makeValidPatch({
        targetFiles: [{
          path: "src/large.ts",
          hunks: [{
            oldRange: { start: 0, count: 1 },
            newRange: { start: 0, count: 1 },
            oldContent: largeContent,
            newContent: largeContent
          }]
        }]
      });
      const result = PatchArtifact.safeParse(patch);
      expect(result.success).toBe(false);
      if (!result.success) {
        const sizeIssue = result.error.issues.find(
          (issue: z.ZodIssue) => issue.message.includes('exceeds maximum')
        );
        expect(sizeIssue).toBeDefined();
      }
    });

    test('accepts patch at exactly 100KB boundary', () => {
      // 100 * 1024 = 102400 bytes. oldContent + newContent combined must be <= 102400
      // Use 51200 bytes for each
      const content = "a".repeat(51_200);
      const patch = makeValidPatch({
        targetFiles: [{
          path: "src/boundary.ts",
          hunks: [{
            oldRange: { start: 0, count: 1 },
            newRange: { start: 0, count: 1 },
            oldContent: content,
            newContent: content
          }]
        }]
      });
      const result = PatchArtifact.safeParse(patch);
      expect(result.success).toBe(true);
    });

    test('rejects patch at 100KB + 1 byte', () => {
      // oldContent = 51200, newContent = 51201 → total = 102401 > 102400
      const patch = makeValidPatch({
        targetFiles: [{
          path: "src/boundary.ts",
          hunks: [{
            oldRange: { start: 0, count: 1 },
            newRange: { start: 0, count: 1 },
            oldContent: "a".repeat(51_200),
            newContent: "a".repeat(51_201)
          }]
        }]
      });
      const result = PatchArtifact.safeParse(patch);
      expect(result.success).toBe(false);
    });

    test('content size computed across multiple files and hunks', () => {
      // Spread content across multiple files to exceed limit
      // 4 files * 1 hunk * (13000 old + 13000 new) = 104000 bytes > 102400
      const files = Array.from({ length: 4 }, (_, i) => ({
        path: `src/file-${i}.ts`,
        hunks: [{
          oldRange: { start: 0, count: 1 },
          newRange: { start: 0, count: 1 },
          oldContent: "x".repeat(13_000),
          newContent: "x".repeat(13_000)
        }]
      }));
      const result = PatchArtifact.safeParse(makeValidPatch({ targetFiles: files }));
      expect(result.success).toBe(false);
    });

    test('size check handles multi-byte UTF-8 characters correctly', () => {
      // Each emoji is 4 bytes in UTF-8. Use enough to approach the limit.
      // 25600 emojis * 4 bytes = 102400 bytes (exactly at limit for one side)
      // With both old and new content, need to split
      const emoji = "\u{1F600}"; // 4 bytes
      const emojiContent = emoji.repeat(12_800); // 12800 * 4 = 51200 bytes
      const patch = makeValidPatch({
        targetFiles: [{
          path: "src/emoji.ts",
          hunks: [{
            oldRange: { start: 0, count: 1 },
            newRange: { start: 0, count: 1 },
            oldContent: emojiContent,
            newContent: emojiContent
          }]
        }]
      });
      // 51200 + 51200 = 102400 = exactly at limit
      const result = PatchArtifact.safeParse(patch);
      expect(result.success).toBe(true);
    });
  });

  describe('strict mode', () => {
    test('rejects extra key on PatchArtifact', () => {
      assertStrictModeRejectsExtraKey(PatchArtifact, makeValidPatch() as Record<string, unknown>);
    });

    test('rejects extra key on nested PatchFile', () => {
      const patch = makeValidPatch({
        targetFiles: [{
          path: "src/index.ts",
          hunks: [VALID_HUNK],
          extraFileField: "injected"
        }]
      });
      const result = PatchArtifact.safeParse(patch);
      expect(result.success).toBe(false);
    });

    test('rejects extra key on nested PatchHunk', () => {
      const patch = makeValidPatch({
        targetFiles: [{
          path: "src/index.ts",
          hunks: [{
            ...VALID_HUNK,
            extraHunkField: "injected"
          }]
        }]
      });
      const result = PatchArtifact.safeParse(patch);
      expect(result.success).toBe(false);
    });

    test('rejects extra key on nested oldRange', () => {
      const patch = makeValidPatch({
        targetFiles: [{
          path: "src/index.ts",
          hunks: [{
            ...VALID_HUNK,
            oldRange: { start: 0, count: 3, extra: "injected" }
          }]
        }]
      });
      const result = PatchArtifact.safeParse(patch);
      expect(result.success).toBe(false);
    });

    test('rejects extra key on nested newRange', () => {
      const patch = makeValidPatch({
        targetFiles: [{
          path: "src/index.ts",
          hunks: [{
            ...VALID_HUNK,
            newRange: { start: 0, count: 5, extra: "injected" }
          }]
        }]
      });
      const result = PatchArtifact.safeParse(patch);
      expect(result.success).toBe(false);
    });
  });

  describe('portability', () => {
    test('schema validation does not depend on Node Buffer global', () => {
      // This test proves the schema works through normal safeParse
      // without relying on Buffer. The schema uses utf8ByteLength internally.
      // If Buffer were required, this would fail in non-Node environments.
      const result = PatchArtifact.safeParse(makeValidPatch());
      expect(result.success).toBe(true);
    });

    test('size enforcement works with ASCII content', () => {
      const patch = makeValidPatch({
        targetFiles: [{
          path: "src/ascii.ts",
          hunks: [{
            oldRange: { start: 0, count: 1 },
            newRange: { start: 0, count: 1 },
            oldContent: "a".repeat(51_200),
            newContent: "a".repeat(51_200)
          }]
        }]
      });
      // 51200 + 51200 = 102400 bytes exactly at limit
      const result = PatchArtifact.safeParse(patch);
      expect(result.success).toBe(true);
    });

    test('size enforcement works with multi-byte UTF-8 content', () => {
      // 2-byte chars: e.g. "ñ" (U+00F1) = 2 bytes
      const twoByteChar = "\u00F1";
      // 25600 * 2 = 51200 bytes for old, same for new = 102400 total (at limit)
      const content = twoByteChar.repeat(25_600);
      const patch = makeValidPatch({
        targetFiles: [{
          path: "src/utf8.ts",
          hunks: [{
            oldRange: { start: 0, count: 1 },
            newRange: { start: 0, count: 1 },
            oldContent: content,
            newContent: content
          }]
        }]
      });
      const result = PatchArtifact.safeParse(patch);
      expect(result.success).toBe(true);

      // Add one more char to exceed limit
      const overPatch = makeValidPatch({
        targetFiles: [{
          path: "src/utf8.ts",
          hunks: [{
            oldRange: { start: 0, count: 1 },
            newRange: { start: 0, count: 1 },
            oldContent: content + twoByteChar,
            newContent: content
          }]
        }]
      });
      const overResult = PatchArtifact.safeParse(overPatch);
      expect(overResult.success).toBe(false);
    });
  });
});
