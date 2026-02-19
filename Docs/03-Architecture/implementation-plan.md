# Implementation Plan - Outcome Aligned

| | |
|------------|----------------------------------------------|
| **Project** | AI Code Collaboration Tool |
| **Status** | Draft v3 |
| **Purpose** | Outcome-aligned implementation plan with traceability to invariants, laws, and requirements |
| **Source** | Derived from architecture.md Roadmap |

---

## Executive Summary: Plan Update Rationale

### Version 3 Update (January 2026)

This plan is updated to address risks identified in the review of `02-system-architecture.md`. The newly drafted system architecture document is directionally correct but exhibits scope creep patterns that, if left uncorrected, will erode the authority boundary between architecture and requirements.

**Identified Risks**:

1. **Normative Drift**: Architectural overview contains statements that read as behavioral requirements rather than structural descriptions.
2. **Unanchored Constraints**: Architectural constraints are stated without reference to invariant IDs or authoritative requirements.
3. **Trust Language Overreach**: "Trusted zone" terminology implies environmental guarantees rather than validation-based authority.
4. **Policy Leakage**: Retry strategies, execution specifics, and security controls appear in architecture rather than requirements documents.
5. **Future Drift Vulnerability**: No mechanical rule prevents future architecture documents from introducing schemas, endpoints, or thresholds.

This update adds **Milestone 0A** as a focused remediation activity for `02-system-architecture.md` and strengthens drift prevention rules to cover all architecture documents permanently.

### Version 2 Context (Retained)

The original Milestone 0 addressed `architecture.md` containing specification-level detail. That work remains valid. Milestone 0A extends coverage to the new system architecture document.

---

## Documentation Spine (Authority Hierarchy)

The following hierarchy governs all project documentation. Higher-ranked documents constrain lower-ranked documents.

| Rank | Document Type | Authority Scope |
|------|---------------|-----------------|
| 1 | Architecture Invariants | Non-negotiable constraints |
| 2 | Architecture Design | System intent, boundaries, component relationships |
| 3 | Requirements (BRD, FRD, TRD, SRD) | Behavioral and technical commitments |
| 4 | Protocol Specifications | Schema definitions, API contracts (executable truth) |
| 5 | Implementation Plans | Execution sequence (changeable) |

**Rule**: Lower-ranked documents implement higher-ranked documents. They do not redefine them.

---

## Target Outcomes Reference

This plan must demonstrably achieve:

| # | Outcome |
|---|---------|
| 1 | Protocol authority is enforced |
| 2 | Architecture invariants are preserved |
| 3 | Four Laws of Protocol Driven Architecture are operationalized |
| 4 | Security responsibility boundaries are clear |
| 5 | No new requirements are introduced |
| 6 | Drift prevention is built in |
| 7 | Architectural authority boundaries are restored |
| 8 | Documentation spine is explicit and enforced |
| 9 | Architecture is reasserted as non-normative (v3) |
| 10 | Invariant referencing is enforced in architecture documents (v3) |
| 11 | Trust language is corrected to validation-based authority (v3) |
| 12 | Policy and implementation detail is stripped from architecture (v3) |
| 13 | Future drift is prevented by permanent governance rules (v3) |

---

## Milestone 0: Documentation Authority Restoration (REQUIRED)

**Purpose**: Restore proper authority boundaries by refactoring the Architecture Design Document to contain only intent, boundaries, and constraints—not specifications.

**Rationale**: The current `architecture.md` contains schema definitions, API endpoint specifications, storage layouts, execution policies, and security mitigations. These belong in protocol specifications, requirements documents, and implementation guides. This milestone corrects that overreach.

---

### Activity 0.1: Audit Architecture Document for Authority Violations

**Purpose**: Identify all content in `architecture.md` that belongs in other documents.

**Documents Touched**:
- `architecture.md` (read-only audit)

**Explicitly Allowed**:
- Identifying schema definitions embedded in architecture
- Identifying API contract details embedded in architecture
- Identifying storage implementation details embedded in architecture
- Identifying execution policy specifics embedded in architecture
- Identifying security mitigation specifics embedded in architecture

**Explicitly Forbidden**:
- Modifying any document
- Deleting content without replacement reference
- Introducing new requirements

**Deliverables**:
- Audit report listing each section with authority violation
- Mapping of each violation to its correct authoritative document

---

### Activity 0.2: Prune Schema Definitions from Architecture Document

**Purpose**: Remove schema field definitions from `architecture.md` and replace with references to protocol specifications.

**Documents Touched**:
- `architecture.md` (modify)
- `04-Protocol/schema-definitions-v1.md` (create or update)

**Explicitly Allowed**:
- Removing TypeScript/Zod schema snippets from architecture
- Adding reference statements (e.g., "See Protocol Specification for schema details")
- Preserving architectural intent statements about what schemas represent

**Explicitly Forbidden**:
- Deleting schema concepts without reference
- Adding new schema fields
- Changing schema semantics

**Deliverables**:
- `architecture.md` contains no schema field definitions
- All schema definitions exist in `04-Protocol/schema-definitions-v1.md`
- Architecture retains statements about schema purpose and role

---

### Activity 0.3: Prune API Contract Details from Architecture Document

**Purpose**: Remove endpoint specifications, request/response shapes, and HTTP status code mappings from `architecture.md`.

**Documents Touched**:
- `architecture.md` (modify)
- `api-contract-spec-v1.md` (verify completeness)

