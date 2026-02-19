import { z } from 'zod';
import { NonEmptyString } from './common.js';
import { ArtifactBase } from './artifact-base.js';

export const PlanHypothesis = z.object({
  id: NonEmptyString,
  statement: NonEmptyString,
  falsification: z.object({
    test: NonEmptyString,
    expectedIfTrue: NonEmptyString,
    expectedIfFalse: NonEmptyString
  }).strict()
}).strict();

export const PlanStep = z.object({
  id: NonEmptyString,
  title: NonEmptyString,
  details: z.string().optional(),
  produces: z.array(NonEmptyString).default([])
}).strict();

export const PlanArtifact = ArtifactBase.safeExtend({
  artifactType: z.literal('plan'),
  problemSummary: NonEmptyString,
  assumptions: z.array(NonEmptyString).default([]),
  unknowns: z.array(NonEmptyString).default([]),
  hypotheses: z.array(PlanHypothesis).min(1),
  steps: z.array(PlanStep).default([])
}).strict();

export type PlanHypothesis = z.infer<typeof PlanHypothesis>;
export type PlanStep = z.infer<typeof PlanStep>;
export type PlanArtifact = z.infer<typeof PlanArtifact>;

// Legacy alias for backwards compatibility during migration
export const PlanSchema = PlanArtifact;
export type Plan = PlanArtifact;
