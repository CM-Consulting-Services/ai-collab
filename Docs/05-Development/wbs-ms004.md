# Work Breakdown Structure — Milestone 4

| | |
|------------|----------------------------------------------|
| **Project** | AI Code Collaboration Tool |
| **Purpose** | Executable work package decomposition of `dev-plan-ms004.md` |
| **Status** | Planning |
| **Authority** | Derived from `dev-plan-ms004.md`; constrained by RTM and Architecture Invariants |
| **Predecessor** | WBS Milestone 3 (Phases 11–15) |

---

## 1. WBS Overview

### Scope

This Work Breakdown Structure decomposes Milestone 4 into executable work packages for: verification command execution, immutable run-result evidence capture, extension verification UX, and decision supersession updates based on verification outcomes.

### How to Use This Document

This WBS is used to:

- Define discrete and verifiable work units for Milestone 4
- Preserve traceability from requirements -> contracts -> implementation -> tests
- Sequence dependencies across Phase 16-19
- Enforce Four Laws and SOLID/DRY compliance at phase gates

### What This Document Is Not

This WBS is not:

- A sprint board or task assignment sheet
- A status dashboard
- A substitute for implementation evidence in `WBS-<major>/evidence/`

### Deliverables and Evidence

Every work package must define:

- Primary outputs (contracts, modules, tests, docs)
- Verification evidence (commands, test runs, contract checks)
- Objective completion criteria (measurable done state)

---

## 2. WBS Numbering Rules

### Format Definition

The WBS uses a three-level hierarchy, continuing from Milestone 3:

- **Level 1 (X.0)**: Development phase alignment (Phases 16-19)
- **Level 2 (X.Y)**: Capability group within a phase
- **Level 3 (X.Y.Z)**: Executable work package (smallest tracked unit)

### Numbering Conventions

- Level 1 continues from prior milestone: 16 through 19
- Level 2 uses `phase.group` (for example `16.1`, `16.2`)
- Level 3 uses `phase.group.package` (for example `17.2.3`)
- Cross-cutting Milestone 4 work uses `0.M4`

### Tracking Rule

Level 3 is the smallest tracked unit in this WBS. Lower-level tasks are implementation detail.

---

## 3. WBS by Development Phase

---

### Phase 16: Contract and Traceability Foundation

**Phase Objective**: Close requirement gaps, define protocol/API contracts for verification execution, and establish traceable acceptance criteria before implementation.

**Entry Criteria Summary**: Milestone 3 outputs available. Artifact viewing, reference navigation, and version navigation are stable.

**Exit Criteria Summary**: Requirements, protocol, API, ADR delta, and RTM updates are approved. No implementation begins before this phase exits.

#### 16.1 Requirements and Traceability Uplift

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria | Est (days) |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|-----------|
| 16.1.1 | Verification Requirement Delta | Define missing FR/TR/SR semantics for command execution, allowlisting, run lifecycle, bounded output capture, and evidence retrieval. | FR/TR/SR delta document | FR-8, FR-9, SR-5.1, SR-5.2, SR-7.1, SR-8.1 | M3 complete | Requirement delta review checklist | Requirement gap closed with explicit acceptance clauses | 1.5 |
| 16.1.2 | RTM Link Expansion | Add RTM rows linking new/updated requirements to invariant constraints and planned tests. | RTM updates | INV-12, INV-14, INV-16 | 16.1.1 | RTM diff review; link integrity check | Every new requirement has invariant and verification linkage | 1 |
| 16.1.3 | Verification Acceptance Matrix | Build criterion-by-criterion acceptance matrix for Phase 17-19 work packages. | Acceptance matrix | NFR-1, NFR-2, NFR-3 | 16.1.2 | Matrix review with lead reviewer | No criterion in dev plan remains untestable | 1 |

