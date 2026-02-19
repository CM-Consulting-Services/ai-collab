# Schema Definitions v1

| | |
|------------|----------------------------------------------|
| **Project** | AI Code Collaboration Tool |
| **Purpose** | Canonical human-readable reference for v1 protocol schemas |
| **Version** | 1.0 |
| **Status** | Active |

---

## 1. Schema Versioning Overview

### What v1 Means

Version 1 (v1) represents the initial stable schema definitions for the AI Collaboration Service. These schemas define the contract between all system components for the duration of the v1 lifecycle.

v1 is not a draft. Schemas documented here are considered production-ready for their stated scope. However, v1 does not guarantee feature completeness. Some schema categories are marked as Partial or Not Defined because they are not yet formalized.

### Stability Expectations

Schemas marked as Implemented are stable within v1. Changes to these schemas follow the compatibility rules defined in this document.

Schemas marked as Partial have defined structure but incomplete coverage. Additional fields or constraints may be added without breaking compatibility.

Schemas marked as Not Defined have no v1 specification. When defined, they will be added as new schemas, not modifications to existing ones.

### Compatibility Within v1

Within the v1 lifecycle, the following changes are permitted without version increment:

- Adding optional fields with explicit defaults
- Adding new artifact types that do not modify existing types
- Clarifying field descriptions without changing semantics

The following changes require explicit versioning or ADR:

- Removing fields
- Changing field types or constraints
- Adding required fields without defaults
- Modifying validation refinements

Compatibility is evaluated at the schema level, not the document level. A change to one schema does not affect compatibility of other schemas.

---

## 2. Schema Governance Rules

The following rules apply to all v1 schemas.

### Required vs Optional Field Rules

A field is required if its absence makes the data invalid. Required fields must always be present and must pass validation.

A field is optional if valid data can exist without it. Optional fields may be absent or explicitly null where permitted.

No field may be conditionally required based on runtime context. If a field is sometimes required, it must be modeled as required with validation refinements, not as optional with implicit requirements.

### Default Value Rules

Default values must be declared in the schema, not assumed by implementations.

When a default is declared, absence of the field is equivalent to presence of the default value. Implementations must apply defaults consistently.

Defaults must be deterministic. Time-based, random, or context-dependent defaults are forbidden in schema definitions. Such values are assigned by the application layer before validation.

### Prohibited Patterns

The following patterns are forbidden in v1 schemas:

- Implicit fields that exist in implementation but not in schema
- Type coercion where one type is silently converted to another
- Unknown field acceptance where undeclared fields pass validation
- Nullable required fields where a field is required but may be null
- Polymorphic fields where a field accepts multiple unrelated types without discrimination

### Validation Expectations

All schemas use strict validation. Unknown fields are rejected.

Validation occurs at boundaries. Data that passes boundary validation is structurally trusted within the trusted zone.

Validation refinements (cross-field constraints) are part of the schema. A value that passes field-level validation but fails refinement is invalid.

Validation is deterministic. The same input always produces the same validation result.

---

## 3. Artifact Schemas (v1)

### Artifact Base

All artifacts share a common base structure. The base schema is not instantiated directly; it is extended by specific artifact types.

**Purpose**: Define identity, versioning, and provenance fields common to all artifacts.

**Required Fields**:

- **artifactId**: Universally unique identifier for the artifact. Format is UUID v4. Assigned at creation and never changes.
- **artifactType**: Discriminator indicating the artifact kind. One of: plan, critique, decision, patch. Determines which extended schema applies.
- **sessionId**: Identifier of the session containing this artifact. Artifacts belong to exactly one session.
- **version**: Integer version number starting at 1. Incremented for each new version of the same artifact identity.
- **createdAt**: ISO 8601 timestamp of artifact creation. Assigned by the service, not the client.
- **model**: Reference to the model that produced this artifact. Contains vendor, name, and optional version.

**Optional Fields**:

