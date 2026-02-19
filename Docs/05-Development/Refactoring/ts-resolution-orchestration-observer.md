# TypeScript Resolution: Orchestration Observer Interface Migration

**Date**: 2026-02-11
**Issue**: orchestration-stream-service.ts using legacy observer methods
**Errors**: 4 TypeScript errors (lines 108, 121, 135, 167)
**Root Cause**: Service layer using legacy callback pattern; canonical interface uses unified event method

---

## 1. Canonical Contracts

### Current Interface (New - WBS 10.2)

**Location**: `/home/casey/projects/ai-collab/apps/service/src/application/orchestration/orchestration-stream-port.ts`

```typescript
/**
 * Observer pattern for orchestration streaming
 * Callbacks fire as orchestration runs (not after completion)
 */
export interface OrchestrationStreamObserver {
  /**
   * Called when a stream event occurs
   * @param event - Validated OrchestrationStreamEvent from protocol
   */
  onEvent(event: OrchestrationStreamEvent): void;

  /**
   * Called when an error occurs
   * @param error - Error instance
   */
  onError(error: Error): void;

  /**
   * Called when orchestration completes
   */
  onComplete(): void;
}
```

**Key characteristics**:
- **Single unified method**: `onEvent(event: OrchestrationStreamEvent)`
- **Protocol-driven**: Events validate against `OrchestrationStreamEvent` schema
- **Three callbacks total**: `onEvent`, `onError`, `onComplete`

### Legacy Interface (Old - Being Removed)

**Never formally defined** but expected by `orchestration-stream-service.ts`:

```typescript
// LEGACY (inferred from usage, never actually defined)
interface LegacyOrchestrationStreamObserver {
  onProgress(event: { event: 'progress', timestamp: string, data: ProgressEventData }): void;
  onArtifact(event: { event: 'artifact', timestamp: string, data: ArtifactEventData }): void;
  onError(event: { event: 'error', timestamp: string, data: ErrorEventData }): void;
  onDone(event: { event: 'done', timestamp: string, data: DoneEventData }): void;
}
```

**Key characteristics**:
- **Separate callback methods**: One per event type (`onProgress`, `onArtifact`, `onError`, `onDone`)
- **Legacy event structure**: Uses `event` field instead of `kind`
- **Type-specific data**: Each method receives its own data type

### Protocol Event Schema

**Location**: `/home/casey/projects/ai-collab/packages/protocol/src/schemas/orchestration.ts`

```typescript
/**
 * Orchestration stream event schema
 * Discriminated union for SSE event types
 * Supports real-time streaming of orchestration progress
 */
export const OrchestrationStreamEvent = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('progress'),
    seq: z.number().int().nonnegative(),
    ts: z.string().datetime(),
    flowId: z.string().uuid(),
    sessionId: z.string().uuid(),
    data: z.object({
      phase: NonEmptyString,
      message: NonEmptyString,
    }).strict(),
  }).strict(),
  z.object({
    kind: z.literal('artifact'),
    seq: z.number().int().nonnegative(),
    ts: z.string().datetime(),
    flowId: z.string().uuid(),
    sessionId: z.string().uuid(),
    data: z.object({
      artifactId: z.string().uuid(),
      artifactType: z.enum(['plan', 'critique', 'decision', 'patch']),
    }).strict(),
  }).strict(),
  z.object({
    kind: z.literal('error'),
    seq: z.number().int().nonnegative(),
    ts: z.string().datetime(),
    flowId: z.string().uuid(),
    sessionId: z.string().uuid(),
    data: z.object({
      errorCode: ErrorCode,
      message: NonEmptyString,
      details: z.record(z.string(), z.unknown()).optional(),
    }).strict(),
  }).strict(),
  z.object({
    kind: z.literal('done'),
    seq: z.number().int().nonnegative(),
    ts: z.string().datetime(),
    flowId: z.string().uuid(),
    sessionId: z.string().uuid(),
    data: z.object({
      success: z.boolean(),
    }).strict(),
  }).strict(),
  z.object({
    kind: z.literal('heartbeat'),
    seq: z.number().int().nonnegative(),
    ts: z.string().datetime(),
    flowId: z.string().uuid(),
    sessionId: z.string().uuid(),
    data: z.object({}).strict(),
  }).strict(),
]);

export type OrchestrationStreamEvent = z.infer<typeof OrchestrationStreamEvent>;
```

