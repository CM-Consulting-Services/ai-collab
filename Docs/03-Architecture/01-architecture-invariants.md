# Architecture Invariants

| | |
|------------|----------------------------------------------|
| **Project** | AI Code Collaboration Tool |
| **Status** | Draft |
| **Purpose** | Define non-negotiable architectural truths that govern all future design, schemas, and implementation decisions |

---

## 1. Purpose and Scope

This document defines the architectural invariants of the AI Code Collaboration Tool. These invariants establish constraints that must hold true regardless of implementation choices, storage mechanisms, or client integrations.

**Any change to an invariant requires an explicit architectural decision record and versioned protocol change.**

This document intentionally avoids implementation details.

---

## Relationship to the Four Laws

The Four Laws of Protocol Driven Architecture provide an enforcement-oriented grouping of these invariants for engineering review and automated checks. This document remains the source of truth. If there is any disagreement between the Four Laws framing and an invariant statement, the invariant IDs and definitions in this document govern.

See `/Docs/03-Architecture/four-laws-protocol-architecture.md` for the Law-to-Invariant mapping.

---

## 2. Core Architectural Philosophy

### 2.1 Protocol-First Architecture

The system exists to enforce and preserve structured collaboration artifacts.

> **The protocol is the product.**

| Priority | Principle |
|----------|-----------|
| 1 | Schemas define truth |
| 2 | APIs enforce schemas |
| 3 | Code adapts to protocol, not the reverse |

**INVARIANT**
> No behavior is considered valid unless it is representable and enforceable in the protocol schema.

### 2.2 Reasoning Transparency Over Convenience

The system prioritizes:
- Explicit reasoning
- Traceability
- Reviewability

Over:
- Speed of generation
- Flexible free-form inputs
- Implicit behavior

**INVARIANT**
> All meaningful reasoning inputs must be captured as structured data.

---

## 3. Artifact Model Invariants

### 3.1 Artifact Identity

Every artifact must have:
- A stable `artifactId`
- A defined `artifactType`
- A `sessionId` association

**INVARIANT**
> Artifacts are first-class entities. Anonymous or implied artifacts are forbidden.

### 3.2 Artifact Immutability

Once created:
- An artifact payload cannot be modified
- History cannot be rewritten

**INVARIANT**
> Artifacts are immutable records.

This does not mean reasoning cannot evolve—it means evolution is modeled through versioning, not mutation.

### 3.3 Artifact Versioning

Evolution occurs through explicit versioning.

| Rule | Description |
|------|-------------|
| Monotonic | Versions are monotonically increasing integers |
| Explicit supersession | A newer version explicitly supersedes an older one |
| Declared, not inferred | Supersession is declared via `supersedesVersion`, never inferred |

**INVARIANT**
> The system never guesses which artifact is current. Currency is explicit.

### 3.4 Artifact References

Artifacts may reference other artifacts.

| Rule | Description |
|------|-------------|
| Complete references | References must include `artifactId` and `version` |
| Resolvable | References must resolve to existing artifacts |
| No dangling | Dangling references are invalid and rejected |

**INVARIANT**
> All causal relationships are explicit and validated.

---

## 4. Session Model Invariants

### 4.1 Session as a Reasoning Boundary

A session represents a bounded collaboration context.

**It is not:**
- A user
- A project
- A workspace

**It is:**
- A reasoning timeline

**INVARIANT**
> Artifacts cannot exist outside a session.

### 4.2 Session Lifecycle

Sessions have explicit states:

| State | Meaning |
|-------|---------|
| `open` | Active; artifacts can be added |
| `closed` | Finalized; read-only |

| Rule | Description |
|------|-------------|
| Write gate | Artifacts can only be added to `open` sessions |
| Read preservation | Closed sessions remain fully readable |
| Closure mechanism | Decisions may close a session |

**INVARIANT**
> A closed session represents finalized reasoning.

### 4.3 Session Ownership Neutrality

The system does not assume:
- User identity
- Authentication context
- Human ownership

**INVARIANT**
> Sessions are protocol constructs, not identity constructs.

This prevents premature coupling to auth or UI concepts.

---

## 5. API Boundary Invariants

### 5.1 HTTP as a Transport Boundary

HTTP endpoints are delivery mechanisms, not business logic containers.

| Rule | Description |
|------|-------------|
| Boundary validation | Validation happens at the boundary |
| Domain separation | Domain rules live behind interfaces |
| No route magic | No implicit behavior based on route ordering |

**INVARIANT**
> HTTP handlers orchestrate. They do not decide.

### 5.2 Deterministic Validation

Given the same input:
- Validation outcome is deterministic
- Error shape is deterministic

**INVARIANT**
> Non-deterministic validation is a defect.

### 5.3 Strict Schema Enforcement

| Rule | Description |
|------|-------------|
| Required fields | Missing required fields cause rejection |
| Unknown fields | Unknown fields cause rejection |
| Atomicity | Partial success is forbidden |

