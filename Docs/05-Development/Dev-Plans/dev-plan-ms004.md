# Milestone 4: Verification Command Runner and Decision Update Loop

| | |
|------------|----------------------------------------------|
| **Project** | AI Code Collaboration Tool |
| **Purpose** | Detailed milestone plan for safe verification command execution, run-result capture, extension run UX, and decision evolution by supersession |
| **Status** | Planning |
| **Authority** | Derived from `dev-plan-ms001.md`; constrained by FRD/TRD/SRD, RTM, and Architecture Invariants |
| **Predecessor** | Milestone 3 (Phases 11–15) — VS Code extension UX, artifact viewers, patch review surface |

---

## 1. Milestone Scope and Intent

### What This Milestone Delivers

Milestone 4 delivers a protocol-governed verification loop that connects patch proposals to executable verification evidence and explicit decision updates. At the end of this milestone, the developer will be able to:

- Execute verification commands through an allowlisted command runner (no arbitrary execution)
- Capture deterministic run results as structured artifacts/evidence
- Review run results in the VS Code extension
- Create new Decision versions that reference run outcomes and supersede prior decisions
- Maintain a full audit trail from Patch -> Verification Run -> Decision vN+1

### What This Milestone Does Not Deliver

- Authentication/authorization implementation
- Multi-tenant or remote shared deployment
- Arbitrary shell access beyond allowlisted command policy
- CI/CD orchestration platform replacement
- Automatic patch application without explicit user action

### Business Capability Alignment

| BC | Capability | How MS004 Contributes |
|----|-----------|-----------------------|
| BC-1 | Structured Reasoning Capture | Verification outputs become first-class structured records |
| BC-3 | Decision Traceability | Decisions explicitly cite verification outcomes and supersede prior versions |
| BC-5 | Audit and Review Readiness | End-to-end evidence chain is queryable and reviewable |

### Relationship to Prior Milestones

- **Milestone 1** delivered protocol/service foundations (identity, versioning, retrieval, fail-closed behaviors).
- **Milestone 2** delivered orchestration runtime and step execution patterns.
- **Milestone 3** delivered extension UX, artifact display, patch review, and context surfaces.
- **Milestone 4** adds the verification execution boundary and closes the loop between generated patches and explicit decision updates.

---

## 2. Requirements Coverage and Gaps

### Explicitly Covered Existing Requirements

| Requirement | Relevance to MS004 |
|------------|--------------------|
| FR-3 | Decision supersession and explicit versioning for post-verification updates |
| FR-6 | Decision creation/update flow after verification outcomes |
| FR-8 | Structured error handling for denied commands, timeout, validation failures |
| FR-9 | Retrieval of run evidence and updated decisions |
| NFR-1 | Deterministic validation and run-result shape behavior |
| NFR-2 | Structured observability for command execution events |
| NFR-3 | Local interactive performance for run trigger and result rendering |
| SR-5.1 | Strict schema validation at all request boundaries |
| SR-5.2 | Payload size/shape limits for run requests and output capture |
| SR-7.1 | Security-relevant execution event logging |
| SR-8.1 | Fail-closed behavior for non-allowlisted/invalid execution requests |

### Requirement Gap to Resolve Early

Current FR/TR text does not fully specify command-runner API semantics and run-result artifact contract. Per Law 1 (protocol authority), MS004 starts with requirements/protocol uplift before implementation.

---

## 3. Phase Overview

| Phase | Name | Estimated Tests | Key Deliverable |
|-------|------|----------------|-----------------|
| 16 | Contract and Traceability Foundation | ~45 | Verified requirement additions, protocol schema additions, API contract updates, RTM updates |
| 17 | Service Verification Runner | ~80 | Allowlisted execution service, timeout/size enforcement, deterministic result capture |
| 18 | Extension Verification UX | ~60 | Run trigger UX, run results panel, evidence navigation |
| 19 | Decision Evolution Integration | ~45 | Decision supersession flow driven by run outcomes with explicit references |
| **Total** | | **~230** | |

### Phase Dependency Graph

```text
Phase 16 -> Phase 17 -> Phase 18 -> Phase 19
                  \------------------------^
```

- Phase 16 must complete first (Law 1: no behavior without protocol representation).
- Phase 17 establishes execution boundary and evidence primitives.
- Phase 18 consumes Phase 17 APIs for user workflows.
- Phase 19 completes causal/decision loop using established versioning and references.

---

## 4. Architectural Decisions

### AD-M4-1: Protocol-First Execution Boundary