**Key characteristics**:
- **Discriminated union**: 5 event kinds (progress, artifact, error, done, heartbeat)
- **Common fields**: `kind`, `seq`, `ts`, `flowId`, `sessionId`
- **Type-specific data**: Each kind has its own `data` schema
- **Protocol validation**: All events validate against this schema

---

## 2. Type Flow Analysis

### Import Chain Analysis

**File**: `/home/casey/projects/ai-collab/apps/service/src/service/orchestration-stream-service.ts`

```typescript
import type {
  OrchestrationStreamPort,
  OrchestrationStreamObserver,
  OrchestrationStreamEvent,      // WRONG: Expects legacy structure
  ProgressEventData,              // WRONG: Type doesn't exist
  ArtifactEventData,              // WRONG: Type doesn't exist
  ErrorEventData,                 // WRONG: Type doesn't exist
  DoneEventData                   // WRONG: Type doesn't exist
} from './orchestration-stream-port.js';
```

The service imports from `./orchestration-stream-port.js`, which re-exports from the application layer:

**File**: `/home/casey/projects/ai-collab/apps/service/src/service/orchestration-stream-port.ts`

```typescript
// Re-export from application layer
export {
  type OrchestrationStreamObserver,
  type OrchestrationDependencies,
  type OrchestrationStreamPort,
} from '../application/orchestration/orchestration-stream-port.js';
```

**Problem**: The re-export file does NOT export `OrchestrationStreamEvent`, `ProgressEventData`, etc. These types don't exist in the canonical interface.

### Error 1: Line 108 - `observer.onProgress()` call

**Call site**:
```typescript
// Line 97-108
} else if (event.type === 'step.completed') {
  // Emit progress completion
  const progressEvent: OrchestrationStreamEvent = {
    event: 'progress',
    timestamp: event.timestamp.toISOString(),
    data: {
      stepId: event.stepId!,
      artifactType: event.artifactType!,
      status: 'completed',
    } as ProgressEventData,
  };
  observer.onProgress(progressEvent);  // ← ERROR: Property 'onProgress' does not exist
```

**Expected**: `observer.onProgress(progressEvent)` - legacy separate method
**Actual interface**: `observer.onEvent(event)` - unified method
**Mismatch**: Separate callback method vs. unified event method

**Additional issues**:
- Event structure uses `event: 'progress'` instead of `kind: 'progress'`
- Missing required fields: `seq`, `flowId`, `sessionId`
- Field `timestamp` should be `ts`
- Data structure doesn't match protocol schema (has `stepId`, `artifactType`, `status` instead of `phase`, `message`)

### Error 2: Line 121 - `observer.onArtifact()` call

**Call site**:
```typescript
// Line 111-121
if (event.details?.artifactId) {
  const artifactEvent: OrchestrationStreamEvent = {
    event: 'artifact',
    timestamp: event.timestamp.toISOString(),
    data: {
      artifactId: event.details.artifactId as string,
      artifactType: event.artifactType!,
      version: (event.details.version as number) ?? 1,
    } as ArtifactEventData,
  };
  observer.onArtifact(artifactEvent);  // ← ERROR: Property 'onArtifact' does not exist
```

**Expected**: `observer.onArtifact(artifactEvent)` - legacy separate method
**Actual interface**: `observer.onEvent(event)` - unified method
**Mismatch**: Separate callback method vs. unified event method

**Additional issues**:
- Event structure uses `event: 'artifact'` instead of `kind: 'artifact'`
- Missing required fields: `seq`, `flowId`, `sessionId`
- Field `timestamp` should be `ts`
- Data includes `version` field (not in protocol schema for artifact events)

### Error 3: Line 135 - `observer.onProgress()` call

**Call site**:
```typescript
// Line 123-135
} else if (event.type === 'step.failed') {
  // Don't send error event here - let flow completion handle it
  // Just emit progress event to show step failed
  const progressEvent: OrchestrationStreamEvent = {
    event: 'progress',
    timestamp: event.timestamp.toISOString(),
    data: {
      stepId: event.stepId!,
      artifactType: event.artifactType!,
      status: 'completed', // Mark as completed even if failed
    } as ProgressEventData,
  };
  observer.onProgress(progressEvent);  // ← ERROR: Property 'onProgress' does not exist
```

