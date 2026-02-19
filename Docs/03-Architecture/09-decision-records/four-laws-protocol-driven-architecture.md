# Four Laws of Protocol Driven Architecture

| | |
|------------|----------------------------------------------|
| **Status** | Authoritative |
| **Date** | January 2026 |
| **Purpose** | Define non-negotiable architectural laws governing protocol-driven design |

---

## 1. Protocol Driven Architecture Overview

Protocol Driven Architecture treats formally defined data contracts as the primary architectural artifacts. All system behavior derives from and is constrained by these protocols.

### What a Protocol Is

A protocol is a formal specification of data shape, validation rules, and semantic constraints that governs how information moves through the system. In this system, protocols are defined as Zod schemas in the `@ai-collab/protocol` package.

A protocol specifies:
- Required and optional fields
- Field types and constraints
- Structural relationships between entities
- Validation rules that must pass before data is accepted

A protocol does not specify:
- How data is stored
- How data is transmitted
- What frameworks process the data
- What user interfaces display the data

### Why Protocols Are First-Class Artifacts

Protocols are treated as first-class architectural artifacts because:

**Stability**: Protocols change less frequently than implementations. A protocol that is correct today remains correct regardless of framework changes, storage migrations, or UI redesigns.

**Contractual clarity**: Protocols define what is valid. When a protocol exists, there is no ambiguity about whether data is acceptable. Validation is deterministic.

**Independence**: Protocols are independent of any single implementation. Multiple implementations can conform to the same protocol. Implementations can be replaced without changing the protocol.

### Protocols vs Implementations

Protocols define what must be true. Implementations define how it becomes true.

| Concern | Protocol | Implementation |
|---------|----------|----------------|
| Data shape | Defines | Conforms to |
| Validation rules | Specifies | Enforces |
| Business meaning | Names and structures | Interprets and acts on |
| Persistence | Silent | Handles |
| Transport | Silent | Handles |
| User interface | Silent | Handles |

### Source of Truth

The protocol is the source of truth for data validity. Not the database schema. Not the API framework. Not the frontend types. Not the documentation.

When the protocol and any other artifact disagree, the protocol governs.

---

## 2. The Four Laws Summary

1. **Protocols Define Reality**: Nothing exists in the system unless it is representable in the protocol.

2. **Translation Happens at the Boundary**: Data crossing architectural boundaries must be translated to and validated against protocol types.

3. **Domain Logic Is Protocol Agnostic**: Domain logic operates on domain concepts, not protocol schemas or validation mechanics.

4. **Evolution Requires Explicit Decisions**: Protocol changes require deliberate architectural decisions, not incidental code changes.

---

## 3. Law One: Protocols Define Reality

### Statement

If something cannot be represented in the protocol, it does not exist as far as the system is concerned. The protocol is the complete and authoritative definition of valid data.

### What Must Be Defined by Protocol

- All artifact types (Plan, Critique, Decision)
- All artifact fields and their types
- All validation constraints (required fields, string formats, array minimums)
- All entity relationships (references between artifacts)
- All state enumerations (session states, finding categories, severities)
- All response envelopes (success and error shapes)

### What Must Not Exist Without a Protocol

- Fields that appear in storage but not in the protocol
- API responses that include data not defined in the protocol
- Internal data structures that bypass protocol validation
- Computed values returned to clients without protocol definition

### Protocol Violations

A protocol violation occurs when:

- Data enters the system without passing protocol validation
- Data exits the system in a shape not defined by the protocol
- Internal logic assumes fields or structures not in the protocol
- Storage contains data that would fail protocol validation

### Protocol Gaps vs Implementation Bugs

A **protocol gap** is when valid behavior cannot be represented because the protocol lacks the necessary definitions. Protocol gaps require protocol evolution.

An **implementation bug** is when the protocol is sufficient but the implementation fails to enforce it. Implementation bugs require code fixes.

When data is invalid, first determine whether the protocol is complete. If the protocol correctly rejects the data, the data is wrong. If the protocol cannot express valid data, the protocol has a gap.

