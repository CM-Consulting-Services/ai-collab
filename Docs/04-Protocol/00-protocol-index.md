# Protocol Index

| | |
|------------|----------------------------------------------|
| **Project** | AI Code Collaboration Tool |
| **Purpose** | Canonical index of all protocols governing contract surfaces |
| **Status** | Active |
| **Authority** | Navigational and governance artifact |

---

## 1. Definition

A protocol in this repository is an authoritative contract surface that governs interaction between system boundaries. Protocols are not implementation details. They are the source of truth for data shapes, validation rules, and interaction contracts.

Protocols are the source of truth. When a protocol defines a data structure, that definition governs. Implementations must conform to protocols, not the reverse.

Implementations must conform. Code that produces or consumes protocol-defined structures must use protocol validation. Bypassing protocol validation is a defect.

Protocol changes require explicit decision making. Changing a protocol affects all consumers. Protocol changes are not routine code changes. They require evaluation of compatibility, impact assessment, and explicit approval.

---

## 2. Protocol Governance

### What Requires a Protocol Update

The following changes require protocol updates:

- Adding, removing, or renaming fields in protocol-defined structures
- Changing field types, constraints, or optionality
- Adding new artifact types or response shapes
- Modifying validation rules or refinements
- Changing enum values or discriminator values

### What Requires an ADR

The following protocol changes require an Architecture Decision Record:

- Removing or renaming fields in a breaking manner
- Changing the structure of existing artifact types
- Adding new protocol categories
- Modifying the error envelope or response wrapper
- Any change that breaks existing consumers

### How Compatibility Is Evaluated

Backward compatible changes can be deployed without coordinating consumer updates:

- Adding optional fields with defaults
- Adding new artifact types (existing types unchanged)
- Relaxing constraints (accepting more input)

Breaking changes require coordinated deployment:

- Removing fields
- Adding required fields without defaults
- Tightening constraints (rejecting previously valid input)
- Changing field semantics

### How to Detect Protocol Drift

Protocol drift occurs when implementation behavior diverges from protocol definition. Detection methods:

- Contract tests that validate implementation against protocol schemas
- Code review verification that schema validation is applied at boundaries
- Periodic audit comparing API responses to protocol definitions
- Type checking that catches structural mismatches at compile time

---

## 3. Protocol Categories

### Artifact Protocols

**Governs**: The structure and validation rules for collaboration artifacts (Plan, Critique, Decision).

**Expected Location**: `packages/protocol/src/schemas/`

**Out of Scope**: How artifacts are generated, how they are stored, how they are displayed.

### Session Protocols

**Governs**: The structure and lifecycle rules for collaboration sessions.

**Expected Location**: `packages/protocol/src/schemas/session.ts`

**Out of Scope**: Session storage implementation, session retrieval queries, session UI representation.

### Error Protocols

**Governs**: The structure of error responses returned by the service.

**Expected Location**: `packages/protocol/src/schemas/common.ts` (ErrorBody, ErrEnvelope)

**Out of Scope**: Error logging format, error handling logic, retry policies.

### Provider Protocols

**Governs**: The contract between the orchestration service and LLM provider adapters, including normalized request and response shapes.

**Expected Location**: Unknown (not yet defined as formal protocol)

**Out of Scope**: Provider-specific API details, authentication mechanisms, rate limiting implementation.

### Persistence Protocols

**Governs**: The contract between the application layer and storage adapters, including repository interfaces and stored data shapes.

**Expected Location**: Unknown (not yet defined as formal protocol)

**Out of Scope**: Storage technology choice, query optimization, backup strategies.

### Observability Protocols

**Governs**: The structure of log entries, metric dimensions, and trace context when formalized.

**Expected Location**: Unknown (not yet defined as formal protocol)

**Out of Scope**: Log aggregation, alerting rules, dashboard configuration.

---

## 4. Protocol Index Table

