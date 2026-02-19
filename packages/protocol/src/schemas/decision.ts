import { z } from 'zod';
import { NonEmptyString, ArtifactRef, Uuid } from './common.js';
import { ArtifactBase } from './artifact-base.js';

export const DecisionArtifact = ArtifactBase.safeExtend({
  artifactType: z.literal('decision'),
  decision: NonEmptyString,
  rationale: NonEmptyString,
  considered: z.array(ArtifactRef).min(1),
  closesSession: z.boolean().default(false),
  /**
   * Optional reference to the RunResult artifact that provides evidence for
   * this decision version. Populated after a verification run completes and a
   * new decision version (vN+1) is created citing that evidence.
   *
   * Absent on the initial decision version (v1) and on any decision version
   * created before a verification run was executed.
   *
   * Law 2/INV-5: Currency of the linked run is resolved via runResultId (a UUID);
   * the service resolves the full RunResult on demand — no inline embedding.
   * Law 4: Adding this field is backward compatible (optional with no default).
   */
  runResultId: Uuid.optional(),
}).strict();

export type DecisionArtifact = z.infer<typeof DecisionArtifact>;

// Legacy alias for backwards compatibility during migration
export const DecisionSchema = DecisionArtifact;
export type Decision = DecisionArtifact;