#### 16.2 Protocol and API Contract Uplift

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria | Est (days) |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|-----------|
| 16.2.1 | Verification Run Schema Set | Define schemas/types for run request, run state, run result summary, bounded stdout/stderr metadata, and failure envelope mapping. | Protocol schema files and exports | INV-1, INV-11, INV-12, INV-16 | 16.1.1 | Schema strict-mode tests | All run schemas validate deterministically and fail closed | 2 |
| 16.2.2 | Evidence Reference Contract | Define artifact reference contract from decision updates to verification run evidence (artifactId + version and relationship semantics). | Schema updates for evidence linkage | INV-4, INV-5, INV-6 | 16.2.1 | Reference validation tests | Links are explicit, resolvable, and version-aware | 1.5 |
| 16.2.3 | API Surface Update | Define/adjust endpoints for run submit, run status/result retrieval, and evidence listing by session/artifact context. | API contract spec updates | TR-5.1, FR-9, INV-10 | 16.2.1 | Contract lint + route map review | Endpoints, payloads, and error surfaces are fully specified | 1.5 |
| 16.2.4 | Error Code and Status Mapping | Bind runner-specific error codes to HTTP statuses and `ErrEnvelope` shape; validate against protocol enum authority. | Error mapping table and tests | FR-8, TR-7.1, TR-7.2, INV-14, INV-15 | 16.2.3 | Error-code inventory and grep proof | No unregistered error code remains in plan/contracts | 1 |

#### 16.3 Architectural Governance

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria | Est (days) |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|-----------|
| 16.3.1 | ADR Delta for Runner Boundary | Author ADR delta for allowlist execution boundary, timeout semantics, and immutable evidence design. | ADR update | INV-1, INV-10, INV-16 | 16.2.3 | ADR review sign-off | Protocol/API boundary decisions are explicit and approved | 1 |
| 16.3.2 | Scope Lock for Phases 17-19 | Define in-scope/out-of-scope files and prohibited cross-cutting edits for implementation phases. | Scope lock section in phase plans | INV-13 | 16.3.1 | Scope checklist review | Every planned edit path is predeclared or explicitly new | 0.5 |
| 16.3.3 | Gate Readiness Audit | Run "definition of ready" checklist for protocol alignment, repository signaling, and error-surface completeness. | Readiness checklist evidence | INV-11, INV-12, INV-16 | 16.3.2 | Checklist completion artifact | Phase 17 starts only after all blocking gates pass | 0.5 |

**Phase 16: 10 work packages | Est: 11.5 days**

---

### Phase 17: Service Verification Runner

**Phase Objective**: Implement allowlisted verification execution with deterministic result envelopes, immutable run-result persistence, and structured observability.

**Entry Criteria Summary**: Phase 16 complete and approved.

**Exit Criteria Summary**: Command runner accepts only allowlisted commands, enforces timeout/size limits, persists immutable run results, and serves retrieval APIs with deterministic error behavior.

#### 17.1 Command Policy and Input Validation

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria | Est (days) |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|-----------|
| 17.1.1 | Allowlist Policy Model | Implement normalized policy model for command templates, arg constraints, and working-directory safety. | Policy types + parser | SR-8.1, SR-5.1, INV-12 | 16.2.1 | Policy parser unit tests | Non-conforming policy entries rejected deterministically | 2 |
| 17.1.2 | Run Request Validator | Validate run requests against protocol schema and policy constraints before execution dispatch. | Request validation service | FR-8, SR-5.1, INV-11, INV-12 | 17.1.1 | Validation short-circuit tests | Invalid/non-allowlisted requests fail before process launch | 1.5 |
| 17.1.3 | Validation Ownership Alignment | Document and enforce single-owner validation boundaries (route vs service) to avoid duplicate logic drift. | Validation ownership matrix | INV-10, INV-12 | 17.1.2 | Ownership gate checklist | Each validation rule has one owner with evidence | 1 |

#### 17.2 Execution Lifecycle Service

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria | Est (days) |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|-----------|
| 17.2.1 | Runner Process Wrapper | Build execution wrapper for allowed commands with explicit env sanitization and cwd constraints. | Runner adapter/service | SR-5.2, SR-8.1, INV-13 | 17.1.2 | Wrapper tests with fixture commands | Process launch path constrained to policy-approved commands only | 2.5 |
| 17.2.2 | Timeout and Cancellation | Implement deterministic timeout/cancel behavior with stable run terminal states. | Timeout/cancel state handling | FR-8, NFR-1, INV-11 | 17.2.1 | Timeout/cancel race tests | All terminal states are deterministic and idempotent | 2 |
| 17.2.3 | Bounded Output Capture | Capture stdout/stderr with strict truncation and metadata preserving proof of truncation. | Output capture module | SR-5.2, NFR-2, INV-12 | 17.2.1 | Bound-limit tests | Oversized output never exceeds configured bounds | 1.5 |
| 17.2.4 | Canonical Step Pipeline | Define canonical service step numbering for validation -> execute -> classify -> persist -> respond; bind tests to step IDs. | Pipeline contract + test naming guidance | NFR-1, INV-11 | 17.2.3 | Pipeline step conformance tests | Step ordering and short-circuit precedence are explicit and verified | 1 |

