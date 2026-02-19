# Business Requirements Document

| | |
|------------|----------------------------------------------|
| **Project** | AI Code Collaboration Tool |
| **Audience** | Product Owner, Architects, Backend and Frontend Engineers |
| **Status** | Approved - Core Requirements |
| **Scope** | Planning, critique, decision artifacts exposed through a structured API |
| **Related** | See also: `/Docs/02-Requirements/artifact-lifecycle-requirements.md`, `/Docs/02-Requirements/technical-requirements.md` |

---

## 1. Problem Statement

Software teams using LLMs lack a disciplined, auditable, and repeatable way to capture structured reasoning artifacts such as plans, critiques, and decisions. Current workflows rely on unstructured chat logs that cannot be validated, tested, or integrated into engineering systems.

This project aims to expose a protocol-driven API that allows clients to create, validate, store, and retrieve structured collaboration artifacts suitable for engineering workflows.

---

## 2. Goals and Non-Goals

### Goals

- Provide a strict, typed protocol for AI collaboration artifacts
- Enable deterministic validation of AI outputs
- Support iterative collaboration sessions
- Allow backend and frontend systems to rely on stable schemas

### Non-Goals

- Building a UI in this phase
- Long-term artifact analytics
- Multi-tenant enterprise governance

---

## 3. Stakeholders

- Engineers using LLMs for planning and design
- Architects reviewing AI-generated output
- Tooling systems that consume plans and decisions
- Future automation or agent frameworks

---

## 4. Core Concepts and Definitions

### Artifact Types

| Type | Purpose |
|------|---------|
| **Plan** | Structured reasoning and proposed approach |
| **Critique** | Challenges and feedback on another artifact |
| **Decision** | Explicit resolution derived from plans and critiques |
| **Patch** | Proposed code changes derived from a Decision |

Each artifact is:
- Typed
- Schema-validated
- Immutable once created
- Explicit about assumptions, unknowns, and reasoning

### Patch Artifact

A Patch represents proposed code modifications derived from an approved Decision.

**Required Fields:**
- References the originating `decisionArtifactId` and `decisionVersion`
- Summary of intended changes
- List of affected files with paths
- Unified diff content
- Verification commands to validate the patch

**Constraints:**
- A Patch must reference an existing Decision
- Patches do not alter session state
- Patch application is handled by clients, not the service

### Session

A logical container that groups related artifacts across a collaboration flow.

**Properties:**
- Sessions have explicit lifecycle state managed by the system
- Session state governs artifact creation eligibility
- Sessions are created explicitly via API, never inferred
- Sessions transition from `open` to `closed` and cannot reopen

---

## 5. Functional Requirements

### FR-1: Health and Availability

**Description**
The service shall expose a health endpoint for operational monitoring.

**Acceptance Criteria**
- `GET /health` returns HTTP 200
- Response contains `{ status: "ok" }`

---

### FR-2: Session Management

**Description**
The system shall generate and track collaboration sessions with explicit lifecycle state.

**Requirements**
- Each session has a unique identifier
- Sessions can group multiple artifacts
- Session IDs are generated server-side
- Sessions have explicit lifecycle state managed by the system
- Session state governs artifact creation eligibility
- Sessions are created explicitly, never inferred

**User Story**
> As a client system, I want a session ID generated so that I can associate multiple AI artifacts to the same collaboration effort.

**Acceptance Criteria**
- Session ID is unique
- Session ID format is opaque to clients
- Session is reusable across requests
- Session includes `state` field in all responses
- Session state transitions are explicit and auditable

---

### FR-3: Artifact Identity and Versioning

**Description**
All artifacts shall have stable identifiers and support immutable versioning. This requirement establishes the foundation for all artifact operations.

**Required Base Fields**
- `artifactId` - UUID, stable across versions
- `artifactType` - Enum: `plan`, `critique`, `decision` (server-accepted in v1); `patch` (defined, but not server-accepted in v1)
- `sessionId` - Owning session
- `version` - Monotonically increasing integer
- `supersedesVersion` - Prior version (null for v1)
- `createdAt` - ISO 8601 timestamp