**Explicitly Allowed**:
- Removing endpoint tables with request/response details
- Removing HTTP status code mappings
- Adding reference to `api-contract-spec-v1.md`
- Preserving statements about API boundary role and validation philosophy

**Explicitly Forbidden**:
- Deleting API concepts without reference
- Adding new endpoints
- Changing endpoint semantics

**Deliverables**:
- `architecture.md` contains no endpoint specifications
- All endpoint specifications exist in `api-contract-spec-v1.md`
- Architecture retains statements about API boundary intent

---

### Activity 0.4: Prune Storage and Persistence Details from Architecture Document

**Purpose**: Remove repository interface definitions, storage layout specifications, and persistence implementation details from `architecture.md`.

**Documents Touched**:
- `architecture.md` (modify)
- `persistence-architecture.md` (create if needed)

**Explicitly Allowed**:
- Removing TypeScript interface definitions for repositories
- Removing storage path specifications
- Adding reference to persistence documentation
- Preserving statements about persistence abstraction philosophy

**Explicitly Forbidden**:
- Deleting persistence concepts without reference
- Specifying storage technology choices
- Adding implementation details

**Deliverables**:
- `architecture.md` contains no repository interfaces or storage paths
- Persistence details exist in appropriate specification documents
- Architecture retains statements about persistence boundary intent

---

### Activity 0.5: Prune Execution Policy Specifics from Architecture Document

**Purpose**: Remove command allowlist contents, timeout values, and execution environment details from `architecture.md`.

**Documents Touched**:
- `architecture.md` (modify)
- FRD or TRD (verify coverage)

**Explicitly Allowed**:
- Removing specific command names from allowlist examples
- Removing timeout values
- Removing sandbox configuration details
- Adding reference to requirements documents
- Preserving statements about command execution boundary intent

**Explicitly Forbidden**:
- Deleting command execution concept
- Specifying new execution rules
- Removing patch gating as an architectural concept

**Deliverables**:
- `architecture.md` contains no execution thresholds, commands, or checks
- Execution policy details exist in FRD/TRD/SRD
- Architecture retains patch gating as a concept with reference to requirements for specifics

---

### Activity 0.6: Prune Security Mitigation Specifics from Architecture Document

**Purpose**: Remove specific redaction patterns, key storage mechanisms, and threat mitigation implementations from `architecture.md`.

**Documents Touched**:
- `architecture.md` (modify)
- SRD (verify coverage)

**Explicitly Allowed**:
- Removing specific redaction regex patterns
- Removing key storage implementation details
- Adding reference to SRD
- Preserving statements about security boundary intent

**Explicitly Forbidden**:
- Deleting security concepts
- Weakening security requirements
- Adding new security rules

**Deliverables**:
- `architecture.md` contains no security implementation specifics
- Security mitigation details exist in SRD
- Architecture retains security boundary statements

---

### Activity 0.7: Add Architectural Authority Matrix

**Purpose**: Add explicit section to `architecture.md` declaring what the document governs and what it does not govern.

**Documents Touched**:
- `architecture.md` (add section)

**Explicitly Allowed**:
- Adding "Architectural Authority Matrix" section
- Declaring document scope boundaries
- Referencing authoritative documents for out-of-scope concerns

**Explicitly Forbidden**:
- Introducing new requirements
- Redefining authority hierarchy (that lives in `01-authority-and-traceability.md`)

**Deliverables**:
- `architecture.md` contains Architectural Authority Matrix section
- Matrix clearly states what architecture governs vs. delegates

**Authority Matrix Template**:

| Concern | Governed By Architecture | Authoritative Document |
|---------|--------------------------|------------------------|
| System boundaries and components | Yes | This document |
| Component responsibilities | Yes | This document |
| Data flow between components | Yes | This document |
| Schema field definitions | No | Protocol Specifications |
| API endpoint contracts | No | API Contract Spec |
| Execution thresholds and checks | No | FRD, TRD, SRD |
| Storage implementation | No | Persistence Architecture |
| Security controls | No | SRD |

---

### Activity 0.8: Establish Drift Prevention Rules

**Purpose**: Add governance rules that prevent future authority boundary violations.

**Documents Touched**:
- `00-architecture-index.md` (add rules)
- `01-authority-and-traceability.md` (verify alignment)

**Explicitly Allowed**:
- Adding rule: "Architecture documents shall not introduce new schemas"
- Adding rule: "Architecture documents shall not introduce new endpoints"
- Adding rule: "Architecture documents shall not specify execution thresholds"
- Adding review checkpoint requirement

**Explicitly Forbidden**:
- Introducing new requirements
- Changing authority hierarchy

**Deliverables**:
- Drift prevention rules documented in architecture index
- Review checkpoint defined for architecture document changes

**Drift Prevention Rules**:

1. Architecture documents shall not define schema fields. Schema authority belongs to Protocol Specifications.
2. Architecture documents shall not define API endpoints or response shapes. Endpoint authority belongs to API Contract Spec.
3. Architecture documents shall not specify execution thresholds, command lists, or check logic. Execution authority belongs to FRD, TRD, SRD.
4. Architecture document changes require review against these rules before merge.
5. Violations discovered post-merge require immediate corrective activity.

---

### Activity 0.9: Validation Checkpoint

**Purpose**: Verify Milestone 0 completion before proceeding to implementation.