**INVARIANT**
> The system fails fast and loudly.

---

## 6. Persistence Invariants

### 6.1 Persistence Is a Concept

The system must treat storage as a formal concern.

| Rule | Description |
|------|-------------|
| Abstraction | Storage is abstracted behind a repository interface |
| Implementation neutrality | In-memory storage is an implementation, not a design choice |

**INVARIANT**
> No HTTP handler directly accesses storage.

### 6.2 Read-Your-Writes Guarantee

Once an artifact is acknowledged as created:
- It must be retrievable
- It must appear in session listings

**INVARIANT**
> Write-only behavior is invalid.

---

## 7. Extensibility Invariants

### 7.1 Artifact Type Extensibility

New artifact types must:
- Define a schema
- Declare relationships
- Avoid breaking existing types

**INVARIANT**
> Backward compatibility is preserved unless explicitly broken.

### 7.2 Protocol Evolution

| Rule | Description |
|------|-------------|
| Versioned changes | Protocol changes are versioned |
| Explicit breaks | Breaking changes are explicit |
| No silent drift | Silent semantic drift is forbidden |

**INVARIANT**
> Clients must never guess how the protocol changed.

---

## 8. Derived Artifact Invariants

### 8.1 Derived Artifacts Are Non-Authoritative

Derived artifacts (such as summaries, rollups, or visualizations) are computed from source artifacts for presentation purposes. They do not add facts to the session.

| Rule | Description |
|------|-------------|
| Traceability | Every claim must be attributable to an input artifact |
| Non-authority | Derived artifacts cannot be referenced as sources of truth |
| Labeling | UI must clearly label derived artifacts as non-authoritative |

**INVARIANT**
> Summaries do not introduce new facts. Any claim in a derived artifact must be attributable to an input artifact or explicitly labeled as assumption or inference.

### 8.2 Epistemic Honesty in Derived Artifacts

Derived artifacts must preserve the uncertainty present in their source artifacts.

| Rule | Description |
|------|-------------|
| No certainty escalation | Agreement between models does not constitute verification |
| Explicit assumptions | Runtime behavior claims must indicate when inferred |
| Reversible recommendations | Recommendations must state conditions for reversal |

**INVARIANT**
> Derived artifacts must not collapse disagreement, uncertainty, or assumptions into facts.

---

## 9. Explicit Non-Invariants

The following are intentionally **not fixed** at this stage:

| Area | Rationale |
|------|-----------|
| Database technology | Implementation choice, not architectural constraint |
| Authentication or authorization | Deferred to avoid premature coupling |
| Deployment topology | Operational concern, not protocol concern |
| UI or editor behavior | Extension responsibility |
| AI model selection | Swappable adapter concern |

Freezing these early would introduce false certainty.

---

## 10. Enforcement Expectation

All subsequent documents must:

1. **Reference these invariants** when introducing constraints
2. **Justify any new constraint** they introduce
3. **Avoid contradicting any invariant** without explicit ADR

> Violations are architectural defects, not implementation issues.

---

## 11. Invariant Summary

| ID | Invariant | Section |
|----|-----------|---------|
| INV-1 | No behavior is valid unless enforceable in the protocol schema | 2.1 |
| INV-2 | All meaningful reasoning inputs must be captured as structured data | 2.2 |
| INV-3 | Artifacts are first-class entities; anonymous artifacts are forbidden | 3.1 |
| INV-4 | Artifacts are immutable records | 3.2 |
| INV-5 | The system never guesses which artifact is current; currency is explicit | 3.3 |
| INV-6 | All causal relationships are explicit and validated | 3.4 |
| INV-7 | Artifacts cannot exist outside a session | 4.1 |
| INV-8 | A closed session represents finalized reasoning | 4.2 |
| INV-9 | Sessions are protocol constructs, not identity constructs | 4.3 |
| INV-10 | HTTP handlers orchestrate; they do not decide | 5.1 |
| INV-11 | Non-deterministic validation is a defect | 5.2 |
| INV-12 | The system fails fast and loudly | 5.3 |
| INV-13 | No HTTP handler directly accesses storage | 6.1 |
| INV-14 | Write-only behavior is invalid | 6.2 |
| INV-15 | Backward compatibility is preserved unless explicitly broken | 7.1 |
| INV-16 | Clients must never guess how the protocol changed | 7.2 |
| INV-17 | Summaries do not introduce new facts; claims must be attributable or labeled as inference | 8.1 |
| INV-18 | Derived artifacts must not collapse disagreement, uncertainty, or assumptions into facts | 8.2 |

---

## References

- `/Docs/03-Architecture/architecture.md` - System design and components
- `/Docs/03-Architecture/four-laws-protocol-architecture.md` - Enforcement-oriented invariant grouping
- `/Docs/02-Requirements/artifact-lifecycle-requirements.md` - Lifecycle specifications
- `/Docs/02-Requirements/functional-requirements.md` - Functional requirements
