# API Contract Specification v1

| | |
|------------|----------------------------------------------|
| **Project** | AI Code Collaboration Tool |
| **Purpose** | Canonical human-readable API contract for v1 |
| **Version** | 1.0 |
| **Status** | Active |
| **Reference** | See also `/Docs/03-Architecture/api-contract-spec-v1.md` for detailed endpoint specifications |

---

## 1. API Version Overview

### What v1 Represents

Version 1 (v1) is the initial stable API contract for the AI Collaboration Service. This version defines the public interface that clients may rely upon for artifact creation, session management, and retrieval operations.

v1 is production-ready for its defined scope. It is not feature-complete. Some endpoints and behaviors are marked as Partial or Not Implemented because they are not yet available.

### Stability Expectations

Endpoints documented as Implemented are stable. Their paths, required parameters, and response structures will not change within the v1 lifecycle.

Error codes are stable identifiers. Clients may rely on error code values for programmatic handling.

Response envelope structure is stable. All responses use the discriminated envelope format with ok, data, and error fields.

### Breaking vs Non-Breaking Changes

The following changes are non-breaking within v1:

- Adding optional fields to response schemas
- Adding new endpoints that do not affect existing endpoints
- Adding new error codes for new error conditions
- Clarifying documentation without changing behavior

The following changes are breaking and require version increment:

- Removing or renaming endpoints
- Removing or renaming fields from request or response schemas
- Adding required fields to request schemas
- Changing field types or constraints
- Removing or renaming error codes
- Changing envelope structure

---

## 2. API Governance Rules

### Validation Requirements

All requests are validated at the transport boundary before processing.

Requests must include the appropriate content type header for JSON.

Request bodies are validated against protocol schemas. Unknown fields are rejected. Missing required fields are rejected. Type mismatches are rejected without coercion.

Validation is strict. The service does not attempt to interpret malformed requests.

### Error Consistency Guarantees

All error responses use the standard error envelope.

Error codes are stable string identifiers that do not change across v1 releases.

Error messages are human-readable and may change without notice. Clients must not parse error messages programmatically.

HTTP status codes correlate consistently with error categories.

### Envelope Requirements

All successful responses wrap results in a success envelope with ok set to true and data containing the result.

All error responses wrap errors in an error envelope with ok set to false and error containing error details.

The ok field is always present and is a boolean literal. Clients may use this field to discriminate between success and error responses.

### What Clients Must Not Assume

Clients must not assume:

- Response times or latency characteristics
- Ordering of fields in response objects
- Presence of optional fields when not documented
- Specific error message wording
- Behavior not documented in this contract
- Availability of endpoints marked as Not Implemented

---

## 3. Authentication and Authorization Assumptions

### Authentication Status

v1 does not implement authentication.

There is no identity verification mechanism. Any client that can reach the service endpoint can make requests.

### Authorization Status

v1 does not implement authorization.

There are no access controls. All clients can perform all operations. Session data is not isolated by identity.

### Valid Assumptions

Clients may assume:

- The service accepts requests from any source that can reach it
- No credentials or tokens are required
- No identity headers are validated

### Explicit Non-Goals

The following are explicitly out of scope for v1:

- User identity management
- Role-based access control
- Session ownership enforcement
- Per-user rate limiting
- Audit trails with identity attribution

The service assumes trusted local deployment where network access implies authorization.

---

## 4. Common Request and Response Conventions

### Required Headers

Requests with bodies must include a content type header indicating JSON.

Requests without the correct content type are rejected with an appropriate error.

### Correlation Identifiers

Session identifiers correlate all artifacts within a collaboration session.

Artifact identifiers uniquely identify artifacts across the system.

Request identifiers for correlation are not implemented in v1.

### Response Envelopes

Success responses contain ok as true and data containing the operation result.

Error responses contain ok as false and error containing an error body.

The error body contains errorCode as a stable identifier, message as a human-readable description, and optionally details as a structured context object.

### Error Response Structure

Error responses include:

- A stable error code that clients can use for programmatic handling
- A human-readable message describing the error
- Optional details providing context such as field paths, expected values, or referenced identifiers

Internal implementation details, stack traces, and sensitive information are never included in error responses.

---

## 5. Endpoint Catalog (v1)

### Health Endpoint

**Name**: Health Check

**Purpose**: Confirm service availability and basic operational status.

**Request**: No body required.