**Documents Touched**:
- All documents modified in Milestone 0 (read-only verification)

**Explicitly Allowed**:
- Verifying `architecture.md` contains no schema definitions
- Verifying `architecture.md` contains no endpoint specifications
- Verifying `architecture.md` contains no execution specifics
- Verifying `architecture.md` contains no security implementation details
- Verifying Architectural Authority Matrix exists
- Verifying drift prevention rules exist

**Explicitly Forbidden**:
- Proceeding to Milestone 1 with violations present
- Waiving validation requirements

**Deliverables**:
- Validation checklist completed
- Sign-off recorded

**Validation Checklist**:

| Check | Pass/Fail |
|-------|-----------|
| No Zod/TypeScript schema definitions in architecture.md | |
| No endpoint tables with request/response shapes in architecture.md | |
| No repository interface definitions in architecture.md | |
| No timeout values or command lists in architecture.md | |
| No redaction patterns or key storage details in architecture.md | |
| Architectural Authority Matrix section present | |
| Drift prevention rules documented | |
| All pruned content has authoritative reference | |

---

## Milestone 0A: System Architecture Document Remediation (REQUIRED)

**Purpose**: Correct scope creep in `02-system-architecture.md` to ensure it remains a non-normative structural overview that does not introduce requirements, behavioral guarantees, or policy.

**Rationale**: The drafted system architecture document contains statements that could be interpreted as requirements, uses trust language that implies environmental guarantees, and states constraints without invariant references. These patterns violate the documentation spine hierarchy and risk authority erosion.

**Prerequisite**: Milestone 0 (architecture.md pruning) need not be complete, but both milestones must complete before Milestone 1 proceeds.

---

### Activity 0A.1: Reassert Non-Normative Status

**Purpose**: Ensure all statements in `02-system-architecture.md` are descriptive of structure, not prescriptive of behavior.

**Documents Affected**:
- `02-system-architecture.md` (modify)

**Allowed Changes**:
- Softening imperative statements to descriptive form
- Adding explicit disclaimers that behavioral specifics are defined elsewhere
- Replacing "must", "shall", "requires" with "is designed to", "is intended to", "delegates to"
- Adding parenthetical references to authoritative documents for any constraint mentioned

**Explicitly Forbidden**:
- Introducing new structural concepts not already present
- Removing architectural concepts entirely
- Changing the meaning of component boundaries
- Adding requirements language where none existed

**Deliverables**:
- All statements in `02-system-architecture.md` are descriptive, not prescriptive
- Document clearly states it does not define behavior, validation rules, or policies
- Reader cannot mistake any statement for a binding requirement

---

### Activity 0A.2: Enforce Invariant Referencing

**Purpose**: Ensure every architectural constraint stated in `02-system-architecture.md` either references an invariant ID or explicitly defers to a requirements document.

**Documents Affected**:
- `02-system-architecture.md` (modify)
- `01-architecture-invariants.md` (read-only reference)

**Allowed Changes**:
- Adding invariant ID references (e.g., "per INV-3") to constraint statements
- Adding document references (e.g., "as specified in artifact-lifecycle-requirements.md")
- Removing constraint language that has no traceable source
- Converting unsourced constraints to descriptive statements about intent

**Explicitly Forbidden**:
- Inventing new invariant IDs
- Creating new constraints not traceable to existing documents
- Modifying `01-architecture-invariants.md`
- Weakening existing invariants through restatement

**Deliverables**:
- Every constraint in Section 6 (Architectural Constraints) has an invariant reference or document reference
- No free-floating rules exist in the document
- Traceability audit can verify each constraint maps to authoritative source

---

### Activity 0A.3: Correct Trust Language

**Purpose**: Audit and revise all "trust" terminology to ensure it describes validation-based authority, not location-based or environmental guarantees.

**Documents Affected**:
- `02-system-architecture.md` (modify)

**Allowed Changes**:
- Replacing "Trusted Zone" with "Validated Zone" or "Orchestrator-Controlled Zone"
- Clarifying that trust derives from validation, not from component location
- Removing implications that storage, filesystem, or local environment are inherently trustworthy
- Adding explicit statements that authority derives from validation under orchestrator control
- Clarifying that "trusted inputs" means "inputs that have been validated", not "inputs assumed safe"

**Explicitly Forbidden**:
- Removing trust boundary concepts entirely
- Implying that any data source is trusted without validation
- Weakening the untrusted classification of model outputs
- Creating new trust categories not aligned with invariants

**Deliverables**:
- Section 4 (Boundary and Trust Model) uses validation-based language throughout
- No statement implies environmental or locational trust
- Authority is attributed to orchestration and validation, never to storage location
- "Semi-trusted" classification is either clarified or removed

---

### Activity 0A.4: Strip Policy and Implementation Detail

**Purpose**: Remove any execution policy, retry strategy, telemetry assumption, or implementation-specific language from `02-system-architecture.md`.

**Documents Affected**:
- `02-system-architecture.md` (modify)

**Allowed Changes**:
- Removing specific timeout values, retry counts, or threshold numbers
- Removing command allowlist contents or examples
- Removing telemetry or analytics assumptions
- Removing error recovery strategy specifics
- Replacing removed content with references to FRD, TRD, or SRD
- Preserving architectural concepts while removing implementation particulars

**Explicitly Forbidden**:
- Removing the concept of command gating (only remove specifics)
- Removing the concept of validation (only remove implementation details)
- Introducing new policy or implementation detail
- Adding content that belongs in requirements documents

