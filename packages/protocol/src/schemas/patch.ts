import { z } from 'zod';
import { NonEmptyString, ArtifactRef } from './common.js';
import { ArtifactBase } from './artifact-base.js';

// Payload bound constants
const MAX_FILES_PER_PATCH = 50;
const MAX_HUNKS_PER_FILE = 100;
const MAX_TOTAL_CONTENT_BYTES = 100 * 1024; // 100KB

/**
 * Portable UTF-8 byte length calculation.
 * Prefers TextEncoder when available; falls back to manual counting.
 * Does not reference Buffer — safe in browser and Node runtimes.
 */
const utf8ByteLength = (s: string): number => {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(s).length;
  }

  let bytes = 0;
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code <= 0x7f) bytes += 1;
    else if (code <= 0x7ff) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      // surrogate pair
      bytes += 4;
      i += 1;
    } else bytes += 3;
  }
  return bytes;
};

export const PatchHunk = z.object({
  oldRange: z.object({
    start: z.number().int().min(0),
    count: z.number().int().min(0)
  }).strict(),
  newRange: z.object({
    start: z.number().int().min(0),
    count: z.number().int().min(0)
  }).strict(),
  oldContent: z.string(),
  newContent: z.string()
}).strict();

export const PatchFile = z.object({
  path: NonEmptyString,
  language: z.string().optional(),
  hunks: z.array(PatchHunk).min(1).max(MAX_HUNKS_PER_FILE)
}).strict();

export const PatchArtifact = ArtifactBase.safeExtend({
  artifactType: z.literal('patch'),
  appliesTo: ArtifactRef,
  summary: NonEmptyString,
  targetFiles: z.array(PatchFile).min(1).max(MAX_FILES_PER_PATCH)
}).strict()
  .superRefine((val, ctx) => {
    let totalBytes = 0;
    for (const file of val.targetFiles) {
      for (const hunk of file.hunks) {
        totalBytes += utf8ByteLength(hunk.oldContent);
        totalBytes += utf8ByteLength(hunk.newContent);
      }
    }
    if (totalBytes > MAX_TOTAL_CONTENT_BYTES) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Total content size ${totalBytes} bytes exceeds maximum ${MAX_TOTAL_CONTENT_BYTES} bytes`,
        path: ['targetFiles']
      });
    }
  });

export type PatchHunk = z.infer<typeof PatchHunk>;
export type PatchFile = z.infer<typeof PatchFile>;
export type PatchArtifact = z.infer<typeof PatchArtifact>;

// Legacy alias for backwards compatibility pattern
export const PatchSchema = PatchArtifact;
export type Patch = PatchArtifact;