- **supersedesVersion**: Integer indicating which previous version this artifact supersedes. Required when version is 2 or higher. Must be absent when version is 1.
- **tags**: Array of string labels for categorization. Defaults to empty array.
- **metadata**: Key-value map for extensible properties. No schema enforcement on values.

**Identity Rules**:

An artifact is uniquely identified by the combination of artifactId and version. Two artifacts with the same artifactId but different versions are related versions of the same logical artifact.

**Invariants**:

- Version 1 artifacts must not have supersedesVersion
- Version 2+ artifacts must have supersedesVersion
- supersedesVersion must be less than version
- artifactType must match the discriminator of the extended schema

---

### Plan Artifact

**Purpose**: Represent structured reasoning about a problem, including hypotheses and proposed investigation steps.

**Required Fields** (in addition to base):

- **problemSummary**: Non-empty string describing the problem being addressed.
- **hypotheses**: Array of hypothesis objects. Must contain at least one hypothesis.

**Hypothesis Object Required Fields**:

- **id**: Non-empty string identifier for the hypothesis within this plan.
- **statement**: Non-empty string stating the hypothesis.
- **falsification**: Object describing how to test the hypothesis.
  - **test**: Non-empty string describing the test to perform.
  - **expectedIfTrue**: Non-empty string describing expected outcome if hypothesis is correct.
  - **expectedIfFalse**: Non-empty string describing expected outcome if hypothesis is incorrect.

**Optional Fields**:

- **assumptions**: Array of strings listing assumptions made. Defaults to empty array.
- **unknowns**: Array of strings listing known unknowns. Defaults to empty array.
- **steps**: Array of step objects describing investigation sequence. Defaults to empty array.

**Step Object Fields**:

- **id**: Required. Non-empty string identifier for the step.
- **title**: Required. Non-empty string title of the step.
- **details**: Optional. String providing additional detail.
- **produces**: Optional. Array of strings listing expected outputs. Defaults to empty array.

**Invariants**:

- artifactType must be "plan"
- At least one hypothesis must be present
- Hypothesis IDs should be unique within the plan (not enforced by schema)
- Step IDs should be unique within the plan (not enforced by schema)

---

### Critique Artifact

**Purpose**: Represent critical analysis of another artifact, identifying gaps, risks, and recommendations.

**Required Fields** (in addition to base):

- **target**: Reference to the artifact being critiqued. Contains artifactId and version.
- **summary**: Non-empty string summarizing the critique.
- **findings**: Array of finding objects. Must contain at least one finding.

**Finding Object Required Fields**:

- **id**: Non-empty string identifier for the finding within this critique.
- **category**: Category of the finding. One of: gap, risk, assumption, logic, scope, security, performance, other.
- **statement**: Non-empty string stating the finding.

**Finding Object Optional Fields**:

- **evidence**: String providing supporting evidence.
- **recommendation**: String suggesting how to address the finding.
- **severity**: Severity level. One of: low, medium, high, critical. Defaults to medium.

**Invariants**:

- artifactType must be "critique"
- Target reference must include both artifactId and version
- At least one finding must be present
- Finding IDs should be unique within the critique (not enforced by schema)

---

### Decision Artifact

**Purpose**: Represent a decision synthesized from plans and critiques, determining next actions.

**Required Fields** (in addition to base):

- **decision**: Non-empty string stating the decision made.
- **rationale**: Non-empty string explaining the reasoning behind the decision.
- **considered**: Array of artifact references that were considered in making this decision. Must contain at least one reference.

**Optional Fields**:

- **closesSession**: Boolean indicating whether this decision closes the session. Defaults to false.

**Invariants**:

- artifactType must be "decision"
- At least one artifact must be in the considered list
- All considered references must include both artifactId and version
- If closesSession is true, the session transitions to closed state upon persistence

### Patch Artifact

**Purpose**: Represent a structured code change authorized by a Decision artifact, with per-file, per-hunk granularity and payload bounds.