**Note:** The `patch` artifact type is defined conceptually (see Section 4) but is not accepted by the server in v1. Server requests with `artifactType: "patch"` are rejected with `UNSUPPORTED_ARTIFACT_TYPE`. Patch creation and application is a client-side concern in v1.

**Requirements**
- Artifact payloads are immutable once created
- New versions explicitly supersede prior versions
- Critiques must reference `targetArtifactId` and `targetVersion`
- Decisions must reference considered artifacts with versions
- At most one non-superseded version of an artifact may exist within a session

**User Story**
> As a developer, I want artifacts to have stable IDs and versions so I can trace the evolution of reasoning and understand which critique applies to which plan version.

**Acceptance Criteria**
- All artifacts include `artifactId` and `version` in responses
- Creating a new version increments `version` and sets `supersedesVersion`
- Schema rejects artifacts missing identity fields
- References include version numbers for deterministic traceability
- Concurrent submissions of conflicting versions are rejected

---

### FR-4: Create Plan Artifact

**Description**
The system shall accept and validate a Plan artifact.

**Plan Required Fields**
- Artifact identity fields (per FR-3)
- Model vendor and name
- Problem summary
- Assumptions
- Unknowns
- Hypotheses
- Tests or falsification criteria

**Constraints**
- The system shall not infer missing fields, derive defaults, or auto-populate artifact content

**User Story**
> As a developer, I want to submit a structured plan so that reasoning steps are explicit and reviewable.

**Acceptance Criteria**
- `POST /artifacts/plan` accepts a request body matching `PlanSchema`
- Invalid plans are rejected with validation errors
- Valid plans are acknowledged with a success response
- Plans support immutable versioning per FR-3

---

### FR-5: Create Critique Artifact

**Description**
The system shall accept critiques of existing artifacts.

**Critique Requirements**
- Artifact identity fields (per FR-3)
- References a target artifact by `targetArtifactId` and `targetVersion`
- Contains structured feedback
- Identifies risks, gaps, or violations

**Constraints**
- The system shall not infer missing fields, derive defaults, or auto-populate artifact content
- Referenced target artifact must exist at the specified version

**User Story**
> As an architect, I want to submit a critique so that AI output is challenged rather than blindly accepted.

**Acceptance Criteria**
- Critique references an existing artifact ID and version
- Critique schema is validated
- System rejects critiques that lack a valid target reference
- Critiques are first-class artifacts with full identity and versioning

---

### FR-6: Create Decision Artifact

**Description**
The system shall record explicit decisions derived from plans and critiques.

**Decision Requirements**
- Artifact identity fields (per FR-3)
- References supporting artifacts with versions
- States a clear decision
- Records rationale
- Optional `closesSession` flag

**Constraints**
- The system shall not infer missing fields, derive defaults, or auto-populate artifact content
- All referenced artifacts must exist at specified versions

**User Story**
> As a team, we want a recorded decision so that downstream work is aligned and traceable.

**Acceptance Criteria**
- Decision must reference at least one artifact with version
- Decision schema is strictly validated
- Decision response confirms persistence

---

### FR-7: Schema Validation and Strictness

**Description**
All artifacts shall be validated using strict schemas.

**Requirements**
- Missing required fields cause rejection
- Extra fields are not silently ignored (strict mode)
- Schemas are shared across backend and client
- Type coercion is forbidden

**User Story**
> As a developer, I want schema failures to surface immediately so bugs are caught early.

**Acceptance Criteria**
- All endpoints validate against canonical schemas
- Validation errors identify specific failing fields
- No partial artifact creation on validation failure

---

### FR-8: Error Handling

**Description**
The system shall return structured errors for invalid requests.

**Error Categories**
- Validation errors (HTTP 400)
- Lifecycle violations (HTTP 409)
- Reference resolution errors (HTTP 400)
- Not found errors (HTTP 404)
- Internal errors (HTTP 500)

**Acceptance Criteria**
- HTTP 400 for validation failures
- Error payload identifies invalid fields
- No partial artifact creation
- Error shape is stable and documented

---

### FR-9: Artifact Retrieval

