# Architecture Documentation Index

| | |
|------------|----------------------------------------------|
| **Project** | AI Code Collaboration Tool |
| **Document Type** | Index and Governance |
| **Status** | Active |

---

## 1. Purpose of the Architecture Documentation Set

Architecture documentation defines the structural decisions, boundaries, and constraints that govern how the system is organized. Unlike requirements (which define what the system must do) and implementation plans (which define how and when work proceeds), architecture documentation establishes the stable design foundation that persists across releases and implementation choices. Architecture documents answer "how is the system structured" and "what constraints must all implementations satisfy."

---

## 2. Architecture Document Categories

### 2.1 Foundational Architecture

**Intent**: Establish non-negotiable constraints and principles that govern all design decisions.

**Questions answered**:
- What constraints must never be violated?
- What principles guide architectural trade-offs?
- What guarantees does the system provide?

**Questions NOT answered**:
- How are constraints implemented?
- What specific technologies are used?
- What is the development timeline?

### 2.2 Structural Design

**Intent**: Define system components, their responsibilities, and their relationships.

**Questions answered**:
- What are the major components of the system?
- How do components communicate?
- What are the package and module boundaries?

**Questions NOT answered**:
- What specific classes or functions exist?
- How is data stored at the byte level?
- What are the deployment configurations?

### 2.3 Interface and Boundary Design

**Intent**: Define the contracts between components and between the system and external actors.

**Questions answered**:
- What APIs exist and what do they accept/return?
- Where are validation boundaries?
- What error contracts exist?

**Questions NOT answered**:
- How are handlers implemented?
- What middleware is used?
- What are the performance characteristics?

### 2.4 Data and Protocol Design

**Intent**: Define the data model, artifact structures, and protocol semantics.

**Questions answered**:
- What data structures exist?
- How do artifacts relate to each other?
- What are the protocol versioning rules?

**Questions NOT answered**:
- What database technology is used?
- How is data serialized on disk?
- What are query patterns?

### 2.5 Evolution and Decision Records

**Intent**: Document architectural decisions, their rationale, and their consequences.

**Questions answered**:
- Why was this decision made?
- What alternatives were considered?
- What are the known trade-offs?

**Questions NOT answered**:
- How to implement the decision?
- When will the decision be implemented?
- Who is assigned to the work?

---

## 3. Architecture Document Inventory

### 3.1 Foundational Architecture

| File | Purpose | Stability | Required Readers |
|------|---------|-----------|------------------|
| `architecture-invariants.md` | Defines 16 non-negotiable architectural constraints | Stable | All contributors |
| `four-laws-protocol-architecture.md` | Groups invariants into enforcement-oriented laws | Stable | All contributors |
| `laws/four-laws-application-security.md` | Security-focused invariant grouping | 🚧 Planned | Security reviewers |
| `laws/laws-to-invariants-mapping.md` | Maps laws to invariant IDs | 🚧 Planned | Auditors |

### 3.2 Structural Design

| File | Purpose | Stability | Required Readers |
|------|---------|-----------|------------------|
| `architecture.md` | Defines system components, boundaries, and data model | Evolvable | All contributors |
| `runtime-flows.md` | Documents request handling and orchestration flows | 🚧 Planned | Service implementers |
| `persistence-architecture.md` | Documents storage abstraction and repository design | 🚧 Planned | Service implementers |

### 3.3 Interface and Boundary Design

| File | Purpose | Stability | Required Readers |
|------|---------|-----------|------------------|
| `api-contract-spec-v1.md` | Defines HTTP endpoints, request/response contracts | Evolvable | API consumers, service implementers |
| `data-and-state-model.md` | Documents artifact and session data structures | 🚧 Planned | Protocol implementers |

### 3.4 Data and Protocol Design

| File | Purpose | Stability | Required Readers |
|------|---------|-----------|------------------|
| `extensibility-and-compatibility.md` | Documents protocol evolution and backward compatibility | 🚧 Planned | Protocol designers |

### 3.5 Operational Design

| File | Purpose | Stability | Required Readers |
|------|---------|-----------|------------------|
| `observability.md` | Documents logging, monitoring, and diagnostics | 🚧 Planned | Service operators |

### 3.6 Evolution and Decision Records

| File | Purpose | Stability | Required Readers |
|------|---------|-----------|------------------|
| `decision-records/adr-000-index.md` | Index of all Architecture Decision Records | 🚧 Planned | All contributors |
| `decision-records/adr-001-template.md` | Template for creating new ADRs | 🚧 Planned | Decision authors |

### 3.7 Diagrams

| File | Purpose | Stability | Required Readers |
|------|---------|-----------|------------------|
| `diagrams/context.md` | System context diagram | 🚧 Planned | New contributors |
| `diagrams/container.md` | Container diagram | 🚧 Planned | New contributors |
| `diagrams/component.md` | Component diagram | 🚧 Planned | Service implementers |
| `diagrams/sequence-create-artifact.md` | Artifact creation sequence | 🚧 Planned | Service implementers |
| `diagrams/sequence-close-session.md` | Session closure sequence | 🚧 Planned | Service implementers |

