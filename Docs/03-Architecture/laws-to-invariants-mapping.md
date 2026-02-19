# Laws to Invariants Mapping

| | |
|------------|----------------------------------------------|
| **Project** | AI Code Collaboration Tool |
| **Purpose** | Map architectural laws to enforceable invariants with detection signals |
| **Status** | Draft v1 |
| **Authority** | Interpretive; defers to Architecture Invariants for INV-* definitions |

---

## 1. Purpose and Scope

The Four Laws provide architectural principles. Principles guide decisions but are not directly enforceable. Invariants are enforceable. This document bridges the gap by deriving explicit invariants from each law and mapping them to detection mechanisms.

### The Difference Between a Law and an Invariant

A law is a governing principle that shapes architectural decisions. Laws are expressed in terms of intent and constraint. They answer "what should be true and why."

An invariant is a condition that must hold at all times. Invariants are expressed as verifiable facts. They answer "what is always true" and can be checked.

Laws cannot be violated because they are not specific enough to test. Invariants can be violated, and violations are detectable.

### Why Invariants Must Be Testable or Reviewable

An invariant that cannot be verified provides no enforcement value. If a condition cannot be checked during code review, tested in automation, or detected in audit, it functions as guidance rather than constraint.

This document excludes conditions that sound meaningful but cannot be objectively assessed. Every invariant listed here can be evaluated as true or false for a given system state, code change, or architectural decision.

### How This Document Is Used in Practice

This document serves as a reference during:

- Code review: Reviewers check whether changes violate mapped invariants
- ADR validation: Decision authors verify that proposed changes do not contradict invariants
- Refactoring decisions: Engineers assess whether restructuring would create invariant violations
- Architecture audits: Auditors use the mapping to systematically verify law compliance

The mapping is not a checklist to complete. It is a reference to consult when evaluating whether a change is architecturally sound.

---

## 2. Invariant Definition Rules

Not every statement qualifies as an invariant. The following criteria determine whether a condition belongs in this mapping.

### Criteria for Valid Invariants

**Objectively verifiable**: The invariant can be evaluated by examining code, configuration, documentation, or runtime behavior. Two reviewers examining the same evidence reach the same conclusion.

**Stated as fact**: The invariant is phrased as a condition that is either true or false, not as a goal to pursue or a practice to follow.

**Enforceable via review, tests, or tooling**: At least one enforcement mechanism exists. The mechanism may be manual (code review) or automated (static analysis, tests), but it must be practical.

**Fails clearly when violated**: When the invariant does not hold, the violation is identifiable. The failure mode is specific enough to act on.

### Forbidden Invariant Patterns

The following are not valid invariants:

- Aspirational statements: "Code should be clean" is not verifiable
- Process requirements: "Teams must discuss changes" describes process, not system state
- Subjective qualities: "Interfaces should be intuitive" depends on interpretation
- Vague constraints: "Performance must be acceptable" lacks measurable criteria

If a proposed invariant cannot be falsified by a specific counterexample, it does not belong in this document.

### Invariant Naming Convention

Invariants derived from existing architecture documentation retain their canonical IDs (INV-1 through INV-16). Invariants newly derived for this mapping use the prefix LIM (Laws to Invariants Mapping) followed by a sequence number.

---

## 3. Law One Invariants: Protocols Define Reality

Law One states that protocols define what exists and what is valid in the system. Implementation does not create truth; protocols do. If behavior is not specified in the protocol, it does not reliably exist.

### LIM-1.1: Protocol Existence

Every externally visible data structure has a corresponding protocol definition.

**Violation**: A data structure is accepted, returned, or stored without a schema definition.

**Detection**: Review API contracts and storage schemas. Any structure not traceable to a protocol definition violates this invariant.

**Enforcement**: Code review, schema coverage checks.

### LIM-1.2: Protocol Completeness

Protocol definitions specify all fields, their types, their constraints, and their optionality.

**Violation**: A protocol definition exists but does not fully specify field behavior. Fields are accepted or rejected based on implementation logic not present in the schema.

**Detection**: Compare schema definitions to implementation behavior. Any divergence indicates incompleteness.