**Description**
The system shall support retrieval of artifacts by ID and by session.

**Requirements**
- Retrieve a resolved view of an artifact as defined by protocol versioning rules
- Retrieve specific version of an artifact by explicit version number
- List all artifacts in a session

**User Story**
> As a client system, I want to retrieve artifacts so I can display reasoning history and verify stored state.

**Acceptance Criteria**
- `GET /artifacts/{artifactId}` returns resolved artifact view
- `GET /artifacts/{artifactId}/versions/{version}` returns specific version
- `GET /sessions/{sessionId}/artifacts` returns all artifacts ordered by creation time
- 404 returned for unknown IDs

**Rationale**
Write-only APIs cannot be validated end-to-end. Retrieval is mandatory from v1.

---

### FR-10: Session Lifecycle

**Description**
Sessions shall have explicit lifecycle states that govern artifact creation.

**Session States**
- `open` - Active session; artifacts can be added
- `closed` - Complete session; read-only

**Requirements**
- Sessions are created in `open` state
- Artifacts can only be added to `open` sessions
- Session closure is explicit and declarative
- Only Decision artifacts may close a session (via `closesSession: true`)
- No other artifact type may alter session state
- Closed sessions reject artifact creation with HTTP 409
- Closure is irreversible

**User Story**
> As a client system, I want to close a session so that the final decision has semantic weight and the session cannot be accidentally modified.

**Acceptance Criteria**
- `POST /sessions` returns session with `state: "open"`
- `GET /sessions/{sessionId}` includes `state` field
- POST to closed session returns 409 Conflict
- Decision with `closesSession: true` transitions session to `closed`
- Attempts to close via non-Decision artifacts are rejected

---

## 6. Non-Functional Requirements

| ID | Requirement | Description |
|----|-------------|-------------|
| **NFR-1** | Determinism | Same input produces the same validation outcome |
| **NFR-2** | Observability | All artifact creation is logged with session ID and artifact type |
| **NFR-3** | Performance | Artifact validation must not block interactive local workflows |
| **NFR-4** | Extensibility | New artifact types can be added without breaking existing clients |

---

## 7. Resolved Questions

| Question | Resolution | Reference |
|----------|------------|-----------|
| How are artifacts persisted? | Repository abstraction with in-memory first, file-based later | ALR-5 |
| Is there a retrieval API? | Yes, mandatory from v1 | FR-9 |
| How will versioning be introduced? | Immutable payloads with explicit version numbers | FR-3 |
| Who owns a session? | Sessions have explicit lifecycle states | FR-10 |
| What happens when schemas evolve? | Version field enables detection | FR-3 |
| What is a Patch artifact? | Code changes derived from Decision | Section 4 |

---

## 8. Remaining Open Questions

| Question | Impact |
|----------|--------|
| How to represent disagreement severity in Critique? | Affects confidence scoring and decision weighting |
| Store full command output or truncated excerpts? | Affects storage size and debugging capability |
| Support multiple repo roots concurrently? | Affects session scoping and context management |
| Add third model for synthesis or keep in service? | Affects architecture complexity and cost |

---

## 9. Completed Next Steps

| Step | Status | Reference |
|------|--------|-----------|
| Decide artifact mutability/versioning | Done | FR-3, ALR-1 |
| Define retrieval and listing requirements | Done | FR-9, ALR-3 |
| Introduce artifact IDs as first-class | Done | FR-3, ALR-2 |
| Formalize session lifecycle rules | Done | FR-10, ALR-4 |
| Add minimal persistence abstraction | Done | ALR-5 |
| Define Patch artifact type | Done | Section 4 |

All foundational lifecycle decisions have been resolved. See `/Docs/02-Requirements/artifact-lifecycle-requirements.md` for detailed specifications.

---

### FR-11: Verification Run Lifecycle States

**Description**
The system shall define and enforce an explicit, deterministic state machine for verification run execution. Runner states must be enumerated in the protocol and must not be inferred from side effects or absence of data.

