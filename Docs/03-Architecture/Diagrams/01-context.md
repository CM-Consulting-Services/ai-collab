# Diagram Set Context

| | |
|------------|----------------------------------------------|
| **Project** | AI Code Collaboration Tool |
| **Purpose** | Define how to read, interpret, and trust diagrams in this folder |
| **Status** | Active |
| **Authority** | Interpretive; diagrams defer to written architecture documents |

---

## 1. Diagram Set Purpose

Diagrams in this folder exist to support comprehension. They provide visual representations of architectural concepts that complement written documentation. They do not replace written documentation.

### What Questions Diagrams Answer

Diagrams are designed to answer:

- What are the major components of the system?
- How do components relate to each other at a high level?
- Where are the boundaries between layers, modules, and external systems?
- What is the general flow of data or control through the system?
- What trust relationships exist between components?

Diagrams are not designed to answer:

- What fields exist in a data structure?
- What validation rules apply to an operation?
- What the exact sequence of function calls is?
- What happens when an error occurs?

### Intended Audiences

Diagrams serve:

- New contributors seeking orientation to the system structure
- Reviewers assessing whether a change respects architectural boundaries
- Architects evaluating cross-cutting concerns
- External stakeholders requiring high-level understanding

Diagrams do not serve as implementation guides for developers writing code.

### Decisions Diagrams Support

Diagrams support decisions about:

- Where new functionality belongs in the architecture
- Whether a proposed change crosses boundaries inappropriately
- How to explain the system to stakeholders unfamiliar with the codebase
- Whether architectural drift has occurred

Diagrams do not support decisions about:

- Specific API designs
- Schema field choices
- Implementation patterns within a component
- Performance optimization strategies

---

## 2. Scope of Representation

Diagrams in this folder may represent the following concerns.

### Runtime Flows

Diagrams may show how requests, data, or control move through the system at runtime. These flows are conceptual and show the general path, not every conditional branch or error handling path.

### Component Boundaries

Diagrams may show the boundaries between architectural components, packages, or modules. Boundaries indicate separation of concerns and ownership, not physical deployment units.

### Trust and Translation Boundaries

Diagrams may show where trust changes (external to internal, untrusted to validated) and where data translation occurs (DTO to domain, external format to internal format). These boundaries are architectural, not implementation-specific.

### Data Movement

Diagrams may show data movement at a conceptual level. This includes which components produce data, which consume it, and the general direction of flow. Data movement diagrams do not show field-level transformations or conditional routing.

### What Diagrams Do Not Define

Diagrams do not define:

- Protocol specifications
- Schema structures
- API contracts
- Validation rules
- Error handling behavior

These are defined in written architecture documents and protocol specifications. Diagrams illustrate concepts from those documents but do not establish them.

---

## 3. Out of Scope for Diagrams

The following are explicitly excluded from diagram representation.

### Field-Level Data Structures

Diagrams do not show individual fields, their types, or their constraints. Data structures are defined in protocol schemas. Diagrams may reference that a data structure exists but do not enumerate its contents.

### Validation Rules

Diagrams do not show what validation occurs, where it occurs, or what happens when validation fails. Validation logic is documented in architecture text and implemented in code. Diagrams may indicate that validation happens at a boundary but not what that validation entails.

### Error Handling Logic

Diagrams do not show error paths, exception handling, retry logic, or failure recovery. Error handling is defined in architecture documents and implemented in code. Diagrams show the success path unless explicitly labeled otherwise.

### Conditional Branching Details

Diagrams do not show decision points, conditional flows, or branching logic. If a flow depends on conditions, the diagram shows one representative path or labels the variation abstractly.

### Implementation-Specific Classes or Files

Diagrams do not reference specific class names, file paths, or implementation artifacts. Components in diagrams are named by their architectural role, not their code location.

### Timing and Sequencing Details

Diagrams do not show precise timing, ordering constraints, or synchronization requirements unless the diagram is explicitly a sequence or timing diagram. General flow diagrams show logical sequence, not temporal precision.

### Deployment Topology

Diagrams do not show how components are deployed, what infrastructure hosts them, or network topology. Deployment is an operational concern separate from logical architecture.

