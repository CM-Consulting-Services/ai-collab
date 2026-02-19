# API Contract Specification v1 – AI Code Collaboration Tool

**Version:** 1.0.0
**Status:** Authoritative
**Date:** 2026-01-18

---

## 1. Global Conventions

### 1.1 Base URL

All endpoints are relative to the service base URL:

```
http://localhost:3333
```

The base URL is configurable at deployment. All path specifications in this document are relative paths.

### 1.2 Content Type

All requests and responses use JSON exclusively.

**Request headers (required):**
```
Content-Type: application/json
```

**Response headers (always present):**
```
Content-Type: application/json
```

Requests with a `Content-Type` other than `application/json` are rejected with HTTP 415 Unsupported Media Type.

Requests with malformed JSON are rejected with HTTP 400 Bad Request and error code `VALIDATION_ERROR`.

### 1.3 Strict JSON Behavior

The service enforces strict JSON parsing and schema validation:

- Unknown fields in request bodies are rejected with error code `UNKNOWN_FIELD_ERROR`
- Missing required fields are rejected with error code `VALIDATION_ERROR`
- Fields with incorrect types are rejected with error code `VALIDATION_ERROR`
- Empty strings are rejected where `NonEmptyString` is required
- Arrays requiring minimum elements reject insufficient counts

The service does not coerce types. A string `"1"` is not accepted where an integer `1` is required.

### 1.4 Response Envelope Format

All responses use a discriminated envelope format.

**Success envelope:**
```json
{
  "ok": true,
  "data": <payload>
}
```

**Error envelope:**
```json
{
  "ok": false,
  "error": {
    "errorCode": "<CANONICAL_ERROR_CODE>",
    "message": "<human-readable message>",
    "details": { }
  }
}
```

The `ok` field is always present and is a boolean literal (`true` or `false`).

The `details` field in error responses is optional. When present, it contains structured information relevant to the specific error.

### 1.5 Timestamp Format

All timestamps use ISO 8601 format with timezone designator:

```
YYYY-MM-DDTHH:mm:ss.sssZ
```

Example: `2026-01-18T14:30:00.000Z`

Timestamps without timezone designators are rejected with `VALIDATION_ERROR`.

Timestamps are generated server-side. Clients do not provide `createdAt` or `closedAt` values.

### 1.6 Ordering Guarantees

Artifacts within a session are ordered by `createdAt` ascending.

When listing artifacts, the service returns artifacts in creation order unless otherwise specified.

Version ordering within an artifact is strictly monotonic. Version `n+1` always supersedes version `n` (for `n >= 1`).

---

## 2. Error Model

### 2.1 HTTP Status Code Mapping

| HTTP Status | Usage |
|-------------|-------|
| 200 OK | Successful retrieval or operation |
| 201 Created | Successful resource creation |
| 400 Bad Request | Validation errors, malformed JSON, schema violations |
| 404 Not Found | Resource does not exist |
| 409 Conflict | Immutability violation, version conflict, session state conflict |
| 415 Unsupported Media Type | Non-JSON content type |
| 422 Unprocessable Entity | Semantically invalid request (reference errors, cross-session violations) |
| 500 Internal Server Error | Unexpected server failure |

### 2.2 Canonical Error Codes

The following error codes are stable identifiers. They do not change across versions.

| Error Code | HTTP Status | Description |
|------------|-------------|-------------|
| `VALIDATION_ERROR` | 400 | Request body fails schema validation (missing fields, wrong types, constraint violations) |
| `UNKNOWN_FIELD_ERROR` | 400 | Request body contains fields not defined in schema |
| `NOT_FOUND` | 404 | Requested resource does not exist |
| `CONFLICT_IMMUTABLE_ARTIFACT` | 409 | Attempt to modify an existing artifact version |
| `CONFLICT_VERSION_SUPERSESSION` | 409 | Version supersession constraint violated |
| `CONFLICT_SESSION_CLOSED` | 409 | Attempt to create artifact in a closed session |
| `REFERENCE_NOT_FOUND` | 422 | Referenced artifact or version does not exist |
| `REFERENCE_CROSS_SESSION_FORBIDDEN` | 422 | Artifact reference points to a different session |
| `UNSUPPORTED_ARTIFACT_TYPE` | 400 | Artifact type is not supported in v1 |
| `INTERNAL_ERROR` | 500 | Unexpected server error |

