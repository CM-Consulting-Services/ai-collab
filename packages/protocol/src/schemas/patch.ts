import { z } from 'zod';

export const PatchSchema = z.object({
  artifact: z.literal('patch'),
  session_id: z.string().min(1),
  summary: z.string().min(1),
  files_changed: z.array(z.string().min(1)).min(1),
  unified_diff: z.string().min(1),
  risks: z.array(z.string().min(1)).default([]),
  verification_commands: z.array(z.object({
    label: z.string().min(1),
    command: z.string().min(1),
    expected: z.string().min(1).optional()
  })).default([])
});

export type Patch = z.infer<typeof PatchSchema>;