**Response**: Service status indicator with timestamp.

**Validation**: None.

**Error Conditions**: Internal error if service cannot respond.

**Status**: Implemented

---

### Session Creation Endpoint

**Name**: Create Session

**Purpose**: Create a new collaboration session.

**Request**: Optional metadata object.

**Response**: Complete session object including server-assigned identifier, state, and creation timestamp.

**Validation**: Metadata structure if provided.

**Error Conditions**: Validation error for invalid metadata. Internal error for creation failure.

**Status**: Implemented

---

### Session Retrieval Endpoint

**Name**: Get Session

**Purpose**: Retrieve session details by identifier.

**Request**: Session identifier in path.

**Response**: Complete session object including state and timestamps.

**Validation**: Session identifier format.

**Error Conditions**: Not found if session does not exist. Internal error for retrieval failure.

**Status**: Implemented

---

### Session Artifacts Endpoint

**Name**: List Session Artifacts

**Purpose**: Retrieve all artifacts belonging to a session.

**Request**: Session identifier in path. Optional query parameters for filtering by type and latest version.

**Response**: Session identifier and array of artifact objects ordered by creation time.

**Validation**: Session identifier format. Query parameter values.

**Error Conditions**: Not found if session does not exist. Validation error for invalid query parameters. Internal error for retrieval failure.

**Status**: Partial (query parameters may not be fully implemented)

---

### Plan Creation Endpoint

**Name**: Create Plan Artifact

**Purpose**: Create a new plan artifact within a session.

**Request**: Session identifier, client-generated artifact identifier, version, model reference, problem summary, hypotheses, and optional fields.

**Response**: Complete plan artifact object with server-assigned timestamps and type.

**Validation**: Schema validation for all fields. Session existence and state. Version supersession rules.

**Error Conditions**: Validation error for schema failures. Not found for missing session. Conflict for closed session, duplicate artifact, or version supersession violation. Internal error for creation failure.

**Status**: Implemented

---

### Critique Creation Endpoint

**Name**: Create Critique Artifact

**Purpose**: Create a new critique artifact targeting another artifact.

**Request**: Session identifier, client-generated artifact identifier, version, model reference, target artifact reference, summary, findings, and optional fields.

**Response**: Complete critique artifact object with server-assigned timestamps and type.

**Validation**: Schema validation for all fields. Session existence and state. Target reference resolution. Version supersession rules.

**Error Conditions**: Validation error for schema failures. Not found for missing session. Conflict for closed session, duplicate artifact, or version supersession violation. Reference error for missing or cross-session target. Internal error for creation failure.

**Status**: Implemented

---

### Decision Creation Endpoint

**Name**: Create Decision Artifact

**Purpose**: Create a new decision artifact synthesizing other artifacts. Optionally close the session.

**Request**: Session identifier, client-generated artifact identifier, version, model reference, decision statement, rationale, considered artifact references, optional session closure flag, and optional fields.

**Response**: Complete decision artifact object with server-assigned timestamps and type.

**Validation**: Schema validation for all fields. Session existence and state. Considered reference resolution. Version supersession rules.

**Error Conditions**: Validation error for schema failures. Not found for missing session. Conflict for closed session, duplicate artifact, or version supersession violation. Reference error for missing or cross-session considered artifacts. Internal error for creation failure.

**Status**: Implemented

---

### Artifact Retrieval Endpoint

**Name**: Get Artifact (Latest Version)

**Purpose**: Retrieve the latest version of an artifact by identifier.

**Request**: Artifact identifier in path.

**Response**: Complete artifact object for the highest version number.

**Validation**: Artifact identifier format.

**Error Conditions**: Not found if artifact does not exist. Internal error for retrieval failure.

**Status**: Implemented

---

### Artifact Version Retrieval Endpoint

**Name**: Get Artifact Version

**Purpose**: Retrieve a specific version of an artifact.

**Request**: Artifact identifier and version number in path.

**Response**: Complete artifact object for the specified version.

**Validation**: Artifact identifier format. Version as positive integer.

**Error Conditions**: Not found if artifact or version does not exist. Validation error for invalid version format. Internal error for retrieval failure.

**Status**: Implemented

---

### Patch Creation Endpoint

**Name**: Create Patch Artifact

**Purpose**: Create a patch artifact representing code changes.

**Request**: Session identifier, client-generated artifact identifier, version, model reference, patch summary, file changes with hunks, and optional fields.