**Required Fields** (in addition to base):

- **appliesTo**: ArtifactRef pointing to the Decision that authorized this patch. Must include both artifactId (UUID) and version (integer >= 1).
- **summary**: Non-empty string describing the purpose of the patch.
- **targetFiles**: Array of PatchFile objects (min 1, max 50 per patch).

**PatchFile Fields**:

- **path**: Non-empty string — file path being modified.
- **language**: Optional string — programming language of the file.
- **hunks**: Array of PatchHunk objects (min 1, max 100 per file).

**PatchHunk Fields**:

- **oldRange**: Object with `start` (int >= 0) and `count` (int >= 0) — the original line range.
- **newRange**: Object with `start` (int >= 0) and `count` (int >= 0) — the replacement line range.
- **oldContent**: String — original content being replaced.
- **newContent**: String — replacement content.

**Payload Bounds**:

- Max 50 files per patch
- Max 100 hunks per file
- Max 100KB total content size across all hunks (oldContent + newContent, measured in UTF-8 bytes using a runtime-portable implementation)

**Invariants**:

- artifactType must be "patch"
- All nested objects enforce strict mode (unknown fields rejected at every level)
- Payload size is computed using a portable UTF-8 byte length helper (no Node.js `Buffer` dependency)
- appliesTo reference must include valid UUID and version >= 1

---

## 4. Session Schemas (v1)

### Session

**Purpose**: Represent a bounded collaboration context containing related artifacts.

**Required Fields**:

- **sessionId**: Non-empty string identifier for the session. Assigned at creation.
- **state**: Current lifecycle state. One of: open, closed.
- **createdAt**: ISO 8601 timestamp of session creation.

**Optional Fields**:

- **closedAt**: ISO 8601 timestamp of session closure. Required when state is closed. Must be absent when state is open.
- **metadata**: Key-value map for extensible properties.

**Lifecycle Constraints**:

- Sessions are created in the open state
- Sessions transition from open to closed when a decision with closesSession=true is persisted
- Closed sessions cannot return to open state
- Artifacts can only be added to open sessions
- Closed sessions remain readable

**Invariants**:

- closedAt is required if and only if state is closed
- closedAt must be absent if state is open
- If closedAt is present, it must be after createdAt

**Status**: Implemented

---

## 5. Request Schemas (v1)

Request schemas define the structure of inputs accepted at the transport boundary.

### Artifact Creation Request

**Purpose**: Request creation of a new artifact within a session.

**Required Inputs**:

- **sessionId**: Identifier of the target session. Session must exist and be open.
- **artifactId**: Client-provided UUID for the new artifact. Must be unique within the system.
- **Artifact-specific fields**: Fields required by the specific artifact type (plan, critique, decision, or patch).

**Optional Inputs**:

- **tags**: Array of string labels.
- **metadata**: Key-value map for extensible properties.

**Validation Constraints**:

- sessionId must reference an existing open session
- artifactId must be a valid UUID
- artifactId must not already exist in the system
- All artifact-type-specific required fields must be present
- Unknown fields are rejected

**Status**: Partial. Request schemas are not formalized separately from artifact schemas. The service validates against artifact schemas directly.

---

### Session Creation Request

**Purpose**: Request creation of a new collaboration session.

**Required Inputs**: None. Session creation requires no client input in v1.

**Optional Inputs**:

- **metadata**: Key-value map for session metadata.

**Validation Constraints**:

- sessionId is assigned by the service, not provided by client
- createdAt is assigned by the service

**Status**: Partial. No formal request schema exists. The service accepts empty request bodies.

---

### Session Close Request

**Purpose**: Request explicit closure of an open session.

**Required Inputs**:

- **sessionId**: Identifier of the session to close.

**Validation Constraints**:

- Session must exist
- Session must be in open state

**Status**: Partial. Close mechanism is defined conceptually but request schema is not formalized.

---

