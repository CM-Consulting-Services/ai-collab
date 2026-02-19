import { z } from 'zod';
import { Uuid } from './common.js';

export const DecisionUpdateInputSchema = z.object({
  targetArtifactId: Uuid,
  targetVersion: z.number().int().min(1),
  evidenceRunId: z.string().uuid().optional(),
  evidenceRunVersion: z.number().int().min(1).optional(),
});

export type DecisionUpdateInput = z.infer<typeof DecisionUpdateInputSchema>;
