# Protocol `.ts` Fixes — Pre-Condition for WBS 17.x

| | |
|---|---|
| **Status** | Complete ✅ |
| **Created** | 2026-02-19 |
| **Blocks** | WBS 17.1.x, 17.2.x, 17.3.x, 17.4.x |
| **Files** | `packages/protocol/src/schemas/common.ts`, `packages/protocol/src/schemas/orchestration.ts` |
| **Tests** | `packages/protocol/src/schemas/orchestration.test.ts`, `packages/protocol/src/schemas/common.test.ts` |

These are the four pre-conditions that must be closed before any Phase 17 work package begins:
one required error-code harmonization decision (F-0) plus three schema-level corrections (F-1/F-2/F-3).
All four Phase 17 plans gate on these items. Executing 17.x without them will produce assumption
violations and incorrect service implementations.

---

## F-0 Resolution

**Date**: 2026-02-19

`VALIDATION_FAILED` in WBS 17.4.x gate G-1 is a **naming error** in the gate text, not a new
distinct error code. The `ErrorCode` enum in `common.ts` already contains `VALIDATION_ERROR`
(added in WBS 11.x). There is no semantic difference between the two names; both describe a request
payload that fails schema validation.

**Decision**: `VALIDATION_ERROR` is the canonical value. `VALIDATION_FAILED` must NOT be added as a
duplicate enum member. All WBS 17.x gate text that references `VALIDATION_FAILED` should be read as
`VALIDATION_ERROR`. No change to `common.ts` was required for F-0.

---

## F-2 Resolution

**Date**: 2026-02-19

**Issue A — timeout naming**: ADR-002 was reviewed in full. The ADR consistently uses the lowercase
string `'timeout'` throughout (Section 5 decision rule 3, Section 8 enforcement/validation steps,
and the Four Laws Compliance table). No conflict exists between the schema and ADR-002. The schema
value `'timeout'` is canonical. Option A (keep `'timeout'` in schema, no ADR update needed) applies.

**Issue B — cancelled state**: `'cancelled'` IS present in the `RunState` enum. The schema already
supports cancelled runs as a first-class terminal state (added during WBS 16.2.x). No additional
change was required.

**Issue C — denied state**: `'denied'` is NOT added to `RunState`. The formal mapping decision is:
runs denied by the allowlist gate before process launch are represented as
`state: 'failure'` + `errorCode: 'POLICY_DENIED'`. This keeps the state machine minimal while
preserving semantic precision through the discriminating errorCode. A JSDoc comment documenting
this decision was added to the `RunState` definition in `orchestration.ts`.

---

## Summary of Required Fixes

| # | Fix | File | Referenced By |
|---|---|---|---|
| F-0 | Resolve canonical validation error code (`VALIDATION_FAILED` vs `VALIDATION_ERROR`) and update all WBS-17 gate text to match | WBS plans/docs (17.4.x + cross-references) | 17.4.x G-1, cross-plan consistency checks |
| F-1 | Add 4 new `ErrorCode` enum values | `common.ts` | 17.1.x G-1, 17.4.x G-1 |
| F-2 | Resolve `RunState` enum: `timeout` vs `TIMED_OUT`; add `cancelled` and `denied` OR document formal mapping decisions | `orchestration.ts` | 17.1.x G-4/G-5, 17.2.x G-2/G-3, 17.3.x G-2, 17.4.x G-3/G-6 |
| F-3 | Add `truncated: z.boolean().optional()` to `RunResult.outputs[]` items | `orchestration.ts` | 17.1.x G-3, 17.2.x G-1, 17.3.x G-1, 17.4.x G-4 |

---

## Fix 1: `ErrorCode` Enum — Add Runner Error Codes

**File**: `packages/protocol/src/schemas/common.ts`
**Current location**: Lines 33–50

### What to add

The following four values are missing from the `ErrorCode` enum and are required by Phase 17 gates:

| Value | HTTP Status | Meaning | Required by |
|---|---|---|---|
| `POLICY_DENIED` | 403 | Command rejected by the allowlist gate before process launch | 17.1.x G-1, 17.4.x G-1 |
| `EXECUTION_FAILED` | 500 | Command process exited with non-zero code or runtime failure | 17.4.x G-1 |
| `EVIDENCE_WRITE_ERROR` | 500 | Service failed to persist the `RunResult` artifact after execution | 17.1.x G-1, 17.4.x G-1 |
| `RUN_NOT_FOUND` | 404 | GET request references a `runId` that does not exist in the session | 17.1.x G-1 |

