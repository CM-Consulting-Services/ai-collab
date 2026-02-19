# Runtime Flows

| | |
|------------|----------------------------------------------|
| **Project** | AI Code Collaboration Tool |
| **Status** | Draft |
| **Purpose** | Describe runtime behavior, execution flows, and data movement across system boundaries |

---

## 1. Runtime Overview

The AI Code Collaboration Tool operates as a request-response service with persistent session state. The service exposes HTTP endpoints that accept JSON requests, validate them against protocol schemas, and return structured responses.

### Process Model

The service runs as a single long-lived process. There is no background job processing, scheduled task execution, or async event handling in the current design. All work is request-scoped and completes within the HTTP request-response cycle.

### State Tracking

State is tracked through two mechanisms:

- **Session state**: Each session has a `state` field (`open` or `closed`) that governs what operations are permitted. Session state persists across requests.
- **Artifact history**: All artifacts are persisted with version numbers. Artifact state is append-only; existing versions are never modified.

### Flow Initiation

All runtime flows are initiated by HTTP requests from clients. The service does not initiate actions autonomously. Clients are responsible for:

- Creating sessions before creating artifacts
- Providing valid artifact references
- Generating unique artifact IDs

### Current Implementation Status

The service implementation is currently a scaffold returning fixture data. The runtime flows described in this document reflect the specified behavior from the API contract. Deviations between specification and current implementation are noted where relevant.

---

## 2. Session Lifecycle Flow

### Session Creation

A session begins when a client sends a POST request to create a new session.

**ID Generation**: The service generates a UUID v4 for the `sessionId`. Clients do not provide session IDs.

**Initial State**: All sessions are created in the `open` state. There is no mechanism to create a session in any other state.

**Timestamp**: The service sets `createdAt` to the current server time in ISO 8601 format.

**Metadata**: Clients may provide arbitrary key-value metadata at creation time. The service stores but does not interpret this metadata.

### Session Scope

A session serves as a containment boundary for artifacts. All artifacts must reference exactly one session. Cross-session artifact references are rejected at creation time.

Sessions do not have explicit scoping rules beyond this containment. The service does not associate sessions with users, projects, or workspaces. Such scoping, if needed, is a client-side concern.

### Session Reuse

Sessions are not reused. Once closed, a session cannot be reopened. Clients must create a new session to begin new work.

There is no session pooling or session continuation mechanism. Each session represents a discrete reasoning context.

### Session Expiration

Sessions do not expire. An open session remains open indefinitely until explicitly closed via a Decision artifact with `closesSession: true`.

This is an explicit design choice. Automatic expiration would introduce time-based state transitions that complicate debugging and audit. However, this means orphaned sessions may accumulate. Session cleanup, if needed, is out of scope for v1.

### Session Closure

A session transitions from `open` to `closed` only through the creation of a Decision artifact with `closesSession: true`. This is the only closure mechanism.

Closure is atomic with artifact creation. If the Decision artifact fails validation, the session remains open. If artifact creation succeeds, the session is closed in the same operation.

Once closed:
- `closedAt` is set to the current server time
- All subsequent artifact creation requests for that session are rejected with `CONFLICT_SESSION_CLOSED`
- Read operations continue to work normally

### Guarantees

**Provided**:
- Session state is durable across service restarts (when persistence is implemented)
- Closure is irreversible
- All artifacts in a session are retrievable after closure

**Not Provided**:
- No guarantee of session uniqueness across service instances (single-instance deployment assumed)
- No transactional isolation between concurrent requests to the same session
- No automatic cleanup of abandoned sessions

---

## 3. Plan Submission Flow

This section describes the runtime flow for creating a Plan artifact via POST request.

### Request Entry

The request enters through the HTTP handler. The handler is responsible for:

- Extracting the request body
- Delegating to the application layer
- Formatting the response

The handler does not contain business logic. It is a translation boundary between HTTP concerns and domain operations.

### Content-Type Validation

Before body parsing, the service validates that the `Content-Type` header is `application/json`. Requests with other content types are rejected with HTTP 415.

### JSON Parsing

The request body is parsed as JSON. Malformed JSON results in HTTP 400 with error code `VALIDATION_ERROR`.

### Schema Validation

The parsed JSON is validated against the Plan artifact schema. Validation is strict:

- Unknown fields are rejected with `UNKNOWN_FIELD_ERROR`
- Missing required fields are rejected with `VALIDATION_ERROR`
- Type mismatches are rejected with `VALIDATION_ERROR`
- Empty strings where non-empty strings are required are rejected

Schema validation uses Zod. The schema includes refinements that enforce cross-field constraints:

- Version 1 artifacts must not have `supersedesVersion`
- Version 2+ artifacts must have `supersedesVersion` equal to `version - 1`

### Session Validation

After schema validation, the service checks that the referenced session exists and is open.