**Response**: Complete patch artifact object with server-assigned timestamps and type.

**Validation**: Schema validation for all fields. Session existence and state. Version supersession rules. Patch payload size limits.

**Error Conditions**: Validation error for schema failures. Not found for missing session. Conflict for closed session, duplicate artifact, or version supersession violation. Internal error for creation failure.

**Status**: Implemented

---

### Orchestration Streaming Endpoint

**Name**: Orchestrate Flow (SSE)

**Route**: `POST /orchestrate`

**Purpose**: Execute an orchestration flow with real-time progress streaming via Server-Sent Events.

**Request**: Session identifier, problem description, optional workspace context (files, metadata), optional model configuration overrides, optional provider assignments, optional idempotency key, optional flow policy configuration.

**Request Schema Summary**:
- `sessionId`: string (required)
- `problem`: string (required)
- `workspaceContext?`: object with optional file entries and metadata
- `modelConfig?`: object with optional model override settings
- `providers?`: object with optional provider assignments
- `idempotencyKey?`: string (session-scoped idempotency key)
- `flowPolicy?`: object (`onDisconnect`, `allowConcurrentFlows`, optional budget/timeout overrides)

**Response**: Server-Sent Events stream with event types: progress (phase updates), artifact (artifact creation), error (step errors), done (flow completion), heartbeat (keep-alive). Final response includes flow ID, session ID, completion status, created artifacts, errors, and token usage summary.

**SSE Event Schema Summary**:
- Common fields on all events: `kind`, `seq`, `ts`, `flowId`, `sessionId`
- `progress`: phase/status update payload
- `artifact`: artifact metadata payload (`artifactId`, `artifactType`, optional version)
- `error`: error payload (`errorCode`, `message`, optional details)
- `done`: flow completion payload (status, artifacts, errors, usage summary)
- `heartbeat`: keep-alive payload (no business-state mutation)

**Validation**: Schema validation for request body. Session existence and state. Session flow lock enforcement (one flow per session unless policy allows concurrent).

**Error Conditions**:
- 400 VALIDATION_ERROR: Invalid request payload
- 404 NOT_FOUND: Session does not exist
- 409 ORCHESTRATION_IN_PROGRESS: Flow lock held on session
- 429 BUDGET_EXCEEDED: Token budget exceeded (includes Retry-After header)
- 503 PROVIDER_UNAVAILABLE: Model provider unavailable
- 504 ORCHESTRATION_TIMEOUT: Flow exceeded time limit

**Idempotency**: Session-scoped idempotency via optional idempotencyKey. Duplicate keys within same session return cached flow result. Keys expire when session closes.

**Disconnect Policy**: Configurable via flowPolicy.onDisconnect ('cancel' or 'continue'). Default: 'continue' (flow completes even if client disconnects).

**Stream Contract**:
- Content-Type: text/event-stream
- Heartbeat every 15 seconds to keep connection alive
- Backpressure control: Server may emit BACKPRESSURE_EXCEEDED error event if client is too slow
- Event format: SSE data field contains JSON event object with kind discriminator

**Status**: Implemented

---

### Orchestration Synchronous Endpoint

**Name**: Orchestrate Flow (Synchronous)

**Route**: `POST /orchestrate/sync`

**Purpose**: Execute an orchestration flow and return final result in single HTTP response.

**Request**: Same as Orchestration Streaming Endpoint.

**Request Schema Summary**: Same fields and semantics as `POST /orchestrate`.

**Response**: Same final response structure as streaming endpoint (flow ID, session ID, completion status, artifacts, errors, usage). No intermediate progress events.

**Response Schema Summary**:
- `ok`: boolean envelope discriminator
- `result`: flow result object including `flowId`, `sessionId`, `status`, `artifacts`, `errors`, `usage`
- `status`: one of `completed`, `partial`, `failed`, `cancelled`

**Validation**: Same as Orchestration Streaming Endpoint.

**Error Conditions**: Same as Orchestration Streaming Endpoint.

**Timeout**: 120 seconds. Request times out if flow exceeds this duration. Client receives 504 ORCHESTRATION_TIMEOUT error.

**Idempotency**: Same session-scoped idempotency as streaming endpoint.

**When to Use**: Use for short flows where real-time progress is not needed. Prefer streaming endpoint for long-running flows or UI with progress indicators.

**Status**: Implemented

---