**Enforcement**: Code review, contract tests that verify schema and implementation match.

### LIM-1.3: Single Source of Truth

Each protocol concept has exactly one authoritative definition.

**Violation**: The same data structure is defined in multiple places with potential for divergence. Schema is duplicated between packages. Type definitions exist independently of validation schemas.

**Detection**: Search for duplicate definitions. Trace type usage to its source. Multiple sources for the same concept violate this invariant.

**Enforcement**: Dependency analysis, import audits.

### LIM-1.4: Protocol Authority Over Implementation

When protocol and implementation disagree, protocol is correct and implementation is defective.

**Violation**: Implementation accepts input the protocol rejects, or rejects input the protocol accepts. Implementation returns fields the protocol does not define.

**Detection**: Contract tests that generate inputs from protocol definitions and verify implementation behavior matches.

**Enforcement**: Contract testing, schema validation at boundaries.

### LIM-1.5: Unknown Fields Are Rejected

Data structures do not accept fields not defined in the protocol.

**Violation**: Unknown fields are silently ignored, stored, or passed through.

**Detection**: Submit requests with extra fields. If the request succeeds, the invariant is violated.

**Enforcement**: Strict schema validation configuration, boundary tests.

### Mapping to Existing Invariants

| Law One Invariant | Related Architecture Invariant |
|-------------------|-------------------------------|
| LIM-1.1 | INV-1: No behavior valid unless enforceable in protocol schema |
| LIM-1.2 | INV-2: All meaningful inputs captured as structured data |
| LIM-1.3 | INV-1: Single schema authority |
| LIM-1.4 | INV-11: Non-deterministic validation is a defect |
| LIM-1.5 | INV-12: The system fails fast and loudly |

---

## 4. Law Two Invariants: Translation Happens at the Boundary

Law Two states that data transformation between external and internal representations occurs at system boundaries. Inside the boundary, domain representations are used. Outside the boundary, external representations are used. Translation is localized, not distributed.

### LIM-2.1: Boundary Validation Completeness

All external input is validated at the boundary before crossing into internal layers.

**Violation**: Input passes the boundary and is validated later, deeper in the call stack. Validation logic exists in domain or infrastructure layers.

**Detection**: Trace validation calls. If validation occurs after boundary crossing, the invariant is violated.

**Enforcement**: Code review, architectural layer analysis.

### LIM-2.2: DTO Containment

Data transfer objects exist only within the boundary layer.

**Violation**: DTO types are imported or referenced in domain or infrastructure layers. External data shapes appear in internal interfaces.

**Detection**: Dependency analysis of domain and infrastructure modules. Import of transport-layer types indicates violation.

**Enforcement**: Import restrictions, dependency audits.

### LIM-2.3: Domain Type Usage

Internal layers use domain types, not external representations.

**Violation**: Domain logic receives raw request objects. Application services handle JSON directly. Infrastructure works with transport-specific structures.

**Detection**: Type analysis of function signatures in domain and application layers. Non-domain parameter types indicate violation.

**Enforcement**: Code review, type signature audits.

### LIM-2.4: Error Translation at Boundary

Errors are translated to external representations at the boundary, not generated there.

**Violation**: Domain logic constructs HTTP responses. Application services reference status codes. Error formatting is scattered across layers.

**Detection**: Search for HTTP-specific constructs outside transport layer. Presence indicates violation.

**Enforcement**: Code review, layer separation analysis.

### LIM-2.5: No Cross-Layer Leakage

Concepts specific to one architectural layer do not appear in other layers.

**Violation**: Transport concepts in domain (HTTP headers, status codes). Persistence concepts in transport (database errors, storage paths). Provider concepts in application (vendor-specific types).

**Detection**: Terminology and type analysis. Layer-specific concepts in wrong layers indicate violation.

**Enforcement**: Code review, import analysis, naming convention checks.

### LIM-2.6: Normalization Before Internal Use

Data is normalized to canonical form at the boundary before internal processing.

**Violation**: Multiple internal representations of the same concept. Normalization logic distributed across layers. Internal code handles multiple input variations.

**Detection**: Search for conditional logic handling format variations in internal layers. Presence indicates violation.

**Enforcement**: Code review, input normalization audits.