- If the session does not exist: HTTP 404 with `NOT_FOUND`
- If the session is closed: HTTP 409 with `CONFLICT_SESSION_CLOSED`

### Version Validation

For version 2+ artifacts, the service verifies that the superseded version exists. Creating version 3 when only version 1 exists is rejected with `CONFLICT_VERSION_SUPERSESSION`.

### Artifact Identity Check

The service checks whether an artifact with the same `(artifactId, version)` already exists.

- If it exists: HTTP 409 with `CONFLICT_IMMUTABLE_ARTIFACT`
- The service does not compare payloads; even identical payloads are rejected if the identity already exists

### Artifact Construction

The service constructs the complete artifact by:

- Setting `artifactType` to `plan`
- Setting `createdAt` to the current server time
- Preserving all client-provided fields that passed validation

### Persistence

The constructed artifact is persisted to storage. Persistence is synchronous within the request.

**Current implementation note**: The scaffold implementation does not persist artifacts. It returns fixture data without storage.

### Response Construction

On success, the service returns HTTP 201 with the complete artifact in the response envelope:

```
{
  "ok": true,
  "data": { <complete artifact> }
}
```

The response includes all fields, including server-generated values like `createdAt`.

### Domain Logic Boundaries

Domain logic resides in the application layer, not the HTTP handler. The application layer:

- Enforces session state rules
- Enforces version supersession rules
- Enforces artifact immutability

The HTTP handler only:

- Parses requests
- Calls the application layer
- Formats responses

The repository layer only:

- Stores and retrieves artifacts
- Does not validate artifacts
- Does not enforce business rules

---

## 4. Critique and Decision Flows

Critique and Decision artifacts follow the same general flow as Plan artifacts, with additional reference validation.

### Critique Reference Validation

A Critique artifact must reference a target artifact via the `target` field. At creation time, the service validates:

1. The `target.artifactId` exists
2. The `target.version` exists
3. The target artifact belongs to the same session as the Critique

If any check fails:
- Missing artifact or version: HTTP 422 with `REFERENCE_NOT_FOUND`
- Cross-session reference: HTTP 422 with `REFERENCE_CROSS_SESSION_FORBIDDEN`

Reference validation occurs after schema validation but before persistence. Invalid references do not result in partial state changes.

### Decision Reference Validation

A Decision artifact must reference one or more considered artifacts via the `considered` array. Each reference is validated with the same rules as Critique target validation.

All references in the array must pass validation. A single invalid reference causes the entire request to fail.

### Causality and Ordering

The service does not enforce logical causality between artifacts. A Critique may reference any Plan in the same session, regardless of creation order. A Decision may reference artifacts created after other artifacts it considers.

Ordering is recorded via `createdAt` timestamps. Clients may impose causality constraints; the service does not.

### Session Closure via Decision

When a Decision artifact includes `closesSession: true`:

1. The Decision artifact is validated (schema + references)
2. The session state is verified as `open`
3. The Decision artifact is persisted
4. The session state is updated to `closed`
5. The session `closedAt` is set

These operations are intended to be atomic. If any step fails, no state changes occur.

**Open question**: The current scaffold implementation does not implement atomic session closure. When the full implementation is built, the atomicity guarantee must be verified through integration testing.

### Incomplete or Inconsistent Inputs

The service does not validate semantic consistency of artifact content. It validates structure, not meaning.

Examples of what is accepted:
- A Critique that references a Plan but makes findings unrelated to that Plan's content
- A Decision that lists considered artifacts but does not address their findings
- A Plan with hypotheses that contradict each other

Examples of what is rejected:
- A Critique missing the required `target` field
- A Decision with an empty `considered` array
- Any artifact with malformed references

Semantic validation is a client or orchestration concern, not a service concern.

---

## 5. Error and Failure Paths

### Validation Failures

Validation failures return immediately without side effects. No partial artifacts are created.

**Schema validation failures** (HTTP 400):
- Include the field path in the error details
- Include expected vs received values where applicable
- Use consistent error codes: `VALIDATION_ERROR` or `UNKNOWN_FIELD_ERROR`

**Reference validation failures** (HTTP 422):
- Include the invalid reference in error details
- Distinguish between missing references and cross-session references

**State validation failures** (HTTP 409):
- Indicate the specific conflict: immutability, version supersession, or session state

### Unexpected Exceptions

Unexpected exceptions result in HTTP 500 with error code `INTERNAL_ERROR`.

The service logs the full exception with stack trace. The response to the client contains:
- The error code `INTERNAL_ERROR`
- A generic message that does not expose internal details
- No stack trace or implementation details

### Logging vs Response

| Information | Logged | Returned to Client |
|-------------|--------|-------------------|
| Error code | Yes | Yes |
| Error message | Yes | Yes (generic for 500s) |
| Stack trace | Yes | No |
| Request body | Yes (redacted) | No |
| Internal state | Yes | No |
| Field-level validation details | Yes | Yes (for 400s) |