**Deliverables**:
- `02-system-architecture.md` contains no threshold values
- `02-system-architecture.md` contains no command lists or allowlist contents
- `02-system-architecture.md` contains no retry or timeout specifics
- All removed specifics have references to authoritative documents

---

### Activity 0A.5: Strengthen Section 7 (Non-Responsibilities)

**Purpose**: Ensure the "What This Architecture Does Not Decide" section is complete and guards against future scope creep.

**Documents Affected**:
- `02-system-architecture.md` (modify)

**Allowed Changes**:
- Adding explicit exclusions for: schemas, endpoints, thresholds, execution rules, security controls
- Clarifying that architecture describes structure, not specification
- Adding statement that future expansion requires invariant review and traceability check

**Explicitly Forbidden**:
- Removing existing non-responsibility items
- Converting non-responsibilities into architecture scope
- Adding implementation guidance

**Deliverables**:
- Section 7 explicitly excludes: schema definitions, endpoint specifications, execution thresholds, security control implementations
- Section 7 includes forward-looking drift prevention statement

---

### Activity 0A.6: Validation Checkpoint for 02-system-architecture.md

**Purpose**: Verify all Milestone 0A activities are complete before proceeding.

**Documents Affected**:
- `02-system-architecture.md` (read-only verification)

**Allowed Changes**:
- Recording validation results
- Documenting any exceptions with justification

**Explicitly Forbidden**:
- Proceeding to Milestone 1 with violations present
- Waiving validation requirements without documented justification

**Deliverables**:
- Validation checklist completed and signed off

**Validation Checklist**:

| Check | Pass/Fail |
|-------|-----------|
| All statements are descriptive, not prescriptive | |
| No "must", "shall", "requires" without invariant reference | |
| Every constraint references an invariant ID or authoritative document | |
| No free-floating rules exist | |
| Trust language describes validation-based authority only | |
| No implication of environmental or locational trust | |
| No threshold values, retry counts, or timeout specifics | |
| No command lists or allowlist contents | |
| No security control implementations | |
| Section 7 excludes schemas, endpoints, thresholds, execution rules, security controls | |
| Forward-looking drift prevention statement present | |

---

## Milestone 0B: Permanent Drift Prevention Rules (REQUIRED)

**Purpose**: Establish permanent governance rules that prevent architecture documents from introducing specification-level content in the future.

**Rationale**: Milestones 0 and 0A correct existing documents. Milestone 0B ensures the problem does not recur.

---

### Activity 0B.1: Codify Architecture Document Constraints

**Purpose**: Add permanent rules to the architecture index governing what architecture documents may and may not contain.

**Documents Affected**:
- `00-architecture-index.md` (modify or create)
- `01-authority-and-traceability.md` (verify alignment)

**Allowed Changes**:
- Adding rule: Architecture documents shall not define schema fields or types
- Adding rule: Architecture documents shall not define API endpoints, paths, or response shapes
- Adding rule: Architecture documents shall not specify numeric thresholds (timeouts, limits, counts)
- Adding rule: Architecture documents shall not define execution rules or command allowlists
- Adding rule: Architecture documents shall not specify security controls or mitigation implementations
- Adding rule: Any constraint stated in architecture must reference an invariant ID or defer to a requirements document
- Adding rule: Expansion of architecture scope requires invariant review and explicit plan update

**Explicitly Forbidden**:
- Weakening existing governance rules
- Introducing new requirements through governance rules
- Changing the authority hierarchy

**Deliverables**:
- Permanent drift prevention rules documented in architecture index
- Rules are specific and auditable
- Review checkpoint defined for all architecture document changes

**Drift Prevention Rules (Final)**:

1. Architecture documents shall not define schema fields, types, or validation rules. Schema authority belongs exclusively to Protocol Specifications.

2. Architecture documents shall not define API endpoints, request/response shapes, or HTTP status codes. Endpoint authority belongs exclusively to API Contract Specifications.

3. Architecture documents shall not specify numeric thresholds including timeouts, retry counts, size limits, or rate limits. Threshold authority belongs to FRD, TRD, or SRD as appropriate.

4. Architecture documents shall not define execution rules, command allowlists, or sandbox configurations. Execution policy authority belongs to FRD and SRD.

5. Architecture documents shall not specify security controls, redaction patterns, key storage mechanisms, or threat mitigations. Security control authority belongs exclusively to SRD.

6. Any constraint stated in an architecture document must either reference an invariant ID from `01-architecture-invariants.md` or explicitly defer to a requirements document. Free-floating rules are prohibited.

7. Expansion of architecture document scope requires: (a) review against these rules, (b) traceability check against invariants, (c) explicit update to this plan documenting the expansion rationale.

8. Violations discovered post-merge require immediate corrective activity with the same rigor as Milestone 0A.

---

### Activity 0B.2: Final Governance Validation

**Purpose**: Verify all drift prevention mechanisms are in place before implementation proceeds.

**Documents Affected**:
- All architecture documents (read-only verification)
- Architecture index (read-only verification)

**Allowed Changes**:
- Recording validation results

**Explicitly Forbidden**:
- Proceeding to Milestone 1 without governance validation complete

**Deliverables**:
- Governance validation checklist completed

**Governance Validation Checklist**:

| Check | Pass/Fail |
|-------|-----------|
| Drift prevention rules documented in architecture index | |
| Rules cover: schemas, endpoints, thresholds, execution rules, security controls | |
| Invariant referencing requirement documented | |
| Expansion review process documented | |
| `architecture.md` complies with all rules | |
| `02-system-architecture.md` complies with all rules | |
| No authority duplication exists across documents | |

---

## Milestone 1: Protocol & Service Foundation

### Activity 1.1: Implement Protocol Package with Zod Schemas

**Intent**: Establish the protocol package as the single source of truth for artifact shape and validity.

**Deliverables**:
- `@ai-collab/protocol` package with Zod schemas
- BaseArtifact, Plan, Critique, Decision, Session schemas
- Exported TypeScript types derived from schemas
- Strict mode enabled (no unknown fields, no type coercion)

#### Outcome Alignment

- **Supported Outcomes**: 1, 2, 3, 6, 7
- **Architecture Invariants**: INV-1, INV-2, INV-3, INV-11, INV-12, INV-16
- **Four Laws Applied**: Law 1 (Protocol Supremacy)
- **Security Requirements**: SRD SR-5.1 (strict schema validation)
- **Verification Evidence**:
  - Schema tests reject missing required fields
  - Schema tests reject unknown fields
  - Schema tests reject type coercion attempts
  - `npm run typecheck` passes with zero errors
  - Contract tests verify deterministic validation (same input → same result)

---

### Activity 1.2: Implement Artifact Identity and Versioning

**Intent**: Ensure every artifact has stable identity and supports immutable versioning through explicit supersession.

**Deliverables**:
- `artifactId`, `artifactType`, `sessionId`, `version`, `supersedesVersion`, `createdAt` fields in all artifact schemas
- Validation that `supersedesVersion` references existing version when provided
- Rejection of duplicate `artifactId` + `version` combinations

#### Outcome Alignment

- **Supported Outcomes**: 1, 2, 3, 7
- **Architecture Invariants**: INV-3, INV-4, INV-5, INV-6
- **Four Laws Applied**: Law 2 (Artifact Immutability)
- **Security Requirements**: SRD SR-3.1 (artifact integrity)
- **Verification Evidence**:
  - Schema tests verify all identity fields are required
  - Tests verify version monotonicity enforcement
  - Tests verify duplicate rejection returns HTTP 409
  - No artifact update endpoints exist (negative test)

---

### Activity 1.3: Implement Reference Validation

**Intent**: Ensure all artifact references are explicit, complete, and resolvable at creation time.

**Deliverables**:
- Critique schema requires `targetArtifactId` and `targetVersion`
- Decision schema requires `consideredArtifacts` array with versioned references
- Reference resolution logic in application layer (not repository)
- Rejection of dangling references

#### Outcome Alignment

- **Supported Outcomes**: 1, 2, 3, 4, 7
- **Architecture Invariants**: INV-6, INV-7
- **Four Laws Applied**: Law 1 (Protocol Supremacy), Law 3 (Lifecycle Enforcement in Application)
- **Security Requirements**: SRD SR-3.2 (reference integrity)
- **Verification Evidence**:
  - Tests verify references include both `artifactId` and `version`
  - Tests verify unresolvable references return HTTP 400
  - Reference resolution occurs in application service, not repository (code review)

---

### Activity 1.4: Implement Session Lifecycle Management

**Intent**: Enforce session state rules centrally in the application layer, ensuring lifecycle semantics are not scattered across controllers or repositories.

**Deliverables**:
- Session schema with `state` field (`open` | `closed`)
- Application service enforces: artifacts only added to `open` sessions
- Application service enforces: only Decision with `closesSession: true` can close
- Closure is irreversible (no reopen capability)

#### Outcome Alignment

- **Supported Outcomes**: 2, 3, 4, 7
- **Architecture Invariants**: INV-7, INV-8, INV-9, INV-10
- **Four Laws Applied**: Law 3 (Lifecycle Enforcement Belongs to Application)
- **Security Requirements**: SRD SR-3.3 (session state protection)
- **Verification Evidence**:
  - Tests verify artifact creation to closed session returns HTTP 409
  - Tests verify only Decision can close session
  - Tests verify closure is irreversible
  - Lifecycle logic resides in application layer, not HTTP handlers or repositories (code review)
  - No `PATCH` or `PUT` endpoints for session state (negative test)

---

### Activity 1.5: Implement Service Endpoints

**Intent**: Expose HTTP endpoints that orchestrate application logic without containing business rules or directly accessing storage.

**Deliverables**:
- `POST /sessions` - create session
- `POST /artifacts/plan` - create plan artifact
- `POST /artifacts/critique` - create critique artifact
- `POST /artifacts/decision` - create decision artifact
- `GET /sessions/{sessionId}` - retrieve session
- `GET /sessions/{sessionId}/artifacts` - list artifacts
- `GET /artifacts/{artifactId}` - retrieve artifact
- `GET /health` - health check

#### Outcome Alignment

- **Supported Outcomes**: 2, 3, 4, 7
- **Architecture Invariants**: INV-10, INV-13, INV-14
- **Four Laws Applied**: Law 3 (HTTP handlers orchestrate), Law 4 (Infrastructure Is Replaceable)
- **Security Requirements**: SRD SR-8.1 (fail closed)
- **Verification Evidence**:
  - HTTP handlers call application services, not repositories directly (code review)
  - All endpoints validate input via protocol schemas before processing
  - Write endpoints return created artifact confirming read-your-writes (INV-14)
  - No business logic in route handlers (code review)

