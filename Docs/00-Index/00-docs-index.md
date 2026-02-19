# Documentation Index

## 1. Purpose of This Index

This file is the authoritative navigation entry point for all project documentation. It defines what documents exist, what each document is responsible for, the correct reading order, and which documents take precedence when conflicts arise. This index does not restate technical content—it establishes authority and provides navigation.

---

## 2. How to Use This Documentation

Documents in this project serve different roles:

- **Constraint documents** define what must not be violated
- **Requirements documents** define what must be built
- **Design documents** define how it will be built
- **Protocol documents** define the contract between components
- **Operational documents** track status and guide contributors

Not all documents are equal. When two documents disagree, the document with higher authority prevails. The authority hierarchy below defines precedence.

**Document Status Legend**:
- ✅ Exists and complete
- 🚧 Planned (not yet created)

---

## 3. Documentation Authority Hierarchy

When conflicts exist between documents, resolve them using this order (highest authority first):

| Rank | Document Type | Rationale |
|------|---------------|-----------|
| 1 | Architecture Invariants | Non-negotiable constraints that cannot be overridden |
| 2 | Four Laws of Protocol Architecture | Foundational protocol principles |
| 3 | Security Requirements (SRD) | Security constraints bind all other decisions |
| 4 | Functional Requirements (FRD) | Defines required system behavior |
| 5 | Technical Requirements (TRD) | Defines technical constraints |
| 6 | Business Requirements (BRD) | Defines business context and goals |
| 7 | Artifact Lifecycle Requirements (ALR) | Defines artifact behavior rules |
| 8 | Traceability Matrix | Integration artifact linking all requirements |
| 9 | System Architecture | Authoritative design decisions |
| 10 | API Contract Specification | Interface contracts between components |
| 11 | Implementation Plan | Execution guidance (advisory, not authoritative) |

**Conflict resolution rule**: If a lower-ranked document contradicts a higher-ranked document, the higher-ranked document is correct. The lower-ranked document must be updated or an ADR must be filed to request a change to the higher-ranked document.

---

## 4. Recommended Reading Order

### Orientation (Start Here)
1. **This index** — Understand document authority and navigation
2. **project-status.md** — Current phase and recent progress
3. **CLAUDE.md** — Development guidance and conventions

### Constraints (What Cannot Be Violated)
4. **architecture-invariants.md** — 16 non-negotiable architectural constraints
5. **four-laws-protocol-architecture.md** — Foundational protocol principles
6. **security-requirements.md** — Security boundaries and rules

### Requirements (What Must Be Built)
7. **business-requirements.md** — Business context and goals
8. **functional-requirements.md** — Required system behaviors (FR-1 to FR-10)
9. **technical-requirements.md** — Technical constraints and standards
10. **artifact-lifecycle-requirements.md** — Artifact versioning and identity rules (ALR-1 to ALR-5)
11. **traceability-matrix.md** — Cross-document requirement mapping

### Design (How It Will Be Built)
12. **architecture.md** — System design, components, data model, interfaces
13. **api-contract-spec-v1.md** — REST API contract specification

### Execution (Implementation Guidance)
14. **implementation-plan.md** — Phased implementation approach

---

## 5. Documentation Map