### Error Shape Consistency

All error responses use the same envelope structure:

```
{
  "ok": false,
  "error": {
    "errorCode": "<CANONICAL_CODE>",
    "message": "<description>",
    "details": { ... }
  }
}
```

The `ok` field is always present. The `details` field is optional and contains structured context specific to the error type.

Error codes are stable identifiers that do not change across versions. Clients may rely on error codes for programmatic handling.

### Guarantees

**Provided**:
- Error responses always have the documented envelope structure
- Error codes are stable and documented
- Validation errors do not cause partial state changes

**Not Provided**:
- No retry guidance in error responses
- No request IDs for correlation (v1 limitation)
- No rate limiting or circuit breaking

---

## 6. Concurrency and Isolation

### Session Isolation

Sessions are logically isolated. An operation on one session does not affect another session.

However, the current design assumes single-instance deployment. There is no distributed locking or coordination between service instances. Running multiple instances against the same storage would introduce race conditions.

### Shared State

Within a single service instance, the following state is shared:

- The session store (all sessions)
- The artifact store (all artifacts)

Requests are processed concurrently. The service does not serialize requests to the same session.

### Known Race Conditions

The following race conditions are possible in the current design:

**Concurrent artifact creation with same identity**: If two requests attempt to create an artifact with the same `(artifactId, version)` simultaneously, one will succeed and one will fail with `CONFLICT_IMMUTABLE_ARTIFACT`. Which succeeds is non-deterministic.

**Concurrent session closure**: If two requests attempt to close the same session simultaneously (via Decision with `closesSession: true`), one will succeed and one will fail. The failure may occur at different points depending on timing:
- If the second request checks session state after the first closes it: `CONFLICT_SESSION_CLOSED`
- If both check simultaneously: implementation-dependent behavior

**Concurrent artifact creation and session closure**: If one request creates an artifact while another closes the session, the outcome depends on ordering. No explicit synchronization prevents interleaving.

### Mitigation Strategies

The current design accepts these race conditions as edge cases. Mitigation strategies for future consideration:

- Optimistic concurrency with version checks on session state
- Request serialization per session (adds latency)
- Distributed locking (adds complexity)

For v1, clients are expected to coordinate externally or accept occasional conflict errors.

### Isolation Guarantees

**Provided**:
- Sessions do not affect each other
- Artifact immutability prevents lost updates (you cannot overwrite, only conflict)

**Not Provided**:
- No transactional isolation within a session
- No ordering guarantees for concurrent requests
- No distributed consistency across service instances

---

## 7. Observability at Runtime

### Logging

The service uses structured JSON logging via the Fastify logger.

**Logged for each request**:
- Request method and path
- Response status code
- Request duration
- Request ID (if configured)

**Logged for errors**:
- Error code and message
- Stack trace for unexpected errors
- Relevant context (session ID, artifact ID)

**Not logged**:
- Full request bodies (may contain sensitive data)
- Full response bodies (redundant with request logging)
- Successful operation details beyond status

### Health Endpoint

The `/health` endpoint returns service health status.

**Current behavior**:
- Returns `{"status": "healthy"}` if the service can respond
- Returns HTTP 500 if the service cannot respond

**What health indicates**:
- The HTTP server is accepting connections
- The request processing pipeline is functional

**What health does not indicate**:
- Storage connectivity (no storage health check in v1)
- Downstream dependency availability (no external dependencies in current scope)
- Memory or resource pressure

### Runtime Signals

The following runtime signals are available:

**HTTP metrics** (via Fastify):
- Request counts by endpoint and status
- Response latency histograms
- Error rates

**Process metrics** (via Node.js):
- Memory usage
- Event loop lag
- Active handles and requests

### Explicitly Out of Scope

The following observability features are not implemented in v1:

- Distributed tracing (no trace context propagation)
- Custom business metrics (artifact creation rates, session durations)
- Alerting integration
- Log aggregation configuration
- APM integration

These may be added in future versions based on operational requirements.

### Debugging Runtime Issues

To debug runtime issues:

1. Check service logs for error entries
2. Verify health endpoint returns 200
3. Check for validation errors in recent requests
4. For concurrency issues, examine timestamps of conflicting operations

The service does not expose internal state inspection endpoints. Debugging requires log access.

---

## Relationship to Other Documents

This document describes runtime behavior. It does not define:

- **System structure**: See `02-system-architecture.md`
- **Architectural constraints**: See `01-architecture-invariants.md`
- **API contract details**: See `api-contract-spec-v1.md`
- **Schema definitions**: See `@ai-collab/protocol` package
- **Requirements**: See functional and security requirements documents

When this document and the API contract specification conflict, the API contract specification governs for behavioral details.

---

*This document describes intended runtime behavior. The current implementation is a scaffold that does not fully implement these flows. Implementation gaps are noted where relevant.*
