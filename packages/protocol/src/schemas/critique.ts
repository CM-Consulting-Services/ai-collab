import { z } from 'zod';
import { NonEmptyString, ArtifactRef } from './common.js';
import { ArtifactBase } from './artifact-base.js';

export const CritiqueFinding = z.object({
  id: NonEmptyString,
  category: z.enum(['gap', 'risk', 'assumption', 'logic', 'scope', 'security', 'performance', 'other']),
  statement: NonEmptyString,
  evidence: z.string().optional(),
  recommendation: z.string().optional(),
  severity: z.enum(['low', 'medium', 'high', 'critical']).default('medium')
}).strict();

export const CritiqueArtifact = ArtifactBase.safeExtend({
  artifactType: z.literal('critique'),
  target: ArtifactRef,
  summary: NonEmptyString,
  findings: z.array(CritiqueFinding).min(1)
}).strict();

export type CritiqueFinding = z.infer<typeof CritiqueFinding>;
export type CritiqueArtifact = z.infer<typeof CritiqueArtifact>;

// Legacy alias for backwards compatibility during migration
export const CritiqueSchema = CritiqueArtifact;
export type Critique = CritiqueArtifact;
