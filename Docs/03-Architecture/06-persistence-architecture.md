# Persistence Architecture

| | |
|------------|----------------------------------------------|
| **Project** | AI Code Collaboration Tool |
| **Status** | Draft |
| **Purpose** | Define persistence scope, boundaries, and guarantees |

---

## 1. Persistence Scope Overview

Persistence in this system refers to the durable storage of data such that it survives process termination and is retrievable after restart. This section defines what persistence means architecturally, independent of implementation.

### What Is Intended to Be Persisted

The following data is intended for durable persistence:

- **Sessions**: Session records including identity, state, timestamps, and metadata
- **Artifacts**: All artifact versions (Plan, Critique, Decision) with complete content
- **References**: Artifact-to-artifact references as part of artifact content

Persistence of this data is required for the system to function as designed. Without persistence, collaboration sessions would be lost on restart, violating the core value proposition.

### What Is Intentionally Transient

The following data is intentionally transient and not persisted:

- **In-flight request state**: Partial processing state during request handling
- **Validation intermediate results**: Temporary structures created during schema validation
- **Computed views**: Any derived or aggregated data that can be recomputed from persisted artifacts

Transient data is discarded at request completion or process termination. No recovery mechanism exists for transient data.

### Persistence and Correctness

Persistence is required for correctness of the session and artifact model. Specifically:

- Artifact immutability assumes persisted artifacts remain unchanged
- Reference integrity assumes referenced artifacts remain retrievable
- Session state assumes state transitions are durable

A system without persistence would violate these assumptions. Persistence is not optional for production use.

### Guarantees Not Provided

The persistence architecture does not guarantee:

- Point-in-time recovery to arbitrary past states
- Geographic redundancy or disaster recovery
- Automatic backup or archival
- Data retention beyond explicit storage lifetime

These capabilities may be added through operational means but are not architectural guarantees.

---

## 2. Current Persistence Reality

This section describes the actual state of persistence as implemented, not the intended architecture.

### Implementation Status

Persistence is not implemented. The current service scaffold operates entirely in-memory with fixture data. No durable storage mechanism exists.

### Current Behavior

**On startup**: The service initializes with hardcoded fixture data. No data is loaded from storage.

**During operation**: Endpoint responses return fixture data. No state changes are recorded.

**On restart**: All apparent state is reset to initial fixtures. Any client-perceived state is lost.

### Data Survival

No data survives process restart. This includes:

- Sessions created during the process lifetime
- Artifacts submitted during the process lifetime
- Any state transitions (such as session closure)

The current implementation is suitable only for development and API shape validation. It is not suitable for any use case requiring data durability.

### Client Expectations

Clients interacting with the current implementation should assume:

- All data is ephemeral
- Artifact IDs returned are fixtures, not persistent records
- Session state does not persist
- The implementation will change when persistence is added

---

## 3. Persistence Boundaries

Persistence is an infrastructure concern. This section defines where persistence logic may and may not exist.

### Owning Layer

Persistence concerns are owned by the infrastructure layer, specifically by repository implementations. The repository is the sole component authorized to interact with storage.

### Repository Location

Repositories exist at the infrastructure boundary. They implement interfaces defined by the application layer and translate between domain types and storage representations.

A repository may:

- Read from and write to storage
- Translate between domain types and storage formats
- Handle storage-specific error conditions
- Manage connection lifecycle

A repository may not:

- Enforce business rules
- Validate domain invariants
- Make decisions about session state
- Interpret artifact content beyond structural needs

### Layers That Must Not Know About Storage

The following layers must have no knowledge of storage mechanisms:

**HTTP Handlers**: Route handlers receive validated requests and return responses. They do not reference storage, query patterns, or persistence timing.

**Domain Logic**: Business rules and invariant enforcement operate on domain types. They do not reference repositories, storage formats, or durability concerns.

**Protocol Schemas**: Validation schemas define data shape. They do not encode storage constraints or persistence behavior.

### Forbidden Patterns

The following patterns are prohibited:

- Persistence calls inside route handlers
- Storage format awareness in domain entities
- Repository logic that enforces business rules
- Direct storage access bypassing repository interfaces
- Persistence timing controlled by HTTP request lifecycle

---

## 4. Artifact Persistence Rules

