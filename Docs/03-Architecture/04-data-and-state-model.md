# Data and State Model

| | |
|------------|----------------------------------------------|
| **Project** | AI Code Collaboration Tool |
| **Status** | Draft |
| **Purpose** | Describe the conceptual data model, entity relationships, state machines, and data integrity rules |

---

## 1. Overview

This document describes the data model and state management approach for the AI Code Collaboration Tool. It defines the conceptual entities, their relationships, the state machines that govern their behavior, and the integrity rules that constrain valid data.

This document does not define schema field definitions, storage implementations, or API contracts. Those concerns are addressed by the protocol package and API contract specification respectively.

### Scope

The data model encompasses:

- Sessions as containers for collaboration
- Artifacts as units of structured reasoning
- References as causal links between artifacts
- Versions as immutable snapshots of artifact state

### Guiding Principles

**Append-only history**: Data is added, never modified or deleted. Evolution occurs through versioning.

**Explicit state**: All state is declared in the data model. There is no inferred or computed state that affects behavior.

**Referential integrity**: References must resolve to existing data. Dangling references are prohibited.

**Session containment**: All artifacts exist within exactly one session. Cross-session relationships are prohibited.

---

## 2. Entity Model

### 2.1 Session

A session is the top-level container for a collaboration context. It groups related artifacts into a bounded reasoning timeline.

**Identity**: Each session has a globally unique identifier (`sessionId`) assigned at creation.

**Containment**: A session contains zero or more artifacts. All artifacts in a session share the same `sessionId`.

**Lifecycle**: A session has a state (`open` or `closed`) that governs what operations are permitted within it.

**Metadata**: A session may carry arbitrary client-provided metadata that the service stores but does not interpret.

Sessions do not nest. There is no hierarchy of sessions. Sessions do not reference other sessions.

### 2.2 Artifact

An artifact is a discrete unit of structured reasoning. It represents a single typed record that has been validated against the protocol schema.

**Identity**: Each artifact has a globally unique identifier (`artifactId`) that remains stable across all versions of the artifact.

**Type**: Each artifact has exactly one type (`plan`, `critique`, `decision`) that is fixed at creation and cannot change across versions.

**Containment**: Each artifact belongs to exactly one session. This association is fixed at creation and cannot change.

**Versioning**: Artifacts evolve through explicit versioning. Each version is a complete, immutable record.

### 2.3 Artifact Version

An artifact version is a specific immutable instance of an artifact. The combination of `artifactId` and `version` uniquely identifies an artifact version across the entire system.

**Immutability**: Once created, an artifact version cannot be modified. There is no update operation.

**Completeness**: Each version contains all fields for the artifact. Versions are not diffs or deltas.

**Supersession**: A new version explicitly declares which prior version it supersedes. This creates a linear version history.

### 2.4 Reference

A reference is a typed link from one artifact to another. References establish causal and logical relationships between artifacts.

**Structure**: A reference consists of an artifact identifier and a version number. Both are required.

**Scope**: References must point to artifacts within the same session. Cross-session references are prohibited.

**Resolution**: References are validated at creation time. The target artifact and version must exist when the reference is created.

**Stability**: References are immutable. Once created, a reference always points to the same artifact version.

---

## 3. Entity Relationships

### 3.1 Session-Artifact Relationship

```
Session (1) ──contains──> (*) Artifact
```

- A session contains zero or more artifacts
- An artifact belongs to exactly one session
- The relationship is established at artifact creation and is immutable
- Deleting a session would orphan its artifacts (deletion is not supported)

### 3.2 Artifact-Version Relationship

```
Artifact (1) ──has versions──> (1..*) ArtifactVersion
```

- An artifact has one or more versions
- Each version belongs to exactly one artifact
- Versions form a linear chain through supersession
- The first version (version 1) has no predecessor

### 3.3 Artifact Reference Relationships

**Critique to Target**:
```
CritiqueArtifact (1) ──targets──> (1) ArtifactVersion
```

A critique references exactly one target artifact at a specific version. The target is typically a plan but the schema permits any artifact type.

**Decision to Considered**:
```
DecisionArtifact (1) ──considers──> (1..*) ArtifactVersion
```

A decision references one or more considered artifacts, each at a specific version. These represent the inputs that informed the decision.

### 3.4 Version Supersession

```
ArtifactVersion (0..1) <──supersedes── (0..1) ArtifactVersion
```

- Version N+1 supersedes version N
- Version 1 supersedes nothing
- Each version is superseded by at most one successor
- Supersession forms a linear chain, not a tree

---

## 4. Session State Machine

### 4.1 States

A session exists in exactly one of two states:

| State | Description |
|-------|-------------|
| `open` | Active session accepting new artifacts |
| `closed` | Finalized session, read-only |

### 4.2 Transitions

```
         create
           │
           ▼
        ┌──────┐
        │ open │
        └──┬───┘
           │
           │ Decision with closesSession=true
           ▼
       ┌────────┐
       │ closed │
       └────────┘
```

**open → closed**: Triggered by creation of a Decision artifact with `closesSession: true`. This is the only valid transition.

**closed → open**: Not permitted. Closure is irreversible.

### 4.3 State-Dependent Operations

| Operation | open | closed |
|-----------|------|--------|
| Create artifact | Permitted | Rejected |
| Retrieve session | Permitted | Permitted |
| Retrieve artifacts | Permitted | Permitted |
| Close session | Permitted | Rejected (already closed) |

### 4.4 State Invariants

- A session is created in `open` state
- A session state can only transition forward (open → closed)
- Closure sets `closedAt` timestamp atomically with state change
- All artifacts created before closure remain accessible after closure

---

## 5. Artifact State Model

### 5.1 Existence States

Artifacts have a simpler state model than sessions. An artifact version either exists or does not exist. There is no draft, pending, or deleted state.

| Condition | Description |
|-----------|-------------|
| Does not exist | No artifact with this identity has been created |
| Exists | Artifact has been created and persisted |

### 5.2 Creation as State Transition

Artifact creation is an atomic transition from non-existence to existence. There is no intermediate state.

**Preconditions for creation**:
- Owning session exists and is in `open` state
- All required fields pass schema validation
- All references resolve to existing artifacts in the same session
- No artifact with the same `(artifactId, version)` exists

**Postconditions of creation**:
- Artifact version exists and is retrievable
- `createdAt` timestamp is set
- All references are validated and recorded

### 5.3 Version State

Individual versions do not have independent state. A version is either:
- **Current**: The highest version number for an artifact
- **Superseded**: A lower version number exists

This is computed from version numbers, not stored as explicit state. The system does not track "current version" separately.

---

## 6. Identity Rules

### 6.1 Session Identity

- `sessionId` is a UUID v4 generated by the service at creation time
- Clients do not provide session IDs
- Session IDs are globally unique across all time
- Session IDs are stable and never change

### 6.2 Artifact Identity

- `artifactId` is a UUID v4 provided by the client at creation time
- The same `artifactId` is used across all versions of an artifact
- Artifact IDs are expected to be globally unique (client responsibility)
- The service enforces uniqueness of `(artifactId, version)` pairs

### 6.3 Version Identity

- `version` is a positive integer starting at 1
- Versions are scoped to an artifact (not globally unique)
- The combination `(artifactId, version)` is globally unique
- Version numbers are assigned by the client, validated by the service

### 6.4 Uniqueness Constraints

| Scope | Unique Key |
|-------|------------|
| Global | `sessionId` |
| Global | `(artifactId, version)` |
| Per-artifact | `version` |

---

## 7. Versioning Rules

### 7.1 Version Numbering

- Versions are positive integers: 1, 2, 3, ...
- Version numbers are monotonically increasing
- Version numbers have no gaps (1, 2, 3 not 1, 3, 5)
- The first version of an artifact is always version 1

### 7.2 Supersession Requirements

**Version 1**:
- `supersedesVersion` must be absent (null/undefined)
- Creating version 1 with a `supersedesVersion` is an error

**Version 2+**:
- `supersedesVersion` is required
- `supersedesVersion` must equal `version - 1`
- The superseded version must exist
- Creating version N without version N-1 existing is an error

### 7.3 Supersession Constraints

- `supersedesVersion` must be strictly less than `version`
- An artifact version can be superseded by at most one successor
- Supersession is within a single artifact (cannot supersede a different artifact)
- Supersession chain is linear (no branching)

### 7.4 Version Independence

Each version is a complete record. Creating version 2 does not modify version 1. Both versions remain independently retrievable.

The system does not compute diffs between versions. Clients provide complete artifact content for each version.

---

## 8. Reference Integrity

### 8.1 Reference Structure

All references in the system follow the same structure:
- `artifactId`: Identifies the target artifact
- `version`: Identifies the specific version

Both fields are required. There is no "latest version" reference. References are always to a specific, immutable version.

### 8.2 Validation Rules

References are validated at creation time:

1. The target `artifactId` must exist
2. The target `version` must exist for that artifact
3. The target artifact must belong to the same session as the referencing artifact

Validation failures prevent artifact creation. There is no partial creation with invalid references.

### 8.3 Reference Stability

