# The Four Laws Applied to Security

| | |
|------------|----------------------------------------------|
| **Project** | AI Code Collaboration Tool |
| **Purpose** | Binding interpretation of the Four Laws through a security lens |
| **Status** | Draft v1 |
| **Authority** | Interpretive; defers to Four Laws doctrine and Architecture Invariants |

---

## 1. Security as a First Class Protocol Concern

Security is not a cross-cutting concern layered on top of application behavior. Security is protocol-defined behavior. The Four Laws demand that all meaningful system behavior be expressible, enforceable, and traceable through protocol constructs. Security behavior is no exception.

### What Security Behavior Must Be Expressed in Protocols

The following security-relevant behaviors must be declared in protocol definitions:

- What data shapes are valid at each boundary
- What fields are required versus optional
- What reference relationships are permitted
- What state transitions are allowed
- What operations are valid in each state

If a security property cannot be expressed as a protocol constraint, the property cannot be reliably enforced.

### Why Implicit Trust Is Forbidden

Implicit trust creates security vulnerabilities that cannot be audited, tested, or reasoned about. When trust is implicit:

- There is no specification to verify against
- There is no contract to test
- There is no documentation to review
- There is no mechanism for enforcement

The Four Laws require explicit declaration because explicit declaration enables verification. Security properties that exist only in developer assumptions are not security properties—they are accidents waiting to fail.

### How Protocol Gaps Become Security Vulnerabilities

A protocol gap is a behavior that occurs in implementation but is not specified in the protocol. Every protocol gap is a potential security vulnerability because:

- Unspecified behavior cannot be validated
- Unspecified behavior varies between implementations
- Unspecified behavior is not covered by contract tests
- Unspecified behavior creates attack surface that is invisible to architectural review

When the protocol does not specify how unknown fields are handled, implementations may accept them. When the protocol does not specify how malformed input is handled, implementations may coerce it. When the protocol does not specify session state requirements, implementations may skip enforcement.

Protocol gaps become security gaps. The Four Laws close protocol gaps by requiring all behavior to be declared.

---

## 2. Law One Applied to Security: Protocols Define Trust

Law One states that the protocol is the product and no layer may reinterpret, relax, or extend protocol rules. Applied to security, this means trust assumptions are protocol constructs that must be explicit and enforceable.

### What Trust Assumptions Must Be Explicit

The following trust assumptions must be declared:

**Input trust**: The protocol must specify what constitutes valid input. Unknown fields, missing fields, type mismatches, and constraint violations must have defined handling. "Accepted if not explicitly rejected" is forbidden.

**Actor trust**: The protocol must specify what actors are trusted for what operations. If authentication or authorization exists, the trust boundaries must be declared. If they do not exist, the assumption of universal trust within network boundaries must be documented.

**Data trust**: The protocol must specify what data is trusted for what purposes. Artifact content is untrusted data that passes through the system. Provider responses are untrusted until validated. Client-provided identifiers are untrusted until verified.

**Boundary trust**: The protocol must specify what validation occurs at each boundary. If validation is deferred, the deferral must be explicit. If validation is delegated, the delegation must be documented.

### What Security Behavior Must Be Declared in Protocol

The protocol must declare:

- Schema validation rules for all input types
- Rejection behavior for invalid input
- Error response shapes that do not leak internal details
- Field-level constraints that prevent injection or overflow
- State machine rules that prevent invalid transitions
- Reference validation rules that prevent spoofing

Security behavior that is implemented but not declared in the protocol is not reliably present. It exists only accidentally and may disappear in refactoring.

### What Security Decisions Are Invalid If Undocumented

The following security decisions are invalid if they exist only in implementation:

- Accepting input that does not match the schema
- Allowing operations that the protocol does not define
- Trusting data that crosses a boundary without validation
- Permitting state transitions that are not in the state machine
- Granting access based on properties not in the protocol

If a security decision is correct, it can be documented. If it cannot be documented, it is likely incorrect.

### How Unknown Trust Is Handled

When the trust status of an actor, input, or data source is unknown, the system must treat it as untrusted. There is no default trust. Unknown trust is the same as no trust.

This means:

- Input from unknown sources is validated before use
- Actors without documented trust status cannot perform privileged operations
- Data without provenance is not used in security-relevant decisions

Unknown trust is resolved by validation, not by assumption.

---

## 3. Law Two Applied to Security: Trust Is Enforced at Boundaries

Law Two states that artifacts are immutable facts and change occurs only by supersession. The application of Law Two to security concerns the enforcement of trust at well-defined boundaries. Trust is not inherited, carried forward, or assumed. Trust is established at boundaries and reset when boundaries are crossed.

### Where Validation Must Occur

Validation must occur at the point where data enters a trust domain:

**External boundary (HTTP entry point)**: All client input must be validated against protocol schemas before any processing. Validation failure must result in immediate rejection. No partial processing occurs.

**Provider boundary (LLM adapter)**: All provider responses must be validated against expected schemas before use. Provider responses are untrusted until validated. Validation failure must result in rejection and error propagation.

**Internal boundaries (layer transitions)**: Data crossing from transport to application must be structurally validated. Data crossing from application to domain must satisfy business preconditions. Data crossing from domain to infrastructure must conform to storage contracts.

### Where Trust Must Be Reset or Re-Evaluated

Trust does not persist across boundary crossings. Each boundary requires its own validation:

- Data validated at the HTTP boundary is structurally trusted but not semantically trusted. Application-level validation must still occur.
- Data validated by the application is trusted for business rules but not for storage constraints. Repository-level validation must still occur.
- Data returned from storage is trusted for structure but not for current applicability. Session state and reference validity must be re-evaluated.

Trust established in one context does not transfer to another context. A session ID that was valid when an artifact was created must be re-validated when another artifact references it.

### What Must Never Cross a Boundary Unvalidated

The following must never cross any trust boundary without validation:

- Client-provided input of any kind
- Provider responses of any kind
- Identifiers used to retrieve or reference data
- State indicators used to make authorization decisions
- Content that will be included in downstream operations

No data is exempt from validation. Convenience does not override security.

### Transitive Trust Is Forbidden

Transitive trust occurs when Component A trusts Component B because Component C trusts Component B. This is forbidden.

Each component must establish its own trust relationship with the data it processes. The fact that an HTTP handler validated input does not mean the application service may skip validation. The fact that an application service approved an operation does not mean the repository may assume the operation is valid.

Trust is verified at each boundary. Trust is not passed along.

---

## 4. Law Three Applied to Security: Domain Logic Is Trust Agnostic

Law Three states that lifecycle rules are enforced centrally in the application layer. Applied to security, this means domain logic operates on validated data and does not make security decisions. Security policy is enforced at boundaries, and domain logic executes within those boundaries without knowledge of how boundaries were enforced.

### What Domain Logic Must Assume About Input

Domain logic must assume:

- Input has been structurally validated by the boundary
- Input conforms to the types declared in the protocol
- Required fields are present
- Constraints declared in schemas have been enforced

Domain logic may assume structural validity because boundary validation is mandatory. Domain logic must not assume semantic validity beyond what the protocol declares.

### What Domain Logic Must Never Assume About Identity, Roles, or Origin

Domain logic must not assume:

- The identity of the actor performing the operation
- The role or permission level of the actor
- The origin of the request (trusted network, internal process, external client)
- The authentication status of the actor
- The authorization status of the operation

Domain logic receives validated data. It does not receive security context. If domain logic requires security context, that context must be passed explicitly as validated data, not inferred from the call stack or ambient state.

### How Security Decisions Influence Domain Behavior Indirectly

Security decisions are made at boundaries. Those decisions manifest as:

- Whether the operation proceeds at all (rejected requests never reach domain logic)
- What data is passed to domain logic (only validated data crosses the boundary)
- What operations are available (unavailable operations are not exposed)

Domain logic sees the result of security decisions. It does not make security decisions. An artifact creation operation either receives valid, authorized input or it does not execute. The domain logic that creates the artifact does not check authorization—that check happened at the boundary.

### How Security Policy Is Injected Without Coupling

Security policy is injected through:

**Boundary enforcement**: The boundary layer applies security policy before invoking domain logic. Domain logic is unaware that policy was applied.