### Required harmonization: `VALIDATION_FAILED` vs `VALIDATION_ERROR` (F-0)

The current enum contains `VALIDATION_ERROR` (line 35). WBS 17.4.x gate G-1 currently lists
`VALIDATION_FAILED`. This must be resolved before executing F-1. Confirm whether `VALIDATION_FAILED` is:
- (a) a **new, distinct error code** (different semantics from `VALIDATION_ERROR`), or
- (b) a **naming error** in the 17.4.x plan that should be `VALIDATION_ERROR`.

Closure criteria:
- If (a), add `VALIDATION_FAILED` alongside the four codes above and update every relevant 17.x gate/checklist.
- If (b), do not add a duplicate enum value; update 17.4.x and any copied gate text to `VALIDATION_ERROR`.
- Record the decision in this document under an explicit "F-0 resolution" note with date and owner.

### Proposed diff

```typescript
// packages/protocol/src/schemas/common.ts — ErrorCode enum addition
export const ErrorCode = z.enum([
  // System-level (FR-8)
  'VALIDATION_ERROR',    // 400 - Request payload fails schema validation
  'NOT_FOUND',           // 404 - Requested resource does not exist
  'CONFLICT',            // 409 - Request conflicts with current state
  'INTERNAL_ERROR',      // 500 - Unexpected server error
  // Domain-specific (artifact lifecycle)
  'SESSION_CLOSED',      // 409 - Attempt to write to closed session
  'REFERENCE_INVALID',   // 400 - Referenced artifact does not exist
  'VERSION_CONFLICT',    // 409 - Version already exists or violates monotonicity
  // Orchestration-specific
  'ORCHESTRATION_IN_PROGRESS',  // 409 - Flow lock held
  'PROVIDER_UNAVAILABLE',       // 503 - Provider unavailable
  'BUDGET_EXCEEDED',            // 429 - Budget/rate limit
  'ORCHESTRATION_TIMEOUT',      // 504 - Flow timeout
  // Streaming (SSE)
  'BACKPRESSURE_EXCEEDED',      // SSE stream contract (not HTTP status)
  // Runner-specific (Phase 17) ← NEW
  'POLICY_DENIED',              // 403 - Command denied by allowlist before process launch
  'EXECUTION_FAILED',           // 500 - Command process failed at runtime
  'EVIDENCE_WRITE_ERROR',       // 500 - RunResult artifact persistence failure
  'RUN_NOT_FOUND',              // 404 - Referenced runId does not exist
]);
```

### Required test additions (`common.test.ts`)

Add tests verifying each new enum value parses successfully and that an unregistered string
(e.g. `'UNKNOWN_RUNNER_ERROR'`) still fails — following the existing `safeParse` pattern.

---

## Fix 2: `RunState` Enum — Resolve Naming and Missing States

**File**: `packages/protocol/src/schemas/orchestration.ts`
**Current location**: Line 292

### Current state

```typescript
export const RunState = z.enum(['queued', 'running', 'success', 'failure', 'timeout']);
```

### Issue A: `timeout` vs `TIMED_OUT` (naming conflict with ADR-002)

ADR-002 (`Docs/03-Architecture/09-decision-records/adr-002-runner-execution-boundary.md`) uses
`TIMED_OUT` in prose (Sections 3, 5, and the Law compliance table), e.g.:

> "A run that exceeds the timeout is terminated and its `RunResult` records a `TIMED_OUT` terminal state."

The current schema uses `'timeout'` (lowercase). These two documents are in conflict.

**Resolution required (choose one)**:

| Option | Action |
|---|---|
| A — Keep `'timeout'` in schema | Update ADR-002 prose to use `'timeout'` everywhere |
| B — Change schema to `'TIMED_OUT'` | Update schema enum, update all tests, update ADR-002 cross-references |

Option A is lower risk (schema tests already pass with `'timeout'`; prose change only in ADR-002).

### Issue B: `cancelled` state not in enum

