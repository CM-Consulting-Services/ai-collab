# Work Breakdown Structure

| | |
|------------|----------------------------------------------|
| **Project** | AI Code Collaboration Tool |
| **Purpose** | Executable work package decomposition of the approved development plan |
| **Status** | Active |
| **Authority** | Derived from dev-plan-ms001.md; constrained by RTM and Architecture Invariants |

---

## 1. WBS Overview

### Scope

This Work Breakdown Structure decomposes the approved development plan into executable work packages. Each work package represents a discrete unit of work with defined outputs, verification hooks, and traceability to requirements.

### How to Use This Document

This WBS is used to:

- Identify discrete work units for planning and assignment
- Verify that all development plan scope is covered by work packages
- Trace work packages to requirements via RTM links
- Define completion criteria for objective verification
- Identify dependencies between work packages

### What This Document Is Not

This WBS is not:

- A status tracker or progress report
- A sprint plan or iteration schedule
- A task list with effort estimates
- A Jira export or backlog tool substitute

### Deliverables and Evidence

WBS items produce deliverables and evidence, not just code. Every work package must specify:

- Primary outputs (artifacts, documents, modules, tests)
- Verification evidence (how completion is objectively confirmed)
- Completion criteria (what must be true for the package to be considered done)

Work packages without defined outputs and verification are incomplete specifications.

---

## 2. WBS Numbering Rules

### Format Definition

The WBS uses a three-level hierarchical numbering system:

**Level 1 (X.0)**: Development phase alignment. Corresponds to phases defined in dev-plan-ms001.md.

**Level 2 (X.Y)**: Capability grouping within a phase. Groups related work packages by functional area or concern.

**Level 3 (X.Y.Z)**: Work package. The smallest tracked unit of work. All execution tracking occurs at Level 3.

### Numbering Conventions

- Level 1 numbers are integers followed by .0 (e.g., 1.0, 2.0)
- Level 2 numbers are phase.group (e.g., 1.1, 1.2)
- Level 3 numbers are phase.group.package (e.g., 1.1.1, 1.1.2)
- Cross-cutting work uses Level 1 identifier 0.0

### Tracking Rule

Level 3 is the smallest tracked unit. Work below Level 3 is implementation detail and is not tracked in this WBS.

---

## 3. WBS by Development Phase

---

### Phase 0: Protocol Foundation

**Phase Objective**: Establish the protocol contracts that govern all subsequent implementation. Define schemas, error contracts, and response envelopes before any application code exists.

**Entry Criteria Summary**: Architecture Invariants approved. Four Laws approved. BRD, FRD, TRD, SRD stable.

**Exit Criteria Summary**: All artifact schemas implemented and tested. Session schema implemented. Error schemas implemented. Protocol index complete. Zero schema validation ambiguities.

#### 0.1 Protocol Governance

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 0.1.1 | Protocol Index Creation | Create the authoritative protocol index documenting all protocol categories, governance rules, and schema inventory. | Protocol index document; protocol ID registry | INV-1, INV-16 | None | Document review checklist; protocol ID uniqueness verification | Protocol index exists with all categories defined; no duplicate protocol IDs |
| 0.1.2 | Versioning Rules Definition | Define versioning and evolution rules governing protocol changes, compatibility boundaries, and deprecation policies. | Versioning and evolution document | INV-15, INV-16 | 0.1.1 | Document review checklist; compatibility rule clarity verification | Versioning rules document complete; breaking vs compatible changes defined |
| 0.1.3 | Schema Governance Rules | Define schema governance rules including required vs optional field rules, default value rules, and prohibited patterns. | Schema governance section in schema definitions document | INV-1, INV-12, TR-6.1 | 0.1.1 | Governance rule completeness check | All governance rules documented; prohibited patterns enumerated |

