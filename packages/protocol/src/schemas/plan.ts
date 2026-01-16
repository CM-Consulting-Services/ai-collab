import { z } from 'zod';

export const HypothesisSchema = z.object({
  id: z.string().min(1),
  statement: z.string().min(1),
  falsification: z.object({
    test: z.string().min(1),
    expected_if_true: z.string().min(1),
    expected_if_false: z.string().min(1)
  })
});

export const PlanStepSchema = z.object({
  order: z.number().int().nonnegative(),
  action: z.string().min(1),
  rationale: z.string().min(1),
  expected_observation: z.string().min(1),
  files_likely_touched: z.array(z.string().min(1)).default([])
});

export const PlanSchema = z.object({
  artifact: z.literal('plan'),
  model: z.object({
    vendor: z.enum(['openai', 'anthropic']),
    name: z.string().min(1)
  }),
  problem_summary: z.string().min(1),
  assumptions: z.array(z.string().min(1)).min(1),
  unknowns: z.array(z.string().min(1)).default([]),
  hypotheses: z.array(HypothesisSchema).min(1),
  steps: z.array(PlanStepSchema).min(1),
  verification: z.object({
    commands: z.array(z.object({
      label: z.string().min(1),
      command: z.string().min(1),
      expected: z.string().min(1).optional()
    })).default([]),
    assertions: z.array(z.string().min(1)).default([])
  }),
  patch_scope: z.object({
    files_expected_to_change: z.array(z.string().min(1)).default([]),
    out_of_scope: z.array(z.string().min(1)).default([])
  }),
  risks: z.array(z.object({
    risk: z.string().min(1),
    mitigation: z.string().min(1)
  })).default([])
});

export type Plan = z.infer<typeof PlanSchema>;