## 6. Artifact-Related Endpoints

### Artifact Lifecycle Expectations

Artifacts are created via type-specific creation endpoints.

Once created, artifacts are immutable. No modification or deletion is possible.

New versions of an artifact supersede previous versions. All versions are retained.

Artifacts belong to exactly one session and cannot be moved or copied.

### Ordering and Causality

Artifacts are ordered by creation timestamp within a session.

When listing artifacts, the service returns them in creation order (oldest first).

Artifact versions are strictly monotonic. Version N+1 always supersedes version N.

Causality between artifacts (critique targeting plan, decision considering artifacts) is captured through explicit references with version numbers.

### Idempotency Expectations

v1 does not implement idempotency keys.

Artifact identifiers are client-generated. Clients are responsible for ensuring uniqueness.

If a client sends a creation request and does not receive a response (network failure), the client must query for the artifact to determine whether creation succeeded.

Submitting the same creation request twice results in conflict error on the second attempt (artifact already exists).

---

## 7. Session-Related Endpoints

### Session Creation Assumptions

Session identifiers are server-generated. Clients do not provide session identifiers.

Sessions are created in the open state. The initial state is always open.

Sessions have no expiration. Once created, sessions persist indefinitely until closed.

### Session Closure Behavior

Sessions are closed by creating a decision artifact with the session closure flag set to true.

Session closure is atomic with decision artifact creation. Either both succeed or neither occurs.

Once closed, sessions cannot be reopened. The closed state is terminal.

Closed sessions remain readable. All artifacts in a closed session can be retrieved.

### Guarantees

Sessions have a server-assigned unique identifier.

Session state is always either open or closed.

Closure timestamp is present if and only if state is closed.

Artifacts can only be created in open sessions.

### Non-Guarantees

Session ownership is not enforced. Any client can access any session.

Session listing is not implemented. Clients must know session identifiers.

Session deletion is not implemented. Sessions persist indefinitely.

---

## 7.1. Orchestration-Related Endpoints

### Orchestration Flow Execution

Orchestration endpoints execute multi-step AI reasoning flows that create sequences of artifacts (plan, critique, decision, patch).

Flows are atomic units of work executed by the orchestration engine. Each flow has a unique flow ID.

### Session Flow Lock

Sessions enforce a flow lock by default. Only one orchestration flow can execute on a session at a time.

Attempting to start a flow while another is in progress returns 409 ORCHESTRATION_IN_PROGRESS error with details about the active flow.

The lock is released when the flow completes (successfully or with error) or is cancelled.

The lock can be bypassed via flowPolicy.allowConcurrentFlows configuration (not recommended for most use cases).

### Idempotency Contract

Orchestration requests support optional session-scoped idempotency via idempotencyKey field.

Within a session, requests with the same idempotency key return the cached flow result without re-execution.

Idempotency keys are scoped to sessions. The same key in different sessions refers to different flows.

Idempotency cache entries are cleared when the session closes.

If a flow is in progress and a request arrives with the same idempotency key, the service waits for the flow to complete and returns the result (not a conflict error).

### Disconnect Policy

For SSE streaming endpoint only: flowPolicy.onDisconnect controls flow behavior when client disconnects.

- 'continue' (default): Flow continues to completion even if client disconnects. Client can retrieve result later via idempotency key.
- 'cancel': Flow is cancelled after the current step completes. Partial artifacts may be created.

Synchronous endpoint does not support disconnect policy (request times out after 120 seconds).

### Flow Completion Status

Flows complete with one of four statuses:

- 'completed': All steps succeeded, all artifacts created
- 'partial': Some steps failed but at least one artifact was created
- 'failed': Flow failed before any artifacts were created
- 'cancelled': Flow was cancelled by disconnect policy or client request

Partial failures are graceful. The response includes both created artifacts and error details for failed steps.

### Token Budget and Timeout

Orchestration flows consume tokens across multiple provider calls. Total token usage is tracked and returned in the response.

Optional flowPolicy.maxFlowTokens sets per-flow token budget (overrides service-level default).

Optional flowPolicy.maxFlowDurationSec sets per-flow timeout in seconds (overrides service-level default).

If budget or timeout is exceeded, the flow terminates and returns current status.

### SSE Stream Format

SSE events are JSON objects with a kind discriminator field. Event kinds:

- 'progress': Flow phase update (e.g., "Generating plan", "Critiquing plan")
- 'artifact': Artifact created (includes artifact ID and type)
- 'error': Step error (includes error code and message)
- 'done': Flow completed (includes success boolean)
- 'heartbeat': Keep-alive event (sent every 15 seconds)

All events include seq (sequence number), ts (timestamp), flowId, and sessionId fields.

Event ordering is guaranteed within a single flow. Sequence numbers are monotonically increasing.

### SSE Backpressure

The server maintains an event buffer for each SSE connection with dual limits:
- Maximum 256 buffered events
- Maximum 2MB buffered bytes

If the client is too slow to consume events and the buffer fills, the server emits a BACKPRESSURE_EXCEEDED error event and may close the connection.

Clients should consume events promptly to avoid backpressure.

---

## Verification Run Endpoints

### POST /sessions/:sessionId/runs

Submit a verification run against a decision artifact.

**Request Body**: `VerificationRunRequest` (PROTO-020)

**Response (201 Created)**:
```json
{
  "runId": "<uuid>",
  "state": "queued"
}
```

**Error Responses**:
| HTTP Status | Error Code | Condition |
|---|---|---|
| 400 | `VALIDATION_FAILED` | Request body fails schema validation |
| 403 | `POLICY_DENIED` | One or more commands not on the allowlist |
| 404 | `SESSION_NOT_FOUND` | Session does not exist |
| 409 | `ARTIFACT_NOT_FOUND` | Decision artifact at specified version not found |
| 504 | `ORCHESTRATION_TIMEOUT` | Run exceeded configured timeout |
| 500 | `EVIDENCE_WRITE_ERROR` | Run result could not be persisted |

---

### GET /sessions/:sessionId/runs/:runId

Retrieve a run result by ID.

**Response (200 OK)**: `RunResult` (PROTO-021)

**Error Responses**:
| HTTP Status | Error Code | Condition |
|---|---|---|
| 404 | `SESSION_NOT_FOUND` | Session does not exist |
| 404 | `RUN_NOT_FOUND` | Run ID not found in session |

---

## 8. Error Handling Semantics

### Error Categories

**Validation Errors**: Request structure is invalid. Client can fix the request and retry.

**Not Found Errors**: Requested resource does not exist. Client should verify identifiers.

**Conflict Errors**: Request is valid but conflicts with system state. Client must resolve the conflict.

**Reference Errors**: Referenced artifacts are missing or in wrong session. Client must fix references.

**Orchestration Errors**: Orchestration flow encountered error condition. Client should check flow policy and resource availability.

**Internal Errors**: Server encountered unexpected failure. Client may retry but success is not guaranteed.

### Error Code to HTTP Status Mapping

The service uses a central error mapping module that maps protocol error codes to HTTP status codes. This mapping is the single source of truth for error responses.

| Error Code | HTTP Status | Category | Description | Retry Guidance |
|------------|-------------|----------|-------------|----------------|
| VALIDATION_ERROR | 400 | Validation | Request payload fails schema validation | Fix request and retry |
| REFERENCE_INVALID | 400 | Reference | Referenced artifact does not exist or is in wrong session | Fix references and retry |
| NOT_FOUND | 404 | Not Found | Requested resource does not exist | Verify identifiers |
| SESSION_CLOSED | 409 | Conflict | Attempt to write to closed session | Create new session |
| CONFLICT | 409 | Conflict | Request conflicts with current state | Resolve conflict |
| VERSION_CONFLICT | 409 | Conflict | Version already exists or violates monotonicity | Use next version number |
| ORCHESTRATION_IN_PROGRESS | 409 | Orchestration | Flow lock held on session | Wait for flow to complete or cancel |
| BUDGET_EXCEEDED | 429 | Orchestration | Token budget or rate limit exceeded | Wait and retry (see Retry-After header) |
| INTERNAL_ERROR | 500 | Internal | Unexpected server error | Retry with backoff |
| PROVIDER_UNAVAILABLE | 503 | Orchestration | Model provider unavailable | Retry with backoff or use different provider |
| ORCHESTRATION_TIMEOUT | 504 | Orchestration | Flow exceeded time limit | Simplify request or increase timeout |
| BACKPRESSURE_EXCEEDED | N/A | Streaming | SSE stream buffer full (emitted as SSE error event only) | Consume events faster |
| POLICY_DENIED | 403 | Authorization | Command not on allowlist | Remove disallowed command |
| EVIDENCE_WRITE_ERROR | 500 | Internal | Run result persistence failure | Retry with backoff |
| RUN_NOT_FOUND | 404 | Not Found | Run ID not found in session | Verify run identifier |