This section defines persistence rules for each artifact type.

### Plan Artifacts

**Persistence allowed**: Yes. Plans are intended to be persisted.

**Persistence required**: Yes, for production correctness. A plan that is not persisted cannot be referenced by critiques or decisions.

**Immutability**: Plans are immutable once persisted. No modification of persisted plan content is permitted. Evolution occurs through versioning.

**Relationship preservation**: Plans do not reference other artifacts. No relationship preservation is required beyond session association.

### Critique Artifacts

**Persistence allowed**: Yes. Critiques are intended to be persisted.

**Persistence required**: Yes, for production correctness. A critique that is not persisted cannot be referenced by decisions.

**Immutability**: Critiques are immutable once persisted.

**Relationship preservation**: Critiques reference a target artifact (typically a Plan). The reference includes artifact ID and version. The referenced artifact must exist at persistence time. The reference is stored as part of the critique content, not as a separate relationship record.

### Decision Artifacts

**Persistence allowed**: Yes. Decisions are intended to be persisted.

**Persistence required**: Yes, for production correctness. Decisions may close sessions, and this state change must be durable.

**Immutability**: Decisions are immutable once persisted.

**Relationship preservation**: Decisions reference one or more considered artifacts. All referenced artifacts must exist at persistence time. References are stored as part of the decision content.

**Special behavior**: A decision with `closesSession: true` triggers session state change. The decision persistence and session state change should be atomic or consistently ordered.

### Cross-Artifact Rules

All artifact types share these persistence rules:

- Artifacts are complete records; partial persistence is not supported
- Artifact versions are persisted independently; each version is a full record
- Artifacts are never updated in place; new versions create new records
- Artifacts are never deleted; persistence is append-only

---

## 5. Session Persistence Rules

### Intended Behavior

Sessions are intended to be persisted. A session record should survive process restart and remain retrievable by session ID.

### Current Behavior

Sessions are not persisted. Session state exists only for the duration of the process. On restart, all sessions are lost.

### State Persistence

When persistence is implemented:

- Session identity (`sessionId`) must be stable across restarts
- Session state (`open` or `closed`) must be durable
- Session timestamps (`createdAt`, `closedAt`) must be preserved
- Session metadata must be preserved

### Restart Behavior (Target)

After restart with persistence implemented:

- Previously created sessions should be retrievable
- Session state should reflect the last persisted state
- Artifacts associated with sessions should be retrievable
- Closed sessions should remain closed

### Client Assumptions

Clients should not assume:

- Sessions persist until persistence is implemented
- Session state survives restart in current implementation
- Any particular session lifetime or expiration policy

Clients may assume (when persistence is implemented):

- A session ID that was valid before restart remains valid after restart
- Session state does not spontaneously change
- Artifacts created in a session remain associated with that session

---

## 6. Identity and Key Management

### ID Generation

**Session IDs**: Generated by the service at session creation time. Clients do not provide session IDs. The service guarantees uniqueness within its operational scope.

**Artifact IDs**: Generated by clients at artifact creation time. Clients are responsible for uniqueness. The service enforces uniqueness of the `(artifactId, version)` tuple.

**Version Numbers**: Provided by clients. The service validates version sequencing but does not generate version numbers.

### ID Stability

All IDs are stable across persistence:

- A session ID does not change after creation or across restarts
- An artifact ID does not change after creation or across restarts
- Version numbers do not change after creation

There is no ID reassignment, remapping, or aliasing.

### Key Structure

The system uses the following identity keys:

| Entity | Primary Key | Uniqueness Scope |
|--------|-------------|------------------|
| Session | `sessionId` | Global |
| Artifact Version | `(artifactId, version)` | Global |

These are logical keys, not storage implementation keys. Storage may use different physical key structures while preserving these logical identities.

### Natural Keys

The system does not rely on natural keys derived from content. All identity is through assigned identifiers.

Content-based identity (hashing artifact content to derive IDs) is explicitly not used. Two artifacts with identical content have distinct identities if created separately.

### Foreign Key Relationships

References between artifacts use explicit ID and version pairs. These are logical foreign keys:

- Critique `target` references `(artifactId, version)`
- Decision `considered` references array of `(artifactId, version)`