### Mapping to Existing Invariants

| Law Two Invariant | Related Architecture Invariant |
|-------------------|-------------------------------|
| LIM-2.1 | INV-12: Fails fast and loudly |
| LIM-2.2 | INV-10: HTTP handlers orchestrate, do not decide |
| LIM-2.3 | INV-10: Domain separation |
| LIM-2.4 | INV-10: Boundary validation |
| LIM-2.5 | INV-13: No HTTP handler directly accesses storage |
| LIM-2.6 | INV-11: Non-deterministic validation is a defect |

---

## 5. Law Three Invariants: Domain Logic Is Protocol Agnostic

Law Three states that domain logic operates on validated domain types and does not know how data arrived, where data will be stored, or what external services are involved. Domain logic expresses business rules independent of infrastructure.

### LIM-3.1: No Transport Dependency

Domain logic does not import or reference transport layer constructs.

**Violation**: Domain modules import HTTP libraries, request types, or response builders. Domain functions reference transport-specific concepts.

**Detection**: Dependency graph analysis for domain modules. Transport imports indicate violation.

**Enforcement**: Import restrictions, dependency audits.

### LIM-3.2: No Persistence Dependency

Domain logic does not import or reference persistence layer constructs.

**Violation**: Domain modules import database clients, ORM types, or storage-specific APIs. Domain functions construct queries or handle storage errors directly.

**Detection**: Dependency graph analysis for domain modules. Storage imports indicate violation.

**Enforcement**: Import restrictions, dependency audits.

### LIM-3.3: No Provider Dependency

Domain logic does not import or reference external provider constructs.

**Violation**: Domain modules import vendor SDKs, provider-specific types, or external API clients. Domain functions handle provider-specific response formats.

**Detection**: Dependency graph analysis for domain modules. Provider imports indicate violation.

**Enforcement**: Import restrictions, dependency audits.

### LIM-3.4: Input Validity Assumption

Domain logic assumes input has been validated and conforms to domain types.

**Violation**: Domain functions perform validation that should occur at boundaries. Domain logic checks for missing required fields or invalid types.

**Detection**: Search for validation logic in domain modules. Presence of structural validation indicates boundary leakage.

**Enforcement**: Code review, validation location analysis.

### LIM-3.5: Output Validity Guarantee

Domain logic produces outputs that conform to domain types without transformation.

**Violation**: Domain functions return structures that require transformation before use. Domain output needs post-processing for validity.

**Detection**: Type analysis of domain function returns. Non-domain return types or required transformations indicate violation.

**Enforcement**: Code review, type audits.

### LIM-3.6: No Infrastructure Error Handling

Domain logic does not catch or handle infrastructure-specific errors.

**Violation**: Domain code catches database exceptions, network errors, or provider failures. Domain logic contains infrastructure-specific error recovery.

**Detection**: Exception handling analysis in domain modules. Infrastructure error types in catch blocks indicate violation.

**Enforcement**: Code review, exception type analysis.

### LIM-3.7: Side Effect Isolation

Domain logic does not directly cause side effects outside its boundary.

**Violation**: Domain functions write to storage, make network calls, or modify external state directly. Domain logic bypasses repository and adapter interfaces.

**Detection**: Trace side effects from domain code. Direct external operations indicate violation.

**Enforcement**: Code review, side effect analysis.

### Mapping to Existing Invariants

| Law Three Invariant | Related Architecture Invariant |
|---------------------|-------------------------------|
| LIM-3.1 | INV-10: HTTP handlers orchestrate, do not decide |
| LIM-3.2 | INV-13: No HTTP handler directly accesses storage |
| LIM-3.3 | Implicit in INV-10 domain separation |
| LIM-3.4 | INV-12: Fails fast and loudly (at boundary) |
| LIM-3.5 | INV-1: Protocol schema authority |
| LIM-3.6 | INV-10: Handlers orchestrate |
| LIM-3.7 | INV-13: Storage abstraction |

---

## 6. Law Four Invariants: Evolution Requires Explicit Decisions

Law Four states that changes to architectural properties, protocol contracts, or behavioral guarantees require explicit decisions. Silent evolution is forbidden. Changes must be detectable, documented, and deliberate.