---

### Activity 1.6: Implement Repository Abstraction

**Intent**: Abstract persistence behind a port interface so storage can be replaced without affecting application or protocol behavior.

**Deliverables**:
- Repository port interface (TypeScript interface)
- In-memory repository implementation
- File-based repository implementation (planned)
- Application layer imports port interface, not concrete implementation

#### Outcome Alignment

- **Supported Outcomes**: 2, 3, 7
- **Architecture Invariants**: INV-13, INV-14
- **Four Laws Applied**: Law 4 (Infrastructure Is Replaceable)
- **Security Requirements**: Not Applicable
- **Verification Evidence**:
  - Tests pass with in-memory repository
  - Tests pass with file-based repository (same test suite)
  - Application code imports only port interface (static analysis or code review)
  - Repository does not contain validation or lifecycle logic (code review)

---

### Activity 1.7: Implement Error Handling

**Intent**: Ensure all failures are explicit, classified, and deterministic.

**Deliverables**:
- Validation errors return HTTP 400 with field-level details
- Lifecycle violations return HTTP 409
- Not found errors return HTTP 404
- Internal errors return HTTP 500
- Error response shape is stable and documented

#### Outcome Alignment

- **Supported Outcomes**: 1, 2, 6, 7
- **Architecture Invariants**: INV-11, INV-12
- **Four Laws Applied**: Law 1 (Protocol Supremacy - deterministic validation)
- **Security Requirements**: SRD SR-8.1 (fail closed)
- **Verification Evidence**:
  - Error response schema is defined in protocol package
  - Tests verify each error category maps to correct HTTP status
  - Tests verify same invalid input produces identical error response
  - No partial artifact creation on validation failure (tests)

---

### Activity 1.8: Implement Drift Prevention Controls

**Intent**: Establish mechanical controls that prevent silent contract drift.

**Deliverables**:
- Schema validation tests for all artifact types
- Contract tests that verify endpoint behavior matches protocol
- CI gate that fails on schema changes without version increment
- Strict mode in all Zod schemas (reject unknown fields)

#### Outcome Alignment

- **Supported Outcomes**: 1, 6, 8
- **Architecture Invariants**: INV-1, INV-12, INV-16
- **Four Laws Applied**: Law 1 (Protocol Supremacy)
- **Security Requirements**: SRD SR-5.1
- **Verification Evidence**:
  - CI pipeline includes schema validation tests
  - Contract tests exist for each endpoint
  - Adding a field without schema update causes test failure
  - Unknown fields in requests cause rejection (tests)

---

## Milestone 2: Extension Scaffold

### Activity 2.1: Create Extension Package Structure

**Intent**: Establish VS Code extension that displays artifacts without generating or deciding content.

**Deliverables**:
- `@ai-collab/extension` package scaffold
- Webview panel for artifact display
- Service client for API calls

#### Outcome Alignment

- **Supported Outcomes**: 2, 3, 5, 7
- **Architecture Invariants**: INV-1, INV-2
- **Four Laws Applied**: Law 1 (Extension does not interpret protocol)
- **Security Requirements**: Not Applicable
- **Verification Evidence**:
  - Extension displays artifacts as received (no transformation)
  - Extension does not call AI models directly
  - Extension does not enforce lifecycle rules (delegates to service)

---

### Activity 2.2: Render Artifacts in Panel

**Intent**: Display structured artifacts to users for review without altering content.

**Deliverables**:
- Artifact rendering components
- Session artifact listing
- Version history display

#### Outcome Alignment

- **Supported Outcomes**: 2, 5, 7
- **Architecture Invariants**: INV-4, INV-5
- **Four Laws Applied**: Law 2 (Display immutable records faithfully)
- **Security Requirements**: Not Applicable
- **Verification Evidence**:
  - Displayed artifact matches API response exactly
  - No edit capabilities for existing artifacts
  - Version display shows supersession chain

---

### Activity 2.3: Call Service Endpoints

**Intent**: Enable extension to interact with service through defined API contract.

**Deliverables**:
- HTTP client wrapper for service endpoints
- Error handling for service responses
- Loading states and user feedback

#### Outcome Alignment

- **Supported Outcomes**: 2, 4, 7
- **Architecture Invariants**: INV-10, INV-12
- **Four Laws Applied**: Law 4 (Transport is implementation detail)
- **Security Requirements**: Not Applicable
- **Verification Evidence**:
  - Extension uses documented API endpoints only
  - Extension handles all documented error codes
  - No direct storage access from extension

---

## Milestone 3: Patch Endpoint and Diff Preview

### Activity 3.1: Implement Patch Artifact Schema

**Intent**: Define Patch artifact type following protocol-first principles.

**Note on Patch Gating**: Patch gating remains an architectural concept—the principle that patches require verification before application. Specific gating thresholds, commands, and checks are defined in FRD and SRD, not in architecture.

**Deliverables**:
- Patch schema in protocol package
- Required reference to Decision artifact
- Unified diff content field
- Verification commands field

#### Outcome Alignment

- **Supported Outcomes**: 1, 2, 7
- **Architecture Invariants**: INV-1, INV-3, INV-6
- **Four Laws Applied**: Law 1 (Protocol Supremacy), Law 2 (Artifact Immutability)
- **Security Requirements**: SRD SR-3.1
- **Verification Evidence**:
  - Patch schema tests verify required fields
  - Patch must reference existing Decision
  - Patch is immutable once created