Once created, references are immutable. The target artifact version is also immutable. Therefore, the referenced content never changes.

This guarantees that:
- A critique always refers to the exact plan content it was created against
- A decision always refers to the exact artifact versions that were considered

### 8.4 No Cascading Updates

Creating a new version of an artifact does not update existing references to point to the new version. References remain pointed at the version they were created with.

If artifact A version 1 is critiqued, and artifact A version 2 is later created, the critique still references version 1.

---

## 9. Temporal Model

### 9.1 Timestamps

The following timestamps are maintained:

| Entity | Field | Set By | Meaning |
|--------|-------|--------|---------|
| Session | `createdAt` | Service | When session was created |
| Session | `closedAt` | Service | When session was closed (if closed) |
| Artifact | `createdAt` | Service | When this version was created |

### 9.2 Timestamp Guarantees

- Timestamps are generated server-side at creation time
- Timestamps use ISO 8601 format with timezone (UTC)
- Timestamps are immutable after creation
- `closedAt` is only present when session state is `closed`

### 9.3 Ordering

Artifacts within a session can be ordered by `createdAt`. This provides a creation timeline.

Version ordering within an artifact is by `version` number, which corresponds to creation order.

The system does not guarantee strict timestamp ordering across concurrent requests. Two artifacts created simultaneously may have identical or inverted timestamps relative to their processing order.

---

## 10. Data Integrity Invariants

### 10.1 Session Invariants

- A session in `closed` state has a non-null `closedAt`
- A session in `open` state has a null `closedAt`
- A session's state only moves forward (open → closed)
- A session's `sessionId` never changes

### 10.2 Artifact Invariants

- An artifact's `artifactId` is stable across all versions
- An artifact's `artifactType` is stable across all versions
- An artifact's `sessionId` is stable across all versions
- An artifact version is immutable after creation

### 10.3 Version Invariants

- Version 1 has no `supersedesVersion`
- Version N (N > 1) has `supersedesVersion` = N - 1
- No two versions of the same artifact have the same version number
- Version N cannot exist without version N-1 existing (for N > 1)

### 10.4 Reference Invariants

- All references point to existing artifact versions
- All references point to artifacts in the same session
- References are immutable after creation
- Referenced artifact versions are immutable

---

## 11. Storage Considerations

This section describes logical storage concerns, not physical implementation.

### 11.1 Storage Characteristics

**Append-only**: New records are added; existing records are not modified or deleted.

**Durable**: Once a creation operation succeeds, the data persists across service restarts.

**Consistent**: Reads reflect the results of prior successful writes (read-your-writes consistency).

### 11.2 Retrieval Patterns

The data model supports the following retrieval patterns:

- Session by ID
- All artifacts in a session
- Artifacts in a session filtered by type
- Artifact by ID (returns latest version)
- Artifact by ID and version (returns specific version)
- All versions of an artifact

### 11.3 What Storage Does Not Provide

- Full-text search within artifact content
- Query by arbitrary field values
- Aggregations or analytics
- Cross-session queries
- Deletion or archival

### 11.4 Implementation Neutrality

The data model does not dictate storage technology. Valid implementations include:
- File-based storage (one file per session or artifact)
- Embedded database (SQLite)
- In-memory storage (for testing)

The choice of implementation is an infrastructure concern, not a data model concern.

---

## 12. Boundaries and Constraints

### 12.1 What This Model Defines

- Entity types and their attributes (conceptually)
- Relationships between entities
- State machines and valid transitions
- Identity and uniqueness rules
- Versioning semantics
- Reference integrity rules

### 12.2 What This Model Does Not Define

- Schema field-level validation rules (see protocol package)
- HTTP API structure (see API contract specification)
- Error codes and messages (see API contract specification)
- Storage technology or format (implementation choice)
- Authentication or authorization (out of scope for v1)
- Retention or archival policies (not implemented)

---

## Relationship to Other Documents

This document describes the conceptual data model. Related documents provide complementary perspectives:

- **Protocol Package** (`@ai-collab/protocol`): Canonical schema definitions with field-level validation
- **API Contract Specification** (`api-contract-spec-v1.md`): HTTP interface for data operations
- **Runtime Flows** (`03-runtime-flows.md`): How data moves through the system at runtime
- **Artifact Lifecycle Requirements** (`artifact-lifecycle-requirements.md`): Formal requirements for artifact state management
- **Architecture Invariants** (`01-architecture-invariants.md`): Non-negotiable constraints that govern the data model

When this document and the protocol schema definitions conflict on data structure details, the protocol package governs.

---

*This document describes the logical data model. Physical storage implementation may vary while preserving these semantics.*