## 6. Response and Envelope Schemas (v1)

### Success Envelope

**Purpose**: Wrap successful operation results in a consistent structure.

**Required Fields**:

- **ok**: Boolean literal true. Discriminator for success responses.
- **data**: The operation result. Shape depends on the operation.

**Consistency Guarantees**:

- All successful API responses use this envelope
- The ok field is always present and always true for success
- The data field contains the complete result; no result data exists outside this field

**Status**: Implemented

---

### Error Envelope

**Purpose**: Wrap error responses in a consistent structure.

**Required Fields**:

- **ok**: Boolean literal false. Discriminator for error responses.
- **error**: Error body object containing error details.

**Error Body Required Fields**:

- **errorCode**: Non-empty string identifying the error category.
- **message**: Non-empty string providing human-readable description.

**Error Body Optional Fields**:

- **details**: Key-value map providing additional context. May include field-level validation errors.

**Consistency Guarantees**:

- All error API responses use this envelope
- The ok field is always present and always false for errors
- The error field contains all error information; no error data exists outside this field
- Internal details (stack traces, internal state) are never included

**Status**: Implemented

---

## 7. Error Schemas (v1)

### Error Categories

v1 defines the following error categories via errorCode:

**System-level error codes:**

- **VALIDATION_ERROR**: Request failed schema validation. Client can fix input and retry. HTTP 400.
- **NOT_FOUND**: Referenced resource does not exist. HTTP 404.
- **CONFLICT**: Operation conflicts with current state (e.g., session already closed, artifact version exists). HTTP 409.
- **INTERNAL_ERROR**: Unexpected server error. Client cannot fix; retry may succeed. HTTP 500.

**Domain-specific error codes:**

- **SESSION_CLOSED**: Attempt to write to a closed session. HTTP 409.
- **REFERENCE_INVALID**: Referenced artifact does not exist or is in a different session. HTTP 400.
- **VERSION_CONFLICT**: Version already exists or violates monotonicity (e.g., supersedesVersion not found). HTTP 409.

Additional error codes may be defined for specific operations without breaking compatibility.

### Required Fields

All errors must include:

- **errorCode**: Stable identifier clients can programmatically handle.
- **message**: Human-readable description. May change without notice; clients must not parse.

### What Clients May Rely On

- errorCode values are stable within v1
- Error envelope structure is stable
- HTTP status codes correlate with error categories (400 for validation, 404 for not found, 409 for conflict, 500 for internal)

### What Must Not Be Exposed

- Stack traces
- Internal file paths
- Database errors or queries
- Internal state details
- Credentials or secrets

**Status**: Implemented

---

## 8. Provider Normalization Schemas (v1)

### Purpose

Provider normalization schemas define the structure of data exchanged between the orchestration service and LLM provider adapters. They ensure provider-specific details do not leak into application logic.

### Status: Not Defined

v1 does not include formal provider normalization schemas. Provider adapters are implemented but their contracts exist only in code.

### Expected Shape (Informational)

When defined, provider normalization schemas should include:

**Normalized Request**:
- Model identifier (vendor-agnostic)
- Prompt content
- Generation parameters (temperature, max tokens)
- No provider-specific authentication or headers

**Normalized Response**:
- Generated content
- Token usage metadata
- Model identification
- Error categorization
- No provider-specific response structure

### What Variability Is Allowed

Provider adapters may handle different:
- Authentication mechanisms
- Rate limiting approaches
- Retry strategies
- Response parsing

### What Provider-Specific Data Is Excluded

The normalized contract excludes:
- Provider API keys or tokens
- Provider-specific error codes
- Provider SDK types
- Provider billing information

**Status**: Not Defined. This is a known gap requiring resolution.

---

## 9. Schema Index Table