**Data shaping**: Security policy determines what data crosses the boundary. If a field should not be visible, it is not included. Domain logic does not filter—it receives only what it should see.

**Operation availability**: Security policy determines what operations are exposed. If an operation is forbidden, it is not callable. Domain logic does not check permissions—forbidden operations are not invoked.

Domain logic is coupled to the protocol. Security policy is coupled to boundaries. The two do not mix.

---

## 5. Law Four Applied to Security: Security Changes Require Explicit Decisions

Law Four states that persistence and transport are implementation details. The application of Law Four to security concerns the evolution of security properties over time. Security changes must be explicit, documented, and subject to review. Silent changes to security properties are forbidden.

### What Counts as a Security-Relevant Change

A change is security-relevant if it affects:

- Trust boundaries (adding, removing, or moving a boundary)
- Validation rules (changing what input is accepted or rejected)
- Authorization scope (changing what operations are permitted)
- Data exposure (changing what data is visible or logged)
- Error handling (changing what information is revealed in errors)
- State machine transitions (changing what state changes are valid)
- Reference relationships (changing what references are permitted)
- Session lifecycle (changing when sessions open or close)

Changes to infrastructure that preserve security properties are not security-relevant. Changing the storage backend while maintaining the same validation and access rules is not a security change.

### When an ADR Is Required

An Architecture Decision Record is required when:

- A trust boundary is added, removed, or relocated
- Validation rules are relaxed (made less strict)
- A new category of actor is granted trust
- Data that was not exposed becomes exposed
- Error messages are changed to include more detail
- A security constraint documented elsewhere is modified

An ADR is not required when:

- Validation rules are tightened (made more strict)
- Error messages are changed to include less detail
- Implementation changes preserve documented security properties

The threshold is whether the change affects the security contract. Contract-preserving changes do not require ADRs. Contract-changing changes do.

### How Backward Compatibility Is Evaluated for Security Changes

Backward compatibility for security changes is evaluated differently than for functional changes:

**Relaxation is breaking**: Making validation less strict is a breaking change even if it accepts a superset of previous input. Clients may depend on rejection of certain input.

**Tightening is non-breaking**: Making validation more strict may break clients that sent invalid input, but those clients were already violating the contract.

**Exposure is breaking**: Exposing data that was previously hidden is a breaking change. Consumers may have designed around the absence of that data.

**Redaction is non-breaking**: Hiding data that was previously exposed is generally non-breaking unless documented contracts depend on that data.

Security changes are evaluated based on whether they weaken security properties, not whether they change visible behavior.

### Silent Weakening of Security Constraints Is Forbidden

The following are forbidden:

- Removing validation without documenting the removal
- Accepting previously rejected input without a decision record
- Exposing previously hidden data without review
- Logging previously redacted information without approval
- Extending trust to previously untrusted actors without documentation

Silent weakening creates security debt that is invisible in audits and reviews. It creates vulnerabilities that cannot be found by examining specifications because the specification does not reflect reality.

All security weakening must be intentional, documented, and approved. Accidental weakening is a defect.

---

## 6. Common Security Violation Patterns

The following patterns violate the Four Laws when they appear in security contexts.

### Trusting UI-Validated Input

**Pattern**: Client performs validation. Server accepts input because client validated it.

**Violation**: Law One (implicit trust) and Law Two (validation at wrong boundary). The client is outside the trust boundary. Client validation is a user experience feature, not a security control.

**Correct approach**: Server validates all input at the HTTP boundary regardless of client behavior.

### Authorization Checks in Controllers

**Pattern**: HTTP controller checks if user is authorized before calling application service.

**Violation**: Law Three (domain logic is trust agnostic). Authorization is a security decision that belongs at the boundary, but the controller is transport—it should not contain business logic including security business logic.

**Correct approach**: Authorization is checked by middleware or boundary guards before the controller is invoked. The controller only orchestrates; it does not decide.

### Logging Sensitive Data

**Pattern**: Request bodies or artifact content are logged for debugging.

**Violation**: Law One (protocol gaps become vulnerabilities). The protocol does not specify that sensitive data will be logged. Logging creates exposure that is not declared.

**Correct approach**: Logging redacts sensitive content. What is logged is documented. Logs contain identifiers and metadata, not content.