Storage implementations may or may not enforce these as physical foreign keys. Logical integrity is enforced at the application layer regardless of storage capability.

---

## 7. Consistency and Durability Guarantees

### Atomicity

**Artifact creation**: Artifact creation should be atomic. Either the complete artifact is persisted, or nothing is persisted. Partial artifact records are not permitted.

**Session closure**: Session closure via decision should be atomic with decision creation. Either both the decision is persisted and the session is closed, or neither occurs.

**Current reality**: Atomicity is not implemented because persistence is not implemented.

### Ordering

**Within a session**: Artifacts are ordered by `createdAt` timestamp. Persistence should preserve this ordering such that retrieval returns artifacts in creation order.

**Across sessions**: No ordering guarantees exist across sessions.

**Version ordering**: Versions within an artifact are ordered by version number. Persistence preserves this through the version field, not through storage ordering.

### Read-Your-Writes

When persistence is implemented, the system should provide read-your-writes consistency:

- After a successful create response, the created entity should be retrievable
- A client should not receive success and then fail to read the created data

This guarantee applies within a single service instance. Distributed consistency across multiple instances is out of scope.

### Failure Scenarios

**Write failure during artifact creation**: If storage write fails, the request fails with an error. No partial state is created. The client may retry with the same artifact ID if they handle the failure.

**Write failure during session closure**: If storage fails during decision creation with session closure, the entire operation should fail. The session should remain open, and the decision should not exist.

**Read failure**: If storage read fails, the request fails with an error. The client may retry.

**Process crash during write**: If the process crashes mid-write, behavior depends on storage implementation. The architecture assumes storage can be left in a consistent state (no partial writes visible).

### Durability

When persistence is implemented:

- Data that has been acknowledged as written should survive process restart
- Data should survive expected shutdown
- Data survival through unexpected termination depends on storage flush behavior

The architecture does not specify fsync semantics or hardware durability guarantees. These are storage implementation concerns.

---

## 8. Non-Goals and Explicit Exclusions

The following capabilities are explicitly out of scope for this persistence architecture. They are not planned, not supported, and should not influence design decisions.

### Historical Versioning

The system does not provide point-in-time queries or temporal views. You cannot ask "what did the session look like at time T?" Artifact versioning is explicit through version numbers, not implicit through time travel.

### Multi-Tenant Isolation

The system does not provide tenant isolation at the persistence layer. All data exists in a single logical namespace. If multi-tenancy is needed, it must be implemented at a higher layer.

### Backup and Restore

The architecture does not define backup procedures, restore mechanisms, or recovery points. Operational backup is a deployment concern, not an architectural feature.

### Cross-Region Replication

The system assumes single-region deployment. Geographic distribution, replication lag, or conflict resolution are not addressed.

### Data Migration

The architecture does not define migration paths between storage implementations or schema versions. Migration, if needed, is an operational procedure.

### Query Optimization

The architecture does not address query performance, indexing strategies, or access pattern optimization. These are implementation concerns for specific storage choices.

### Data Archival

The architecture does not define archival policies, cold storage tiers, or data lifecycle management. All data is treated uniformly.

### Soft Delete

The architecture does not support soft delete or tombstoning. Artifacts and sessions are not deleted, period. There is no "deleted but recoverable" state.

### Audit Logging

The architecture does not define audit trails for persistence operations. Observability of write operations is an operational concern, not a persistence feature.

### Encryption at Rest

The architecture does not specify encryption requirements. Encryption, if needed, is a storage implementation or deployment concern.

---

## Relationship to Other Documents

This document defines persistence boundaries and guarantees. Related documents provide:

- **Data and State Model** (`04-data-and-state-model.md`): Logical data model that persistence implements
- **API Boundaries** (`05-api-boundaries.md`): Where persistence fits in the boundary model
- **Runtime Flows** (`03-runtime-flows.md`): How persistence operations occur during request processing
- **Architecture Invariants** (`01-architecture-invariants.md`): Constraints that persistence must preserve

When this document and the data model conflict on entity structure, the data model governs. When this document and runtime flows conflict on operation sequencing, this document governs for persistence-specific behavior.

---

*This document defines persistence architecture intent. Current implementation does not include persistence. Statements about persistence behavior describe target architecture, not current reality, unless explicitly noted otherwise.*
