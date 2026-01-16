import { z } from 'zod';

export const CritiqueSchema = z.object({
  artifact: z.literal('critique'),
  model: z.object({
    vendor: z.enum(['openai', 'anthropic']),
    name: z.string().min(1)
  }),
  target_plan_vendor: z.enum(['openai', 'anthropic']),
  target_plan_summary: z.string().min(1),
  disagreements: z.array(z.object({
    issue: z.string().min(1),
    why_it_matters: z.string().min(1),
    suggested_change: z.string().min(1)
  })).default([]),
  challenged_assumptions: z.array(z.object({
    assumption: z.string().min(1),
    objection: z.string().min(1),
    how_to_test: z.string().min(1)
  })).default([]),
  missing_verification: z.array(z.string().min(1)).default([]),
  edge_cases: z.array(z.string().min(1)).default([]),
  simpler_alternative: z.string().min(1).optional(),
  confidence_by_claim: z.array(z.object({
    claim: z.string().min(1),
    confidence: z.number().min(0).max(1),
    reason: z.string().min(1)
  })).default([])
});

export type Critique = z.infer<typeof CritiqueSchema>;