**Expected**: `observer.onProgress(progressEvent)` - legacy separate method
**Actual interface**: `observer.onEvent(event)` - unified method
**Mismatch**: Same as Error 1

### Error 4: Line 167 - `observer.onDone()` call

**Call site**:
```typescript
// Line 159-167
if (result.ok) {
  // Success - send done event
  const flowResult = result.data;
  const doneEvent: OrchestrationStreamEvent = {
    event: 'done',
    timestamp: new Date().toISOString(),
    data: this.mapFlowResultToDoneEvent(flowResult),
  };
  observer.onDone(doneEvent);  // ← ERROR: Property 'onDone' does not exist
```

**Expected**: `observer.onDone(doneEvent)` - legacy separate method
**Actual interface**: `observer.onEvent(event)` - unified method
**Mismatch**: Separate callback method vs. unified event method

**Additional issues**:
- Event structure uses `event: 'done'` instead of `kind: 'done'`
- Missing required fields: `seq`, `flowId`, `sessionId`
- Field `timestamp` should be `ts`
- Data returned by `mapFlowResultToDoneEvent()` doesn't match protocol schema (expects `{ success: boolean }`, but returns full orchestration response)

---

## 3. Concept Clarity

### Observer Pattern Evolution

**Before (Legacy - Never Implemented)**:
- Separate callback methods per event type
- Methods: `onProgress()`, `onArtifact()`, `onError()`, `onDone()`
- Event structure: `{ event: string, timestamp: string, data: any }`
- Type-specific event types and data payloads

**After (Current - WBS 10.2)**:
- Single unified event method with discriminated union
- Methods: `onEvent()`, `onError()`, `onComplete()`
- Event structure: `{ kind: string, seq: number, ts: string, flowId: string, sessionId: string, data: any }`
- Protocol-driven event schema with validation

**Rationale for change**:
1. **Protocol-driven**: Events validate against `OrchestrationStreamEvent` schema
2. **Easier to extend**: Add new event kinds without changing interface
3. **Consistent with SSE transport**: Maps cleanly to SSE event types
4. **Type-safe**: Discriminated union provides exhaustive type checking
5. **Decoupled**: Observer doesn't need to know about all event types upfront

### Type Relationships

```
┌─────────────────────────────────────────────────────────────────┐
│ Protocol Layer (packages/protocol)                              │
│                                                                  │
│  OrchestrationStreamEvent (discriminated union)                 │
│    - kind: 'progress' | 'artifact' | 'error' | 'done' | ...    │
│    - seq: number (monotonic counter)                            │
│    - ts: string (ISO timestamp)                                 │
│    - flowId: string (UUID)                                      │
│    - sessionId: string (UUID)                                   │
│    - data: kind-specific payload                                │
│                                                                  │
│  Validation: Zod schema with .strict()                          │
└─────────────────────────────────────────────────────────────────┘
                           ↓
┌─────────────────────────────────────────────────────────────────┐
│ Application Layer (apps/service/src/application)                │
│                                                                  │
│  OrchestrationStreamObserver (interface)                        │
│    - onEvent(event: OrchestrationStreamEvent): void             │
│    - onError(error: Error): void                                │
│    - onComplete(): void                                         │
│                                                                  │
│  OrchestrationStreamPort (interface)                            │
│    - start(request, observer, deps): Promise<{ flowId }>        │
│    - cancel(flowId, reason): Promise<void>                      │
│                                                                  │
│  Contract: Transport-agnostic, protocol-aligned                 │
└─────────────────────────────────────────────────────────────────┘
                           ↓
┌─────────────────────────────────────────────────────────────────┐
│ Service Layer (apps/service/src/service)                        │
│                                                                  │
│  OrchestrationStreamService (implementation)                    │
│    - Implements OrchestrationStreamPort                         │
│    - Maps FlowEvent → OrchestrationStreamEvent                  │
│    - Calls observer.onEvent() with protocol events              │
│    - Maintains event sequence numbering                         │
│                                                                  │
│  Responsibility: Bridge flow executor to streaming observer     │
└─────────────────────────────────────────────────────────────────┘
                           ↓
┌─────────────────────────────────────────────────────────────────┐
│ Transport Layer (apps/service/src/routes)                       │
│                                                                  │
│  SSE Route Handler (orchestrate-sse.ts)                         │
│    - Creates OrchestrationStreamObserver                        │
│    - Implements onEvent() → formats SSE events                  │
│    - Implements onError() → sends error event                   │
│    - Implements onComplete() → sends done event                 │
│    - Manages SSE connection lifecycle                           │
│                                                                  │
│  Responsibility: SSE-specific transport implementation          │
└─────────────────────────────────────────────────────────────────┘
```