---

### Activity 3.2: Implement Patch Endpoint

**Intent**: Expose endpoint for creating Patch artifacts with full validation.

**Deliverables**:
- `POST /artifacts/patch` endpoint
- Reference validation to Decision artifact
- `GET /artifacts/{artifactId}` returns Patch artifacts

#### Outcome Alignment

- **Supported Outcomes**: 1, 2, 3, 7
- **Architecture Invariants**: INV-6, INV-10, INV-13
- **Four Laws Applied**: Law 1, Law 3, Law 4
- **Security Requirements**: Not Applicable
- **Verification Evidence**:
  - Tests verify Decision reference is validated
  - Tests verify Patch retrieval works
  - Handler delegates to application service

---

### Activity 3.3: Implement Diff Preview in Extension

**Intent**: Display proposed changes without applying them automatically.

**Deliverables**:
- Diff rendering component
- File-by-file change display
- Risk and verification command display

#### Outcome Alignment

- **Supported Outcomes**: 2, 5, 7
- **Architecture Invariants**: INV-4
- **Four Laws Applied**: Law 2 (Display without mutation)
- **Security Requirements**: Not Applicable
- **Verification Evidence**:
  - Preview does not modify files
  - User must explicitly apply changes

---

### Activity 3.4: Implement Patch Application

**Intent**: Allow user to apply patch with explicit confirmation.

**Deliverables**:
- Apply patch command
- Rollback capability
- Confirmation dialog

#### Outcome Alignment

- **Supported Outcomes**: 2, 5, 7
- **Architecture Invariants**: INV-4 (original artifact unchanged)
- **Four Laws Applied**: Law 2 (Patch artifact remains immutable; file changes are separate)
- **Security Requirements**: Not Applicable
- **Verification Evidence**:
  - Patch artifact is not modified after application
  - Application requires user confirmation
  - Rollback restores previous state

---

## Milestone 4: Command Runner

### Activity 4.1: Implement Allowlisted Command Execution

**Intent**: Execute only pre-approved commands to support verification without arbitrary code execution.

**Note**: Specific allowlist contents, timeout values, and sandbox configurations are defined in FRD, TRD, and SRD. This activity implements the mechanism; requirements define the policy.

**Deliverables**:
- Allowlist configuration mechanism
- Command execution service
- Output capture and storage

#### Outcome Alignment

- **Supported Outcomes**: 2, 4, 7
- **Architecture Invariants**: INV-1 (allowlist is protocol-defined behavior)
- **Four Laws Applied**: Law 1 (Allowlist defines permitted behavior)
- **Security Requirements**: SRD SR-5.2, SR-8.1 (payload limits, fail closed)
- **Verification Evidence**:
  - Non-allowlisted commands are rejected
  - Execution timeout is enforced per TRD specification
  - Output is captured deterministically

---

### Activity 4.2: Implement Run Results UI

**Intent**: Display command execution results in extension.

**Deliverables**:
- Run results panel
- Success/failure indicators
- Output display

#### Outcome Alignment

- **Supported Outcomes**: 2, 5, 7
- **Architecture Invariants**: INV-2 (results captured as structured data)
- **Four Laws Applied**: Law 1 (Results follow protocol)
- **Security Requirements**: Not Applicable
- **Verification Evidence**:
  - Results displayed match stored results
  - No results transformation in extension

---

### Activity 4.3: Decision Updates Based on Results

**Intent**: Allow new Decision versions based on verification outcomes using supersession model.

**Deliverables**:
- Decision creation with run results reference
- Supersession of prior Decision version

#### Outcome Alignment

- **Supported Outcomes**: 1, 2, 7
- **Architecture Invariants**: INV-4, INV-5, INV-6
- **Four Laws Applied**: Law 2 (Artifact Immutability - evolution by supersession)
- **Security Requirements**: Not Applicable
- **Verification Evidence**:
  - Original Decision remains unchanged
  - New Decision explicitly supersedes prior version
  - Run results are referenced, not embedded

---

## Milestone 5: Context and Prompts

### Activity 5.1: Context Retrieval Improvements

**Intent**: Improve context gathering while preserving protocol boundaries.

**Deliverables**:
- Enhanced context capture
- Redaction policy enforcement
- Context size limits

#### Outcome Alignment

- **Supported Outcomes**: 2, 4, 7
- **Architecture Invariants**: INV-2 (structured data capture)
- **Four Laws Applied**: Law 1 (Context follows protocol structure)
- **Security Requirements**: SRD SR-5.2 (payload limits)
- **Verification Evidence**:
  - Sensitive content is redacted per SRD policy
  - Context size limits are enforced per TRD specification
  - Context structure follows schema

---

### Activity 5.2: Prompt Template Versioning

**Intent**: Version prompt templates to enable deterministic behavior tracking.

**Deliverables**:
- Versioned prompt templates
- Template selection logic
- Template storage

#### Outcome Alignment

- **Supported Outcomes**: 1, 6, 8
- **Architecture Invariants**: INV-16 (no silent drift)
- **Four Laws Applied**: Law 1 (Protocol Supremacy - templates are protocol artifacts)
- **Security Requirements**: Not Applicable
- **Verification Evidence**:
  - Template version is recorded with artifact
  - Template changes require version increment
  - Same template version produces same prompt structure