| Folder | File | Status | Responsibility |
|--------|------|--------|----------------|
| `00-Index/` | `00-docs-index.md` | ✅ | Navigation, authority hierarchy, reading order |
| `00-Index/` | `01-authority-and-traceability.md` | 🚧 | Traceability philosophy and document relationships |
| `01-Overview/` | `project-status.md` | ✅ | Current phase, milestones, blockers |
| `01-Overview/` | `activity.md` | ✅ | Session-by-session progress log |
| `01-Overview/` | `CLAUDE.md` | ✅ | AI assistant development guidance |
| `01-Overview/` | `docs-structure.md` | ✅ | Explanation of documentation organization |
| `01-Overview/onboarding/` | `session-onboarding.md` | ✅ | Session start procedure |
| `01-Overview/offboarding/` | `session-offboarding.md` | ✅ | Session end procedure |
| `02-Requirements/` | `business-requirements.md` | ✅ | Business context, goals, success criteria |
| `02-Requirements/` | `functional-requirements.md` | ✅ | Required behaviors (FR-1 to FR-10) |
| `02-Requirements/` | `technical-requirements.md` | ✅ | Technical constraints and standards |
| `02-Requirements/` | `security-requirements.md` | ✅ | Security boundaries and rules |
| `02-Requirements/` | `artifact-lifecycle-requirements.md` | ✅ | Artifact versioning, identity, retrieval (ALR-1 to ALR-5) |
| `02-Requirements/` | `traceability-matrix.md` | ✅ | Cross-document requirement tracing |
| `02-Requirements/` | `traceability-conflicts.md` | ✅ | Documented conflicts and resolutions |
| `03-Architecture/` | `00-architecture-index.md` | 🚧 | Architecture section navigation |
| `03-Architecture/` | `architecture-invariants.md` | ✅ | 16 non-negotiable constraints |
| `03-Architecture/` | `four-laws-protocol-architecture.md` | ✅ | Foundational protocol principles |
| `03-Architecture/` | `architecture.md` | ✅ | System design, components, data flow |
| `03-Architecture/` | `api-contract-spec-v1.md` | ✅ | REST API contract (v1) |
| `03-Architecture/` | `implementation-plan.md` | ✅ | Phased implementation approach |
| `03-Architecture/` | `runtime-flows.md` | 🚧 | Request handling and orchestration flows |
| `03-Architecture/` | `data-and-state-model.md` | 🚧 | Artifact and session data structures |
| `03-Architecture/` | `persistence-architecture.md` | 🚧 | Storage abstraction and repository design |
| `03-Architecture/` | `extensibility-and-compatibility.md` | 🚧 | Protocol evolution and backward compatibility |
| `03-Architecture/` | `observability.md` | 🚧 | Logging, monitoring, and diagnostics |
| `03-Architecture/decision-records/` | `adr-000-index.md` | 🚧 | Index of Architecture Decision Records |
| `03-Architecture/decision-records/` | `adr-001-template.md` | 🚧 | Template for new ADRs |
| `03-Architecture/laws/` | `four-laws-application-security.md` | 🚧 | Security-focused invariant grouping |
| `03-Architecture/laws/` | `laws-to-invariants-mapping.md` | 🚧 | Maps Laws to Architecture Invariants |
| `03-Architecture/diagrams/` | `context.md` | 🚧 | System context diagram |
| `03-Architecture/diagrams/` | `container.md` | 🚧 | Container diagram |
| `03-Architecture/diagrams/` | `component.md` | 🚧 | Component diagram |
| `03-Architecture/diagrams/` | `sequence-create-artifact.md` | 🚧 | Artifact creation sequence |
| `03-Architecture/diagrams/` | `sequence-close-session.md` | 🚧 | Session closure sequence |
| `04-Protocol/` | `00-protocol-index.md` | 🚧 | Protocol section navigation |
| `04-Protocol/` | `schema-definitions-v1.md` | 🚧 | Zod schema specifications |
| `04-Protocol/` | `versioning-and-evolution.md` | 🚧 | Schema and protocol versioning rules |
| `05-Implementation/` | `00-implementation-index.md` | 🚧 | Implementation section navigation |
| `05-Implementation/` | `testing-strategy.md` | 🚧 | Test approach and coverage expectations |
| `05-Implementation/` | `ci-and-automation.md` | 🚧 | CI pipeline and automation requirements |

---

## 6. Change Management Expectations

Documents have different change thresholds:

| Document Type | Change Process |
|---------------|----------------|
| Architecture Invariants | Requires ADR with explicit rationale; changes are exceptional |
| Four Laws | Requires ADR; changes indicate fundamental design shift |
| Security Requirements | Requires security review and ADR |
| Functional/Technical Requirements | Requires traceability update and impact analysis |
| Traceability Matrix | Must reflect all requirement changes |
| Architecture/API Contract | Requires review for invariant compliance |
| Implementation Plan | May be updated freely but must not contradict higher-authority documents |

**Rule**: Implementation plans, code, and operational documents must not contradict architecture invariants, laws, or requirements. If a contradiction is discovered, the implementation artifact is wrong until an ADR changes the authoritative document.

---

## 7. What This Index Is Not

This index does not:

- Restate requirements, invariants, or architecture decisions
- Introduce new rules, constraints, or technical specifications
- Serve as a design document or implementation guide
- Replace reading the authoritative documents themselves
- Provide rationale for architectural or business decisions

For technical content, read the documents directly. This index only establishes authority and navigation.

---

**Last Updated**: January 2026