#### 17.3 Result Persistence and Retrieval

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria | Est (days) |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|-----------|
| 17.3.1 | Run Result Repository Methods | Add repository methods for immutable run-result create/read/list with one signaling style consistency. | Repository interface + impl updates | INV-4, INV-13, INV-14 | 17.2.4 | Typecheck + repo contract tests | Repository methods use one consistent signaling style | 2 |
| 17.3.2 | Immutability and Version Linking | Enforce immutable run-result records and explicit references to related artifact/session context. | Persistence validation logic | INV-4, INV-5, INV-6, INV-7 | 17.3.1 | Immutability and reference tests | Run evidence cannot mutate after write; links are resolvable | 1.5 |
| 17.3.3 | Retrieval Services and Endpoints | Implement retrieval services/routes for run by id and run list by session/artifact context. | Service + route handlers | FR-9, TR-5.1, INV-10, INV-14 | 17.3.2 | Endpoint integration tests | Run evidence retrievable via documented API surface | 2 |

#### 17.4 Error and Observability Integration

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria | Est (days) |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|-----------|
| 17.4.1 | Error Surface Contract | Map runner/service failures to protocol error codes and HTTP statuses via shared envelope flow. | Error mapping helpers and tests | FR-8, TR-7.1, TR-7.2, INV-14, INV-15 | 17.3.3 | Endpoint error-shape tests | Status codes and envelope shapes are consistent across routes | 1.5 |
| 17.4.2 | Security Event Logging | Add structured logs for execution request, policy decision, run lifecycle transitions, and terminal outcomes. | Logging instrumentation | NFR-2, SR-7.1 | 17.2.2 | Log schema assertions | Security-relevant events emitted without secret payload leakage | 1 |
| 17.4.3 | Determinism and Fail-Closed Suite | Extend determinism/fail-closed tests for runner workflows and retrieval paths. | Extended test suites | NFR-1, SR-8.1, INV-11, INV-12 | 17.4.1 | Determinism + fail-closed test run | Equal input/policy produces equal classification and envelope | 1.5 |

**Phase 17: 13 work packages | Est: 21 days**

---

### Phase 18: Extension Verification UX

**Phase Objective**: Provide extension workflows to trigger verification runs, inspect results, and navigate evidence without embedding execution policy in the client.

**Entry Criteria Summary**: Phase 17 API and contracts stable.

**Exit Criteria Summary**: Users can launch runs, track state, view bounded output and metadata, and navigate from run evidence to related artifacts and decisions.

#### 18.1 Run Trigger Integration

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria | Est (days) |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|-----------|
| 18.1.1 | Extension Command Registration | Register verification commands and context menu actions for patch/decision surfaces. | Command handlers and manifest entries | NFR-3, INV-10 | 17.3.3 | Command registration tests | Commands visible and invocable in expected contexts | 1 |
| 18.1.2 | Run Submission UI Flow | Build run submission UX with command preset selection, argument input constraints, and confirmation prompt. | Submission panel/dialog | FR-9, NFR-3 | 18.1.1 | UX unit tests and smoke run | Submission emits valid request envelope only | 2 |
| 18.1.3 | Client-Side Validation Boundaries | Ensure extension performs UX validation only; protocol/security validation remains service-owned. | Validation boundary documentation + checks | INV-10, INV-12 | 18.1.2 | Boundary tests and checklist | No duplicated business-rule validation in extension | 1 |

#### 18.2 Run Status and Results Presentation

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria | Est (days) |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|-----------|
| 18.2.1 | Run List and State Panel | Implement run list/tree panel with state badges and timestamps. | Run panel provider | NFR-3, INV-14 | 18.1.2 | Panel rendering tests | Run states render correctly for pending/running/terminal | 2 |
| 18.2.2 | Run Detail Webview | Show run metadata, terminal classification, bounded output excerpts, and truncation indicators. | Run detail webview | FR-9, NFR-3, INV-1 | 18.2.1 | Webview snapshot tests | Output display remains bounded and schema-aligned | 2 |
| 18.2.3 | Refresh/Retry UX | Add refresh and retry actions with explicit state transitions and idempotent command behavior. | Retry/refresh command handlers | NFR-2, NFR-3 | 18.2.1 | State transition tests | Refresh/retry does not create ambiguous UI state | 1.5 |
| 18.2.4 | UX Error Classification | Render denied command, timeout, network, and retrieval failures using consistent user messaging. | Error-to-message mapping layer | FR-8, NFR-3 | 18.2.2 | Error UX tests | Each error class maps to deterministic user-facing guidance | 1 |