#### 0.2 Common Primitives and Enumerations

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 0.2.1 | Primitive Type Schemas | Define common primitive type schemas: UUID, ISO datetime, non-empty string. | common.ts schema file; primitive type exports | INV-1, INV-12, TR-3.1 | 0.1.3 | Schema unit tests; type validation tests | All primitive schemas pass validation tests; exports available |
| 0.2.2 | Enumeration Schemas | Define enumeration schemas: ArtifactType (plan, critique, decision), SessionState (open, closed). | common.ts enumeration definitions | INV-1, FR-3, TR-3.1 | 0.2.1 | Enumeration validation tests | All enumerations defined; invalid values rejected |
| 0.2.3 | Reference Type Schemas | Define reference type schemas: ModelRef (vendor, name, version), ArtifactRef (artifactId, version). | common.ts reference type definitions | INV-6, FR-3, TR-3.4 | 0.2.1 | Reference schema validation tests | Reference types defined; incomplete references rejected |

#### 0.3 Error and Response Schemas

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 0.3.1 | Error Body Schema | Define error body schema with errorCode, message, and optional details fields. | ErrorBody schema; error code enumeration | INV-12, INV-14, TR-7.1, TR-7.2, SR-8.1 | 0.2.1 | Error schema validation tests; required field tests | Error body schema complete; required fields enforced |
| 0.3.2 | Response Envelope Schemas | Define success envelope (OkEnvelope) and error envelope (ErrEnvelope) with discriminator field. | OkEnvelope schema; ErrEnvelope schema | INV-12, TR-7.2, FR-8 | 0.3.1 | Envelope validation tests; discriminator tests | Both envelopes defined; ok field discriminates correctly |
| 0.3.3 | Error Code Registry | Define stable error codes: VALIDATION_ERROR, NOT_FOUND, CONFLICT, INTERNAL_ERROR. Document client expectations. | Error code definitions; error code documentation | INV-14, TR-7.1, FR-8, SR-8.1 | 0.3.1 | Error code completeness check; documentation review | All error codes defined; HTTP status mappings documented |

#### 0.4 Artifact Base Schema

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 0.4.1 | Artifact Base Fields | Define artifact base schema with identity fields: artifactId, artifactType, sessionId, version, createdAt, model. | artifact-base.ts schema file | INV-3, INV-4, FR-3, TR-3.1 | 0.2.3 | Base field validation tests | All identity fields defined; required fields enforced |
| 0.4.2 | Artifact Version Fields | Define version-related fields: supersedesVersion with conditional requirement (required for version 2+, absent for version 1). | artifact-base.ts version refinements | INV-5, FR-3, TR-3.3 | 0.4.1 | Version refinement tests; conditional validation tests | Supersession validation enforced; version 1 rejects supersedesVersion |
| 0.4.3 | Artifact Optional Fields | Define optional artifact fields: tags array, metadata map. | artifact-base.ts optional field definitions | FR-3 | 0.4.1 | Optional field handling tests | Optional fields accepted; defaults applied correctly |

#### 0.5 Plan Artifact Schema

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 0.5.1 | Plan Required Fields | Define Plan artifact required fields: problemSummary, hypotheses array. | plan.ts schema file; PlanArtifact type | BC-1, FR-4, TR-3.1, INV-1 | 0.4.3 | Plan schema validation tests | Plan schema complete; required fields enforced |
| 0.5.2 | Hypothesis Structure | Define hypothesis structure: id, statement, falsification object (test, expectedIfTrue, expectedIfFalse). | PlanHypothesis type definition | BC-1, FR-4 | 0.5.1 | Hypothesis validation tests; falsification structure tests | Hypothesis structure complete; at least one hypothesis required |
| 0.5.3 | Plan Optional Fields | Define Plan optional fields: assumptions, unknowns, steps array with step structure. | PlanStep type; optional field definitions | BC-1, FR-4 | 0.5.1 | Optional field tests; step structure tests | Optional fields defined; defaults applied |

#### 0.6 Critique Artifact Schema

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 0.6.1 | Critique Required Fields | Define Critique artifact required fields: target (ArtifactRef), summary, findings array. | critique.ts schema file; CritiqueArtifact type | BC-1, BC-3, FR-5, TR-3.4, INV-6 | 0.4.3, 0.2.3 | Critique schema validation tests | Critique schema complete; target reference required |
| 0.6.2 | Finding Structure | Define finding structure: id, category enumeration, statement. Optional: evidence, recommendation, severity. | CritiqueFinding type; FindingCategory enumeration | BC-1, FR-5 | 0.6.1 | Finding validation tests; category enumeration tests | Finding structure complete; at least one finding required |