### LIM-4.1: Change Detection

Protocol changes are detectable through comparison of specifications.

**Violation**: Protocol behavior changes without corresponding specification change. Implementation drift occurs without documentation update.

**Detection**: Compare current specification to previous version. Compare implementation to specification. Undocumented divergence indicates violation.

**Enforcement**: Version-controlled specifications, specification diffing.

### LIM-4.2: ADR Requirement for Breaking Changes

Changes that break backward compatibility require an Architecture Decision Record.

**Violation**: A breaking change is introduced without ADR. Incompatible changes are merged without explicit architectural approval.

**Detection**: Review change history for compatibility-breaking modifications. Missing ADRs for breaking changes indicate violation.

**Enforcement**: Code review, ADR requirement checks.

### LIM-4.3: Backward Compatibility Default

Changes preserve backward compatibility unless explicitly documented otherwise.

**Violation**: Change assumes compatibility is not required. Breaking change is introduced as normal development.

**Detection**: Analyze changes for compatibility impact. Undocumented breaking changes indicate violation.

**Enforcement**: Compatibility analysis, contract test regression.

### LIM-4.4: Explicit Deprecation

Removed or replaced functionality follows explicit deprecation.

**Violation**: Functionality disappears without warning. Replacement occurs without migration path documentation.

**Detection**: Compare available functionality across versions. Unexplained removals indicate violation.

**Enforcement**: Deprecation policy enforcement, removal documentation requirements.

### LIM-4.5: Version Traceability

Changes are traceable to specific versions or releases.

**Violation**: Change cannot be attributed to a version. Multiple changes are bundled without version boundaries.

**Detection**: Attempt to identify when a change was introduced. Untraceable changes indicate violation.

**Enforcement**: Version tagging, changelog maintenance.

### LIM-4.6: No Silent Behavioral Change

Changes to system behavior are accompanied by documentation or specification updates.

**Violation**: System behaves differently but no documentation explains the change. Behavior change is discovered through testing or production observation.

**Detection**: Compare documented behavior to actual behavior. Divergence without documentation indicates violation.

**Enforcement**: Documentation review, behavior regression testing.

### LIM-4.7: Decision Record Completeness

ADRs document the decision, rationale, alternatives considered, and consequences.

**Violation**: ADR exists but lacks required sections. Decision is recorded without context or justification.

**Detection**: Review ADR structure against template requirements. Missing sections indicate violation.

**Enforcement**: ADR template compliance checks.

### Mapping to Existing Invariants

| Law Four Invariant | Related Architecture Invariant |
|-------------------|-------------------------------|
| LIM-4.1 | INV-16: Clients never guess how protocol changed |
| LIM-4.2 | INV-15: Backward compatibility unless explicitly broken |
| LIM-4.3 | INV-15: Backward compatibility preserved |
| LIM-4.4 | INV-16: No silent drift |
| LIM-4.5 | INV-16: Explicit versioned changes |
| LIM-4.6 | INV-16: No silent semantic drift |
| LIM-4.7 | Supports INV-15 and INV-16 enforcement |

---

## 7. Cross-Law Invariants

Some invariants derive from multiple laws acting together. These cross-law invariants capture constraints that emerge from law interactions.

### LIM-X.1: No Silent Behavior Change

System behavior changes only when both implementation and specification change together.

**Laws reinforced**: Law One (protocol defines reality), Law Four (evolution requires decisions).

**Violation**: Behavior changes without specification update. Specification changes without behavior update.

**Detection**: Specification-implementation comparison. Divergence in either direction indicates violation.

**Enforcement**: Contract tests, specification review.

### LIM-X.2: No Implicit Trust

Trust relationships are explicitly declared in protocol or architecture documentation.

**Laws reinforced**: Law One (protocols define reality), Law Two (boundary enforcement).

**Violation**: Component trusts input without documented basis. Trust is assumed from call stack position or deployment context.

**Detection**: Trace trust assumptions. Undocumented trust indicates violation.

**Enforcement**: Trust boundary documentation, security review.

### LIM-X.3: No Hidden Side Effects