**Special Headers**:
- BUDGET_EXCEEDED responses include Retry-After header with suggested wait time in seconds (default: 60)

**SSE Stream Errors**:
- BACKPRESSURE_EXCEEDED is NOT an HTTP status code. It is emitted as an SSE error event when the client is too slow to consume events and the server's event buffer is full.

### Retry Expectations

Validation errors should not be retried without modifying the request.

Not found errors should not be retried without verifying resource existence.

Conflict errors indicate state that prevents the operation. Retrying without state change will fail again.

Reference errors require fixing the request. Retrying without modification will fail again.

Internal errors may be transient. Retry with backoff may succeed.

### Client vs Server Responsibility

**Client Responsibility**:
- Generate unique artifact identifiers
- Ensure references point to existing artifacts
- Handle network failures and determine outcome
- Respect session state (not creating in closed sessions)

**Server Responsibility**:
- Validate all input
- Enforce immutability
- Enforce reference integrity
- Provide consistent error responses
- Maintain atomicity of state changes

---

## 9. Compatibility and Change Rules

### What Constitutes a Breaking Change

The following are breaking changes:

- Removing an endpoint
- Changing an endpoint path
- Removing a field from request or response schema
- Changing field type or constraints to be more restrictive
- Adding required fields without defaults
- Changing error codes
- Changing envelope structure

### Allowed Changes Within v1

The following changes are allowed without version increment:

- Adding optional fields to responses
- Adding new endpoints
- Adding new error codes for new conditions
- Adding new values to enums where clients ignore unknown values
- Improving error messages (text only, not codes)
- Performance improvements
- Bug fixes that align behavior with documented contract

### Required Documentation Updates

All API changes require:

- Update to this contract specification
- Update to related architecture documentation if boundaries change
- ADR if the change affects compatibility or architectural properties
- Update to protocol schemas if data structures change

---

## 10. Known Gaps and Open Questions

### Idempotency for Artifact Creation

v1 does not implement idempotency keys for artifact creation endpoints. Clients cannot safely retry creation requests without risk of conflict errors.

Orchestration endpoints support session-scoped idempotency via optional idempotencyKey field.

### Pagination

Artifact listing does not support pagination. Sessions with many artifacts may produce large responses. Pagination semantics are undefined.

### Rate Limiting

No rate limiting is implemented. Clients can make unlimited requests. This may need to be addressed for shared deployments.

### Session Listing

There is no endpoint to list sessions. Clients must maintain session identifiers externally.

### Artifact Search

There is no search or query capability beyond listing by session and filtering by type. Complex queries are not supported.

### Explicit Session Closure Endpoint

Sessions can only be closed via decision artifacts. There is no standalone close endpoint. This may be limiting for some workflows.

### Orchestration Configuration

Orchestration flows use default provider assignments and model configurations. Fine-grained control via providers and modelConfig overrides is defined in protocol but may have limited implementation coverage.

### Webhook Notifications

No event notification mechanism exists. Clients must poll for changes.

### Bulk Operations

No bulk creation or retrieval endpoints exist. Each artifact requires a separate request.

### Concurrency Semantics

Behavior when multiple clients simultaneously create the same artifact identifier is undefined beyond "one succeeds, one fails."

---

## Relationship to Other Documents

This document defines the v1 API contract. Related documents provide:

- **Protocol Index** (`00-protocol-index.md`): Protocol governance and navigation
- **Schema Definitions** (`01-schema-definitions-v1.md`): Schema content this contract references
- **API Contract Spec (Architecture)** (`/Docs/03-Architecture/api-contract-spec-v1.md`): Detailed endpoint specifications with examples
- **API Boundaries** (`/Docs/03-Architecture/05-api-boundaries.md`): Boundary rules this contract implements
- **Security and Trust Boundaries** (`/Docs/03-Architecture/08-security-and-trust-boundaries.md`): Security context for API behavior

This contract implements the schemas defined in protocol documentation. When this contract and schema definitions conflict, schema definitions govern for structural matters.

---

*This document defines the v1 API contract in human-readable form. For detailed endpoint specifications with examples, see the architecture API contract specification. For schema definitions, see the schema definitions document.*
