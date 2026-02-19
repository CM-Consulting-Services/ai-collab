# Authority and Traceability

## 1. Purpose and Scope

Documentation authority and traceability must be explicit because ambiguity leads to contradictory implementations, unresolved disputes, and documentation drift. When two documents appear to conflict, there must be a deterministic way to resolve the conflict without requiring negotiation or judgment calls. This document governs how documentation behaves—what documents control which decisions, how they relate to each other, and how changes propagate. It does not govern system behavior; system behavior is governed by the documents themselves.

---

## 2. Document Classes and Their Authority

### Architecture Invariants

**Authoritative over**: Non-negotiable constraints that all other documents and implementations must satisfy. Defines what cannot be violated regardless of requirements, design choices, or implementation convenience.

**Not authoritative over**: How invariants are implemented, specific technology choices, or business priorities.

### Business Requirements (BRD)

**Authoritative over**: Business objectives, success criteria, stakeholder needs, and business constraints. Defines why the system exists and what outcomes matter.

**Not authoritative over**: How objectives are achieved, technical implementation, or system behavior details.

### Functional Requirements (FRD)

**Authoritative over**: Required system behaviors, acceptance criteria, and functional capabilities. Defines what the system must do.

**Not authoritative over**: How behaviors are implemented, architectural decisions, or security mechanisms.

### Technical Requirements (TRD)

**Authoritative over**: Technical constraints, performance expectations, compatibility requirements, and technology standards. Defines technical boundaries the system must operate within.

**Not authoritative over**: Business priorities, specific implementation patterns, or security controls.

### Security Requirements (SRD)

**Authoritative over**: Security controls, threat mitigations, trust boundaries, and security constraints. Defines what the system must do to remain secure.

**Not authoritative over**: Business priorities, non-security functional behavior, or implementation patterns unrelated to security.

### Architecture Design Documents

**Authoritative over**: System structure, component boundaries, data flow, and interface definitions. Defines how the system is organized to satisfy requirements and invariants.

**Not authoritative over**: Requirements themselves, invariants, or implementation-level code structure.

### Protocol Specifications

**Authoritative over**: Schema definitions, API contracts, message formats, and versioning rules. Defines the contracts between components.

**Not authoritative over**: Why contracts exist, business logic behind behaviors, or internal implementation of contract handlers.

### Implementation Plans

**Authoritative over**: Execution sequence, milestone definitions, and phasing strategy. Defines how and when work will be done.

**Not authoritative over**: Requirements, architecture, invariants, or protocol definitions. Implementation plans describe execution; they do not override design.

### Architecture Decision Records (ADRs)

**Authoritative over**: The specific decision documented within the ADR, including context, rationale, and consequences accepted at the time of the decision.

**Not authoritative over**: Decisions outside their scope. ADRs document point-in-time decisions; they do not establish ongoing policy unless explicitly adopted into a higher-authority document.

---

## 3. Authority Hierarchy

When documents conflict, authority is determined by this ordering (highest to lowest):

1. Architecture Invariants
2. Security Requirements
3. Functional Requirements
4. Technical Requirements
5. Business Requirements
6. Architecture Design Documents
7. Protocol Specifications
8. Implementation Plans
9. Architecture Decision Records

### Conflict Resolution Rule

When two documents disagree:

1. Identify the higher-authority document per this hierarchy.
2. The higher-authority document governs.
3. The lower-authority document must be corrected to align.
4. If the higher-authority document is believed to be wrong, it must be changed first through its defined change process before the lower document may deviate.

### Example: Conflict Between FRD and Implementation Plan

**Scenario**: The FRD states "all artifacts must be retrievable by ID" (FR-7). The Implementation Plan states "artifact retrieval will be deferred to Phase 3."

**Resolution**: The FRD governs what must be built; the Implementation Plan governs when. The Implementation Plan does not contradict the FRD—it sequences the work. If the Implementation Plan stated "artifact retrieval is out of scope," that would contradict the FRD, and the FRD would govern. The Implementation Plan would need to be corrected.

### Example: Conflict Between SRD and TRD

**Scenario**: The TRD states "commands may execute with a 60-second timeout." The SRD states "command execution must be sandboxed with no network access."

**Resolution**: These do not conflict; they constrain different aspects. If the TRD stated "commands may access network resources for dependency resolution," that would conflict with SRD's network prohibition. The SRD would govern, and the TRD would need correction.

---

## 4. Traceability Model

### What Traceability Means

Traceability is the documented relationship between artifacts at different levels of abstraction. A requirement is traceable when its origin (why it exists) and its implementation (how it is satisfied) are both recorded and verifiable.

### The Traceability Matrix

The Traceability Matrix is the integration artifact. It is the single location where cross-document relationships are maintained. Individual documents may reference their immediate dependencies, but the Matrix is authoritative for the complete traceability graph.

### Traceability Directions

**Upward traceability**: From implementation toward origin. Answers "why does this exist?" A protocol schema traces upward to the requirement it satisfies.

**Downward traceability**: From origin toward implementation. Answers "how is this satisfied?" A business objective traces downward to the functional requirements that achieve it.

**Lateral traceability**: Between documents at similar abstraction levels. Answers "what else is affected?" A functional requirement may trace laterally to a security requirement that constrains its implementation.

### Traceability Is Not Universal

Not all documents trace to all others. Traceability flows through the abstraction hierarchy:

```
Business Requirements
        ↓
Functional Requirements ←→ Security Requirements
        ↓                         ↓
Technical Requirements ←──────────┘
        ↓
Architecture Design
        ↓
Protocol Specifications
        ↓
Implementation Plans
```

Architecture Invariants constrain all levels but do not trace through them—they are cross-cutting constraints.

---

## 5. Where Traceability Lives

### Traceability in Individual Documents