**Stability Levels**:
- **Stable**: Changes require ADR and formal review
- **Evolvable**: Changes require review but not ADR unless affecting invariants
- **🚧 Planned**: Document does not yet exist

---

## 4. Reading Order Guidance

### 4.1 First-Time Readers

1. `architecture-invariants.md` — Understand non-negotiable constraints
2. `four-laws-protocol-architecture.md` — Understand enforcement groupings
3. `architecture.md` — Understand system structure
4. `api-contract-spec-v1.md` — Understand external interfaces

### 4.2 Contributors

1. `architecture-invariants.md` — Review constraints before any design work
2. `architecture.md` — Understand component responsibilities
3. Relevant category documents for the area being modified
4. `decision-records/` — Review prior decisions in the affected area

### 4.3 Reviewers and Auditors

1. `architecture-invariants.md` — Baseline for compliance checking
2. `laws/laws-to-invariants-mapping.md` — Trace laws to specific invariants
3. `decision-records/` — Review decision rationale and trade-offs
4. Category documents relevant to the review scope

---

## 5. Relationship to Other Documentation Sets

### 5.1 Requirements Documents (`/Docs/02-Requirements/`)

Architecture documents implement and constrain requirements. Architecture does not define requirements; it defines how requirements are structurally satisfied.

- Requirements define "what must be done"
- Architecture defines "how the system is organized to do it"
- Architecture must not duplicate requirement statements

### 5.2 Protocol Specifications (`/Docs/04-Protocol/`)

Protocol specifications define schema details and versioning rules. Architecture documents define the role of protocols within the system.

- Protocol specs define "what the schema fields are"
- Architecture defines "how protocols fit into the system"
- Architecture must not duplicate schema definitions

### 5.3 Implementation Plans (`/Docs/05-Implementation/`)

Implementation plans define execution sequence and milestones. Architecture documents define the target structure that implementations must achieve.

- Implementation plans define "when and how work proceeds"
- Architecture defines "what the result must look like"
- Implementation plans must not contradict architecture

### 5.4 Traceability Matrix (`/Docs/02-Requirements/traceability-matrix.md`)

The traceability matrix links requirements to their satisfaction. Architecture documents may be referenced in the matrix as implementation targets.

- Architecture is a downstream artifact from requirements
- Architecture decisions may be traced to requirements they satisfy
- Architecture does not own traceability; the matrix does

---

## 6. Change Control and Governance

### 6.1 Change Thresholds

| Document Type | Change Process |
|---------------|----------------|
| Architecture Invariants | Requires ADR, formal review, version increment |
| Four Laws | Requires ADR if invariant mapping changes |
| System Architecture | Requires review; ADR if adding/removing components |
| API Contract | Requires review; ADR if breaking changes |
| Decision Records | Append-only; new decisions create new ADRs |
| Diagrams | Must reflect current architecture; update with source documents |

### 6.2 ADR Requirements

An Architecture Decision Record is required when:

- An invariant is added, modified, or removed
- A component boundary changes
- An API contract introduces breaking changes
- A design pattern is adopted or abandoned
- A significant trade-off is accepted

An ADR is not required when:

- Clarifying existing documentation
- Adding diagrams that reflect existing architecture
- Correcting errors that do not change design intent

### 6.3 Review Requirements

All architecture document changes require:

- Review by at least one contributor familiar with the affected area
- Verification that changes do not contradict invariants
- Update to this index if documents are added or removed

---

## 7. Anti-Patterns

### 7.1 Embedding Requirements in Architecture

**Mistake**: Writing "the system must support X" in an architecture document.

**Correction**: Requirements belong in `/Docs/02-Requirements/`. Architecture describes how the system is structured, not what it must do.

### 7.2 Treating Implementation as Architecture

**Mistake**: Documenting specific class hierarchies, function signatures, or configuration files as architecture.

**Correction**: Architecture describes components and boundaries, not code structure. Implementation details belong in code comments or implementation guides.

### 7.3 Editing Invariants Casually

**Mistake**: Modifying `architecture-invariants.md` without an ADR.

**Correction**: Invariants are the highest-authority architectural artifacts. Changes require formal decision records.

### 7.4 Duplicating Content Across Documents

**Mistake**: Restating the same constraint in invariants, architecture, and API contract.

**Correction**: State each constraint once in its authoritative location. Reference, do not repeat.

### 7.5 Creating Orphan Documents

**Mistake**: Adding an architecture document without updating this index.

**Correction**: All architecture documents must appear in this index with purpose, stability, and required readers.

### 7.6 Confusing Diagrams with Architecture

**Mistake**: Treating a diagram as the source of truth for system structure.

**Correction**: Diagrams illustrate architecture; they do not define it. The source of truth is the text document.

---

## 8. Summary

Rules for using architecture documentation:

1. **Start with invariants**: Read `architecture-invariants.md` before any architecture work
2. **Respect stability levels**: Stable documents require ADRs to change
3. **Do not duplicate**: State each fact once in its authoritative location
4. **Trace, do not repeat**: Reference requirements; do not restate them
5. **Update the index**: All new architecture documents must appear here
6. **Diagrams are illustrations**: Text documents are authoritative; diagrams support them
7. **ADRs are permanent**: Decisions are recorded, not overwritten

---

**Last Updated**: January 2026