No command execution behavior is implemented until request/result schemas and contracts are defined and approved.

### AD-M4-2: Allowlist-Only Execution Model

Runner executes only policy-approved commands. Rejection path is first-class and fail-closed.

### AD-M4-3: Immutable Run Evidence

Run results are persisted as immutable records. Corrections/evolution happen via new artifacts (not mutation).

### AD-M4-4: Extension as UI/Orchestration Client

Extension triggers and displays; service executes and validates. No execution policy logic in the extension.

### AD-M4-5: Deterministic Output Contract

Result envelopes are deterministic in shape/classification, even when command output content differs.

---

## 5. Development Phases

### Phase 16: Contract and Traceability Foundation

**Objective**: Define and ratify all requirement, protocol, and API contract surfaces for verification runner behavior.

#### Entry Criteria

- Milestone 3 phase outputs available (artifact viewer and patch review paths)
- Architecture and requirements docs open for controlled updates

#### Exit Criteria

- Protocol schema(s) for run request/result finalized
- API contract updates merged
- FR/TR/SR deltas documented and RTM-linked
- WBS breakdown for phases 17-19 approved

#### Work Packages

| WBS ID | Work Package Name | Primary Outputs |
|--------|-------------------|-----------------|
| 16.1.1 | Requirements Uplift | FR/TR/SR additions for runner semantics, limits, and evidence retrieval |
| 16.1.2 | Protocol Schema Uplift | Run request/result schemas and referenced decision linkage fields |
| 16.1.3 | API Contract Uplift | Endpoints and error behaviors for run submit/status/retrieval |
| 16.1.4 | RTM Update | End-to-end traceability from requirements -> contracts -> planned tests |

### Phase 17: Service Verification Runner

**Objective**: Implement allowlisted execution service with strict boundary validation, deterministic signaling, and immutable result storage.

#### Entry Criteria

- Phase 16 complete and approved

#### Exit Criteria

- Non-allowlisted commands rejected with stable error shape
- Timeout and payload limits enforced
- Output capture bounded and deterministic
- Run results retrievable by session/artifact linkage

#### Work Packages

| WBS ID | Work Package Name | Primary Outputs |
|--------|-------------------|-----------------|
| 17.1.1 | Allowlist Policy Engine | Command match/deny mechanism + policy loading |
| 17.1.2 | Execution Service | Process execution wrapper with timeout, cancellation, bounded output |
| 17.1.3 | Result Persistence | Immutable run-result storage and retrieval interfaces |
| 17.1.4 | Error/Logging Integration | Structured errors + security-relevant execution logs |

### Phase 18: Extension Verification UX

**Objective**: Add extension workflows to trigger verification runs and inspect outcomes without embedding execution logic in UI.

#### Entry Criteria

- Phase 17 service APIs stable

#### Exit Criteria

- User can launch verification runs from patch/decision context
- Results panel shows status, stdout/stderr excerpts, and classification
- UX supports refresh/retry paths with explicit state transitions

#### Work Packages

| WBS ID | Work Package Name | Primary Outputs |
|--------|-------------------|-----------------|
| 18.1.1 | Run Trigger Command | `ai-collab.*` command(s) and context wiring |
| 18.1.2 | Run Results Panel | Webview/tree panel for run lifecycle and output summaries |
| 18.1.3 | Evidence Navigation | Links from run results to related artifact/decision versions |
| 18.1.4 | UX Error Handling | Offline/retry/denied-command user guidance |

### Phase 19: Decision Evolution Integration

**Objective**: Enable explicit decision supersession based on verification outcomes.

#### Entry Criteria

- Phase 17 + Phase 18 complete

#### Exit Criteria

- New Decision version can reference run evidence and supersede prior decision
- Prior decision remains immutable
- Retrieval surfaces show causal chain: decision vN -> run evidence -> decision vN+1

#### Work Packages

| WBS ID | Work Package Name | Primary Outputs |
|--------|-------------------|-----------------|
| 19.1.1 | Decision Update Flow | Service/client path for verification-informed decision creation |
| 19.1.2 | Supersession Enforcement | Validation and conflict handling for decision version chains |
| 19.1.3 | Cross-Artifact Trace UI | Extension rendering of run-to-decision linkage |

---

## 6. Quality Gates

### Gate 16: Contract Integrity Complete

- Requirements/protocol/API docs updated and mutually consistent
- RTM rows complete with no orphan behavior
- Four Laws review passed for new contract surfaces

### Gate 17: Runner Safety Complete