#### 0.7 Decision Artifact Schema

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 0.7.1 | Decision Required Fields | Define Decision artifact required fields: decision statement, rationale, considered array (ArtifactRef array). | decision.ts schema file; DecisionArtifact type | BC-1, BC-3, FR-6, TR-3.4, INV-6, INV-9 | 0.4.3, 0.2.3 | Decision schema validation tests | Decision schema complete; considered array required |
| 0.7.2 | Session Closure Field | Define closesSession optional boolean field with default false. Document session closure semantics. | closesSession field definition; closure documentation | FR-6, FR-10, TR-4.3, INV-8, INV-9 | 0.7.1 | Closure field tests; default value tests | Closure field defined; default is false |

#### 0.8 Session Schema

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 0.8.1 | Session Required Fields | Define Session schema required fields: sessionId, state (SessionState), createdAt. | session.ts schema file; Session type | BC-4, FR-2, TR-4.1, INV-7 | 0.2.2 | Session schema validation tests | Session schema complete; required fields enforced |
| 0.8.2 | Session State Validation | Define state-dependent validation: closedAt required when state is closed, absent when state is open. | Session refinement with state-dependent fields | FR-2, FR-10, TR-4.2, INV-8 | 0.8.1 | State-dependent validation tests | closedAt constraint enforced; invalid combinations rejected |

#### 0.9 Schema Integration

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 0.9.1 | Artifact Union Schema | Define discriminated union of all artifact types using artifactType discriminator. | index.ts with Artifact union type | INV-1, FR-3 | 0.5.3, 0.6.2, 0.7.2 | Union type validation tests; discriminator tests | Artifact union correctly discriminates by type |
| 0.9.2 | Protocol Package Exports | Configure protocol package exports; ensure all schemas and types are accessible to consumers. | Package index.ts; type exports | INV-13, TR-6.2 | 0.9.1, 0.8.2, 0.3.2 | Import resolution tests; type availability tests | All types exported; no missing exports |
| 0.9.3 | Schema Definition Documentation | Update schema definitions document with complete human-readable schema reference. | Updated schema definitions document | INV-16 | 0.9.2 | Documentation completeness review | All schemas documented; document matches implementation |

---

### Phase 1: Collaboration Context Management

**Phase Objective**: Deliver the ability to create and manage bounded collaboration contexts (sessions) that contain artifacts. Establish the persistence abstraction.

**Entry Criteria Summary**: Phase 0 complete. Session schema validated. Error envelope schema validated.

**Exit Criteria Summary**: Sessions creatable and retrievable via API. Session state enforced. Repository abstraction in place. In-memory implementation passes tests.

#### 1.1 Repository Abstraction

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 1.1.1 | Repository Interface Definition | Define repository port interface for session operations: create, retrieve, update state. | Repository interface definition; port types | INV-13, INV-14, TR-8.1, TR-8.2 | 0.9.2 | Interface completeness review | Repository interface defined; all session operations covered |
| 1.1.2 | In-Memory Session Repository | Implement in-memory repository for sessions. Support create, retrieve, and state update. | In-memory repository implementation | TR-8.1, TR-8.2 | 1.1.1 | Repository unit tests; CRUD operation tests | In-memory repository passes all operation tests |
| 1.1.3 | Repository Error Handling | Define repository-level error handling: not found, conflict. Map to application-level errors. | Repository error types; error mapping | TR-7.1, INV-14 | 1.1.1 | Error handling tests | Repository errors correctly mapped; error types defined |

