# Technical Requirements Document

**Project**: AI Code Collaboration Tool (ai-collab)
**Status**: Draft
**Depends On**: Architecture Invariants v1
**Purpose**: Define mandatory technical capabilities, constraints, and public contracts required to implement the architecture invariants.

---

## 1. Scope and Intent

This document translates architectural invariants into concrete technical requirements.

**It does not:**
- Select technologies
- Specify infrastructure
- Describe UI behavior
- Optimize performance prematurely

Any requirement that does not directly enforce an invariant is excluded.

---

## 2. System Boundary Requirements

### TR-2.1 Service Boundary

The system shall operate as a stateless HTTP API.

**Requirements:**
- All stateful behavior is externalized through a persistence abstraction
- No session affinity or in-memory coupling across requests

**Rationale:** Prevents hidden state and enables deterministic reasoning.

### TR-2.2 Responsibility Boundary

The system shall not:
- Perform AI inference
- Generate content
- Interpret natural language

**Requirements:**
- All artifact content is provided by the client
- The system validates structure and relationships only

**Rationale:** Preserves protocol neutrality and avoids coupling to model behavior.

---

## 3. Artifact Technical Requirements

### TR-3.1 Artifact Identity

Every artifact submitted to the system shall include:
- `artifactId`
- `artifactType`
- `sessionId`
- `version`

**Constraints:**
- `artifactId` must be globally unique
- `version` must be a positive integer

**Enforcement:** Requests missing any required identity fields are rejected.

### TR-3.2 Artifact Immutability Enforcement

The system shall enforce artifact immutability.

**Rules:**
- An existing `artifactId` + `version` combination cannot be overwritten
- Duplicate submissions with identical IDs and versions are rejected

**Failure Mode:** HTTP 409 Conflict

### TR-3.3 Artifact Version Supersession

The system shall support explicit artifact supersession.

**Requirements:**
- New versions may reference a prior version using `supersedesVersion`
- The referenced prior version must exist
- Supersession chains must be linear

**Constraints:** Branching version trees are forbidden.

**Rationale:** Prevents ambiguity about current state.

### TR-3.4 Artifact Reference Validation

Artifacts may reference other artifacts.

**Rules:**
- References must include `artifactId` and `version`
- All references must resolve at creation time
- Cross-session references are forbidden

**Failure Mode:** HTTP 400 with reference resolution errors

---

## 4. Session Technical Requirements

### TR-4.1 Session Creation

The system shall support explicit session creation.

**Requirements:**
- Sessions are created server-side
- Each session has a unique `sessionId`
- Initial state is `open`

### TR-4.2 Session State Enforcement

Sessions shall enforce lifecycle rules.

**Rules:**
- Artifacts can only be created in open sessions
- Closed sessions are read-only

**Failure Mode:** Attempts to write to closed sessions return HTTP 409

### TR-4.3 Session Closure

The system shall support explicit session closure.

**Rules:**
- Closing a session is an explicit action
- Closure is irreversible

**Optional Constraint:** Session closure may require at least one Decision artifact. This remains configurable but must be explicit.

---

## 5. API Contract Requirements

### TR-5.1 Required Endpoints

The system shall expose the following endpoints:

**Health:**
- `GET /health`

**Write:**
- `POST /sessions`
- `POST /artifacts/plan`
- `POST /artifacts/critique`
- `POST /artifacts/decision`

**Read:**
- `GET /sessions/{sessionId}`
- `GET /sessions/{sessionId}/artifacts`
- `GET /artifacts/{artifactId}`
- `GET /artifacts/{artifactId}/versions/{version}`

No additional endpoints are implied. See `/Docs/03-Architecture/api-contract-spec-v1.md` for authoritative endpoint specification.

### TR-5.2 Endpoint Determinism

Given the same request payload:
- Validation outcome must be identical
- Error responses must be identical

**Rationale:** Prevents non-reproducible failures in tooling.

---

## 6. Schema Enforcement Requirements

### TR-6.1 Strict Schema Validation

All incoming requests shall be validated against canonical schemas.

**Rules:**
- Missing required fields cause rejection
- Unknown fields cause rejection
- Type coercion is forbidden