| Schema Name | Category | Version | Status | Source Location | Notes |
|-------------|----------|---------|--------|-----------------|-------|
| Uuid | Primitive | v1 | Implemented | `packages/protocol/src/schemas/common.ts` | UUID v4 format |
| IsoDateTime | Primitive | v1 | Implemented | `packages/protocol/src/schemas/common.ts` | ISO 8601 format |
| NonEmptyString | Primitive | v1 | Implemented | `packages/protocol/src/schemas/common.ts` | Minimum length 1 |
| JsonValue | Primitive | v1 | Implemented | `packages/protocol/src/schemas/common.ts` | JSON-safe recursive type for transport |
| ArtifactType | Enum | v1 | Implemented | `packages/protocol/src/schemas/common.ts` | plan, critique, decision, patch |
| SessionState | Enum | v1 | Implemented | `packages/protocol/src/schemas/common.ts` | open, closed |
| ErrorCode | Enum | v1 | Implemented | `packages/protocol/src/schemas/common.ts` | Error classification (system and domain codes) |
| ModelRef | Composite | v1 | Implemented | `packages/protocol/src/schemas/common.ts` | Model identification |
| ArtifactRef | Composite | v1 | Implemented | `packages/protocol/src/schemas/common.ts` | Artifact reference by ID and version |
| ErrorBody | Error | v1 | Implemented | `packages/protocol/src/schemas/common.ts` | Standard error structure |
| OkEnvelope | Response | v1 | Implemented | `packages/protocol/src/schemas/common.ts` | Success wrapper |
| ErrEnvelope | Response | v1 | Implemented | `packages/protocol/src/schemas/common.ts` | Error wrapper |
| Session | Session | v1 | Implemented | `packages/protocol/src/schemas/session.ts` | Session with lifecycle |
| ArtifactBase | Artifact | v1 | Implemented | `packages/protocol/src/schemas/artifact-base.ts` | Common artifact fields |
| PlanHypothesis | Artifact | v1 | Implemented | `packages/protocol/src/schemas/plan.ts` | Hypothesis structure |
| PlanStep | Artifact | v1 | Implemented | `packages/protocol/src/schemas/plan.ts` | Step structure |
| PlanArtifact | Artifact | v1 | Implemented | `packages/protocol/src/schemas/plan.ts` | Complete plan schema |
| CritiqueFinding | Artifact | v1 | Implemented | `packages/protocol/src/schemas/critique.ts` | Finding structure |
| CritiqueArtifact | Artifact | v1 | Implemented | `packages/protocol/src/schemas/critique.ts` | Complete critique schema |
| DecisionArtifact | Artifact | v1 | Implemented | `packages/protocol/src/schemas/decision.ts` | Complete decision schema |
| Artifact | Artifact | v1 | Implemented | `packages/protocol/src/schemas/index.ts` | Discriminated union |
| PatchArtifact | Artifact | v1 | Not Defined | Unknown | Reserved for code changes |
| CreateArtifactRequest | Request | v1 | Partial | Unknown | Uses artifact schemas |
| CreateSessionRequest | Request | v1 | Partial | Unknown | Minimal or empty |
| CloseSessionRequest | Request | v1 | Partial | Unknown | Not formalized |
| ProviderRequest | Provider | v1 | Not Defined | Unknown | Normalized provider input |
| ProviderResponse | Provider | v1 | Not Defined | Unknown | Normalized provider output |

---

## RunState (PROTO-019)

Enum of valid verification run lifecycle states.

| Value | Meaning |
|---|---|
| `queued` | Run request accepted; execution not yet started |
| `running` | Process launched; awaiting terminal outcome |
| `success` | Run completed within bounds; exit code indicates success |
| `failure` | Run completed within bounds; exit code indicates failure |
| `timeout` | Run exceeded configured timeout; process terminated |

Terminal states: `success`, `failure`, `timeout` — immutable once written (Law 2/INV-4).

---

## VerificationRunRequest (PROTO-020)

Request payload for submitting a verification run against a decision artifact.