#### 1.2 Session Application Service

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 1.2.1 | Session Creation Service | Implement application service for session creation. Generate session ID, set initial state to open. | Session creation service function | BC-4, FR-2, TR-4.1, INV-7, INV-10 | 1.1.2 | Service unit tests; session creation tests | Sessions created with unique ID and open state |
| 1.2.2 | Session Retrieval Service | Implement application service for session retrieval by ID. | Session retrieval service function | FR-2, TR-5.1, INV-14 | 1.1.2 | Retrieval tests; not found handling tests | Sessions retrievable; not found returns correct error |
| 1.2.3 | Session State Enforcement | Implement write gate logic: reject artifact writes to closed sessions. Prepare hook for artifact creation. | State enforcement logic; write gate function | FR-10, TR-4.2, INV-8, SR-3.3 | 1.2.1 | State enforcement tests; closed session rejection tests | Closed sessions reject writes with conflict error |

#### 1.3 Session API Endpoints

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 1.3.1 | Session Creation Endpoint | Implement POST /sessions endpoint. Validate input, invoke service, return session in envelope. | Session creation route handler | FR-2, TR-5.1, INV-10 | 1.2.1, 0.3.2 | Endpoint integration tests; response envelope tests | Endpoint returns session with state in OkEnvelope |
| 1.3.2 | Session Retrieval Endpoint | Implement GET /sessions/{sessionId} endpoint. Return session or 404. | Session retrieval route handler | FR-2, TR-5.1, INV-10 | 1.2.2 | Endpoint integration tests; 404 handling tests | Endpoint returns session or NOT_FOUND error |
| 1.3.3 | Health Endpoint | Implement GET /health endpoint. Return service status. | Health check route handler | FR-1, TR-5.1 | None | Health endpoint test | Endpoint returns 200 with status ok |

---

### Phase 2: Structured Reasoning Capture

**Phase Objective**: Deliver the ability to create and store structured reasoning artifacts (Plan, Critique, Decision) within sessions.

**Entry Criteria Summary**: Phase 1 complete. Artifact schemas validated. Session lifecycle enforcement operational.

**Exit Criteria Summary**: Plan, Critique, Decision artifacts creatable. Schema validation rejects invalid artifacts. Reference validation operational. Session closure via Decision operational.

#### 2.1 Artifact Repository Extension

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 2.1.1 | Artifact Repository Interface | Extend repository interface for artifact operations: create, retrieve by ID, check existence. | Artifact repository interface extension | INV-13, TR-8.1 | 1.1.1 | Interface completeness review | Artifact operations defined in repository interface |
| 2.1.2 | In-Memory Artifact Repository | Implement in-memory repository for artifacts. Support create and retrieve operations. | In-memory artifact repository implementation | TR-8.1, TR-8.2 | 2.1.1 | Repository unit tests | Artifact repository passes all operation tests |
| 2.1.3 | Artifact Immutability Enforcement | Implement immutability constraint: reject overwrites of existing artifactId + version combinations. | Immutability check in repository | INV-4, TR-3.2, SR-3.1 | 2.1.2 | Immutability tests; duplicate rejection tests | Duplicate submissions rejected with conflict error |

#### 2.2 Reference Validation

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 2.2.1 | Reference Resolution Service | Implement service to resolve artifact references. Verify referenced artifacts exist at specified versions. | Reference resolution function | INV-6, TR-3.4, SR-3.2 | 2.1.2 | Reference resolution tests; missing reference tests | References resolve or return error; dangling references rejected |
| 2.2.2 | Cross-Session Reference Prevention | Implement validation preventing references to artifacts in different sessions. | Cross-session validation logic | INV-6, INV-7, TR-3.4, SR-3.2 | 2.2.1 | Cross-session reference tests | Cross-session references rejected with validation error |

#### 2.3 Plan Artifact Creation

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 2.3.1 | Plan Creation Service | Implement application service for Plan creation. Validate schema, check session state, persist artifact. | Plan creation service function | BC-1, FR-4, INV-1, INV-3, INV-12 | 1.2.3, 2.1.3 | Plan creation tests; validation tests | Valid plans created; invalid plans rejected |
| 2.3.2 | Plan Creation Endpoint | Implement POST /artifacts/plan endpoint. Validate input, invoke service, return artifact in envelope. | Plan creation route handler | FR-4, TR-5.1, INV-10 | 2.3.1 | Endpoint integration tests | Endpoint creates plan and returns in OkEnvelope |

