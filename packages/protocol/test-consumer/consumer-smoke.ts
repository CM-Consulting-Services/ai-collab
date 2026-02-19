// Consumer compile smoke test - proves type exports are usable from built output
// Prerequisite: npm run build -w @ai-collab/protocol
// Run with: tsc --noEmit -p packages/protocol/test-consumer/tsconfig.json

// Runtime schema imports from built dist (not workspace source)
import {
  Artifact,
  PlanArtifact,
  CritiqueArtifact,
  DecisionArtifact,
  Session,
  Uuid,
  IsoDateTime,
  NonEmptyString,
  ArtifactType,
  SessionState,
  ErrorCode,
  ModelRef,
  ArtifactRef,
  ErrorBody,
  OkEnvelope,
  ErrEnvelope,
  ArtifactBase,
  PlanHypothesis,
  PlanStep,
  CritiqueFinding,
  JsonValue
} from '../dist/index.js';

// Type-only imports from built d.ts (proves d.ts exports work)
import type {
  Artifact as ArtifactType_,
  Plan,
  Critique,
  Decision,
  UuidType,
  IsoDateTimeType,
  SessionType,
  ArtifactBaseType,
  PlanHypothesisType,
  PlanStepType,
  CritiqueFindingType
} from '../dist/index.js';

// Type narrowing test - proves discriminated union types work
function processArtifact(artifact: ArtifactType_): string {
  switch (artifact.artifactType) {
    case 'plan':
      // Type should narrow to Plan
      return artifact.problemSummary;
    case 'critique':
      // Type should narrow to Critique
      return artifact.summary;
    case 'decision':
      // Type should narrow to Decision
      return artifact.decision;
  }
}

// Type assignment test - proves inferred types match explicit types
const _uuid: UuidType = '' as UuidType;
const _session: SessionType = {} as SessionType;
const _plan: Plan = {} as Plan;
const _critique: Critique = {} as Critique;
const _decision: Decision = {} as Decision;

// Schema callable test - proves runtime exports work (happy path)
const validPlanFixture: Plan = {
  artifactId: '550e8400-e29b-41d4-a716-446655440000',
  artifactType: 'plan',
  sessionId: 'session-123',
  version: 1,
  createdAt: '2026-01-25T12:00:00.000Z',
  model: { vendor: 'anthropic', name: 'claude-3-opus' },
  problemSummary: 'Test problem',
  hypotheses: [{
    id: 'h1',
    statement: 'Test hypothesis',
    falsification: {
      test: 'Run test',
      expectedIfTrue: 'Pass',
      expectedIfFalse: 'Fail'
    }
  }],
  assumptions: [],
  unknowns: [],
  steps: [],
  tags: []
};

const _result = Artifact.safeParse(validPlanFixture);

// Verify other schemas are callable
const _uuidResult = Uuid.safeParse('550e8400-e29b-41d4-a716-446655440000');
const _sessionResult = Session.safeParse({
  sessionId: 'test',
  state: 'open',
  createdAt: '2026-01-25T12:00:00.000Z'
});

// Suppress unused variable warnings
void processArtifact;
void _uuid;
void _session;
void _plan;
void _critique;
void _decision;
void _result;
void _uuidResult;
void _sessionResult;