---

## 4. Law Two: Translation Happens at the Boundary

### Statement

Data crossing an architectural boundary must be explicitly translated and validated. No raw external data may penetrate beyond the boundary layer. No internal representations may leak outward without translation.

### What Constitutes a Boundary

A boundary exists where trust, responsibility, or representation changes:

- **HTTP boundary**: Between external clients and the service
- **Provider boundary**: Between the service and external LLM providers
- **Storage boundary**: Between application logic and persistence mechanisms
- **Package boundary**: Between the protocol package and consuming packages

### Where Translation Is Required

**Inbound at HTTP boundary**: Raw JSON requests must be parsed and validated against protocol schemas before any processing.

**Outbound at HTTP boundary**: Internal data must be serialized into protocol-defined response envelopes.

**Inbound at provider boundary**: Raw provider responses must be validated and normalized to domain types.

**Outbound at provider boundary**: Requests to providers must be constructed from domain types, not passed through from HTTP.

**At storage boundary**: Data retrieved from storage must be validated. Data written to storage must be protocol-valid.

### What Is Forbidden to Cross Boundaries Untranslated

- Raw HTTP request bodies passed to application services
- Provider response objects passed to domain logic
- Database row objects used as domain entities
- Framework-specific types used in domain logic
- Protocol validation errors exposed as raw Zod errors

### Protocol Leakage

Protocol leakage occurs when protocol-specific concerns appear where they do not belong:

- Zod schemas imported into domain modules
- Validation error types in domain interfaces
- Schema refinement logic in application services
- Protocol version awareness in domain logic

Protocol validation happens at boundaries. After validation, data is trusted and protocol mechanics are invisible.

---

## 5. Law Three: Domain Logic Is Protocol Agnostic

### Statement

Domain logic operates on domain concepts using domain types. Domain logic must not import, reference, or depend on protocol schemas, validation libraries, or transport mechanisms.

### What Domain Logic May Depend On

- Domain types (which may be derived from protocol types at compile time)
- Domain interfaces (repositories, services)
- Domain error types
- Domain constants and enumerations
- Other domain modules

### What Domain Logic Must Never Reference

- Zod or any validation library
- Protocol schema definitions
- HTTP status codes or request/response types
- Provider SDKs or response types
- Storage libraries or query builders
- Serialization formats (JSON, etc.)

### How Protocols Influence Domain Behavior

Protocols influence domain behavior through type derivation, not runtime dependency:

1. Protocol schemas are defined in the protocol package
2. TypeScript types are inferred from schemas
3. Domain modules import types, not schemas
4. At runtime, domain logic operates on validated data with no awareness of how validation occurred

The protocol shapes the domain by defining what data can exist. The domain does not shape itself around the protocol's mechanics.

### Protocol Driven vs Protocol Coupled

**Protocol driven** (correct): Domain behavior is constrained by what the protocol allows. Domain types match protocol shapes. Domain logic trusts that incoming data is valid.

**Protocol coupled** (incorrect): Domain logic imports validation schemas. Domain methods call validation functions. Domain errors include validation details.

The distinction: Protocol driven means the protocol's constraints are baked into the type system. Protocol coupled means the protocol's mechanics are embedded in the code.

---

## 6. Law Four: Evolution Requires Explicit Decisions

### Statement

Protocol changes are architectural decisions. Every protocol modification must be deliberate, documented, and evaluated for compatibility impact. Silent protocol drift is forbidden.

### What Counts as Protocol Evolution

Any change to protocol schemas is evolution:

- Adding a new field (even optional)
- Removing a field
- Changing a field's type
- Changing validation constraints (string length, array size, enum values)
- Adding a new artifact type
- Modifying error code definitions
- Changing envelope structures

### When an ADR Is Required

An ADR is required when:

- A new artifact type is added
- A required field is added to an existing type
- A field is removed from an existing type
- Validation is tightened in ways that would reject previously valid data
- Breaking changes are made to any protocol element

An ADR may be deferred when:

- An optional field is added with a default value
- Validation is loosened (accepting more data than before)
- Documentation is clarified without changing behavior

Even when an ADR is deferred, the change must be reviewed for compatibility impact.

### Backward Compatibility Evaluation

Every protocol change must answer:

1. Will existing persisted data pass validation under the new protocol?
2. Will existing clients sending valid requests continue to work?
3. Will existing clients receiving valid responses continue to work?

If any answer is "no," the change is breaking and requires explicit handling.

### Silent Protocol Drift

Silent protocol drift occurs when:

- Fields are added without updating documentation
- Validation rules change without compatibility analysis
- Schema changes are merged without review
- Protocol and implementation diverge without detection

Silent drift is forbidden. All protocol changes must be visible in review, documented in commit messages, and evaluated for impact.

---

## 7. Violation Patterns and Anti-Patterns

### DTOs Used as Domain Models

**Pattern**: Data Transfer Objects from the HTTP layer are passed directly to domain logic and used as domain models.

**Danger**: Domain logic becomes coupled to HTTP representation. Changes to API shape require domain changes. Domain logic cannot be tested without HTTP context.

**Correct approach**: Translate DTOs to domain types at the HTTP boundary. Domain logic receives domain types.

### Framework Schemas Treated as Protocols

**Pattern**: ORM models, GraphQL types, or framework validation schemas are treated as the source of truth for data shape.

**Danger**: Protocol becomes coupled to framework. Changing frameworks requires redefining the protocol. Multiple frameworks may define conflicting "protocols."

**Correct approach**: Define protocols independently. Framework schemas derive from or conform to the protocol, not the reverse.

### Optional Fields Added Without Versioning Decisions

**Pattern**: Optional fields are added to protocols without considering what existing data or clients should do.

**Danger**: The meaning of absent fields becomes ambiguous. Clients may interpret absence differently. Data written before the field existed has undefined semantics.

**Correct approach**: Every new field must have defined semantics for absence. Document what absence means. Consider whether existing data should be migrated.

### Validation Logic in Domain Layer

**Pattern**: Domain services import Zod schemas and call validation methods internally.

**Danger**: Domain layer is coupled to validation library. Validation errors propagate through domain logic. Testing requires validation infrastructure.

**Correct approach**: Validation completes at the boundary. Domain logic receives validated data and trusts it.

### Provider Response Shapes in Application Logic

**Pattern**: Application services work directly with provider SDK response types.

**Danger**: Provider changes break application logic. Switching providers requires application changes. Provider-specific error handling spreads throughout the application.

**Correct approach**: Normalize provider responses to domain types at the provider boundary. Application logic sees only domain types.

### Protocol Changes Without Review

**Pattern**: Schema changes are merged as part of feature work without explicit review of protocol implications.

**Danger**: Compatibility breaks accumulate. Protocol documentation drifts from reality. Breaking changes are discovered in production.

**Correct approach**: Protocol changes are reviewed explicitly. Schema files have required reviewers or review checklists.

---

## 8. Enforcement Mechanisms

### Code Review Expectations

Reviewers must verify:

- Protocol changes are intentional and documented
- Boundary translation is explicit (no raw types crossing boundaries)
- Domain modules do not import protocol schemas or validation libraries
- New fields have defined semantics for absence
- Breaking changes are identified and handled

Reviewers may reject pull requests that violate the Four Laws regardless of whether the code "works."

### Architectural Review Triggers

Architectural review is required when:

- New artifact types are added
- Protocol packages are modified
- New boundaries are introduced
- Domain modules gain new dependencies

### Static and Procedural Checks

**Import restrictions**: Domain modules should not have import paths to protocol schema files. This can be verified through import linting or code review.

**Type checking**: Protocol types are derived from schemas. Type errors indicate protocol violations at compile time.

**Schema validation tests**: Protocol changes should include tests that verify validation behavior for edge cases.

### When a Violation Is Found

