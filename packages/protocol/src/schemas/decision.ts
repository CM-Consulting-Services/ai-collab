import { z } from 'zod';

export const DecisionSchema = z.object({
  artifact: z.literal('decision'),
  session_id: z.string().min(1),
  chosen_hypotheses: z.array(z.string().min(1)).min(1),
  required_checks_before_patch: z.array(z.string().min(1)).default([]),
  patch_allowed: z.boolean(),
  recommended_next_steps: z.array(z.string().min(1)).min(1),
  stop_conditions: z.array(z.string().min(1)).default([]),
  notes: z.array(z.string().min(1)).default([])
});

export type Decision = z.infer<typeof DecisionSchema>;