### 2.3 Error Details Conventions

The `details` object provides structured context for debugging. The following keys are used where applicable:

| Key | Type | Description |
|-----|------|-------------|
| `field` | string | JSON path to the invalid field |
| `expected` | string | Description of expected value or type |
| `received` | string | Description of received value |
| `artifactId` | string | UUID of the artifact involved in the error |
| `version` | integer | Version number involved in the error |
| `sessionId` | string | Session ID involved in the error |
| `targetArtifactId` | string | Referenced artifact that caused the error |
| `targetVersion` | integer | Referenced version that caused the error |

Example error response:

```json
{
  "ok": false,
  "error": {
    "errorCode": "REFERENCE_NOT_FOUND",
    "message": "Referenced artifact does not exist",
    "details": {
      "targetArtifactId": "550e8400-e29b-41d4-a716-446655440000",
      "targetVersion": 1
    }
  }
}
```

---

## 3. Idempotency and Conflict Semantics

### 3.1 Artifact Creation Conflicts

Artifacts are immutable. The tuple `(artifactId, version)` uniquely identifies an artifact state.

Attempting to create an artifact with an `(artifactId, version)` that already exists results in:

- HTTP 409 Conflict
- Error code: `CONFLICT_IMMUTABLE_ARTIFACT`

The service does not compare payloads. Two requests with identical payloads targeting the same `(artifactId, version)` both fail if the first succeeds.

### 3.2 Idempotency

**v1 does not infer idempotency.**

The service does not implement idempotency keys. Clients are responsible for:

- Generating unique `artifactId` values (UUID v4)
- Not retrying POST requests without understanding failure mode
- Handling `CONFLICT_IMMUTABLE_ARTIFACT` as indication the artifact already exists

If a network failure occurs after the server persists an artifact but before the client receives the response, the client must query for the artifact to determine state.

### 3.3 Version Supersession Rules

Version numbers are positive integers starting at 1.

**Version 1 artifacts:**
- `supersedesVersion` must be absent (undefined/omitted)
- Presence of `supersedesVersion` on version 1 results in `VALIDATION_ERROR`

**Version 2+ artifacts:**
- `supersedesVersion` is required
- `supersedesVersion` must equal `version - 1`
- `supersedesVersion >= version` results in `CONFLICT_VERSION_SUPERSESSION`

The superseded version must exist. Creating version 3 when only version 1 exists results in `CONFLICT_VERSION_SUPERSESSION`.

### 3.4 Session Closure Atomicity

When a `DecisionArtifact` is created with `closesSession: true`:

1. The artifact is validated
2. The session state is checked (must be `open`)
3. The artifact is persisted
4. The session state is updated to `closed`
5. The session `closedAt` timestamp is set

These operations are atomic. If any step fails, no state changes occur.

A session, once closed, cannot be reopened. All subsequent artifact creation attempts in that session fail with `CONFLICT_SESSION_CLOSED`.

---

## 4. Endpoints

### 4.1 Health

#### GET /health

Returns service health status.

**Request:** No body.

**Success Response:**

- HTTP 200 OK

```json
{
  "ok": true,
  "data": {
    "status": "healthy",
    "timestamp": "2026-01-18T14:30:00.000Z"
  }
}
```

**Error Responses:**

| Error Code | HTTP Status | Condition |
|------------|-------------|-----------|
| `INTERNAL_ERROR` | 500 | Service is unhealthy or unable to respond |

---

### 4.2 Sessions