#### 18.3 Evidence Navigation and Causal Context

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria | Est (days) |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|-----------|
| 18.3.1 | Run-to-Artifact Navigation | Add links from run results to related patch/decision/session artifacts. | Navigation links and handlers | FR-9, INV-6, INV-14 | 18.2.2 | Navigation integration tests | Links resolve to exact artifact/version references | 1.5 |
| 18.3.2 | Evidence Context Stitching | Render compact causal context panel (source artifact -> run evidence -> candidate decision update). | Context panel component | INV-6, NFR-3 | 18.3.1 | Context panel tests | Causal path shown without inferred or implicit links | 1.5 |
| 18.3.3 | Accessibility and UX Consistency | Validate keyboard navigation, focus flow, and message clarity in run panels/webviews. | Accessibility checks and fixes | NFR-3 | 18.2.4 | Accessibility checklist evidence | Run UX remains usable in keyboard-only flows | 1 |

**Phase 18: 10 work packages | Est: 14.5 days**

---

### Phase 19: Decision Evolution Integration

**Phase Objective**: Integrate verification evidence into explicit decision supersession flow while preserving immutable history and causal traceability.

**Entry Criteria Summary**: Phase 17 and 18 complete.

**Exit Criteria Summary**: Decision vN+1 can explicitly reference verification run evidence and supersede vN; retrieval and UX clearly show immutable chain.

#### 19.1 Decision Update Flow

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria | Est (days) |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|-----------|
| 19.1.1 | Verification-Informed Decision DTO | Define/update DTO for creating decision updates that cite run evidence references explicitly. | DTO/service type updates | FR-3, FR-6, INV-5, INV-6 | 16.2.2, 17.3.2 | DTO schema tests | Decision update payload cannot omit required evidence linkage | 1 |
| 19.1.2 | Decision Supersession Service Path | Implement service flow for `decision vN -> decision vN+1` with supersedes validation and evidence reference checks. | Service implementation and tests | FR-3, FR-6, INV-4, INV-5, INV-6 | 19.1.1 | Service pipeline tests | Supersession chain remains linear and explicit | 2 |
| 19.1.3 | Endpoint and Error Integration | Expose decision update flow via route(s) using standard envelope and error mapping. | Route handlers + contract tests | FR-8, TR-5.1, TR-7.2, INV-10 | 19.1.2 | Endpoint integration tests | Endpoint enforces contract and deterministic error behavior | 1.5 |

#### 19.2 Traceability and Retrieval

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria | Est (days) |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|-----------|
| 19.2.1 | Causal Chain Retrieval Query | Extend retrieval/query logic to return traceable chain nodes for decision and run evidence linkage. | Retrieval service/query updates | FR-9, INV-6, INV-14 | 19.1.2 | Retrieval chain tests | Chain query returns complete and resolvable lineage | 1.5 |
| 19.2.2 | Immutable History Assertions | Add tests proving prior decision versions and run evidence remain unchanged after supersession. | Immutability regression tests | INV-4, INV-5 | 19.2.1 | Immutable history test suite | No mutation of prior versions is possible | 1 |
| 19.2.3 | Evolution Audit Logging | Log decision supersession events with explicit predecessor/successor and evidence IDs. | Audit logging additions | NFR-2, SR-7.1 | 19.1.3 | Log event assertions | Evolution events are observable and attributable | 0.5 |

#### 19.3 Extension Integration and E2E Verification

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria | Est (days) |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|-----------|
| 19.3.1 | Decision Update UX Wiring | Wire extension action to create decision updates from run results with evidence preview. | Extension command + UI updates | FR-6, FR-9, NFR-3 | 19.1.3, 18.3.2 | Extension integration tests | User can create vN+1 decision from run context | 1.5 |
| 19.3.2 | End-to-End Verification Loop Test | Add E2E test path: patch -> verification run -> decision supersession -> retrieval/view trace. | E2E test suite and evidence script | FR-3, FR-6, FR-9, NFR-1 | 19.3.1 | E2E run evidence artifact | Full loop executes with deterministic outcomes | 2 |