Operations that cause side effects are visible at the layer boundary where they are invoked.

**Laws reinforced**: Law Two (translation at boundary), Law Three (domain isolation).

**Violation**: Domain logic causes side effects invisible to calling layer. Application service cannot determine what external changes occurred.

**Detection**: Side effect analysis. Effects not visible at invocation boundary indicate violation.

**Enforcement**: Interface contract review, side effect documentation.

### LIM-X.4: Complete Error Path

Errors flow through the same boundaries as success paths with appropriate translation.

**Laws reinforced**: Law Two (boundary translation), Law Three (domain agnosticism).

**Violation**: Error handling bypasses layers. Errors leak infrastructure details to external clients.

**Detection**: Error path tracing. Boundary bypasses indicate violation.

**Enforcement**: Error handling review, error response audits.

### LIM-X.5: Deterministic Behavior

Given the same input and state, the system produces the same output.

**Laws reinforced**: Law One (protocol authority), Law Four (explicit evolution).

**Violation**: Output varies for identical input. Behavior depends on uncontrolled factors.

**Detection**: Reproducibility testing. Non-deterministic results indicate violation.

**Enforcement**: INV-11 enforcement, state isolation analysis.

### LIM-X.6: Auditable Decisions

Architectural decisions affecting protocol or behavior are recorded and retrievable.

**Laws reinforced**: Law One (protocol completeness), Law Four (decision documentation).

**Violation**: Decision was made but not recorded. Rationale is unknown for current behavior.

**Detection**: Decision archaeology. Missing records indicate violation.

**Enforcement**: ADR index maintenance, decision review requirements.

---

## 8. Enforcement Mapping

This section maps invariants to specific enforcement mechanisms.

### Code Review Checks

The following invariants are enforced primarily through code review:

| Invariant | Review Focus |
|-----------|--------------|
| LIM-1.2 | Schema completeness for new fields |
| LIM-2.1 | Validation location in change context |
| LIM-2.2 | Import statements in changed files |
| LIM-2.5 | Layer-specific concepts in changed code |
| LIM-3.1 through LIM-3.7 | Import and dependency changes |
| LIM-4.2 | ADR presence for breaking changes |
| LIM-X.2 | Trust assumption documentation |
| LIM-X.3 | Side effect visibility |

Code review is the primary enforcement mechanism for structural and dependency invariants.

### Architectural Review Gates

The following invariants require architectural review beyond code-level inspection:

| Invariant | Review Trigger |
|-----------|----------------|
| LIM-1.1 | New external interface |
| LIM-1.3 | New type definitions |
| LIM-4.2 | Any breaking change |
| LIM-4.4 | Functionality removal |
| LIM-X.6 | Behavioral changes without ADR |

Architectural review gates apply to changes with cross-cutting impact.

### Documentation Requirements

The following invariants require specific documentation:

| Invariant | Required Documentation |
|-----------|----------------------|
| LIM-1.1 | Schema definition for all external structures |
| LIM-4.2 | ADR for breaking changes |
| LIM-4.4 | Deprecation notice and migration path |
| LIM-4.7 | Complete ADR with all sections |
| LIM-X.2 | Trust boundary documentation |
| LIM-X.6 | Decision record for behavioral decisions |

Documentation requirements are verified during review.

### Testing Expectations

The following invariants can be supported by automated testing:

| Invariant | Test Type |
|-----------|-----------|
| LIM-1.4 | Contract tests: schema vs implementation |
| LIM-1.5 | Boundary tests: unknown field rejection |
| LIM-4.3 | Regression tests: previous valid inputs still work |
| LIM-X.1 | Contract tests: specification-behavior alignment |
| LIM-X.5 | Determinism tests: same input produces same output |

Testing supplements but does not replace review-based enforcement.

### Manual vs Automated Enforcement

| Enforcement Type | Invariants |
|------------------|------------|
| Manual only | LIM-2.5, LIM-3.4, LIM-4.7, LIM-X.2, LIM-X.3 |
| Automatable | LIM-1.5, LIM-2.2, LIM-3.1, LIM-3.2, LIM-3.3, LIM-4.1 |
| Hybrid | LIM-1.2, LIM-1.4, LIM-4.3, LIM-X.1, LIM-X.5 |