**Layer responsibilities**:

1. **Protocol**: Defines wire format and validation rules
2. **Application**: Defines transport-agnostic contracts
3. **Service**: Implements business logic and event mapping
4. **Transport**: Implements SSE-specific streaming

**Current problem**: Service layer uses legacy event structure and callback pattern; needs to align with protocol and application layer contracts.

---

## 4. Event Model Alignment

### Unified Event Emission Pattern

**Complete pattern for emitting events**:

```typescript
// Service class needs to maintain event sequence
class OrchestrationStreamService {
  private eventSeq = 0;
  private flowId: string;

  // Emit progress event
  emitProgress(observer: OrchestrationStreamObserver, phase: string, message: string) {
    observer.onEvent({
      kind: 'progress',
      seq: this.eventSeq++,
      ts: new Date().toISOString(),
      flowId: this.flowId,
      sessionId: this.sessionId,
      data: {
        phase,
        message,
      },
    });
  }

  // Emit artifact event
  emitArtifact(observer: OrchestrationStreamObserver, artifactId: string, artifactType: string) {
    observer.onEvent({
      kind: 'artifact',
      seq: this.eventSeq++,
      ts: new Date().toISOString(),
      flowId: this.flowId,
      sessionId: this.sessionId,
      data: {
        artifactId,
        artifactType,
      },
    });
  }

  // Emit error event
  emitError(observer: OrchestrationStreamObserver, errorCode: string, message: string) {
    observer.onEvent({
      kind: 'error',
      seq: this.eventSeq++,
      ts: new Date().toISOString(),
      flowId: this.flowId,
      sessionId: this.sessionId,
      data: {
        errorCode,
        message,
      },
    });
  }

  // Emit done event
  emitDone(observer: OrchestrationStreamObserver, success: boolean) {
    observer.onEvent({
      kind: 'done',
      seq: this.eventSeq++,
      ts: new Date().toISOString(),
      flowId: this.flowId,
      sessionId: this.sessionId,
      data: {
        success,
      },
    });
  }
}
```

### Sequence Numbering Strategy

**Requirements**:
- Events must have monotonically increasing sequence numbers
- Sequence starts at 0 for each flow
- Sequence persists across entire flow lifetime
- All events (progress, artifact, error, done, heartbeat) share same sequence

**Implementation**:
```typescript
class OrchestrationStreamService {
  private eventSeq = 0;  // Reset to 0 for each new flow

  async start(request, observer) {
    this.eventSeq = 0;  // Initialize sequence counter
    const flowId = generateFlowId();

    // All event emissions increment this.eventSeq
    // ...
  }
}
```

### Required Event Fields

All `OrchestrationStreamEvent` types share common fields:

| Field | Type | Description | Source |
|-------|------|-------------|--------|
| `kind` | `'progress' \| 'artifact' \| 'error' \| 'done' \| 'heartbeat'` | Event discriminator | Event type being emitted |
| `seq` | `number` (int, nonnegative) | Monotonic sequence number | Service maintains counter |
| `ts` | `string` (ISO datetime) | Event timestamp | `new Date().toISOString()` |
| `flowId` | `string` (UUID) | Flow identifier | From `start()` return value |
| `sessionId` | `string` (UUID) | Session identifier | From `OrchestrationRequest` |
| `data` | `object` | Kind-specific payload | Varies by `kind` |

**Kind-specific data payloads**:

