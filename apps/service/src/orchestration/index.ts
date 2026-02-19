// apps/service/src/orchestration/index.ts
// Barrel exports for orchestration module

// WBS 9.1.x: Context management
export { redactContext, DEFAULT_REDACTION_PATTERNS } from './redaction.js';
export {
  buildContext,
  toArtifactContext,
  enforceContextSize,
} from './context-builder.js';
export type {
  RedactionPattern,
  RedactionOptions,
  RedactionResult,
  ContextSizeOptions,
} from './types.js';
export type { BuildContextInput, BuildContextDeps } from './context-builder.js';

// WBS 9.2.x: Artifact Builder
export { parseModelResponse } from './response-parser.js';
export {
  constructArtifact,
  validateArtifact,
  finalizeArtifact,
} from './artifact-builder.js';
export type {
  ParsedModelResponse,
  ParseResult,
  ArtifactContext,
  ArtifactBuilderDeps,
  ValidationError,
  ConstructResult,
  ValidationResult,
} from './types.js';

// WBS 9.3.x: Step executor
export {
  executeStep,
  executeStepWithTimeout,
  executeStepWithRetry,
} from './step-executor.js';
export type {
  StepStatus,
  StepErrorCategory,
  StepResult,
  StepProgressEvent,
  StepProgressCallback,
} from './types.js';
export type {
  ContextBuilder,
  PromptRenderer,
  ResponseParser,
  ArtifactBuilder,
  ArtifactService,
  BudgetGuard,
  ExecuteStepDependencies,
  ExecuteStepOptions,
} from './step-executor.js';

// WBS 9.4.x: Flow orchestration
export { createCanonicalFlow } from './flow-types.js';
export { validateFlow } from './flow-validation.js';
export { createFlowEvent } from './flow-events.js';
export { SessionFlowLock } from './session-flow-lock.js';
export { FlowStateStore } from './flow-state-store.js';
export { CancellationSignal } from './flow-cancellation.js';
export { executeFlow } from './flow-executor.js';

export type {
  OrchestrationFlow,
  OrchestrationStep,
} from './flow-types.js';
export type {
  FlowEvent,
  FlowEventType,
  FlowEventListener,
} from './flow-events.js';
export type { LockAcquisitionResult } from './session-flow-lock.js';
export type {
  FlowState,
  FlowStateRecord,
} from './flow-state-store.js';
export type {
  FlowStepOutcome,
  FlowStepRunner,
  FlowResult as FlowExecutorResult,
  FlowExecutorDeps,
} from './flow-executor.js';

// WBS 9.5.x: Chain verification and result construction
export { verifyCausalChain } from './chain-verifier.js';
export { revalidateArtifacts } from './schema-validator.js';
export { buildFlowResult } from './result-builder.js';

export type {
  FlowTiming,
  TokenUsage,
  StepError,
  BrokenLink,
  ChainValidationResult,
  InvalidArtifact,
  SchemaValidationResult,
  ArtifactSummary,
  FlowResult,
} from './types.js';

// WBS 9.6.x: Orchestration Integration (Logging)
export {
  createFlowStartEvent,
  createStepStartEvent,
  createStepCompletedEvent,
  createStepFailedEvent,
  createFlowCompletedEvent,
  createFlowFailedEvent,
  createFlowCancelledEvent,
  noopOrchestrationLogger,
} from './logging.js';

export type {
  OrchestrationLogger,
  OrchestrationEvent,
  FlowStartEvent,
  StepStartEvent,
  StepCompletedEvent,
  StepFailedEvent,
  FlowCompletedEvent,
  FlowFailedEvent,
  FlowCancelledEvent,
} from './logging.js';