#### 2.4 Critique Artifact Creation

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 2.4.1 | Critique Creation Service | Implement application service for Critique creation. Validate schema, resolve target reference, check session state. | Critique creation service function | BC-1, BC-3, FR-5, INV-1, INV-6, INV-12 | 2.2.2, 2.1.3 | Critique creation tests; target validation tests | Valid critiques created; invalid target rejected |
| 2.4.2 | Critique Creation Endpoint | Implement POST /artifacts/critique endpoint. Validate input, invoke service, return artifact in envelope. | Critique creation route handler | FR-5, TR-5.1, INV-10 | 2.4.1 | Endpoint integration tests | Endpoint creates critique and returns in OkEnvelope |

#### 2.5 Decision Artifact Creation

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 2.5.1 | Decision Creation Service | Implement application service for Decision creation. Validate schema, resolve considered references, check session state. | Decision creation service function | BC-1, BC-3, FR-6, INV-1, INV-6, INV-12 | 2.2.2, 2.1.3 | Decision creation tests; reference validation tests | Valid decisions created; invalid references rejected |
| 2.5.2 | Session Closure Logic | Implement session closure triggered by Decision with closesSession=true. Atomic with decision creation. | Session closure integration in decision service | FR-6, FR-10, TR-4.3, INV-8, INV-9, SR-3.3 | 2.5.1, 1.2.3 | Session closure tests; atomicity tests | Decision with closesSession closes session atomically |
| 2.5.3 | Decision Creation Endpoint | Implement POST /artifacts/decision endpoint. Validate input, invoke service, return artifact in envelope. | Decision creation route handler | FR-6, TR-5.1, INV-10 | 2.5.2 | Endpoint integration tests | Endpoint creates decision and returns in OkEnvelope |

---

### Phase 3: Reasoning Evolution

**Phase Objective**: Deliver the ability to evolve artifacts through explicit versioning and supersession.

**Entry Criteria Summary**: Phase 2 complete. Artifact creation endpoints operational. Immutability enforcement verified.

**Exit Criteria Summary**: Artifacts creatable at version 2+. SupersedesVersion validation enforced. Linear chain validation prevents branching. Version conflicts rejected.

#### 3.1 Version Validation

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 3.1.1 | Prior Version Existence Check | Implement validation that supersedesVersion references an existing version of the same artifact. | Prior version validation function | INV-5, INV-6, TR-3.3 | 2.1.2 | Prior version tests; missing version rejection tests | Missing prior versions rejected with validation error |
| 3.1.2 | Linear Chain Enforcement | Implement validation preventing version branching. Each version can only be superseded once. | Linear chain validation function | INV-5, TR-3.3 | 3.1.1 | Branching rejection tests | Branching attempts rejected with conflict error |
| 3.1.3 | Version Conflict Detection | Implement detection of duplicate version submissions. Reject if artifactId + version already exists. | Version conflict check integration | INV-4, TR-3.2 | 2.1.3 | Duplicate version tests | Duplicate versions rejected with conflict error |

#### 3.2 Versioned Artifact Creation

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 3.2.1 | Plan Version Creation | Extend Plan creation to support version 2+ with supersedesVersion validation. | Plan version creation support | BC-2, FR-3, INV-5 | 2.3.1, 3.1.2 | Plan versioning tests | Plan versions created with valid supersession |
| 3.2.2 | Critique Version Creation | Extend Critique creation to support version 2+ with supersedesVersion validation. | Critique version creation support | BC-2, FR-3, INV-5 | 2.4.1, 3.1.2 | Critique versioning tests | Critique versions created with valid supersession |
| 3.2.3 | Decision Version Creation | Extend Decision creation to support version 2+ with supersedesVersion validation. | Decision version creation support | BC-2, FR-3, INV-5 | 2.5.1, 3.1.2 | Decision versioning tests | Decision versions created with valid supersession |

---

### Phase 4: Decision Traceability and Audit Readiness

**Phase Objective**: Deliver the ability to retrieve artifacts and trace decisions back to supporting analyses.

**Entry Criteria Summary**: Phase 3 complete. Artifact versioning operational. Repository abstraction supports retrieval.