**Run States**
- `pending` — Run request accepted; execution not yet started
- `running` — Process launched; awaiting terminal outcome
- `passed` — Run completed within bounds; exit code indicates success
- `failed` — Run completed within bounds; exit code indicates failure
- `timeout` — Run exceeded the configured execution timeout; process terminated
- `denied` — Run request rejected by allowlist policy before process launch

**Requirements**
- Every run result must carry an explicit `runState` field from the enumerated set above
- Transitions between states must be unidirectional and irreversible
- The system must never emit a run result with an absent or null `runState`
- Terminal states (`passed`, `failed`, `timeout`, `denied`) are immutable once written

**Rationale**
Consistent with INV-11 (non-deterministic validation is a defect) and INV-12 (fail fast and loudly). Explicit state enumeration prevents ambiguous acceptance criteria in Phase 17–19 work packages.

**Acceptance Criteria**
- Schema rejects run results missing `runState`
- A run in `timeout` state cannot transition to `passed` or `failed`
- A run in `denied` state must carry a policy-reason field
- Terminal state writes are idempotent and verifiable

---

### FR-12: Runner Error Classification

**Description**
The system shall classify all runner workflow errors by severity and surface them via the standard error envelope. Runner errors must not be treated as generic internal errors.

**Error Classes**
- `POLICY_DENIED` — Command not on allowlist; request rejected before execution
- `VALIDATION_FAILED` — Run request payload did not pass schema validation
- `ORCHESTRATION_TIMEOUT` — Execution exceeded configured timeout
- `EXECUTION_FAILED` — Process exited with non-zero code within bounds
- `EVIDENCE_WRITE_ERROR` — Run result could not be persisted (internal)

**Requirements**
- Each error class must map to an HTTP status code via the standard error envelope (FR-8)
- Error responses must include the run ID when a run record was created before the error
- No error class may silently suppress the underlying cause
- Error classification must be deterministic: the same failure condition always produces the same error class

**Rationale**
Extends FR-8 (Error Handling) to cover runner-specific failure surfaces. Consistent with INV-14 (error classification) and INV-12 (fail fast and loudly). Addresses UF-16.1-1 and UF-16.1-2.

**Acceptance Criteria**
- Each `POLICY_DENIED` response returns HTTP 403
- Each `ORCHESTRATION_TIMEOUT` response returns HTTP 504 with error code in envelope
- Each `EVIDENCE_WRITE_ERROR` returns HTTP 500 and does not expose internal state
- Error classification tests cover all five classes deterministically

---

## 10. Traceability Matrix

### FR to Technical Requirements

| FR | Technical Requirement | Description |
|----|----------------------|-------------|
| FR-1 | - | Health endpoint (no TRD mapping) |
| FR-2 | TR-4.1, TR-4.2 | Session creation and state enforcement |
| FR-3 | TR-3.1, TR-3.2, TR-3.3 | Artifact identity, immutability, versioning |
| FR-4 | TR-3.1, TR-6.1 | Plan creation with strict validation |
| FR-5 | TR-3.4, TR-6.1 | Critique creation with reference validation |
| FR-6 | TR-3.4, TR-4.3 | Decision creation with session closure |
| FR-7 | TR-6.1, TR-6.2 | Schema validation and shared source |
| FR-8 | TR-7.1, TR-7.2 | Error classification and shape |
| FR-9 | TR-5.1, TR-8.1 | Retrieval endpoints and repository |
| FR-10 | TR-4.2, TR-4.3 | Session lifecycle enforcement |

### FR to Architecture Invariants

| FR | Invariant | Description |
|----|-----------|-------------|
| FR-2 | INV-07, INV-08 | Session creation and state |
| FR-3 | INV-03, INV-04, INV-05 | Identity, immutability, versioning |
| FR-4 | INV-12 | Strict schema validation |
| FR-5 | INV-06, INV-12 | Reference validation, strict schemas |
| FR-6 | INV-06, INV-09 | References, session closure |
| FR-7 | INV-12, INV-13 | Validation strictness, shared schemas |
| FR-8 | INV-14, INV-15 | Error classification and shape |
| FR-9 | INV-10 | Required endpoints |
| FR-10 | INV-08, INV-09 | State enforcement, closure |

---

**Last Updated**: January 2026
