# API Boundaries

| | |
|------------|----------------------------------------------|
| **Project** | AI Code Collaboration Tool |
| **Status** | Draft |
| **Purpose** | Define boundary rules for APIs, modules, and cross-cutting concerns |

---

## 1. Boundary Overview

A boundary is a defined interface where data, control, or responsibility transfers from one part of the system to another. Boundaries exist to isolate concerns, enforce contracts, and prevent coupling between components that should evolve independently.

### Boundary Categories

This system recognizes four boundary types:

**Transport Boundary**: The edge where HTTP requests enter and responses exit. This boundary handles protocol translation between external clients and internal representations.

**Module Boundary**: The public surface of a package or feature module. This boundary defines what a module exposes to other modules and what remains internal implementation detail.

**Domain Boundary**: The perimeter around core business logic and invariants. This boundary protects domain integrity from infrastructure concerns and external data shapes.

**Provider Boundary**: The adapter layer between core logic and external services such as LLM vendors. This boundary isolates vendor-specific protocols and prevents external dependencies from contaminating domain logic.

### Why Boundaries Matter

Boundary clarity enables:

- Independent evolution of components without cascading changes
- Testability through substitution at well-defined seams
- Auditable security posture through controlled data flow
- Reduced cognitive load by limiting what developers must understand to work in one area

Boundary violations create:

- Hidden dependencies that break unexpectedly
- Untestable code requiring full system integration
- Security vulnerabilities from unvalidated data reaching sensitive operations
- Technical debt that compounds over time

---

## 2. Public HTTP Surface

### Base Path

All API endpoints are served from a single HTTP server. The canonical base URL for local development is `http://localhost:3333`. All paths in this document are relative to this base.

The base URL is configurable at deployment. Path structure is not configurable.

### Endpoint Categories

The HTTP surface consists of three endpoint categories:

**Health**: A single endpoint for operational health checks.
- `GET /health`

**Sessions**: Endpoints for session lifecycle.
- `POST /sessions`
- `GET /sessions/{sessionId}`
- `GET /sessions/{sessionId}/artifacts`

**Artifacts**: Endpoints for artifact creation and retrieval.
- `POST /artifacts/plan`
- `POST /artifacts/critique`
- `POST /artifacts/decision`
- `GET /artifacts/{artifactId}`
- `GET /artifacts/{artifactId}/versions/{version}`

### Request Validation Guarantees

The server guarantees the following at the HTTP boundary:

- Requests without `Content-Type: application/json` are rejected before processing
- Malformed JSON is rejected before schema validation
- Unknown fields in request bodies are rejected (strict mode)
- Missing required fields are rejected with field-level error details
- Type mismatches are rejected without coercion

Validation occurs at the boundary. Requests that pass the boundary are structurally valid.

### Response Shape Guarantees

All responses use a discriminated envelope:

- Success responses have `ok: true` and a `data` field
- Error responses have `ok: false` and an `error` field with `errorCode` and `message`
- The `ok` field is always present and is a boolean literal
- HTTP status codes are consistent with error categories (400 for validation, 404 for not found, 409 for conflicts, 500 for internal errors)

Clients may rely on these guarantees for programmatic response handling.

### Current Implementation Status

The current implementation is a scaffold returning fixture data. Endpoint paths in the scaffold differ from the specification (`/plan` instead of `/artifacts/plan`). The specification paths are authoritative for the target implementation.

---

## 3. DTO to Domain Translation Rules

### Terminology

**DTO (Data Transfer Object)**: The shape of data as it crosses the transport boundary. DTOs are defined by the HTTP API contract and may include fields for transport convenience.

**Domain Type**: The shape of data as used within business logic. Domain types enforce invariants and may differ structurally from DTOs.

In this system, the protocol schemas serve as the canonical definition for both DTOs and domain types. This is intentional simplification for v1. Future versions may diverge these concerns.

### Validation Location

All DTO validation occurs at the HTTP handler level, before any domain logic executes.

Validation is performed using Zod schemas from the protocol package. The schema is the single source of truth for what constitutes a valid request.

### DTO Scope

DTOs exist only within the transport layer. Specifically:

- HTTP request bodies are DTOs until validated
- Validated data becomes domain-safe after parsing
- Response construction may use domain types directly (no separate response DTO in v1)

### Domain Type Scope

Domain types exist from the point of successful validation onward. Domain types may be:

- Passed to application services
- Stored in repositories
- Returned in responses

### Translation Responsibility

The HTTP handler is responsible for:

- Receiving the raw request body
- Invoking schema validation
- Translating validation failures to HTTP error responses
- Passing validated data to application services

The HTTP handler is not responsible for:

- Implementing business rules
- Directly accessing storage
- Constructing artifacts
- Managing session state