### TR-6.2 Shared Schema Source

Schemas shall be:
- Defined once
- Shared across server and clients
- Versioned independently of implementation

**Rationale:** Prevents schema drift.

---

## 7. Error Handling Requirements

### TR-7.1 Error Classification

The system shall distinguish between:
- Validation errors
- Lifecycle violations
- Conflict errors
- Internal errors

Each category must map to a distinct HTTP status.

### TR-7.2 Error Shape

All error responses shall include:
- `errorCode`
- `message`
- `details` (optional)

Error shapes must be stable.

---

## 8. Persistence Abstraction Requirements

### TR-8.1 Repository Interface

The system shall define a repository abstraction supporting:
- Session creation
- Session retrieval
- Artifact creation
- Artifact retrieval
- Artifact listing by session

### TR-8.2 Implementation Independence

The persistence implementation:
- Must be swappable
- Must not leak into HTTP handlers
- May be in-memory initially

**Enforcement:** No direct storage calls in route handlers.

---

## 9. Observability Requirements

### TR-9.1 Logging

The system shall log:
- Artifact creation
- Session closure
- Validation failures

Logs must include:
- `sessionId`
- `artifactId` (when applicable)
- `artifactType`

---

## TR-10: Runner Execution Constraints

### TR-10.1: Runner Timeout and Determinism

The system shall enforce a configurable execution timeout for all verification runs.

**Requirements**
- A maximum execution duration must be configurable per deployment
- When a run exceeds the timeout, the process must be terminated and the run result must be written with `runState: "timeout"`
- The timeout value must be explicit in the run result record — it must not be inferred from elapsed time
- Timeout behavior must be deterministic: the same command under the same timeout always produces the same terminal state sequence
- The service must return `ORCHESTRATION_TIMEOUT` in the error envelope for timed-out runs

**INV Linkage**
- INV-11: Non-deterministic validation is a defect — timeout outcome must be stable across equal inputs
- INV-14: Write-only behavior is invalid — timed-out run records must be retrievable

**Acceptance Criteria**
- A command that runs beyond the configured limit terminates deterministically
- The resulting run record carries `runState: "timeout"` and the configured timeout value
- Retrieval of a timed-out run returns a complete, schema-valid record

---

## 10. Explicit Exclusions

The following are explicitly excluded:
- Authentication
- Authorization
- Rate limiting
- Multi-tenant separation
- Search and filtering
- Analytics

Including them would violate scope discipline.

---

## 11. Compliance Expectation

Any implementation, schema, or API change must:
- Be traceable to a requirement in this document
- Not violate Architecture Invariants
- Declare breaking changes explicitly

---

## Requirement Traceability Matrix

### TR → INV Mapping

| TR | Invariant | Description |
|----|-----------|-------------|
| TR-2.1 | INV-01 | Stateless HTTP API |
| TR-2.2 | INV-02 | No AI inference in service |
| TR-3.1 | INV-03 | Artifact identity fields |
| TR-3.2 | INV-04 | Artifact immutability |
| TR-3.3 | INV-05 | Version supersession |
| TR-3.4 | INV-06 | Reference validation |
| TR-4.1 | INV-07 | Session creation |
| TR-4.2 | INV-08 | Session state enforcement |
| TR-4.3 | INV-09 | Session closure |
| TR-5.1 | INV-10 | Required endpoints |
| TR-5.2 | INV-11 | Endpoint determinism |
| TR-6.1 | INV-12 | Strict schema validation |
| TR-6.2 | INV-13 | Shared schema source |
| TR-7.1 | INV-14 | Error classification |
| TR-7.2 | INV-15 | Error shape |
| TR-8.1 | INV-16 | Repository interface |
| TR-8.2 | — | Implementation Independence (design constraint) |
| TR-9.1 | — | Logging (operational requirement) |

**Notes:**
- TR-8.2 and TR-9.1 do not map to architecture invariants. TR-8.2 is a design constraint for maintainability. TR-9.1 is an operational requirement for observability.
- BRD traceability for TRD requirements is maintained in the **Traceability Matrix** (`/Docs/02-Requirements/traceability-matrix.md`), Section 3.

---

**Created**: January 2026
**Last Updated**: January 2026