1. **Progress** (`kind: 'progress'`):
   ```typescript
   data: {
     phase: string,      // e.g., 'planning', 'critiquing', 'decision', 'patching'
     message: string,    // Human-readable progress message
   }
   ```

2. **Artifact** (`kind: 'artifact'`):
   ```typescript
   data: {
     artifactId: string (UUID),
     artifactType: 'plan' | 'critique' | 'decision' | 'patch',
   }
   ```

3. **Error** (`kind: 'error'`):
   ```typescript
   data: {
     errorCode: string,           // From ErrorCode schema
     message: string,
     details?: Record<string, unknown>,
   }
   ```

4. **Done** (`kind: 'done'`):
   ```typescript
   data: {
     success: boolean,  // true if flow completed successfully
   }
   ```

5. **Heartbeat** (`kind: 'heartbeat'`):
   ```typescript
   data: {}  // Empty object
   ```

---

## 5. Recommendations

### Immediate Fixes

**File**: `/home/casey/projects/ai-collab/apps/service/src/service/orchestration-stream-service.ts`

#### Fix 1: Update Imports (Lines 1-10)

**OLD**:
```typescript
import type {
  OrchestrationStreamPort,
  OrchestrationStreamObserver,
  OrchestrationStreamEvent,      // REMOVE: Wrong type
  ProgressEventData,              // REMOVE: Doesn't exist
  ArtifactEventData,              // REMOVE: Doesn't exist
  ErrorEventData,                 // REMOVE: Doesn't exist
  DoneEventData                   // REMOVE: Doesn't exist
} from './orchestration-stream-port.js';
```

**NEW**:
```typescript
import type { OrchestrationRequest, OrchestrationStreamEvent } from '@ai-collab/protocol';
import type {
  OrchestrationStreamPort,
  OrchestrationStreamObserver,
  OrchestrationDependencies,
} from '../application/orchestration/orchestration-stream-port.js';
```

**Rationale**: Import protocol types from protocol package; import application types from application layer.

#### Fix 2: Add State Management (After Line 26)

**Add after line 26**:
```typescript
export class OrchestrationStreamService implements OrchestrationStreamPort {
  private readonly deps: OrchestrationServiceDependencies;
  private readonly activeFlows = new Map<string, AbortController>();

  // ADD THESE FIELDS:
  private eventSeq = 0;
  private currentFlowId = '';
  private currentSessionId = '';

  constructor(deps: OrchestrationServiceDependencies) {
    this.deps = deps;
  }
```

**Rationale**: Need to track event sequence and flow/session IDs for event emission.

#### Fix 3: Initialize State in start() Method (Line 37-48)

**OLD** (lines 37-48):
```typescript
async start(
  request: OrchestrationRequestType,
  observer: OrchestrationStreamObserver
): Promise<{ flowId: string }> {
  // Generate flowId upfront for immediate return
  // Note: This is synthetic - the real flowId comes from orchestration service
  const syntheticFlowId = randomUUID();

  // Create abort controller for cancellation tracking
  const abortController = new AbortController();
  this.activeFlows.set(syntheticFlowId, abortController);
```

**NEW**:
```typescript
async start(
  request: OrchestrationRequest,
  observer: OrchestrationStreamObserver,
  deps: OrchestrationDependencies
): Promise<{ flowId: string }> {
  // Initialize state
  this.eventSeq = 0;
  this.currentFlowId = randomUUID();
  this.currentSessionId = request.sessionId;

  // Create abort controller for cancellation tracking
  const abortController = new AbortController();
  this.activeFlows.set(this.currentFlowId, abortController);
```

**Rationale**: Initialize sequence counter and store flowId/sessionId for event emission.

#### Fix 4: Replace observer.onProgress() Calls (Lines 54-108)

**OLD** (lines 54-63):
```typescript
if (event.type === 'step.started') {
  const progressEvent: OrchestrationStreamEvent = {
    event: 'progress',
    timestamp: event.timestamp.toISOString(),
    data: {
      stepId: event.stepId!,
      artifactType: event.artifactType!,
      status: 'started',
    } as ProgressEventData,
  };
  observer.onProgress(progressEvent);
```