### Naming Conventions

- Schemas are named after the domain concept: `PlanArtifact`, `Session`, `CritiqueArtifact`
- Request-specific schemas (if needed) use suffix: `CreatePlanRequest`
- No `DTO` suffix is used; the layer determines the role

### Forbidden Patterns

The following patterns are prohibited:

- Domain logic inside route handlers
- Repository calls from route handlers
- Schema validation deferred past the handler
- Unvalidated request data passed to application services
- Transport concerns (HTTP status codes, headers) referenced in domain logic

---

## 4. Artifact Boundary Rules

### Artifact Construction

Artifacts are constructed by the application service layer, not by HTTP handlers or repositories.

Construction involves:

- Accepting validated input from the handler
- Assigning server-generated fields (`createdAt`, `artifactType`)
- Performing cross-entity validation (session state, reference resolution)
- Returning a complete artifact for persistence

### Artifact ID Generation

Artifact IDs (`artifactId`) are generated by clients, not the service.

Session IDs (`sessionId`) are generated by the service, not clients.

This asymmetry exists because:

- Clients need artifact IDs for idempotency handling
- Session IDs must be globally unique without client coordination

### Immutability Rules

Artifacts are immutable after creation. The term "immutable" means:

- No field of an existing artifact version may be modified
- No artifact version may be deleted
- Evolution occurs only through creating new versions

The append-only model applies to all artifacts. There is no update operation.

### Reference Rules

Artifacts may reference other artifacts through explicit reference fields (`target`, `considered`).

Reference constraints:

- References must specify both `artifactId` and `version`
- Referenced artifacts must exist at creation time
- Referenced artifacts must belong to the same session
- References are immutable once created

The service does not support:

- "Latest version" references (version must be explicit)
- Cross-session references
- Circular reference detection (not enforced, but illogical)

### Canonical Artifact Definition

A "canonical artifact" is an artifact that:

- Has passed schema validation
- Has passed application-level validation (session state, references)
- Has been persisted to storage
- Is retrievable by its identity

Non-canonical artifacts do not exist. There is no draft or pending state.

---

## 5. LLM Provider Boundary

### Boundary Purpose

The LLM provider boundary isolates all vendor-specific concerns from core application logic. This boundary ensures that:

- Core logic does not depend on specific LLM vendor APIs
- Vendor API changes do not cascade into domain code
- Alternative vendors can be added without modifying core logic

### Current Implementation Status

The LLM provider layer is not implemented in the current scaffold. The following rules define the target architecture.

### Inputs to Provider Layer

The application layer passes to the provider:

- Structured prompt content (not raw strings with embedded instructions)
- Model selection parameters (vendor, model name, optional version)
- Configuration constraints (if any)

The application layer does not pass:

- Raw HTTP clients or credentials
- Vendor-specific request shapes
- Retry policies or timeout configurations (these are provider-internal)

### Outputs from Provider Layer

The provider layer returns to the application:

- Normalized response content in domain-safe shapes
- Structured error information using domain error types
- Metadata (token counts, model identification) in normalized format

The provider layer does not return:

- Raw vendor API responses
- Vendor-specific error codes
- HTTP-level details (status codes, headers)

### Normalization Responsibility

Each provider adapter is responsible for:

- Translating domain requests to vendor-specific API calls
- Handling vendor authentication and transport
- Translating vendor responses to domain types
- Mapping vendor errors to domain error categories

### Forbidden Leakage

The following must not leak out of the provider layer:

- Vendor SDK types in application interfaces
- Vendor-specific field names or structures
- Vendor error codes or messages (must be translated)
- API version identifiers beyond what is captured in model metadata

### Risk Mitigation

**Vendor lock-in**: The adapter pattern allows swapping vendors without changing application code. Only the adapter implementation changes.

**Schema drift**: Vendors may change response shapes. Adapters absorb this drift and maintain stable output shapes. Breaking changes in vendor APIs require adapter updates, not application changes.

**Credential exposure**: Credentials are managed within the provider layer. Application code never handles raw API keys.

---

## 6. Error Shape and Failure Boundary

### Error Categories

Errors are categorized by where they originate and what they indicate:

**Validation Errors**: The request is structurally or semantically invalid. The client can potentially fix the request and retry.
- Missing required fields
- Type mismatches
- Unknown fields
- Invalid references

**Conflict Errors**: The request is valid but conflicts with system state. The client needs to understand current state before proceeding.
- Session already closed
- Artifact version already exists
- Version supersession violated

**Not Found Errors**: The requested resource does not exist.
- Session not found
- Artifact not found

**Internal Errors**: Something unexpected failed within the service. The client cannot fix this through different requests.
- Storage failures
- Unexpected exceptions

### Client-Safe Error Information

Clients may rely on:

- Error codes being stable identifiers
- Error category mapping to HTTP status codes
- Field-level details for validation errors
- Consistent envelope structure

Clients must not rely on:

- Specific error message wording (messages are for humans)
- Internal state details in error responses
- Stack traces or implementation details

### Logged vs Returned

| Information | Logged | Returned |
|-------------|--------|----------|
| Error code | Yes | Yes |
| Human message | Yes | Yes |
| Field path (validation) | Yes | Yes |
| Stack trace | Yes | No |
| Internal state | Yes | No |
| Request body | Redacted | No |

### Error Translation Location

Errors are translated at the boundary where they are caught:

- Schema validation errors: Translated at HTTP handler
- Application errors: Translated at HTTP handler (from domain error types)
- Provider errors: Translated at provider adapter (to domain error types)
- Infrastructure errors: Translated at repository or lowest catching layer

Domain logic throws domain-typed errors. It does not construct HTTP responses or reference HTTP status codes.

---

## 7. Observability Boundaries

### Logging Layers

Each layer may log different information:

**Transport Layer**:
- Request method and path
- Response status code
- Request duration
- Correlation identifiers

**Application Layer**:
- Operation outcomes (success/failure)
- Business events (session created, artifact created)
- Validation failures with context

**Infrastructure Layer**:
- Storage operations
- External service calls
- Connection events

### Redaction Requirements

The following must be redacted or excluded from logs:

- API credentials and tokens
- Full request bodies (may contain sensitive content)
- Full artifact content (may contain proprietary code)
- User-identifiable information (if present in metadata)

Redaction occurs at the logging call site, not in a centralized filter.

### Correlation Identifiers

**Session ID**: Used to correlate all operations within a collaboration session. Present in artifacts and can be included in log entries.

**Request ID**: A unique identifier for each HTTP request. Currently not implemented. When implemented, should be generated at request entry and propagated through all layers.

### Current Implementation

The current scaffold uses Fastify's built-in logger with default configuration. This provides:

- Request/response logging
- Basic error logging

Not currently implemented:

- Structured business event logging
- Correlation ID propagation
- Redaction policies
- Metrics collection

### Metric Boundaries

When metrics are implemented, they should follow the same layer separation:

- Transport metrics: Request counts, latencies, status codes
- Application metrics: Operation counts, business events
- Infrastructure metrics: Storage latencies, connection pool status

Metrics should not expose sensitive values. Cardinality should be bounded (no unbounded label values like artifact IDs).

---

## 8. Boundary Compliance Checklist

Use this checklist during code review to verify boundary compliance.

### Transport Boundary

- [ ] Route handlers validate input using protocol schemas
- [ ] Route handlers delegate to application services, not repositories
- [ ] Route handlers do not contain business logic
- [ ] HTTP status codes are determined at the handler level, not passed from domain
- [ ] Response envelopes follow the `ok`/`data`/`error` structure

### Module Boundary

- [ ] Packages export only their public interface via index files
- [ ] Internal implementation details are not imported across packages
- [ ] Protocol types are used for cross-package data shapes
- [ ] No circular dependencies between packages

### Domain Boundary

- [ ] Domain logic does not reference HTTP concepts (status codes, headers)
- [ ] Domain logic does not directly access storage (uses repository interfaces)
- [ ] Domain errors are typed, not HTTP-shaped
- [ ] Validation schemas are not invoked inside domain logic (validation is complete at entry)

### Provider Boundary

- [ ] Provider adapters implement a common interface
- [ ] No vendor SDK types in application layer interfaces
- [ ] Provider errors are translated to domain error types
- [ ] Credentials are not passed through application code

### Artifact Boundary

- [ ] Artifact construction happens in application service
- [ ] Server-generated fields are set by application service, not handler
- [ ] Artifacts are validated against protocol schemas before persistence
- [ ] References are validated before artifact creation

### Observability Boundary

- [ ] Sensitive data is redacted at log call sites
- [ ] Log levels are appropriate (errors for failures, info for events, debug for details)
- [ ] No full request/response bodies in production logs

---

## Relationship to Other Documents

This document defines boundary rules. Related documents provide:

- **Runtime Flows** (`03-runtime-flows.md`): How data moves across boundaries at runtime
- **Data and State Model** (`04-data-and-state-model.md`): What data exists and how it transitions
- **API Contract Specification** (`api-contract-spec-v1.md`): Detailed HTTP interface contract
- **Architecture Invariants** (`01-architecture-invariants.md`): Non-negotiable constraints that boundaries must preserve

When implementing, use this document to verify architectural compliance. Use the API contract for field-level specifications.

---

*This document defines boundary rules for the target architecture. Current implementation may not fully conform. Deviations should be tracked and resolved as implementation progresses.*