**Phase 19: 8 work packages | Est: 11 days**

---

## 4. WBS Summary

| Phase | Name | Capabilities | Work Packages | Estimated Days | Estimated Tests |
|-------|------|-------------|---------------|----------------|-----------------|
| 16 | Contract and Traceability Foundation | 16.1, 16.2, 16.3 | 10 | 11.5 | ~45 |
| 17 | Service Verification Runner | 17.1, 17.2, 17.3, 17.4 | 13 | 21 | ~80 |
| 18 | Extension Verification UX | 18.1, 18.2, 18.3 | 10 | 14.5 | ~60 |
| 19 | Decision Evolution Integration | 19.1, 19.2, 19.3 | 8 | 11 | ~45 |
| **Total** | | **13 capabilities** | **41 work packages** | **58 days** | **~230 tests** |

---

## 5. WBS Quality Gates

### Gate 16: Contract and Traceability Complete

**Required Artifacts**:
- Requirements delta for verification runner behavior
- Protocol schema and API contract updates
- Error code mapping proof against protocol enum
- ADR delta and scope lock for implementation phases

**Required Verification Evidence**:
- Requirement/RTM review checklist complete
- Schema strictness tests pass
- API contract review approved
- Ready-checklist has no blocking items

**Architecture and Four Laws Checks**:
- Law 1 / INV-1 / INV-16: behavior defined in protocol before code
- Law 4: evolution choices documented explicitly in ADR
- SOLID: boundary responsibilities and interfaces are explicit
- DRY: shared contracts avoid duplicated ad hoc envelopes

---

### Gate 17: Service Verification Runner Complete

**Required Artifacts**:
- Allowlist policy model and request validator
- Execution wrapper with timeout/cancellation and bounded output
- Immutable run-result persistence and retrieval endpoints
- Structured security/event logging and deterministic error mapping

**Required Verification Evidence**:
- Unit + integration tests for allowlist deny/allow paths
- Timeout and output-bound tests
- Error envelope and status mapping tests
- Determinism and fail-closed suite pass

**Architecture and Four Laws Checks**:
- Law 1 / INV-11 / INV-12: deterministic fail-closed validation
- Law 2 / INV-4 / INV-5: run evidence immutable and version-linked
- Law 3 / INV-10: routes orchestrate, service owns lifecycle decisions
- Law 4 / INV-13: infrastructure behind repository boundaries

---

### Gate 18: Extension Verification UX Complete

**Required Artifacts**:
- Run trigger command(s) and submission UI
- Run list/detail presentation with bounded output indicators
- Evidence navigation and causal context rendering
- Retry/refresh/error UX and accessibility checks

**Required Verification Evidence**:
- Extension command and panel tests pass
- Navigation tests prove versioned references resolve
- UX error classification tests pass for denial/timeout/offline paths
- Accessibility checklist completed

**Architecture and Four Laws Checks**:
- INV-10: extension does not own execution policy
- INV-6: references are explicit and navigable
- NFR-3: UX consistency and accessibility verified
- DRY: shared UI components for state/error rendering reused

---

### Gate 19: Decision Evolution Integration Complete

**Required Artifacts**:
- Decision update flow with explicit run-evidence references
- Supersession validation and immutable-history protections
- Retrieval and extension UX for chain visualization
- End-to-end verification loop tests

**Required Verification Evidence**:
- Service/endpoint tests for decision vN+1 creation
- Immutability regression tests pass
- Retrieval tests prove complete causal chain visibility
- E2E loop execution evidence captured

**Architecture and Four Laws Checks**:
- Law 2 / INV-4 / INV-5: no mutation of prior decisions/evidence
- Law 4 / INV-6 / INV-16: explicit supersession with explicit links
- SOLID: decision evolution logic isolated to service boundary
- DRY: shared linkage/reference utilities used consistently

---

## 6. Dependency Graph

### Phase-Level Dependencies

```text
Phase 16 -> Phase 17 -> Phase 18 -> Phase 19
                 \--------------------------^
```

### Key Cross-Phase Dependencies