---

## 4. Abstraction Level

Diagrams operate at a defined abstraction level. Understanding this level prevents misinterpretation.

### Conceptual Representation

Diagrams in this folder are primarily conceptual. They show what exists and how it relates, not how it is implemented. A box labeled "Session Repository" represents the concept of session storage, not a specific class or database table.

### Logical Over Physical

Diagrams favor logical representation over physical. Components are grouped by responsibility, not by deployment unit. A "Service Layer" in a diagram may correspond to multiple packages in code.

### Intentional Collapse of Detail

Diagrams intentionally collapse detail to maintain readability. Multiple related operations may appear as a single arrow. Multiple similar components may appear as a single box. This collapse is deliberate, not accidental omission.

### Stability Over Completeness

Diagrams prioritize stability over completeness. A diagram that accurately represents the architecture for months is more valuable than one that shows every current implementation detail but requires constant updates. Diagrams may omit recent additions if those additions do not change the architectural picture.

### Alignment with Doctrine

Diagrams may lag implementation but must align with architecture doctrine. If a diagram shows a boundary that the Four Laws require, that boundary is authoritative even if implementation temporarily violates it. Diagrams reflect intended architecture, not necessarily current implementation state.

---

## 5. Relationship to Architecture Documents

Diagrams exist within a documentation hierarchy. Understanding this hierarchy prevents conflicts.

### Relationship to Architecture Invariants

Architecture Invariants define non-negotiable constraints. Diagrams may illustrate these constraints visually but do not define them. If a diagram appears to show something that violates an invariant, the invariant governs.

### Relationship to System Architecture Documents

System architecture documents (runtime flows, data model, API boundaries, persistence, security) provide authoritative written descriptions. Diagrams may visualize concepts from these documents. If a diagram and written document conflict, the written document governs.

### Relationship to ADRs

Architecture Decision Records document specific decisions and their rationale. Diagrams may reflect decisions documented in ADRs but do not substitute for them. A diagram change that reflects a significant architectural decision requires a corresponding ADR.

### Relationship to Four Laws Doctrine

The Four Laws define architectural principles. Diagrams must be consistent with these principles. A diagram that appears to show protocol bypass, boundary violation, or implicit trust is either incorrectly drawn or incorrectly interpreted.

### Precedence Rule

When text and diagrams appear to conflict:

1. Architecture Invariants govern over all other documents
2. Four Laws doctrine governs over descriptive documents
3. Written architecture documents govern over diagrams
4. Diagrams are interpreted to align with text, not contradict it

If a diagram cannot be interpreted consistently with written documentation, the diagram requires correction.

---

## 6. Diagram Interpretation Rules

Apply these rules when reading diagrams in this folder.

### Arrows and Directionality

Arrows indicate direction of flow, dependency, or invocation. The meaning depends on diagram type:

- In data flow diagrams, arrows show data movement direction
- In dependency diagrams, arrows point from dependent to dependency
- In sequence-style diagrams, arrows show invocation direction

If arrow meaning is ambiguous, check the diagram title or legend. Assume data flow direction if no other context exists.

### Boundary Representation

Boundaries are represented by enclosing shapes (boxes, regions) or explicit boundary lines. Components inside a boundary share a trust level or responsibility scope. Crossing a boundary implies translation, validation, or responsibility change.

### Box Meaning

Boxes represent components, modules, or conceptual units. A box does not imply:

- A single class or file
- A specific technology choice
- A deployable unit
- A runtime process

A box implies a logical grouping of related functionality with a defined responsibility.

### Interpreting Absence

Absence in a diagram does not mean absence in the system. Diagrams are selective. If a component does not appear, it may be:

- Outside the diagram scope
- Collapsed into a larger component
- Omitted for clarity

Do not infer that something does not exist because a diagram does not show it. Refer to written documentation for completeness.

### Labels and Names

Labels identify components by architectural role. Labels are not code identifiers. A component labeled "Artifact Service" may correspond to multiple classes, a single class, or a module depending on implementation. Labels describe what something does, not what it is called in code.

### Connections and Relationships

