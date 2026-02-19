// Common types
export {
  Uuid,
  IsoDateTime,
  NonEmptyString,
  JsonValue,
  ArtifactType,
  SessionState,
  ErrorCode,
  ModelRef,
  ArtifactRef,
  ErrorBody,
  OkEnvelope,
  ErrEnvelope
} from './common.js';

export type {
  Uuid as UuidType,
  IsoDateTime as IsoDateTimeType,
  NonEmptyString as NonEmptyStringType,
  JsonValue as JsonValueType,
  ArtifactType as ArtifactTypeValue,
  SessionState as SessionStateValue,
  ErrorCode as ErrorCodeType,
  ModelRef as ModelRefType,
  ArtifactRef as ArtifactRefType,
  ErrorBody as ErrorBodyType
} from './common.js';

// Session
export { Session } from './session.js';
export type { Session as SessionType } from './session.js';

// Artifact base
export { ArtifactBase } from './artifact-base.js';
export type { ArtifactBase as ArtifactBaseType } from './artifact-base.js';

// Plan
export {
  PlanHypothesis,
  PlanStep,
  PlanArtifact,
  PlanSchema,
  type Plan
} from './plan.js';
export type {
  PlanHypothesis as PlanHypothesisType,
  PlanStep as PlanStepType,
  PlanArtifact as PlanArtifactType
} from './plan.js';

// Critique
export {
  CritiqueFinding,
  CritiqueArtifact,
  CritiqueSchema,
  type Critique
} from './critique.js';
export type {
  CritiqueFinding as CritiqueFindingType,
  CritiqueArtifact as CritiqueArtifactType
} from './critique.js';

// Decision
export {
  DecisionArtifact,
  DecisionSchema,
  type Decision
} from './decision.js';
export type {
  DecisionArtifact as DecisionArtifactType
} from './decision.js';

// Patch
export {
  PatchHunk,
  PatchFile,
  PatchArtifact,
  PatchSchema,
  type Patch
} from './patch.js';

// Decision update input (WBS 19.1.x)
export { DecisionUpdateInputSchema } from './decision-update.js';
export type { DecisionUpdateInput } from './decision-update.js';
export type {
  PatchHunk as PatchHunkType,
  PatchFile as PatchFileType,
  PatchArtifact as PatchArtifactType
} from './patch.js';

// Orchestration
export {
  FlowPolicy,
  ProviderAssignments,
  ModelConfigOverrides,
  WorkspaceContext,
  OrchestrationRequest,
  ArtifactSummary,
  StepError,
  TokenUsage,
  OrchestrationResponse,
  OrchestrationStreamEvent,
  FlowStatusEnum,
  OrchestrationFlowSummary,
  OrchestrationFlowDetail,
  RunState,
  VerificationRunRequest,
  RunResult,
} from './orchestration.js';
export type {
  FlowPolicy as FlowPolicyType,
  ProviderAssignments as ProviderAssignmentsType,
  ModelConfigOverrides as ModelConfigOverridesType,
  WorkspaceContext as WorkspaceContextType,
  OrchestrationRequest as OrchestrationRequestType,
  ArtifactSummary as ArtifactSummaryType,
  StepError as StepErrorType,
  TokenUsage as TokenUsageType,
  OrchestrationResponse as OrchestrationResponseType,
  OrchestrationStreamEvent as OrchestrationStreamEventType,
  FlowStatus as FlowStatusType,
  OrchestrationFlowSummary as OrchestrationFlowSummaryType,
  OrchestrationFlowDetail as OrchestrationFlowDetailType,
  RunState as RunStateType,
  VerificationRunRequest as VerificationRunRequestType,
  RunResult as RunResultType,
} from './orchestration.js';

// Traceability (WBS 19.2.x)
export { ChainNodeSchema, CausalChainResponseSchema } from './traceability.js';
export type { ChainNode, CausalChainResponse } from './traceability.js';

// Discriminated union of all artifact types
import { z } from 'zod';
import { PlanArtifact } from './plan.js';
import { CritiqueArtifact } from './critique.js';
import { DecisionArtifact } from './decision.js';
import { PatchArtifact } from './patch.js';

export const Artifact = z.discriminatedUnion('artifactType', [
  PlanArtifact,
  CritiqueArtifact,
  DecisionArtifact,
  PatchArtifact
]);

export type Artifact = z.infer<typeof Artifact>;