| Protocol ID | Name | Category | Location | Status | Owner | Summary |
|-------------|------|----------|----------|--------|-------|---------|
| PROTO-001 | Common Primitives | Foundation | `packages/protocol/src/schemas/common.ts` | Implemented | Protocol Package | Uuid, IsoDateTime, NonEmptyString base types |
| PROTO-002 | Artifact Type Enum | Foundation | `packages/protocol/src/schemas/common.ts` | Implemented | Protocol Package | Discriminator enum for artifact types (plan, critique, decision) |
| PROTO-003 | Session State Enum | Foundation | `packages/protocol/src/schemas/common.ts` | Implemented | Protocol Package | Session lifecycle states (open, closed) |
| PROTO-004 | Model Reference | Foundation | `packages/protocol/src/schemas/common.ts` | Implemented | Protocol Package | Reference to model vendor, name, version |
| PROTO-005 | Artifact Reference | Foundation | `packages/protocol/src/schemas/common.ts` | Implemented | Protocol Package | Reference to artifact by ID and version |
| PROTO-006 | Error Body | Error | `packages/protocol/src/schemas/common.ts` | Implemented | Protocol Package | Standard error structure with code, message, details |
| PROTO-007 | Response Envelopes | Error | `packages/protocol/src/schemas/common.ts` | Implemented | Protocol Package | OkEnvelope and ErrEnvelope wrappers |
| PROTO-008 | Session | Session | `packages/protocol/src/schemas/session.ts` | Implemented | Protocol Package | Session structure with state-dependent validation |
| PROTO-009 | Artifact Base | Artifact | `packages/protocol/src/schemas/artifact-base.ts` | Implemented | Protocol Package | Common artifact fields with version validation |
| PROTO-010 | Plan Artifact | Artifact | `packages/protocol/src/schemas/plan.ts` | Implemented | Protocol Package | Plan structure with hypotheses and steps |
| PROTO-011 | Critique Artifact | Artifact | `packages/protocol/src/schemas/critique.ts` | Implemented | Protocol Package | Critique structure with target reference and findings |
| PROTO-012 | Decision Artifact | Artifact | `packages/protocol/src/schemas/decision.ts` | Implemented | Protocol Package | Decision structure with considered artifacts |
| PROTO-013 | Artifact Union | Artifact | `packages/protocol/src/schemas/index.ts` | Implemented | Protocol Package | Discriminated union of all artifact types |
| PROTO-014 | Patch Artifact | Artifact | `packages/protocol/src/schemas/patch.ts` | Implemented | Protocol Package | Structured code change artifact with targetFiles, hunks, and payload bounds |
| PROTO-015 | Provider Request | Provider | See note | Specified (Architecture) | Unassigned | Normalized request to LLM providers. Rules in `05-api-boundaries.md` §5, `07-extensibility-and-compatibility.md` §6. Status is non-binding; must not be used as implementation contract. |
| PROTO-016 | Provider Response | Provider | See note | Specified (Architecture) | Unassigned | Normalized response from LLM providers. Rules in `05-api-boundaries.md` §5, `07-extensibility-and-compatibility.md` §6. Status is non-binding; must not be used as implementation contract. |
| PROTO-017 | Repository Interface | Persistence | Unknown | Not Implemented | Unassigned | Storage adapter contract |
| PROTO-018 | Log Entry | Observability | Unknown | Not Implemented | Unassigned | Structured log entry format |
| PROTO-019 | RunState | Enum | `packages/protocol/src/schemas/orchestration.ts` | Implemented | Protocol Package | Verification run lifecycle state enum |
| PROTO-020 | VerificationRunRequest | Schema | `packages/protocol/src/schemas/orchestration.ts` | Implemented | Protocol Package | Run submission request payload |
| PROTO-021 | RunResult | Schema | `packages/protocol/src/schemas/orchestration.ts` | Implemented | Protocol Package | Immutable run evidence artifact |

---

## 5. Change Rules

### Backward Compatible vs Breaking Change Criteria

**Backward Compatible**:
- Adding optional fields with sensible defaults
- Adding new values to enums when consumers ignore unknown values
- Adding new artifact types without modifying existing types
- Relaxing validation (e.g., making required field optional)

**Breaking**:
- Removing fields
- Renaming fields
- Changing field types
- Adding required fields without defaults
- Tightening validation (e.g., adding new constraints)
- Removing enum values
- Changing discriminator values