Lines connecting components indicate relationships. The nature of the relationship depends on diagram type:

- Solid lines typically indicate direct interaction or dependency
- Dashed lines typically indicate indirect or optional relationships
- Lack of connection indicates no direct relationship within diagram scope

Specific line styles may vary by diagram. Refer to diagram legends when present.

---

## 7. Change and Governance Rules

Diagrams require maintenance to remain useful. These rules govern diagram changes.

### When Diagrams Must Be Updated

Diagrams must be updated when:

- A new boundary is introduced that changes the architectural picture
- An existing boundary is removed or relocated
- A major component is added that affects how readers understand the system
- The Four Laws or architecture invariants are modified

Diagrams do not require updates for:

- Internal implementation changes within a component
- Bug fixes that do not affect architecture
- Performance optimizations
- New features that fit within existing boundaries

### Changes Requiring ADRs

The following diagram changes indicate architectural decisions that require ADRs:

- Adding a new boundary type
- Removing an established boundary
- Changing the relationship between major components
- Introducing a new trust level or translation point

If a diagram change feels significant enough to require ADR, it probably does.

### Diagram Drift

Diagram drift occurs when diagrams no longer accurately represent the intended architecture. Drift happens when:

- Implementation evolves without diagram updates
- Diagrams are updated without corresponding architecture document updates
- Diagram interpretation changes informally without documentation

Drift is detected by comparing diagrams to written architecture documents. Written documents are authoritative for detecting drift.

### Maintenance Responsibility

Diagram maintenance is a shared responsibility. Contributors who make architectural changes should update relevant diagrams. Reviewers should verify diagram consistency during architectural reviews. Periodic audits compare diagrams to written documentation.

No individual owns diagrams. The architecture documentation as a whole must remain consistent.

---

## 8. Non-Goals and Misinterpretations

Diagrams serve specific purposes. The following interpretations are incorrect.

### Diagrams Are Not Implementation Instructions

A diagram showing data flow from Component A to Component B does not specify how that flow is implemented. It does not mandate specific method calls, data formats, or interaction patterns. Implementation details are determined by developers within architectural constraints.

### Diagrams Are Not Exhaustive Behavior Definitions

A diagram showing a request flow does not show every possible flow. Error paths, edge cases, conditional branches, and alternative scenarios are not represented unless explicitly labeled. Diagrams show representative or primary flows.

### Diagrams Are Not Approval of Shortcuts

A diagram that shows a simplified flow does not approve skipping steps in implementation. If the architecture requires validation at a boundary, that validation is required regardless of whether the diagram shows it explicitly. Diagrams simplify for comprehension, not for permission.

### Diagrams Do Not Override Written Documentation

A diagram that appears to contradict written documentation is either incorrectly drawn or incorrectly interpreted. Diagrams do not establish architectural authority. If someone cites a diagram to justify violating a documented constraint, the constraint governs.

### Diagrams Are Not Frozen

Diagrams may be updated as understanding improves or architecture evolves. A diagram from an earlier version does not constrain future architecture. Diagrams document current intended architecture, not historical commitments.

### Diagrams Do Not Replace Understanding

Reading diagrams is not a substitute for understanding the architecture. Diagrams support comprehension but do not provide it. Contributors must read written documentation to understand constraints, rationale, and requirements that diagrams cannot convey.

---

## Relationship to Other Documents

This document defines how to interpret diagrams. Related documents provide:

- **Architecture Invariants** (`01-architecture-invariants.md`): Constraints that diagrams must respect
- **System Architecture** (`02-system-architecture.md`): Written description that diagrams illustrate
- **Runtime Flows** (`03-runtime-flows.md`): Flow descriptions that flow diagrams visualize
- **API Boundaries** (`05-api-boundaries.md`): Boundary rules that boundary diagrams reflect
- **Four Laws Doctrine** (`four-laws-protocol-architecture.md`): Principles that govern diagram interpretation

Diagrams are subordinate to these documents. When questions arise about diagram meaning, consult the corresponding written documentation.

---

*This document defines the context for interpreting diagrams in this folder. Diagrams support comprehension but do not define architecture. Written documentation governs when conflicts arise.*