**Exit Criteria Summary**: Artifacts retrievable by ID. Specific versions retrievable. Session artifacts listable. Observability logging operational.

#### 4.1 Artifact Retrieval

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 4.1.1 | Latest Version Retrieval Service | Implement service to retrieve latest version of an artifact by ID. | Latest version retrieval function | BC-3, BC-5, FR-9, INV-14 | 2.1.2, 3.2.3 | Latest version retrieval tests | Latest version returned; not found handled |
| 4.1.2 | Specific Version Retrieval Service | Implement service to retrieve specific version of an artifact by ID and version number. | Specific version retrieval function | BC-3, BC-5, FR-9 | 2.1.2 | Specific version tests; version not found tests | Specific version returned; missing version handled |
| 4.1.3 | Artifact Retrieval Endpoints | Implement GET /artifacts/{artifactId} and GET /artifacts/{artifactId}/versions/{version} endpoints. | Artifact retrieval route handlers | FR-9, TR-5.1, INV-10 | 4.1.1, 4.1.2 | Endpoint integration tests | Endpoints return artifacts in OkEnvelope |

#### 4.2 Session Artifact Listing

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 4.2.1 | Session Artifacts Query Service | Implement service to list all artifacts in a session, ordered by creation time. | Session artifacts listing function | BC-5, FR-9 | 2.1.2 | Listing tests; ordering tests | Artifacts listed in creation order |
| 4.2.2 | Session Artifacts Endpoint | Implement GET /sessions/{sessionId}/artifacts endpoint. Return artifacts or 404 for missing session. | Session artifacts route handler | FR-9, TR-5.1, INV-10 | 4.2.1 | Endpoint integration tests | Endpoint returns artifact list in OkEnvelope |

#### 4.3 Observability Implementation

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 4.3.1 | Structured Logging Setup | Implement structured logging infrastructure. Define log entry format with sessionId, artifactId, artifactType. | Logging infrastructure; log format definition | NFR-2, TR-9.1, SR-7.1 | None | Log format verification; field presence tests | Logs include required fields; format is consistent |
| 4.3.2 | Artifact Operation Logging | Add logging to artifact creation operations. Log creation attempts, successes, and failures. | Artifact operation log statements | NFR-2, TR-9.1, SR-7.1 | 4.3.1, 2.3.2, 2.4.2, 2.5.3 | Log output verification | Artifact operations produce structured logs |
| 4.3.3 | Session Operation Logging | Add logging to session operations. Log creation, closure, and validation failures. | Session operation log statements | NFR-2, TR-9.1, SR-7.1 | 4.3.1, 1.3.1, 2.5.2 | Log output verification | Session operations produce structured logs |

---

### Phase 5: Persistence Hardening

**Phase Objective**: Transition from in-memory persistence to durable file-based persistence without changing application behavior.

**Entry Criteria Summary**: Phase 4 complete. Repository interface stable. In-memory implementation fully tested.

**Exit Criteria Summary**: File-based persistence operational. All tests pass with file-based implementation. Application code unchanged. Data survives restart.

#### 5.1 File-Based Repository

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 5.1.1 | File Storage Design | Design file storage structure for sessions and artifacts. Define directory layout and file formats. | File storage design document | TR-8.1, TR-8.2, INV-13 | 4.2.2 | Design review | Storage structure documented; format defined |
| 5.1.2 | File-Based Session Repository | Implement file-based repository for sessions. Same interface as in-memory. | File-based session repository | TR-8.1, TR-8.2 | 5.1.1, 1.1.1 | Repository tests with file storage | Session repository passes all tests with file storage |
| 5.1.3 | File-Based Artifact Repository | Implement file-based repository for artifacts. Same interface as in-memory. | File-based artifact repository | TR-8.1, TR-8.2 | 5.1.1, 2.1.1 | Repository tests with file storage | Artifact repository passes all tests with file storage |