| Field | Type | Required | Notes |
|---|---|---|---|
| `sessionId` | NonEmptyString | Yes | Session owning the decision artifact |
| `decisionArtifactId` | Uuid | Yes | UUID of the decision artifact to verify |
| `decisionVersion` | integer >= 1 | Yes | Exact version; never inferred (Law 2/INV-5) |
| `commands` | NonEmptyString[] (1-10) | Yes | Allowlisted command strings |
| `timeoutMs` | integer 1000-300000 | No | Per-run timeout override |

Schema: `.strict()` — unknown fields rejected.

---

## RunResult (PROTO-021)

Immutable evidence artifact produced after a verification run resolves. Write-once; no update operation exists (Law 2/INV-4).

| Field | Type | Required | Notes |
|---|---|---|---|
| `sessionId` | NonEmptyString | Yes | Session owning this run |
| `decisionArtifactId` | Uuid | Yes | Decision artifact verified |
| `runId` | Uuid | Yes | Server-assigned run identity |
| `state` | RunState | Yes | Terminal or in-progress state |
| `commands` | NonEmptyString[] | Yes | Commands executed |
| `outputs` | CommandOutput[] | Yes | Per-command output records |
| `startedAt` | ISO 8601 datetime | Yes | Execution start time |
| `completedAt` | ISO 8601 datetime | No | Terminal state timestamp |
| `errorCode` | ErrorCode | No | Protocol error code if run failed or timed out |

CommandOutput fields: `command`, `exitCode`, `stdout` (max 50 000 chars), `stderr` (max 50 000 chars), `durationMs`.

Schema: `.strict()` — unknown fields rejected.

---

## 10. Known Gaps and Open Questions

### Provider Normalization Contract

No formal schema exists for provider adapter interfaces. The contract is implicit in code. This creates risk of inconsistent behavior across adapters.

**Question**: Should provider schemas be part of the protocol package or a separate adapter contract?

### Request Schema Formalization

Request validation currently uses artifact schemas directly. There is no separation between transport DTOs and domain schemas. This may cause issues if request requirements diverge from artifact requirements.

**Question**: Should request schemas be separate from artifact schemas?

### Artifact Retrieval Response Shape

The shape of artifact retrieval responses is not formally specified. It is assumed to be the artifact wrapped in OkEnvelope, but this is not documented.

**Question**: Should retrieval responses include additional metadata (retrieved timestamp, session state)?

### Session Listing and Query Responses

Responses for listing sessions or querying artifacts are not defined. The protocol defines individual resources but not collections.

**Question**: What pagination, filtering, and sorting contracts apply to collection endpoints?

### Validation Error Detail Structure

The details field in ErrorBody is typed as a generic key-value map. The structure of validation error details (field paths, error messages) is not formally specified.

**Question**: Should validation error details have a defined schema?

### Cross-Session Reference Prevention

The invariant that artifacts cannot reference artifacts in other sessions is documented but not enforced in the schema. Enforcement relies on application logic.

**Question**: Can this constraint be expressed in the schema, or must it remain application-enforced?

### Model Reference Completeness

ModelRef includes vendor, name, and optional version. There is no validation that vendor and name combinations are valid or consistent.

**Question**: Should ModelRef include constraints on allowed vendors or validate vendor-name combinations?

---

## Relationship to Other Documents

This document defines v1 schema content. Related documents provide:

- **Protocol Index** (`00-protocol-index.md`): Protocol governance and navigation
- **Architecture Invariants** (`01-architecture-invariants.md`): Constraints schemas must respect
- **API Boundaries** (`05-api-boundaries.md`): Where schemas are validated
- **Four Laws Doctrine** (`four-laws-protocol-architecture.md`): Principles governing schema authority

Schemas implement invariants. When a schema definition and invariant conflict, the invariant governs and the schema requires correction.

---

*This document defines v1 schema semantics in human-readable form. For implementation validation, consult the source schemas. For governance rules, consult the protocol index.*