1. The pull request is blocked until the violation is resolved
2. The violation is documented for future reference
3. If the violation reveals a gap in enforcement, the enforcement mechanism is strengthened
4. If the violation reveals a gap in the protocol, protocol evolution is initiated

Violations are not negotiable. The resolution is either to fix the violation or to change the law through proper process (which requires an ADR).

---

## 9. Relationship to ADRs and Architecture Docs

### Relationship to ADRs

The Four Laws are foundational. ADRs operate within the constraints of the Four Laws.

An ADR may:
- Decide how a new protocol element is defined
- Decide how a boundary is implemented
- Decide how evolution is managed for a specific change

An ADR may not:
- Override or suspend a Law
- Permit violations "just this once"
- Redefine what constitutes a protocol

To change a Law, the Laws document itself must be revised through architectural governance.

### Relationship to API Boundary Documentation

API boundary documentation describes where boundaries exist and what crosses them. The Four Laws (specifically Law Two) govern how those crossings occur.

The API boundary document is descriptive. The Four Laws are prescriptive.

### Relationship to Persistence Architecture

Persistence architecture describes how data is stored. The Four Laws require that:

- Persisted data conforms to protocol (Law One)
- Storage access occurs at a boundary with proper translation (Law Two)
- Domain logic does not depend on storage mechanisms (Law Three)
- Storage schema changes align with protocol evolution (Law Four)

### Relationship to Extensibility Rules

Extensibility rules describe where the system can be extended. The Four Laws constrain how extensions are implemented:

- Extensions must define protocols for new data types (Law One)
- Extensions must respect existing boundaries (Law Two)
- Extensions must not couple domain logic to extension mechanics (Law Three)
- Extensions must follow evolution procedures (Law Four)

### Precedence

When conflicts exist:

1. Architecture Invariants take precedence over the Four Laws
2. The Four Laws take precedence over ADRs
3. ADRs take precedence over implementation convenience

If a Law conflicts with an Invariant, the Law must be revised or an exception must be documented in the Invariants.

---

## 10. Non-Goals and Misinterpretations

### What the Four Laws Do Not Attempt

**Replace good judgment**: The Laws provide constraints, not answers. Judgment is required to apply them. A design can comply with all Laws and still be poorly conceived.

**Eliminate tradeoffs**: The Laws do not remove the need to make tradeoffs. They constrain which tradeoffs are acceptable. Some good ideas may be rejected because they violate a Law.

**Prevent all refactoring**: The Laws permit refactoring that does not change protocols. Implementation can be restructured freely as long as boundaries are respected and protocols are unchanged.

**Guarantee correctness**: Protocol validity does not imply semantic correctness. Data can be protocol-valid and still wrong. The Laws ensure structural integrity, not logical correctness.

**Prescribe implementation details**: The Laws say nothing about programming languages, frameworks, file structures, or naming conventions. These are implementation concerns below the Laws' level of abstraction.

### Common Misinterpretations

**"We can't change the protocol"**: False. The protocol can change. Law Four requires that changes are explicit and deliberate, not that changes are forbidden.

**"Domain logic can't know about data shapes"**: False. Domain logic works with domain types that reflect protocol shapes. The prohibition is on importing protocol mechanics, not on having typed data.

**"Every field change needs an ADR"**: False. ADRs are required for significant changes. Minor additions with clear compatibility may be reviewed without a full ADR, though they still require compatibility evaluation.

**"Validation must happen everywhere"**: False. Validation happens at boundaries. After crossing a boundary, data is trusted. Redundant validation is unnecessary and couples layers.

**"The Laws apply to all code"**: The Laws apply to architectural boundaries and protocol concerns. Utility functions, algorithms, and local implementation details are not governed by the Laws unless they interact with boundaries or protocols.

---

## Maintenance

This document defines foundational architectural law. Changes to this document require:

1. Proposal with rationale
2. Review by architectural stakeholders
3. Explicit acceptance
4. Update to the ADR index if the change is significant

The Laws are not immutable, but they are stable. Changes should be rare and well-justified.

---

*Document Version: 1.0 | Last Updated: January 2026*
