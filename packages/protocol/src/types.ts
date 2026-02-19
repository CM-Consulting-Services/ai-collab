// Re-export all types from schemas for convenience
export type {
  UuidType,
  IsoDateTimeType,
  NonEmptyStringType,
  ArtifactTypeValue,
  SessionStateValue,
  ModelRefType,
  ArtifactRefType,
  ErrorBodyType,
  SessionType,
  ArtifactBaseType,
  PlanHypothesisType,
  PlanStepType,
  PlanArtifactType,
  CritiqueFindingType,
  CritiqueArtifactType,
  DecisionArtifactType,
  PatchHunkType,
  PatchFileType,
  PatchArtifactType,
  FlowPolicyType,
  ProviderAssignmentsType,
  ModelConfigOverridesType,
  WorkspaceContextType,
  OrchestrationRequestType,
  ArtifactSummaryType,
  StepErrorType,
  TokenUsageType,
  OrchestrationResponseType,
  OrchestrationStreamEventType,
  FlowStatusType,
  OrchestrationFlowSummaryType,
  OrchestrationFlowDetailType,
  RunStateType,
  VerificationRunRequestType,
  RunResultType,
  Artifact
} from './schemas/index.js';

// Legacy types preserved for backwards compatibility
export type ModelVendor = string;
export type ModelRole = 'planner' | 'critic' | 'synthesizer';
export type ArtifactKind = 'plan' | 'critique' | 'decision' | 'patch';

export type FileRef = {
  path: string;
  purpose?: string;
};

export type CommandRef = {
  label: string;
  command: string;
  expected?: string;
};