WBS 17.2.x gate G-3 requires either:
- `cancelled` is present in `RunState`, OR
- A formal decision is documented that cancelled runs are represented as `state: 'failure'`
  with a specific `errorCode`.

**Resolution required (choose one)**:

| Option | Action |
|---|---|
| A — Add `cancelled` to enum | Schema change; update tests |
| B — Document formal mapping | Create AE (architectural exception) decision: cancelled = `failure` + `errorCode: 'CONFLICT'` (or similar) |

### Issue C: `denied` state not in enum

WBS 17.1.x gate G-5 and 17.4.x gate G-3 require either:
- `denied` is present in `RunState`, OR
- A formal decision is documented that denied runs produce `RunResult` with `state: 'failure'`
  and `errorCode: 'POLICY_DENIED'`.

**Resolution required (choose one)**:

| Option | Action |
|---|---|
| A — Add `denied` to enum | Schema change; update tests |
| B — Document formal mapping | Create AE decision: denied = `failure` + `errorCode: 'POLICY_DENIED'` (natural fit with F-1) |

### Recommended resolution (Option B for both B and C)

Adding `cancelled` and `denied` as separate states increases state-machine complexity in the service
layer. Mapping them to `failure` + a discriminating `errorCode` is semantically precise and keeps
the enum minimal. Document the mapping decision as an architectural exception entry in the relevant
Phase 17 plan(s), not a new ADR.

### Proposed diff (if Option A for Issue A and Option B for Issues B/C)

```typescript
// No enum change needed beyond timeout rename (if Option B for Issue A)
export const RunState = z.enum(['queued', 'running', 'success', 'failure', 'TIMED_OUT']);
// — OR —
// If keeping 'timeout' (Option A for Issue A), no change to schema at all for Issue A
export const RunState = z.enum(['queued', 'running', 'success', 'failure', 'timeout']);
```

### Required test additions (`orchestration.test.ts`)

If the enum value changes (`timeout` → `TIMED_OUT`), the existing `RunState` tests and all
`RunResult` tests using `errorCode: 'ORCHESTRATION_TIMEOUT'` must be updated to use the canonical
name. Confirm all 618 passing tests remain green after any rename.

---

## Fix 3: `truncated` Flag — Add to `RunResult.outputs[]`

**File**: `packages/protocol/src/schemas/orchestration.ts`
**Current location**: Lines 334–351 (`RunResult` schema)

### What is missing

The `RunResult.outputs[]` item schema currently captures `stdout` and `stderr` bounded at 50,000
characters each. However, there is no field indicating whether the captured output was truncated
due to that bound. All four Phase 17 plans require this field:

> "Output buffer enforces 50,000-character limit per stream; truncated output sets `truncated: true`
> on the corresponding output entry."
> — 17.2.x acceptance criterion amendment

ADR-002 Section 5 also explicitly mandates:

> "`RunResult` schema (WBS 16.2.x) includes `truncated` flag, `TIMED_OUT` state, and `exitCode` field"

### Proposed diff

```typescript
// packages/protocol/src/schemas/orchestration.ts — RunResult outputs array item
outputs: z.array(z.object({
  command: NonEmptyString,
  exitCode: z.number().int(),
  stdout: z.string().max(50000),
  stderr: z.string().max(50000),
  durationMs: z.number().int().min(0),
  truncated: z.boolean().optional(),  // ← ADD THIS LINE
})),
```

**Semantics**: `truncated: true` means stdout or stderr (or both) were cut at the 50,000-character
boundary by the service-layer output buffer. Absence (or `false`) means the full output was captured.
The service layer is responsible for setting this flag; the schema merely defines its shape.

### Required test additions (`orchestration.test.ts`)

Add to the `RunResult` describe block:

```typescript
it('validates a RunResult output entry with truncated: true', () => {
  const result = RunResult.safeParse({
    ...validResult,
    outputs: [{ ...validOutput, truncated: true }],
  });
  expect(result.success).toBe(true);
});

it('validates a RunResult output entry with truncated omitted', () => {
  const result = RunResult.safeParse(validResult);
  expect(result.success).toBe(true);
});
```

---

## Execution Order

These items can be completed in a single commit, but all must be closed before any 17.x work package begins.