#### POST /sessions

Creates a new session.

**Request Body:**

```json
{
  "metadata": { }
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `metadata` | object | No | Arbitrary key-value pairs for client use |

**Success Response:**

- HTTP 201 Created

```json
{
  "ok": true,
  "data": {
    "sessionId": "550e8400-e29b-41d4-a716-446655440000",
    "state": "open",
    "createdAt": "2026-01-18T14:30:00.000Z",
    "metadata": { }
  }
}
```

The service generates `sessionId` (UUID v4) and `createdAt`. The initial state is always `open`.

**Error Responses:**

| Error Code | HTTP Status | Condition |
|------------|-------------|-----------|
| `VALIDATION_ERROR` | 400 | Invalid metadata structure |
| `UNKNOWN_FIELD_ERROR` | 400 | Unknown fields in request body |
| `INTERNAL_ERROR` | 500 | Session creation failed |

---

#### GET /sessions/{sessionId}

Retrieves a session by ID.

**Path Parameters:**

| Parameter | Type | Description |
|-----------|------|-------------|
| `sessionId` | string | Session identifier |

**Request:** No body.

**Success Response:**

- HTTP 200 OK

```json
{
  "ok": true,
  "data": {
    "sessionId": "550e8400-e29b-41d4-a716-446655440000",
    "state": "open",
    "createdAt": "2026-01-18T14:30:00.000Z",
    "metadata": { }
  }
}
```

For closed sessions, `closedAt` is present:

```json
{
  "ok": true,
  "data": {
    "sessionId": "550e8400-e29b-41d4-a716-446655440000",
    "state": "closed",
    "createdAt": "2026-01-18T14:30:00.000Z",
    "closedAt": "2026-01-18T15:45:00.000Z",
    "metadata": { }
  }
}
```

**Error Responses:**

| Error Code | HTTP Status | Condition |
|------------|-------------|-----------|
| `NOT_FOUND` | 404 | Session does not exist |
| `INTERNAL_ERROR` | 500 | Retrieval failed |

---

#### GET /sessions/{sessionId}/artifacts

Lists all artifacts in a session.

**Path Parameters:**

| Parameter | Type | Description |
|-----------|------|-------------|
| `sessionId` | string | Session identifier |

**Query Parameters:**

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `type` | string | No | (all) | Filter by artifact type: `plan`, `critique`, `decision` |
| `latestOnly` | boolean | No | `false` | If `true`, return only the latest version of each artifact |

**Request:** No body.

**Success Response:**

- HTTP 200 OK

```json
{
  "ok": true,
  "data": {
    "sessionId": "550e8400-e29b-41d4-a716-446655440000",
    "artifacts": [
      { <artifact object> },
      { <artifact object> }
    ]
  }
}
```

Artifacts are ordered by `createdAt` ascending.

An empty `artifacts` array is returned if no artifacts exist in the session.

**Error Responses:**

| Error Code | HTTP Status | Condition |
|------------|-------------|-----------|
| `NOT_FOUND` | 404 | Session does not exist |
| `VALIDATION_ERROR` | 400 | Invalid query parameter value |
| `INTERNAL_ERROR` | 500 | Retrieval failed |

---

### 4.3 Artifacts

#### POST /artifacts/plan

Creates a Plan artifact.

**Request Body:**

```json
{
  "sessionId": "550e8400-e29b-41d4-a716-446655440000",
  "artifactId": "660e8400-e29b-41d4-a716-446655440001",
  "version": 1,
  "model": {
    "vendor": "openai",
    "name": "gpt-4",
    "version": "2024-01"
  },
  "problemSummary": "User authentication fails intermittently",
  "assumptions": [
    "Database connectivity is stable"
  ],
  "unknowns": [
    "Rate limiting configuration"
  ],
  "hypotheses": [
    {
      "id": "h1",
      "statement": "Token expiration is too aggressive",
      "falsification": {
        "test": "Increase token TTL to 24 hours",
        "expectedIfTrue": "Authentication failures decrease by >90%",
        "expectedIfFalse": "Authentication failures remain unchanged"
      }
    }
  ],
  "steps": [
    {
      "id": "s1",
      "title": "Modify token configuration",
      "details": "Update auth.config.ts",
      "produces": ["token-config-change"]
    }
  ],
  "tags": ["authentication", "bugfix"],
  "metadata": { }
}
```

**Required Fields:**

| Field | Type | Description |
|-------|------|-------------|
| `sessionId` | string | Target session (must be open) |
| `artifactId` | string (UUID) | Client-generated unique identifier |
| `version` | integer (≥1) | Artifact version |
| `model` | ModelRef | Model that generated the artifact |
| `problemSummary` | string (non-empty) | Description of the problem |
| `hypotheses` | array (min 1) | Falsifiable claims with tests |

**Optional Fields:**

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `supersedesVersion` | integer | — | Required for version ≥2 |
| `assumptions` | array | `[]` | Assumed conditions |
| `unknowns` | array | `[]` | Unknown factors |
| `steps` | array | `[]` | Proposed implementation steps |
| `tags` | array | `[]` | Classification tags |
| `metadata` | object | — | Arbitrary metadata |

**Hypothesis Structure:**

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | Yes | Unique identifier within the plan |
| `statement` | string | Yes | The falsifiable claim |
| `falsification.test` | string | Yes | How to test the hypothesis |
| `falsification.expectedIfTrue` | string | Yes | Expected outcome if hypothesis is true |
| `falsification.expectedIfFalse` | string | Yes | Expected outcome if hypothesis is false |

**Step Structure:**

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | Yes | Unique identifier within the plan |
| `title` | string | Yes | Step title |
| `details` | string | No | Extended description |
| `produces` | array | No | Artifact identifiers this step produces |

**Success Response:**

- HTTP 201 Created

```json
{
  "ok": true,
  "data": {
    "artifactId": "660e8400-e29b-41d4-a716-446655440001",
    "artifactType": "plan",
    "sessionId": "550e8400-e29b-41d4-a716-446655440000",
    "version": 1,
    "createdAt": "2026-01-18T14:30:00.000Z",
    "model": { ... },
    "problemSummary": "...",
    "assumptions": [...],
    "unknowns": [...],
    "hypotheses": [...],
    "steps": [...],
    "tags": [...],
    "metadata": { }
  }
}
```

The service sets `createdAt` and `artifactType`.

**Error Responses:**

| Error Code | HTTP Status | Condition |
|------------|-------------|-----------|
| `VALIDATION_ERROR` | 400 | Schema validation failed |
| `UNKNOWN_FIELD_ERROR` | 400 | Unknown fields in request |
| `NOT_FOUND` | 404 | Session does not exist |
| `CONFLICT_SESSION_CLOSED` | 409 | Session is closed |
| `CONFLICT_IMMUTABLE_ARTIFACT` | 409 | Artifact (id, version) already exists |
| `CONFLICT_VERSION_SUPERSESSION` | 409 | Version supersession rules violated |
| `INTERNAL_ERROR` | 500 | Creation failed |

---

#### POST /artifacts/critique

Creates a Critique artifact.

**Request Body:**

```json
{
  "sessionId": "550e8400-e29b-41d4-a716-446655440000",
  "artifactId": "770e8400-e29b-41d4-a716-446655440002",
  "version": 1,
  "model": {
    "vendor": "anthropic",
    "name": "claude-3-opus",
    "version": "2024-02"
  },
  "target": {
    "artifactId": "660e8400-e29b-41d4-a716-446655440001",
    "version": 1
  },
  "summary": "Plan has gaps in error handling coverage",
  "findings": [
    {
      "id": "f1",
      "category": "gap",
      "statement": "No rollback strategy defined",
      "evidence": "Steps do not include failure recovery",
      "recommendation": "Add rollback step after each modification",
      "severity": "high"
    }
  ],
  "tags": [],
  "metadata": { }
}
```

**Required Fields:**

| Field | Type | Description |
|-------|------|-------------|
| `sessionId` | string | Target session (must be open) |
| `artifactId` | string (UUID) | Client-generated unique identifier |
| `version` | integer (≥1) | Artifact version |
| `model` | ModelRef | Model that generated the artifact |
| `target` | ArtifactRef | Reference to the artifact being critiqued |
| `summary` | string (non-empty) | Overall critique summary |
| `findings` | array (min 1) | Specific findings |

**Optional Fields:**

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `supersedesVersion` | integer | — | Required for version ≥2 |
| `tags` | array | `[]` | Classification tags |
| `metadata` | object | — | Arbitrary metadata |

**Finding Structure:**

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | Yes | Unique identifier within the critique |
| `category` | enum | Yes | One of: `gap`, `risk`, `assumption`, `logic`, `scope`, `security`, `performance`, `other` |
| `statement` | string | Yes | The finding statement |
| `evidence` | string | No | Supporting evidence |
| `recommendation` | string | No | Suggested remediation |
| `severity` | enum | No | One of: `low`, `medium`, `high`, `critical`. Default: `medium` |

**Target Reference Validation:**

The `target` reference is validated at creation time:

1. The referenced `artifactId` must exist
2. The referenced `version` must exist
3. The referenced artifact must belong to the same session

Violations result in `REFERENCE_NOT_FOUND` or `REFERENCE_CROSS_SESSION_FORBIDDEN`.

**Success Response:**

- HTTP 201 Created

```json
{
  "ok": true,
  "data": {
    "artifactId": "770e8400-e29b-41d4-a716-446655440002",
    "artifactType": "critique",
    "sessionId": "550e8400-e29b-41d4-a716-446655440000",
    "version": 1,
    "createdAt": "2026-01-18T14:35:00.000Z",
    "model": { ... },
    "target": { ... },
    "summary": "...",
    "findings": [...],
    "tags": [...],
    "metadata": { }
  }
}
```

**Error Responses:**

| Error Code | HTTP Status | Condition |
|------------|-------------|-----------|
| `VALIDATION_ERROR` | 400 | Schema validation failed |
| `UNKNOWN_FIELD_ERROR` | 400 | Unknown fields in request |
| `NOT_FOUND` | 404 | Session does not exist |
| `CONFLICT_SESSION_CLOSED` | 409 | Session is closed |
| `CONFLICT_IMMUTABLE_ARTIFACT` | 409 | Artifact (id, version) already exists |
| `CONFLICT_VERSION_SUPERSESSION` | 409 | Version supersession rules violated |
| `REFERENCE_NOT_FOUND` | 422 | Target artifact or version does not exist |
| `REFERENCE_CROSS_SESSION_FORBIDDEN` | 422 | Target artifact belongs to different session |
| `INTERNAL_ERROR` | 500 | Creation failed |

---

#### POST /artifacts/decision

Creates a Decision artifact.

**Request Body:**

```json
{
  "sessionId": "550e8400-e29b-41d4-a716-446655440000",
  "artifactId": "880e8400-e29b-41d4-a716-446655440003",
  "version": 1,
  "model": {
    "vendor": "anthropic",
    "name": "claude-3-opus",
    "version": "2024-02"
  },
  "decision": "Proceed with token TTL extension",
  "rationale": "Hypothesis H1 addresses the most likely root cause with minimal risk",
  "considered": [
    {
      "artifactId": "660e8400-e29b-41d4-a716-446655440001",
      "version": 1
    },
    {
      "artifactId": "770e8400-e29b-41d4-a716-446655440002",
      "version": 1
    }
  ],
  "closesSession": false,
  "tags": [],
  "metadata": { }
}
```

**Required Fields:**

| Field | Type | Description |
|-------|------|-------------|
| `sessionId` | string | Target session (must be open) |
| `artifactId` | string (UUID) | Client-generated unique identifier |
| `version` | integer (≥1) | Artifact version |
| `model` | ModelRef | Model that generated the artifact |
| `decision` | string (non-empty) | The decision statement |
| `rationale` | string (non-empty) | Justification for the decision |
| `considered` | array (min 1) | Artifact references that informed the decision |

**Optional Fields:**

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `supersedesVersion` | integer | — | Required for version ≥2 |
| `closesSession` | boolean | `false` | If `true`, session is closed atomically |
| `tags` | array | `[]` | Classification tags |
| `metadata` | object | — | Arbitrary metadata |

**Considered Reference Validation:**

Each reference in `considered` is validated at creation time:

1. The referenced `artifactId` must exist
2. The referenced `version` must exist
3. The referenced artifact must belong to the same session

Violations result in `REFERENCE_NOT_FOUND` or `REFERENCE_CROSS_SESSION_FORBIDDEN`.

**Session Closure:**

When `closesSession: true`:

1. The decision artifact is created
2. The session state transitions to `closed`
3. The session `closedAt` is set to the current timestamp

This is atomic. If any step fails, neither the artifact nor the session state change.

**Success Response:**

- HTTP 201 Created

```json
{
  "ok": true,
  "data": {
    "artifactId": "880e8400-e29b-41d4-a716-446655440003",
    "artifactType": "decision",
    "sessionId": "550e8400-e29b-41d4-a716-446655440000",
    "version": 1,
    "createdAt": "2026-01-18T14:40:00.000Z",
    "model": { ... },
    "decision": "...",
    "rationale": "...",
    "considered": [...],
    "closesSession": false,
    "tags": [...],
    "metadata": { }
  }
}
```

**Error Responses:**

| Error Code | HTTP Status | Condition |
|------------|-------------|-----------|
| `VALIDATION_ERROR` | 400 | Schema validation failed |
| `UNKNOWN_FIELD_ERROR` | 400 | Unknown fields in request |
| `NOT_FOUND` | 404 | Session does not exist |
| `CONFLICT_SESSION_CLOSED` | 409 | Session is closed |
| `CONFLICT_IMMUTABLE_ARTIFACT` | 409 | Artifact (id, version) already exists |
| `CONFLICT_VERSION_SUPERSESSION` | 409 | Version supersession rules violated |
| `REFERENCE_NOT_FOUND` | 422 | Considered artifact or version does not exist |
| `REFERENCE_CROSS_SESSION_FORBIDDEN` | 422 | Considered artifact belongs to different session |
| `INTERNAL_ERROR` | 500 | Creation failed |

---

#### GET /artifacts/{artifactId}

Retrieves the latest version of an artifact.

**Path Parameters:**

| Parameter | Type | Description |
|-----------|------|-------------|
| `artifactId` | string (UUID) | Artifact identifier |

**Request:** No body.

**Success Response:**

- HTTP 200 OK

```json
{
  "ok": true,
  "data": {
    <artifact object - latest version>
  }
}
```

The response contains the complete artifact object with the highest version number.

**Error Responses:**

| Error Code | HTTP Status | Condition |
|------------|-------------|-----------|
| `NOT_FOUND` | 404 | Artifact does not exist |
| `INTERNAL_ERROR` | 500 | Retrieval failed |

---

#### GET /artifacts/{artifactId}/versions/{version}

Retrieves a specific version of an artifact.

**Path Parameters:**

| Parameter | Type | Description |
|-----------|------|-------------|
| `artifactId` | string (UUID) | Artifact identifier |
| `version` | integer (≥1) | Version number |

**Request:** No body.

**Success Response:**

- HTTP 200 OK

```json
{
  "ok": true,
  "data": {
    <artifact object - specific version>
  }
}
```

**Error Responses:**

| Error Code | HTTP Status | Condition |
|------------|-------------|-----------|
| `NOT_FOUND` | 404 | Artifact or version does not exist |
| `VALIDATION_ERROR` | 400 | Version is not a positive integer |
| `INTERNAL_ERROR` | 500 | Retrieval failed |

---

### 4.4 Unsupported Artifact Types

#### POST /artifacts/patch

**This endpoint is not implemented in v1.**

Any request to create a Patch artifact is rejected:

- HTTP 400 Bad Request
- Error code: `UNSUPPORTED_ARTIFACT_TYPE`

```json
{
  "ok": false,
  "error": {
    "errorCode": "UNSUPPORTED_ARTIFACT_TYPE",
    "message": "Artifact type 'patch' is not supported in API v1",
    "details": {
      "type": "patch",
      "supportedTypes": ["plan", "critique", "decision"]
    }
  }
}
```

Any artifact creation request with `artifactType` value other than `plan`, `critique`, or `decision` is rejected with `UNSUPPORTED_ARTIFACT_TYPE`.

---

## 5. Data Types Reference

### 5.1 ModelRef

```json
{
  "vendor": "string (non-empty, required)",
  "name": "string (non-empty, required)",
  "version": "string (optional)"
}
```

### 5.2 ArtifactRef

```json
{
  "artifactId": "string (UUID, required)",
  "version": "integer (≥1, required)"
}
```

### 5.3 SessionState

Enum: `"open"` | `"closed"`

### 5.4 ArtifactType

Enum: `"plan"` | `"critique"` | `"decision"`

### 5.5 FindingCategory

Enum: `"gap"` | `"risk"` | `"assumption"` | `"logic"` | `"scope"` | `"security"` | `"performance"` | `"other"`

### 5.6 Severity

Enum: `"low"` | `"medium"` | `"high"` | `"critical"`

---

## 6. Lifecycle Rules Summary

### 6.1 Session Lifecycle

| State | Allowed Operations |
|-------|-------------------|
| `open` | Create artifacts, close via decision |
| `closed` | Read-only; no artifact creation |

Transitions:
- `open` → `closed`: Via `DecisionArtifact` with `closesSession: true`
- `closed` → `open`: **Not permitted**

### 6.2 Artifact Lifecycle

1. Artifacts are created via POST to type-specific endpoints
2. Once created, artifacts are immutable
3. New versions supersede previous versions
4. All versions are retained and queryable
5. Artifacts cannot be deleted

### 6.3 Reference Resolution

All artifact references (`target`, `considered`) are resolved at creation time:

1. The referenced artifact must exist
2. The referenced version must exist
3. The referenced artifact must belong to the same session

References are stored with explicit version numbers. The service does not resolve "latest" implicitly.

---

## 7. Undefined Behavior

The following behaviors are explicitly undefined in v1:

| Scenario | Status |
|----------|--------|
| Concurrent creation of same `(artifactId, version)` | Race condition; one succeeds, one fails with `CONFLICT_IMMUTABLE_ARTIFACT` |
| Session expiration | Not implemented; sessions persist indefinitely |
| Artifact deletion | Not implemented; artifacts are permanent |
| Cross-session artifact copying | Not implemented |
| Bulk artifact creation | Not implemented; create one artifact per request |
| Webhook notifications | Not implemented |
| Pagination for large artifact lists | Not implemented in v1 |

---

## 8. Contract Stability

This specification defines the v1 contract. The following guarantees apply:

1. **Error codes are stable.** The codes in Section 2.2 will not be renamed or removed.
2. **Envelope format is stable.** The `ok`/`data`/`error` structure will not change.
3. **Required fields will not be added** to existing request schemas without a version increment.
4. **Optional fields may be added** to response schemas in a backwards-compatible manner.
5. **Endpoint paths are stable.** No endpoint defined here will be removed or renamed in v1.x.

Breaking changes require a new API version.

---

*End of API Contract Specification v1*