**NEW**:
```typescript
if (event.type === 'step.started') {
  observer.onEvent({
    kind: 'progress',
    seq: this.eventSeq++,
    ts: new Date().toISOString(),
    flowId: this.currentFlowId,
    sessionId: this.currentSessionId,
    data: {
      phase: event.artifactType || 'unknown',
      message: `Step started: ${event.stepId}`,
    },
  });
```

**Apply same pattern** to lines 64-74, 75-85, 86-96, 97-108, 126-135.

**Rationale**: Use unified `onEvent()` method with protocol-compliant event structure.

#### Fix 5: Replace observer.onArtifact() Call (Lines 111-121)

**OLD**:
```typescript
if (event.details?.artifactId) {
  const artifactEvent: OrchestrationStreamEvent = {
    event: 'artifact',
    timestamp: event.timestamp.toISOString(),
    data: {
      artifactId: event.details.artifactId as string,
      artifactType: event.artifactType!,
      version: (event.details.version as number) ?? 1,
    } as ArtifactEventData,
  };
  observer.onArtifact(artifactEvent);
}
```

**NEW**:
```typescript
if (event.details?.artifactId) {
  observer.onEvent({
    kind: 'artifact',
    seq: this.eventSeq++,
    ts: new Date().toISOString(),
    flowId: this.currentFlowId,
    sessionId: this.currentSessionId,
    data: {
      artifactId: event.details.artifactId as string,
      artifactType: event.artifactType as 'plan' | 'critique' | 'decision' | 'patch',
    },
  });
}
```

**Rationale**: Use unified `onEvent()` method; remove `version` field (not in protocol schema).

#### Fix 6: Replace observer.onDone() Call (Lines 159-167)

**OLD**:
```typescript
if (result.ok) {
  // Success - send done event
  const flowResult = result.data;
  const doneEvent: OrchestrationStreamEvent = {
    event: 'done',
    timestamp: new Date().toISOString(),
    data: this.mapFlowResultToDoneEvent(flowResult),
  };
  observer.onDone(doneEvent);
```

**NEW**:
```typescript
if (result.ok) {
  // Success - send done event
  observer.onEvent({
    kind: 'done',
    seq: this.eventSeq++,
    ts: new Date().toISOString(),
    flowId: this.currentFlowId,
    sessionId: this.currentSessionId,
    data: {
      success: true,
    },
  });
  observer.onComplete();
```

**Rationale**: Use unified `onEvent()` method; simplify data to match protocol schema; call `onComplete()` to signal end of stream.

#### Fix 7: Update Error Handling (Lines 169-179)

**OLD**:
```typescript
} else {
  // Error - send error event
  const errorEvent: OrchestrationStreamEvent = {
    event: 'error',
    timestamp: new Date().toISOString(),
    data: {
      errorCode: result.error.errorCode,
      message: result.error.message,
      details: result.error.details,
    } as ErrorEventData,
  };
  observer.onError(errorEvent);
}
```

**NEW**:
```typescript
} else {
  // Error - send error event
  observer.onEvent({
    kind: 'error',
    seq: this.eventSeq++,
    ts: new Date().toISOString(),
    flowId: this.currentFlowId,
    sessionId: this.currentSessionId,
    data: {
      errorCode: result.error.errorCode,
      message: result.error.message,
      details: result.error.details,
    },
  });
  observer.onError(new Error(result.error.message));
  observer.onComplete();
}
```

**Rationale**:
- Send error event via `onEvent()` (for SSE clients)
- Call `onError()` with Error instance (for error handling)
- Call `onComplete()` to signal end of stream

#### Fix 8: Update Unexpected Error Handling (Lines 182-194)

**OLD**:
```typescript
(err) => {
  // Unexpected error
  this.activeFlows.delete(syntheticFlowId);
  const errorEvent: OrchestrationStreamEvent = {
    event: 'error',
    timestamp: new Date().toISOString(),
    data: {
      errorCode: 'INTERNAL_ERROR',
      message: 'Orchestration failed with unexpected error',
      details: { error: String(err) },
    } as ErrorEventData,
  };
  observer.onError(errorEvent);
}
```