```
1. Close F-0 harmonization decision (`VALIDATION_FAILED` vs `VALIDATION_ERROR`) and update gate text
2. Apply F-1 (ErrorCode additions) to common.ts
3. Resolve RunState Issues A/B/C decisions (F-2) → apply schema change OR document exceptions
4. Apply F-3 (truncated flag) to orchestration.ts
5. Add/update tests for all schema changes
6. npm run typecheck -w @ai-collab/protocol  → must exit zero
7. npm run test -w @ai-collab/protocol       → must exit zero (618 + new tests)
8. Update this document with F-0/F-2 decisions and evidence file path
```

---

## Gate Verification Checklist

Before marking 17.1.x as ready to execute, verify all gates are satisfied:

| Gate | From | Condition | Status |
|---|---|---|---|
| H-0 | Pre-17 global | Canonical validation code selected (`VALIDATION_FAILED` or `VALIDATION_ERROR`) and all 17.x gate text aligned | [x] `VALIDATION_ERROR` is canonical; see F-0 Resolution |
| G-1 | 17.1.x | `POLICY_DENIED`, `EVIDENCE_WRITE_ERROR`, `RUN_NOT_FOUND` in `ErrorCode` | [x] All three present in `common.ts` |
| G-1 | 17.4.x | `POLICY_DENIED`, canonical validation code (per H-0), `EXECUTION_FAILED`, `EVIDENCE_WRITE_ERROR` in `ErrorCode` | [x] All four present in `common.ts` |
| G-3 | 17.1.x | `truncated: z.boolean().optional()` in `RunResult.outputs[]` | [x] Present in `orchestration.ts` |
| G-4 | 17.1.x | `RunState` timeout naming resolved and documented | [x] `'timeout'` is canonical; see F-2 Resolution Issue A |
| G-5 | 17.1.x | `denied` in `RunState` OR formal mapping decision documented | [x] Formal mapping: `failure` + `POLICY_DENIED`; see F-2 Resolution Issue C |
| G-1 | 17.2.x | `truncated` field present in `RunResult.outputs[]` | [x] Present in `orchestration.ts` |
| G-2 | 17.2.x | `RunState` timeout naming resolved | [x] `'timeout'` is canonical; see F-2 Resolution Issue A |
| G-3 | 17.2.x | `cancelled` in `RunState` OR formal mapping decision | [x] `'cancelled'` is in `RunState` enum |
| G-1 | 17.3.x | `truncated` field present | [x] Present in `orchestration.ts` |
| G-2 | 17.3.x | `RunState` timeout naming resolved | [x] `'timeout'` is canonical; see F-2 Resolution Issue A |
| G-1 | 17.4.x | Runner error codes present in `ErrorCode` | [x] All four codes present in `common.ts` |
| G-3 | 17.4.x | `denied` in `RunState` OR formal mapping decision | [x] Formal mapping: `failure` + `POLICY_DENIED`; see F-2 Resolution Issue C |
| G-4 | 17.4.x | `truncated` field present | [x] Present in `orchestration.ts` |
| G-6 | 17.4.x | `RunState` timeout naming resolved | [x] `'timeout'` is canonical; see F-2 Resolution Issue A |

---

## Source References

| Reference | Location |
|---|---|
| `RunState` enum (current) | `packages/protocol/src/schemas/orchestration.ts` line 292 |
| `RunResult` schema (current) | `packages/protocol/src/schemas/orchestration.ts` lines 334–351 |
| `ErrorCode` enum (current) | `packages/protocol/src/schemas/common.ts` lines 33–50 |
| ADR-002 (`TIMED_OUT` prose) | `Docs/03-Architecture/09-decision-records/adr-002-runner-execution-boundary.md` lines 118, 167, 190, 225 |
| 17.1.x gates | `Docs/05-Development/WBS-17/17.1.x-command-policy-and-input-validation.md` Section 0.7 |
| 17.2.x gates | `Docs/05-Development/WBS-17/17.2.x-execution-lifecycle-service.md` Section 0.7 |
| 17.3.x gates | `Docs/05-Development/WBS-17/17.3.x-result-persistence-and-retrieval.md` Section 0.7 |
| 17.4.x gates | `Docs/05-Development/WBS-17/17.4.x-error-and-observability-integration.md` Section 0.7 |