---

### Activity 5.3: Evaluation Harness

**Intent**: Provide tooling to evaluate prompt effectiveness without changing protocol.

**Deliverables**:
- Evaluation framework
- Metrics collection
- Comparison tooling

#### Outcome Alignment

- **Supported Outcomes**: 5, 6, 8
- **Architecture Invariants**: INV-11 (deterministic evaluation)
- **Four Laws Applied**: Law 1 (Evaluation does not redefine protocol)
- **Security Requirements**: Not Applicable
- **Verification Evidence**:
  - Evaluation runs against stable protocol version
  - Results are reproducible
  - No protocol changes from evaluation findings without ADR

---

## Outcome Coverage Matrix

| Target Outcome | Supporting Activities |
|----------------|----------------------|
| 1. Protocol authority enforced | 1.1, 1.2, 1.3, 1.7, 1.8, 3.1, 3.2, 4.1, 4.3, 5.1, 5.2 |
| 2. Architecture invariants preserved | 0A.2, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 2.1, 2.2, 2.3, 3.1, 3.2, 3.3, 3.4, 4.1, 4.2, 4.3, 5.1 |
| 3. Four Laws operationalized | 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 2.1, 3.2 |
| 4. Security boundaries clear | 0A.3, 0A.4, 1.3, 1.4, 1.5, 2.3, 4.1, 5.1 |
| 5. No new requirements introduced | 0A.1, 0A.4, 2.1, 2.2, 3.3, 3.4, 4.2, 5.3 |
| 6. Drift prevention built in | 0A.5, 0B.1, 0B.2, 1.1, 1.7, 1.8, 5.2, 5.3 |
| 7. Architectural authority boundaries restored | 0.1–0.9, 0A.1–0A.6, 0B.1–0B.2, 1.1–1.8, 2.1–2.3, 3.1–3.4, 4.1–4.3, 5.1–5.3 |
| 8. Documentation spine explicit and enforced | 0.8, 0B.1, 1.8, 5.2, 5.3 |
| 9. Architecture reasserted as non-normative | 0A.1, 0A.2, 0A.5 |
| 10. Invariant referencing enforced | 0A.2, 0B.1 |
| 11. Trust language corrected | 0A.3 |
| 12. Policy and implementation detail stripped | 0A.4 |
| 13. Future drift prevented | 0A.5, 0B.1, 0B.2 |

---

## Completion Criteria

This plan is considered complete when all of the following are true:

### Milestone 0 Completion (Documentation Authority Restoration - architecture.md)
- [ ] `architecture.md` contains no schema field definitions
- [ ] `architecture.md` contains no API endpoint specifications
- [ ] `architecture.md` contains no repository interface definitions
- [ ] `architecture.md` contains no execution threshold values
- [ ] `architecture.md` contains no security implementation specifics
- [ ] `architecture.md` contains Architectural Authority Matrix section
- [ ] All pruned content has corresponding authoritative reference
- [ ] Validation checklist passed and signed off

### Milestone 0A Completion (System Architecture Remediation - 02-system-architecture.md)
- [ ] All statements in `02-system-architecture.md` are descriptive, not prescriptive
- [ ] No "must", "shall", "requires" appears without invariant reference
- [ ] Every constraint references an invariant ID or authoritative document
- [ ] No free-floating rules exist in the document
- [ ] Trust language describes validation-based authority only
- [ ] No implication of environmental or locational trust exists
- [ ] No threshold values, retry counts, or timeout specifics appear
- [ ] No command lists or allowlist contents appear
- [ ] No security control implementations appear
- [ ] Section 7 explicitly excludes schemas, endpoints, thresholds, execution rules, security controls
- [ ] Forward-looking drift prevention statement is present
- [ ] Validation checklist passed and signed off

### Milestone 0B Completion (Permanent Drift Prevention)
- [ ] Drift prevention rules documented in architecture index
- [ ] Rules cover: schemas, endpoints, thresholds, execution rules, security controls
- [ ] Invariant referencing requirement documented
- [ ] Expansion review process documented
- [ ] All architecture documents comply with drift prevention rules
- [ ] Governance validation checklist passed and signed off

### Milestone 1–5 Completion
- [ ] All activities completed with verification evidence recorded
- [ ] All tests pass
- [ ] No invariant violations detected
- [ ] No requirement drift detected
- [ ] Documentation spine hierarchy enforced throughout

### Governance Completion
- [ ] Architecture documents contain only structure, boundaries, and component relationships
- [ ] Architecture documents do not contain behavioral requirements or policies
- [ ] Protocol specifications contain all schema definitions
- [ ] API contract spec contains all endpoint specifications
- [ ] Requirements documents contain all behavioral commitments
- [ ] No authority duplication exists across documents
- [ ] Drift prevention rules are actively enforced

---

## Traceability Note

This plan implements requirements from:
- BRD (Business Requirements Document)
- FRD (Functional Requirements - FR-1 through FR-10)
- TRD (Technical Requirements)
- SRD (Security Requirements Document)
- ALR (Artifact Lifecycle Requirements)
- Architecture Invariants (INV-1 through INV-16)
- Four Laws of Protocol Driven Architecture

No new requirements have been introduced. All activities trace to existing governance artifacts.

---

**Created**: January 2026
**Last Updated**: January 2026
**Version**: 3.0