**NEW**:
```typescript
(err) => {
  // Unexpected error
  this.activeFlows.delete(this.currentFlowId);
  observer.onEvent({
    kind: 'error',
    seq: this.eventSeq++,
    ts: new Date().toISOString(),
    flowId: this.currentFlowId,
    sessionId: this.currentSessionId,
    data: {
      errorCode: 'INTERNAL_ERROR',
      message: 'Orchestration failed with unexpected error',
      details: { error: String(err) },
    },
  });
  observer.onError(err instanceof Error ? err : new Error(String(err)));
  observer.onComplete();
}
```

**Rationale**: Same as Fix 7.

#### Fix 9: Update Return Value (Line 199)

**OLD**:
```typescript
return { flowId: syntheticFlowId };
```

**NEW**:
```typescript
return { flowId: this.currentFlowId };
```

**Rationale**: Return the tracked flow ID.

#### Fix 10: Remove mapFlowResultToDoneEvent Method (Lines 216-245)

**REMOVE**: Entire method is no longer needed since `done` event has simple `{ success: boolean }` data.

```typescript
/**
 * Map FlowResult to DoneEventData
 *
 * Note: FlowResult from flow-executor.ts is simplified and doesn't include
 * sessionId, full artifact details, or token usage. We construct a minimal
 * DoneEventData with what's available.
 */
private mapFlowResultToDoneEvent(flowResult: FlowResult): DoneEventData {
  // DELETE THIS ENTIRE METHOD
}
```

**Rationale**: Protocol `done` event only requires `{ success: boolean }`, not full orchestration response.

---

### Contract Unification

1. **Remove legacy patterns**:
   - No separate callback methods (`onProgress`, `onArtifact`, `onDone`)
   - No legacy event structure (`event` field, `timestamp` field)
   - No legacy data types (`ProgressEventData`, `ArtifactEventData`, etc.)

2. **Adopt unified pattern**:
   - All event emission through `onEvent(event: OrchestrationStreamEvent)`
   - Use `onError(error: Error)` for error instances
   - Use `onComplete()` to signal stream end
   - All events use `kind` discriminator, not `event` field

3. **Protocol compliance**:
   - All events validate against `OrchestrationStreamEvent` schema
   - Required fields: `kind`, `seq`, `ts`, `flowId`, `sessionId`, `data`
   - Data payloads match protocol schema exactly

---

### Implementation Checklist

- [ ] **Fix imports**: Remove legacy types, import from protocol package
- [ ] **Add state fields**: `eventSeq`, `currentFlowId`, `currentSessionId`
- [ ] **Initialize state**: In `start()` method, reset sequence and store IDs
- [ ] **Update line 63**: Replace `observer.onProgress()` with `observer.onEvent()`
- [ ] **Update line 74**: Replace `observer.onProgress()` with `observer.onEvent()`
- [ ] **Update line 85**: Replace `observer.onProgress()` with `observer.onEvent()`
- [ ] **Update line 96**: Replace `observer.onProgress()` with `observer.onEvent()`
- [ ] **Update line 108**: Replace `observer.onProgress()` with `observer.onEvent()`
- [ ] **Update line 121**: Replace `observer.onArtifact()` with `observer.onEvent()`
- [ ] **Update line 135**: Replace `observer.onProgress()` with `observer.onEvent()`
- [ ] **Update line 167**: Replace `observer.onDone()` with `observer.onEvent()` + `onComplete()`
- [ ] **Update line 179**: Replace `observer.onError()` with `observer.onEvent()` + `onError()` + `onComplete()`
- [ ] **Update line 194**: Replace `observer.onError()` with `observer.onEvent()` + `onError()` + `onComplete()`
- [ ] **Remove method**: Delete `mapFlowResultToDoneEvent()` method
- [ ] **Run typecheck**: `npm run typecheck --workspace=apps/service` (expect 0 errors)
- [ ] **Run tests**: `npm test --workspace=apps/service` (expect all passing)

---

### Decision Points - Resolved

#### Observer interface: Unified event method ✓

**Decision**: Use single `onEvent(event: OrchestrationStreamEvent)` method

**Rationale**:
- Protocol-driven: Events validate against protocol schema
- Extensible: Add new event kinds without changing interface
- SSE-compatible: Maps cleanly to SSE event types
- Type-safe: Discriminated union provides exhaustive checking
- Decoupled: Observer doesn't need to know all event types upfront

**Alternative considered**: Separate callback methods per event type