### Reusing Tokens Across Trust Boundaries

**Pattern**: A token validated at one boundary is passed to another boundary and trusted without re-validation.

**Violation**: Law Two (trust is enforced at boundaries, transitive trust is forbidden). Each boundary must establish its own trust.

**Correct approach**: Each boundary validates tokens independently. Token validity at Boundary A does not imply validity at Boundary B.

### Inferring Authorization from Data Presence

**Pattern**: A user can access a session because they know the session ID. Possession of the identifier implies authorization.

**Violation**: Law One (trust assumptions must be explicit). The trust assumption that identifier knowledge grants access must be documented. If it is not documented, it is not a valid security property.

**Correct approach**: Either document that identifier knowledge grants access (capability-based security) or implement access control independent of identifier knowledge.

### Schema Coercion

**Pattern**: Input that does not match the schema is coerced to fit. Strings become numbers. Missing fields get defaults.

**Violation**: Law One (protocol defines truth) and Law Two (validation at boundary). Coercion changes the meaning of input. The protocol specifies types; implementations must not override.

**Correct approach**: Strict validation. Type mismatches are rejected. Missing required fields are rejected. Defaults are declared in the protocol, not invented by implementations.

### Deferred Validation

**Pattern**: Input is accepted at the boundary and validated later, deeper in the call stack.

**Violation**: Law Two (trust is enforced at boundaries). Validation after the boundary means invalid data crossed the boundary.

**Correct approach**: All validation occurs at the boundary. Data that crosses the boundary is valid.

### Exception Details in Error Responses

**Pattern**: When an error occurs, the exception message or stack trace is included in the HTTP response.

**Violation**: Law One (protocol gaps become vulnerabilities). The protocol does not specify that internal details will be exposed. Exposure of internal state is a data leak.

**Correct approach**: Error responses contain documented error codes and messages. Internal details are logged but not returned.

---

## 7. Enforcement and Review Expectations

Compliance with the Four Laws for security is enforced through review processes and architectural gates.

### Code Review Red Flags

The following patterns require security-focused review:

- Validation logic that appears after the boundary layer
- Trust assumptions that are not documented in specifications
- Error handling that includes exception details
- Logging statements that include request or response bodies
- Authorization checks embedded in domain logic
- Data crossing boundaries without explicit validation
- New fields added to error responses

Reviewers must trace security-relevant code to its specification. If the specification does not exist, the code should not exist.

### Architectural Review Triggers

The following changes trigger architectural review with security focus:

- New API endpoints
- New boundary definitions
- Changes to validation schemas
- Changes to error response shapes
- New external integrations (providers, storage backends)
- Changes to session or artifact lifecycle
- Changes to logging or observability

Architectural review verifies that security properties are preserved and documented.

### Required Documentation Artifacts

Security-relevant changes must produce:

- Updated protocol specifications reflecting the change
- ADR if the change affects trust boundaries or relaxes constraints
- Updated trust boundary documentation if boundaries change
- Test cases demonstrating enforcement of security properties

Documentation is not optional. Undocumented security behavior is not reliable security behavior.

### When a Violation Is Discovered

When a Four Laws security violation is discovered:

1. The violation is documented with its location and nature
2. The violation is classified (protocol gap, boundary bypass, unauthorized trust, etc.)
3. A fix is designed that addresses the root cause, not symptoms
4. The fix is reviewed for completeness
5. Tests are added to prevent regression
6. Documentation is updated if the violation revealed a specification gap

Violations are not patched silently. The discovery, analysis, and resolution are recorded.

---

## 8. Relationship to Other Security Artifacts

This document interprets the Four Laws for security. It does not replace other security documentation.

### Security and Trust Boundaries Documentation

The Security and Trust Boundaries document (`08-security-and-trust-boundaries.md`) defines specific trust relationships, validation locations, and security gaps for this system.

**Relationship**: This document provides the principles. That document provides the specifics. When applying the Four Laws to a security question, consult both documents.

**Precedence**: If this document and the trust boundaries document conflict, the trust boundaries document governs for system-specific details. This document governs for interpretation of the Four Laws.

### API Boundary Rules