#### 5.2 Durability Verification

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 5.2.1 | Restart Survival Tests | Verify data survives service restart. Create data, restart, verify retrieval. | Restart survival test suite | INV-14, SR-3.1 | 5.1.2, 5.1.3 | Restart tests pass | Data persists across service restarts |
| 5.2.2 | Write Integrity Verification | Verify partial write handling. Ensure incomplete writes do not corrupt storage. | Write integrity tests | SR-3.1 | 5.1.2, 5.1.3 | Integrity tests pass | Partial writes do not cause corruption |
| 5.2.3 | Repository Swap Verification | Verify application behavior is identical with file-based vs in-memory storage. | Behavior equivalence test suite | TR-8.2, INV-13 | 5.1.2, 5.1.3 | All existing tests pass with both implementations | No behavior change when swapping implementations |

---

## 4. Cross-Cutting Work Packages

These work packages span multiple phases and enforce system-wide concerns.

### 0.X Cross-Cutting Concerns

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 0.X.1 | Protocol Governance Enforcement | Establish enforcement mechanisms for protocol governance. Define how protocol changes are tracked and verified. | Protocol governance checklist; change tracking process | INV-1, INV-16 | 0.1.2 | Governance process review | Governance process documented and operational |
| 0.X.2 | Fail-Closed Behavior Enforcement | Verify fail-closed behavior across all validation points. Ensure partial success is never permitted. | Fail-closed verification checklist | INV-12, SR-8.1, TR-6.1 | 0.3.1 | Fail-closed behavior tests | All validation points reject invalid input; no partial success |
| 0.X.3 | Error Shape Consistency | Verify all error responses conform to error envelope schema. No error responses bypass envelope. | Error shape verification tests | INV-12, TR-7.2, FR-8 | 0.3.2 | Error response conformance tests | All errors use ErrEnvelope; errorCode always present |
| 0.X.4 | Security Boundary Enforcement | Verify security boundaries at API ingress. Schema validation occurs before any processing. | Security boundary verification | SR-5.1, INV-12 | 2.3.2, 2.4.2, 2.5.3 | Boundary enforcement tests | Validation precedes all business logic |
| 0.X.5 | Determinism Verification | Verify endpoint determinism. Same input produces same validation and error outcomes. | Determinism test suite | INV-11, TR-5.2, NFR-1 | 4.1.3, 4.2.2 | Repeated request tests | Identical requests produce identical responses |
| 0.X.6 | Provider Boundary Normalization | Document provider boundary rules even though no inference is performed. Define normalized request and response shapes for future provider adapters. | Provider boundary specification document | INV-2, TR-2.2 | 0.1.1 | Specification review | Provider boundary rules documented; no inference in service |
| 0.X.7 | API Contract Compliance | Verify all endpoints conform to API Contract Specification v1. Document any deviations as issues. | API contract compliance report | TR-5.1, INV-10 | 4.1.3, 4.2.2 | Contract compliance tests | All endpoints match contract specification |

---

## 5. WBS Quality Gates

Quality gates are checklists applied at the end of each phase to verify completion before proceeding.

### Gate 0: Protocol Foundation Complete

**Required Artifacts**:
- Protocol index document complete
- Schema definitions document complete
- Versioning and evolution document complete
- All schema files implemented in protocol package
- Protocol package exports configured

**Required Verification Evidence**:
- All schema unit tests pass
- Schema validation rejects invalid inputs
- Type exports resolve correctly
- Documentation matches implementation

**Architecture Invariant Checks**:
- INV-1: All behavior representable in schema
- INV-12: Unknown fields rejected
- INV-16: No undocumented schema behavior

**ADR Requirements**:
- None required unless deviations from architecture documents

---

### Gate 1: Collaboration Context Complete

**Required Artifacts**:
- Repository interface defined
- In-memory session repository implemented
- Session application service implemented
- Session API endpoints implemented
- Health endpoint implemented

**Required Verification Evidence**:
- Session creation tests pass
- Session retrieval tests pass
- Session state enforcement tests pass
- Health endpoint returns 200
- Error responses use envelope

**Architecture Invariant Checks**:
- INV-7: Sessions created successfully
- INV-8: Closed sessions reject writes
- INV-10: Handlers orchestrate only
- INV-13: No direct storage access from handlers
- INV-14: Created sessions retrievable