- Deny-path tests pass (non-allowlisted, malformed input, oversize payload)
- Timeout and cancellation behavior proven
- Deterministic envelope and classification tests pass
- Security-relevant logs emitted with required fields

### Gate 18: UX Integration Complete

- Run trigger and result display operational in extension
- No execution policy logic in extension code
- UI state transitions deterministic and recoverable

### Gate 19: Decision Loop Complete

- Decision supersession from run outcomes functional
- Immutability preserved (no updates to prior decision artifacts)
- Full retrieval/audit chain verifiable end-to-end

---

## 7. Four Laws Compliance Plan

| Law | Enforcement in MS004 |
|-----|-----------------------|
| Law 1: Protocols Define Reality | Phase 16 mandatory before implementation; run request/result behaviors must exist in protocol/API contract |
| Law 2: Artifacts Are Immutable | Run results and decisions are append-only; updates occur via supersession |
| Law 3: Application Logic Is Protocol-Agnostic | Service logic operates on protocol types/contracts; no ad-hoc shapes |
| Law 4: Evolution Requires Explicit Decisions | Requirement/protocol deltas are explicit, reviewed, and RTM-linked before code changes |

---

## 8. SOLID and DRY Enforcement

### SOLID

- **SRP**: Separate policy evaluation, execution engine, persistence, and UI display.
- **OCP**: Add new verifier command classes by policy/config extension, not runner rewrites.
- **LSP**: Runner interfaces remain substitutable across local/sandboxed implementations.
- **ISP**: Keep narrow interfaces (policy evaluator, executor, result repository, presenter).
- **DIP**: Orchestrator/commands depend on interfaces, not process/spawn concrete details.

### DRY

- Reuse existing envelope/error handling and schema-validation utilities.
- Reuse existing extension artifact navigation primitives.
- Keep command policy definitions centralized (single source of truth).
- Avoid duplicate render logic for run-result and artifact references.

---

## 9. Risk Assessment

| Risk | Description | Mitigation |
|------|-------------|------------|
| Command injection | Untrusted or malformed execution requests | Strict schema validation + allowlist-only policy |
| Resource exhaustion | Long-running commands or huge outputs | Timeout, max output bytes, cancellation support |
| Nondeterministic classification | Variable error/status shapes under failure | Canonical envelope + deterministic mapping tests |
| Boundary erosion | Extension begins embedding execution policy | Gate checks enforce service-owned execution logic |
| Traceability drift | Run results disconnected from decision history | Mandatory reference linking and retrieval tests |

---

## 10. Proposed File/Package Impact (Initial)

| Area | Typical Files |
|------|---------------|
| Requirements/Contracts | FR/TR/SR docs, API contract spec, RTM |
| Protocol | run request/result schemas + exports |
| Service | runner policy, executor service, routes/handlers, repository integration |
| Extension | run trigger command(s), results view/panel, artifact linking updates |
| Tests | schema, service boundary, deterministic behavior, extension UI integration |

---

## 11. Document References

| Document | Path | Relationship |
|----------|------|--------------|
| Development Plan (parent) | `Docs/05-Development/Dev-Plans/dev-plan-ms001.md` | Governing development doctrine |
| Milestone 2 Plan | `Docs/05-Development/Dev-Plans/dev-plan-ms002-orchestration-engine.md` | Service/orchestration predecessor |
| Milestone 3 Plan | `Docs/05-Development/Dev-Plans/dev-plan-ms003-vscode-ext.md` | Extension/UI predecessor |
| WBS M1 | `Docs/05-Development/wbs-ms001.md` | Baseline WBS conventions and cross-cutting packages |
| WBS M3 | `Docs/05-Development/wbs-ms003.md` | Upstream extension work packages |
| Architecture Invariants | `Docs/03-Architecture/01-architecture-invariants.md` | Non-negotiable constraints |
| Four Laws | `Docs/03-Architecture/four-laws-protocol-architecture.md` | Enforcement framework |
| Functional Requirements | `Docs/02-Requirements/functional-requirements.md` | FR/NFR mapping |
| Technical Requirements | `Docs/02-Requirements/technical-requirements.md` | TR mapping |
| Security Requirements | `Docs/02-Requirements/security-requirements.md` | SR mapping |
| API Contract | `Docs/04-Protocol/02-api-contract-spec-v1.md` | Endpoint and envelope authority |

---

*This milestone document is a planning artifact. It defines delivery scope, sequencing, and quality gates for MS004. It does not override higher-authority requirements, invariants, or protocol contracts.*
