import { z } from 'zod';
import { Uuid, IsoDateTime, NonEmptyString, ArtifactType, ModelRef } from './common.js';

export const ArtifactBase = z.object({
  artifactId: Uuid,
  artifactType: ArtifactType,
  sessionId: NonEmptyString,
  version: z.number().int().min(1),
  supersedesVersion: z.number().int().min(1).optional(),
  createdAt: IsoDateTime,
  model: ModelRef,
  tags: z.array(NonEmptyString).default([]),
  metadata: z.record(z.string(), z.unknown()).optional()
}).strict()
  .superRefine((val, ctx) => {
    if (val.version === 1 && val.supersedesVersion !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'supersedesVersion must be absent when version is 1',
        path: ['supersedesVersion']
      });
    }
    if (val.version >= 2 && val.supersedesVersion === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'supersedesVersion is required when version is 2 or higher',
        path: ['supersedesVersion']
      });
    }
    if (val.supersedesVersion !== undefined && val.supersedesVersion >= val.version) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'supersedesVersion must be less than version',
        path: ['supersedesVersion']
      });
    }
  });

export type ArtifactBase = z.infer<typeof ArtifactBase>;