### Required Updates to Dependent Modules

When a protocol changes, the following must be updated:

- All code that constructs instances of the changed type
- All code that consumes or validates instances of the changed type
- All tests that create fixtures of the changed type
- All documentation that describes the changed type
- Prompt templates that instruct models to produce the changed type

### Testing Expectations

Protocol changes require:

- Schema unit tests verifying new validation rules
- Contract tests verifying implementation matches protocol
- Regression tests verifying existing valid inputs remain valid (for compatible changes)
- Negative tests verifying invalid inputs are rejected

### Documentation Update Expectations

Protocol changes require:

- Updated type documentation if field semantics change
- Updated architecture documentation if the change affects boundaries
- ADR if the change is breaking or significant
- Updated protocol index if new protocols are added

---

## 6. Relationship to Architecture Docs and ADRs

### Relationship to API Boundaries Documentation

API boundaries documentation defines where validation occurs and what crosses boundaries. Protocols define what is validated. The API boundaries document references protocols but does not define them.

### Relationship to Data Model Documentation

Data model documentation describes the conceptual model of artifacts and sessions. Protocols provide the concrete schema definitions that implement the conceptual model. The data model document has conceptual authority; protocols have structural authority.

### Relationship to ADR Index and Template

ADRs document decisions about protocol changes. The ADR index tracks all protocol-related decisions. When a protocol change requires an ADR, the ADR references the affected protocol IDs from this index.

### Relationship to Four Laws Doctrine

The Four Laws establish that protocols define reality (Law One). This index is the registry of what protocols exist. The Four Laws govern how protocols are used; this index governs what protocols are available.

### Precedence

When documents conflict:

1. Architecture Invariants govern non-negotiable constraints
2. Protocol schemas govern structural definitions
3. Architecture documentation governs conceptual design
4. This index governs protocol navigation and governance rules

Protocol schemas are authoritative for structure. This index is authoritative for protocol inventory and governance.

---

## 7. Known Gaps

### Provider Normalization Contract — Specified at Architecture Level

The provider adapter contract is documented at the architecture level in `Docs/03-Architecture/05-api-boundaries.md` Section 5 (inputs, outputs, adapter responsibilities, boundary constraints) and `Docs/03-Architecture/07-extensibility-and-compatibility.md` Section 6 (normalization, capability detection, failure handling). Formal Zod schema definitions for PROTO-015 and PROTO-016 are deferred until the provider layer is implemented. No inference is performed by the service (TR-2.2). "Specified (Architecture)" is explicitly non-binding and non-implementable. Provider adapters must not be built against architecture prose alone; formal protocol schemas are required before implementation begins.

### Persistence Contract Not Defined

There is no formal protocol defining the repository interface or stored data shapes. Storage behavior is implemented but not specified as protocol. This should be formalized as PROTO-017.

### HTTP Request DTO Protocols Not Defined

While response envelopes are defined (OkEnvelope, ErrEnvelope), request DTOs for API endpoints are not formalized as protocols. The service currently uses artifact schemas directly without separate request schemas.

### Observability Protocol Not Defined

Structured logging format and metric dimensions are not formalized. Log entries and observability signals should have consistent structure defined by protocol.

### Session Lifecycle Protocol Incomplete

Session state transitions (open to closed) are validated but the full lifecycle contract (what triggers closure, what prevents closure) is not fully specified in protocol terms.

---

## Relationship to Other Documents

This document indexes protocols. Related documents provide:

- **Architecture Invariants** (`01-architecture-invariants.md`): Constraints that protocols must respect
- **API Boundaries** (`05-api-boundaries.md`): Where protocols are enforced
- **Data and State Model** (`04-data-and-state-model.md`): Conceptual model that protocols implement
- **Four Laws Doctrine** (`four-laws-protocol-architecture.md`): Principles governing protocol authority
- **ADR Index** (`09-decision-records/adr-index.md`): Decisions affecting protocols

Protocols implement what architecture documents describe. This index catalogs what protocols exist.

---

*This document indexes protocols for navigation and governance. It does not define protocol content. Consult individual protocol files for schema definitions.*