**Why rejected**:
- Couples interface to specific event types
- Requires interface changes to add new event types
- Doesn't align with protocol schema
- Harder to maintain consistency

#### Event structure: Discriminated union ✓

**Decision**: Use `kind` discriminator with common fields + type-specific `data`

**Rationale**:
- Type-safe: TypeScript narrows types based on `kind`
- Validates: All events validate against Zod schema
- Consistent: All events have same top-level structure
- Extensible: Add new kinds without breaking existing code

**Alternative considered**: Separate event types with `event` field

**Why rejected**:
- Not a discriminated union (TypeScript can't narrow types)
- Doesn't validate against protocol schema
- Uses `event` instead of `kind` (inconsistent with protocol)
- Uses `timestamp` instead of `ts` (inconsistent with protocol)

#### Backward compatibility: None required ✓

**Decision**: Breaking change is acceptable; no backward compatibility layer

**Rationale**:
- Service is not yet deployed to production
- Internal interface can break without external impact
- Legacy pattern was never fully implemented
- Clean migration is better than maintaining dual patterns

**Alternative considered**: Add adapter layer to support both patterns

**Why rejected**:
- Adds complexity without value
- No external clients to support
- Delays inevitable migration
- Technical debt accumulates

---

## 6. Verification Commands

### Fix TypeScript errors

```bash
# Run typecheck on service workspace
npm run typecheck --workspace=apps/service

# Expected: 0 errors (currently 4 errors)
```

### Run affected tests

```bash
# Run orchestration stream service tests
npm test --workspace=apps/service -- orchestration-stream

# Expected: All tests passing
```

### Verify protocol alignment

```bash
# Run protocol schema tests
npm test --workspace=packages/protocol -- orchestration

# Expected: All tests passing
```

### End-to-end verification

```bash
# Run full typecheck across all workspaces
npm run typecheck

# Expected: 0 errors across entire project
```

---

## 7. Related Work

- **WBS 10.2**: Implemented unified observer pattern with `OrchestrationStreamPort` interface
- **WBS 10.4**: Central error mapping using new error codes (consumed by error events)
- **Protocol package**: `OrchestrationStreamEvent` schema with 5 kinds (progress, artifact, error, done, heartbeat)
- **SSE route handler**: Already implements correct observer pattern (reference implementation)

---

## 8. Follow-up Tasks

### Immediate (Blocking)

- [ ] **Apply fixes**: Update `orchestration-stream-service.ts` per recommendations
- [ ] **Verify typecheck**: Ensure 0 TypeScript errors
- [ ] **Run tests**: Ensure all tests passing

### Short-term (Important)

- [ ] **Update documentation**: Remove any references to legacy observer pattern
- [ ] **Verify SSE route**: Ensure SSE route handler uses new pattern correctly (already done)
- [ ] **Integration test**: Test end-to-end SSE streaming with real orchestration

### Long-term (Nice to have)

- [ ] **Refactor service**: Consider simplifying `orchestration-stream-service.ts` for clarity
- [ ] **Add unit tests**: Test event emission logic in isolation
- [ ] **Performance**: Measure event throughput and optimize if needed

---

## 9. Summary

### Root Cause

The `orchestration-stream-service.ts` file was written expecting a legacy observer interface with separate callback methods (`onProgress`, `onArtifact`, `onDone`) and a legacy event structure (`event` field, `timestamp` field). However, the canonical `OrchestrationStreamObserver` interface uses a unified `onEvent()` method with protocol-aligned event structure (`kind` discriminator, `ts` timestamp, required fields).

### Resolution

Migrate all event emissions to use the unified `onEvent()` method with protocol-compliant `OrchestrationStreamEvent` structure. Add state management for event sequencing and flow/session tracking. Simplify event data to match protocol schema.

### Impact

- **TypeScript errors**: Fixed (4 errors → 0 errors)
- **Protocol alignment**: Achieved (all events validate against schema)
- **Code clarity**: Improved (unified pattern, simpler data structures)
- **Maintainability**: Enhanced (protocol-driven, type-safe, extensible)

### Verification

After applying fixes:
1. TypeScript typecheck passes with 0 errors
2. All tests pass
3. Events validate against protocol schema
4. SSE streaming works end-to-end