Individual documents may include:

- References to their immediate parent documents (upward)
- References to documents they directly constrain (downward, one level)
- Inline citations when context requires it

Individual documents must not:

- Maintain complete traceability chains
- Duplicate mappings that belong in the Matrix
- Assert traceability to documents they do not directly depend on

### Traceability in the Matrix Only

The following belongs exclusively in the Traceability Matrix:

- Complete upward chains (requirement → objective → capability)
- Complete downward chains (objective → requirement → design → protocol)
- Lateral mappings between requirement documents
- Orphan detection (requirements without implementation)
- Coverage analysis (which requirements are satisfied)

### Why Some Documents Trace Downward Only

Higher-abstraction documents (BRD, FRD) define intent. They trace downward to show how intent is realized. They do not trace upward because they are the origin of intent within their scope.

Lower-abstraction documents (Protocol Specs, Implementation Plans) trace upward to justify their existence. They do not trace downward because they are leaves in the traceability tree.

---

## 6. Change Propagation Rules

### When an Invariant Changes

1. All requirements documents must be reviewed for compliance.
2. All architecture design documents must be reviewed.
3. All protocol specifications must be reviewed.
4. An ADR must document the invariant change, rationale, and impact assessment.
5. The Traceability Matrix must be updated if mappings change.

### When a Requirement Changes

1. The Traceability Matrix must be updated.
2. Downstream documents (architecture, protocol, implementation) must be reviewed.
3. Lateral documents (other requirement types) must be checked for conflicts.
4. If the change affects security, the SRD must be reviewed.

### When a Protocol Schema Changes

1. The change must be verified against requirements it implements.
2. The change must be verified against architecture constraints.
3. Version increment rules must be followed per protocol versioning policy.
4. Implementation plans may need adjustment for sequencing.

### When an Implementation Plan Changes

1. Verify the change does not contradict requirements or architecture.
2. No upward propagation is required—implementation plans are advisory.
3. If the change reveals a requirement gap, escalate to the appropriate requirement document.

---

## 7. Conflict Resolution Process

### Step 1: Identify the Conflict

State precisely which two documents disagree and what the disagreement is. Quote the conflicting statements.

### Step 2: Determine Authority

Consult the authority hierarchy. Identify which document has higher authority.

### Step 3: Assess Intent

Determine whether the conflict is:

- **Actual**: The documents genuinely disagree on substance.
- **Apparent**: The documents address different concerns and can coexist.
- **Ambiguous**: One or both documents are unclear.

### Step 4: Resolve

- **If actual conflict**: The higher-authority document governs. Correct the lower-authority document.
- **If apparent conflict**: Clarify both documents to remove ambiguity. No substantive change required.
- **If ambiguous**: Clarify the ambiguous document(s). If clarification changes meaning, treat as actual conflict.

### Step 5: Document

- Record the conflict and resolution in `traceability-conflicts.md`.
- Update the Traceability Matrix if mappings changed.
- If an invariant or high-authority document was changed, file an ADR.

### When ADRs Are Required

An ADR is required when:

- An Architecture Invariant is added, removed, or modified.
- A security control is weakened or removed.
- A protocol-level behavior changes in a breaking way.
- A conflict resolution requires changing a document ranked 1–5 in the hierarchy.

An ADR is not required when:

- Correcting a lower-authority document to match a higher one.
- Clarifying ambiguous language without changing meaning.
- Updating implementation plans or sequencing.

---

## 8. Common Failure Modes (Anti-Patterns)

### Using Implementation Plans to Override Architecture

**Failure**: An implementation plan states "we will skip validation for performance" when architecture requires validation.

**Why it fails**: Implementation plans cannot override architecture. The plan must be corrected or an ADR must change the architecture.

### Treating the Matrix as Optional

**Failure**: Traceability is maintained only in individual documents, and the Matrix is not updated.

**Why it fails**: The Matrix is the authoritative integration artifact. Without it, there is no way to verify coverage or detect orphans.

### Duplicating Authority Across Documents

**Failure**: The FRD and TRD both define the same constraint with slightly different wording.

**Why it fails**: When wording drifts, it becomes unclear which document governs. Each constraint must have exactly one authoritative source.

### Inventing Traceability Links

**Failure**: A document claims to implement a requirement that does not exist or traces to the wrong requirement.

**Why it fails**: False traceability hides gaps. All traceability must be verified against the Matrix.

### Changing Lower Documents to Avoid Changing Higher Documents

**Failure**: A requirement is discovered to be wrong, but instead of fixing the FRD, the architecture is bent to accommodate the bad requirement.

**Why it fails**: This inverts the authority model. Higher-authority documents must be corrected when they are wrong; lower documents must not work around them.

### Treating ADRs as Permanent Policy

**Failure**: An ADR from six months ago is cited to justify a decision that contradicts current requirements.

**Why it fails**: ADRs document point-in-time decisions. If requirements have changed since the ADR, the ADR does not override current requirements.

---

## 9. Summary Rules

1. **Authority is hierarchical**: Higher-ranked documents govern lower-ranked documents. No exceptions.

2. **The Matrix is authoritative for traceability**: Individual documents may reference neighbors; only the Matrix maintains the complete graph.

3. **Conflicts resolve upward**: When documents conflict, change the lower-authority document unless the higher one is demonstrably wrong.

4. **Changes propagate downward**: When a high-authority document changes, all downstream documents must be reviewed.

5. **Implementation cannot override design**: Implementation plans sequence work; they do not redefine requirements or architecture.

6. **ADRs are required for high-authority changes**: Changing invariants, security controls, or protocol behavior requires an ADR.

7. **Ambiguity is a defect**: If two documents can be read to conflict, at least one is insufficiently precise and must be clarified.

---

**Last Updated**: January 2026