The API Boundaries document (`05-api-boundaries.md`) defines where boundaries exist and what validation occurs at each.

**Relationship**: API boundary rules implement Law Two for this system. Validation locations defined there are authoritative.

**Precedence**: Boundary definitions in the API boundaries document govern. This document does not override those definitions.

### Observability and Logging Policies

The Observability document (`09-observability.md`) defines what is logged and what is redacted.

**Relationship**: Logging policies implement Law One requirements for data exposure. Redaction requirements defined there are authoritative.

**Precedence**: Observability policies govern logging behavior. This document provides the rationale for why redaction matters.

### Architecture Decision Records

ADRs document decisions that change architectural properties including security properties.

**Relationship**: Law Four requires ADRs for security-relevant changes. The ADR template and index define how decisions are recorded.

**Precedence**: Specific ADRs govern the decisions they document. This document governs when an ADR is required.

### Hierarchy of Authority

1. Architecture Invariants (highest authority)
2. Four Laws Protocol Driven Architecture doctrine
3. This document (Four Laws Application to Security)
4. Domain-specific documentation (trust boundaries, API boundaries, observability)
5. Implementation code (lowest authority)

When documents conflict, higher-authority documents govern. Implementation must conform to documentation, not the reverse.

---

## 9. Non-Goals and Misuse Prevention

This document defines how the Four Laws apply to security. It does not provide comprehensive security guidance.

### This Document Does Not Replace Threat Modeling

The Four Laws provide architectural discipline. They do not identify threats specific to a deployment context, user population, or attack surface.

Threat modeling remains necessary to:

- Identify attack vectors specific to this system
- Prioritize security investments
- Design mitigations for identified threats
- Evaluate residual risk

The Four Laws ensure that mitigations are architecturally sound. They do not determine what mitigations are needed.

### This Document Does Not Guarantee Security

Following the Four Laws reduces the attack surface created by architectural violations. It does not eliminate all attack surface.

Systems that perfectly comply with the Four Laws may still have:

- Implementation bugs in validation logic
- Logic errors in business rules
- Vulnerabilities in dependencies
- Misconfigurations in deployment
- Flaws in protocol design itself

The Four Laws are necessary but not sufficient for security.

### This Document Does Not Remove the Need for Expert Review

Architectural discipline supports security but does not replace security expertise.

Security experts are still needed to:

- Design authentication and authorization schemes
- Evaluate cryptographic requirements
- Assess compliance with regulatory requirements
- Perform penetration testing
- Review for domain-specific vulnerabilities

The Four Laws make security review more effective by ensuring there is a specification to review against.

### Misuse Patterns to Avoid

**Compliance theater**: Documenting trust boundaries without enforcing them. Documentation is not security; enforcement is security.

**False confidence**: Assuming compliance with the Four Laws means the system is secure. The laws prevent one category of vulnerability, not all categories.

**Rigidity**: Refusing to make security improvements because they are not in the protocol. The protocol should be updated to reflect necessary security properties.

**Abstraction**: Discussing security in terms of laws and principles without implementing specific controls. Principles guide implementation; they do not replace it.

The Four Laws are a tool. Like all tools, they can be misused. Use them to inform security decisions, not to avoid making them.

---

## Relationship to Other Documents

This document provides the binding interpretation of the Four Laws for security contexts.

Related documents:

- **Four Laws Protocol Driven Architecture** (`four-laws-protocol-architecture.md`): The doctrine this document interprets
- **Architecture Invariants** (`01-architecture-invariants.md`): The constraints that enforce the Four Laws
- **Security and Trust Boundaries** (`08-security-and-trust-boundaries.md`): System-specific security architecture
- **API Boundaries** (`05-api-boundaries.md`): Boundary definitions and validation rules
- **Observability** (`09-observability.md`): Logging and data exposure policies
- **Security Requirements** (`/Docs/02-Requirements/security-requirements.md`): Security requirements and threat model

This document bridges the Four Laws doctrine and security implementation. It makes architectural law applicable to security decisions.

---

*This document defines how the Four Laws of Protocol Driven Architecture apply to security. Security failures should be traceable to law violations. When a security issue is discovered, ask: which law was violated, and how can the architecture prevent similar violations?*