**ADR Requirements**:
- ADR required if repository interface deviates from expected pattern

---

### Gate 2: Structured Reasoning Complete

**Required Artifacts**:
- Artifact repository interface extended
- In-memory artifact repository implemented
- Plan, Critique, Decision creation services implemented
- Reference validation service implemented
- Artifact creation endpoints implemented

**Required Verification Evidence**:
- All artifact creation tests pass
- Schema validation rejects invalid artifacts
- Reference validation rejects dangling references
- Cross-session references rejected
- Session closure via Decision operational
- Immutability enforced (overwrites rejected)

**Architecture Invariant Checks**:
- INV-1: Artifacts validated against schema
- INV-3: All artifacts have identity
- INV-4: Artifacts immutable
- INV-6: References validated
- INV-9: Session closure explicit

**ADR Requirements**:
- ADR required if reference validation approach differs from specification

---

### Gate 3: Reasoning Evolution Complete

**Required Artifacts**:
- Version validation service implemented
- Linear chain enforcement implemented
- Versioned artifact creation for all types

**Required Verification Evidence**:
- Version 2+ creation tests pass
- SupersedesVersion validation tests pass
- Linear chain tests pass (branching rejected)
- Version conflict tests pass (duplicates rejected)

**Architecture Invariant Checks**:
- INV-4: Version overwrites rejected
- INV-5: Currency explicit via version
- INV-6: Supersession references validated

**ADR Requirements**:
- None expected

---

### Gate 4: Traceability and Audit Complete

**Required Artifacts**:
- Artifact retrieval services implemented
- Session artifact listing service implemented
- Retrieval endpoints implemented
- Observability logging implemented

**Required Verification Evidence**:
- Latest version retrieval tests pass
- Specific version retrieval tests pass
- Session artifact listing tests pass
- Logs include required fields
- Endpoint determinism verified

**Architecture Invariant Checks**:
- INV-10: Retrieval endpoints exist
- INV-11: Deterministic responses
- INV-14: Write-only eliminated

**ADR Requirements**:
- ADR required if logging format differs from specification

---

### Gate 5: Persistence Hardening Complete

**Required Artifacts**:
- File storage design document
- File-based session repository implemented
- File-based artifact repository implemented
- Durability verification tests

**Required Verification Evidence**:
- All existing tests pass with file-based storage
- Restart survival tests pass
- Write integrity tests pass
- Application code unchanged

**Architecture Invariant Checks**:
- INV-13: Storage abstraction preserved
- INV-14: Read-your-writes with file storage

**ADR Requirements**:
- ADR required if file format deviates from design

---

## Document References

| Document | Path | Relationship |
|----------|------|--------------|
| Development Plan | `Docs/05-Development/Dev-Plans/dev-plan-ms001.md` | Parent plan; phases derive from this document |
| Requirements Traceability Matrix | `Docs/02-Requirements/traceability-matrix.md` | Authoritative traceability; all RTM links reference this |
| Architecture Invariants | `Docs/03-Architecture/01-architecture-invariants.md` | Constraints; INV references |
| Four Laws | `Docs/03-Architecture/four-laws-protocol-architecture.md` | Enforcement framework |
| Protocol Index | `Docs/04-Protocol/00-protocol-index.md` | Protocol governance |
| Schema Definitions | `Docs/04-Protocol/01-schema-definitions-v1.md` | Schema reference |
| API Contract | `Docs/04-Protocol/02-api-contract-spec-v1.md` | API specification |
| Versioning and Evolution | `Docs/04-Protocol/03-versioning-and-evolution.md` | Change control |
| Business Requirements | `Docs/02-Requirements/business-requirements.md` | BC references |
| Functional Requirements | `Docs/02-Requirements/functional-requirements.md` | FR references |
| Technical Requirements | `Docs/02-Requirements/technical-requirements.md` | TR references |
| Security Requirements | `Docs/02-Requirements/security-requirements.md` | SR references |

---

*This WBS decomposes the development plan into executable work packages. It does not assign resources, estimate effort, or track status. Completion is verified through evidence defined in each work package and confirmed at quality gates.*