Automation is preferred where practical. Manual enforcement remains necessary for semantic and contextual invariants.

---

## 9. Using Invariants in Practice

### During Feature Design

Before implementing a feature:

1. Identify which boundaries the feature crosses
2. Verify that data structures have protocol definitions (LIM-1.1)
3. Confirm validation will occur at boundaries (LIM-2.1)
4. Check that domain logic will not require infrastructure dependencies (LIM-3.1 through LIM-3.3)

Features that cannot be designed without violating invariants require architectural review before proceeding.

### During Refactoring

Before restructuring code:

1. Identify invariants that apply to the affected layers
2. Verify that layer boundaries are preserved after refactoring (LIM-2.2, LIM-2.5)
3. Confirm that domain isolation is maintained (LIM-3.1 through LIM-3.7)
4. Check that no behavioral changes occur (LIM-X.1)

Refactoring that would require violating invariants is not refactoring; it is redesign and requires explicit decision.

### During Incident Analysis

When investigating a failure:

1. Identify which invariants might have been violated
2. Check whether validation occurred at the expected boundary (LIM-2.1)
3. Verify that trust assumptions were documented (LIM-X.2)
4. Determine whether silent behavioral change occurred (LIM-X.1)

Many incidents trace to invariant violations. The mapping helps identify root causes.

### During Onboarding

New contributors should understand:

1. The Four Laws and their intent
2. The boundary structure of the system
3. Which invariants apply to their area of work
4. How to check invariant compliance during development

This document provides the reference for self-directed invariant verification.

---

## 10. Non-Goals and Misinterpretations

This document maps laws to invariants for enforcement. It does not provide guarantees beyond that scope.

### Does Not Replace Engineering Judgment

Invariants constrain what is architecturally valid. They do not determine what is correct, efficient, or appropriate for a given situation.

Invariant compliance is necessary but not sufficient for good engineering. Code that satisfies all invariants may still be poorly designed, inefficient, or wrong for the use case.

### Does Not Guarantee Correctness

Invariants detect structural and procedural violations. They do not verify that business logic is correct, that algorithms produce right answers, or that the system meets user needs.

A system with no invariant violations may still have bugs, performance problems, or usability issues.

### Does Not Eliminate Tradeoffs

Invariants define constraints. Within constraints, tradeoffs remain.

This document does not resolve questions like:
- Which design is better among valid options
- Whether a feature is worth the complexity
- How to balance competing requirements

Those decisions require judgment that invariants do not provide.

### Does Not Create New Invariants

This document derives invariants from the Four Laws and maps them to existing Architecture Invariants. It does not create new architectural constraints.

If a derived invariant appears to conflict with existing documentation, the existing Architecture Invariants document governs.

### Misinterpretation Patterns to Avoid

**Checklist mentality**: Treating invariant compliance as sufficient for approval. Compliance is necessary, not sufficient.

**Invariant avoidance**: Designing around invariants rather than within them. If a design requires violating invariants, the design is wrong.

**Literal interpretation without context**: Applying invariants without understanding their purpose. The laws provide context for why invariants exist.

**False precision**: Expecting invariants to resolve all ambiguity. Judgment is still required at the boundaries of invariant applicability.

---

## Relationship to Other Documents

This document provides the enforcement mapping from laws to invariants. Related documents provide:

- **Four Laws Protocol Driven Architecture** (`four-laws-protocol-architecture.md`): The laws this document maps from
- **Architecture Invariants** (`01-architecture-invariants.md`): The source of truth for INV-* definitions
- **Four Laws Application to Security** (`four-laws-application-security.md`): Security-specific law interpretation
- **API Boundaries** (`05-api-boundaries.md`): Boundary definitions where Law Two applies
- **ADR Index** (`09-decision-records/adr-index.md`): Where Law Four decisions are recorded

When this document and Architecture Invariants conflict on invariant definitions, Architecture Invariants governs. This document provides mapping and enforcement guidance, not new constraints.

---

*This document translates architectural laws into enforceable invariants. Use it to verify compliance during review, identify violations during incidents, and guide design toward architecturally sound solutions.*