| Downstream WBS | Depends On | Reason |
|----------------|-----------|--------|
| 17.1.2 | 16.2.1 | Run request validation must follow ratified schema |
| 17.4.1 | 16.2.4 | Error mapping depends on protocol-authorized error codes |
| 18.1.2 | 17.3.3 | Extension submission requires stable run endpoints |
| 18.3.1 | 17.3.2 | Evidence navigation depends on immutable linkage fields |
| 19.1.2 | 16.2.2, 17.3.2 | Decision supersession requires evidence reference contract and persisted runs |
| 19.3.2 | 18.3.2, 19.2.1 | E2E loop needs both UX chain view and retrieval chain support |

---

## 7. Prerequisites

### Milestone 3 Deliverables

- Extension artifact views and navigation are operational
- Patch review and application workflows are available
- Artifact retrieval and version navigation are stable

### Development Environment

- Node.js 20.x+
- TypeScript 5.x+
- VS Code extension host test environment
- Local service runtime for endpoint and E2E verification

### External Dependencies

- `@ai-collab/protocol` as single schema authority
- Existing test harnesses for service and extension packages

---

## 8. Completion Criteria

Milestone 4 is complete when:

1. All 41 work packages are marked complete with objective evidence.
2. All four quality gates (16-19) pass with no blocking checklist items.
3. Approximately 230 new tests pass (unit/integration/extension/E2E) with zero unresolved deterministic failures.
4. The full loop works end-to-end:
   - Patch context triggers verification run submission
   - Service executes only allowlisted commands
   - Immutable run evidence is stored and retrievable
   - Decision vN+1 explicitly supersedes vN and cites run evidence
   - Retrieval and extension UX display the full causal chain
5. Four Laws compliance is demonstrated:
   - Law 1: Protocol/API defined before behavior ships
   - Law 2: Artifact and evidence immutability preserved
   - Law 3: Lifecycle rules enforced in application/service layer
   - Law 4: Evolution decisions and supersession are explicit
6. SOLID and DRY checks pass:
   - No transport/business/persistence boundary leakage
   - No duplicated validation or error-shaping logic without explicit justification
7. No regressions in Milestones 1-3 test suites.

---

## 9. Notes

### Scope Boundaries

**In Scope**:
- Verification runner contracts and service implementation
- Extension UX for run trigger/results/evidence navigation
- Decision supersession updates linked to verification outcomes

**Out of Scope**:
- AuthN/AuthZ and multi-tenant policy models
- Remote agent/cluster execution orchestration
- CI pipeline replacement
- Arbitrary shell access beyond allowlist policy

### Risk Mitigation

| Risk | Mitigation |
|------|-----------|
| Contract drift between service and extension | Phase 16 contract-first lock + shared protocol types |
| Policy bypass via malformed command payloads | Schema + allowlist + fail-closed validation with short-circuit tests |
| Output volume destabilizes storage/UI | Strict output bounds with truncation metadata and rendering safeguards |
| Ambiguous causal linkage after decision updates | Explicit versioned references and retrieval chain assertions |
| Duplicate validation logic across layers | Validation Ownership Gate and scope lock enforcement |

---

## Document References

| Document | Path | Relationship |
|----------|------|--------------|
| Milestone 4 Dev Plan | `Docs/05-Development/Dev-Plans/dev-plan-ms004.md` | Parent plan; this WBS decomposes its phases |
| Milestone 3 WBS | `Docs/05-Development/wbs-ms003.md` | Predecessor WBS; numbering continues from Phase 16 |
| Architecture Invariants | `Docs/03-Architecture/01-architecture-invariants.md` | Invariant constraints |
| Four Laws Mapping | `Docs/03-Architecture/four-laws-protocol-architecture.md` | Law-to-invariant compliance checks |
| API Boundaries | `Docs/03-Architecture/05-api-boundaries.md` | Transport/application boundary constraints |
| Protocol Index | `Docs/04-Protocol/00-protocol-index.md` | Protocol governance and versioning authority |
| API Contract | `Docs/04-Protocol/02-api-contract-spec-v1.md` | Endpoint contract reference |
| RTM | `Docs/02-Requirements/RTM-requirementes-traceability-matrix.md` | Requirement-to-test traceability |

---

*This document decomposes Milestone 4 into executable work packages. Implementation sequencing, evidence capture, and acceptance are governed by phase gates and objective completion criteria.*
