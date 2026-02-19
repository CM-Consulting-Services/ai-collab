---
name: wbs-plan
description: Author detailed WBS execution plans with Four Laws compliance, boundary analysis, verification gates, and failure mode prevention. Use when user says "wbs plan", "plan WBS", or "create plan for [WBS ID]".
---

# WBS Plan Authoring

Create comprehensive, executable WBS plans that enforce architectural compliance, map to requirements, and include verification evidence gates.

## When to Use This Skill

Activate this skill when the user:
- Says "wbs plan [ID]" or "plan WBS [ID]"
- Says "create plan for [WBS ID]"
- Wants to author a detailed execution plan before implementing
- Needs a structured plan document for a work package

**Output**: A plan saved to `Docs/05-Development/WBS-<major>/<wbs-id>-<name-slug>.md`

**Note**: This skill creates the plan document. Use `wbs-execute` or direct implementation after the plan is approved.

---

## Non-Negotiable Constraints

1. **Do not implement outside this WBS item** — Scope is fixed by WBS definition. See Scope Lock (Step 2.5) for enforcement.
2. **Do not invent files** — In the planning phase, propose diffs only for files confirmed to exist or explicitly listed as new files with justification. For unconfirmed files, show pseudocode snippets and exact file path placeholders.
3. **Prefer pure functions and explicit boundaries** — Keep changes minimal, reversible, testable
4. **No console logging in unit tests** — Keep tests silent on success
5. **Protocol/API changes require ADR delta** — Stop and draft before proposing code. See Protocol Change Gate (Step 2.4) for full requirements.
6. **Repository error signaling consistency** — Each repository must use ONE sanctioned error signaling style consistently:
   - **Result wrapper style**: All methods return `RepositoryResult<T>` with `ok: true/false`
   - **Exception style**: Methods return plain data (`Promise<T>`); infrastructure failures throw exceptions

   If a new method uses a different style than existing methods in that repository, the plan is **Blocked** unless it includes a migration decision and consistency update for all methods. This prevents dead branches and invented internal error codes.

---

## Required Inputs (Staged, Targeted Reads)

Read inputs in a targeted sequence to minimize token usage. Do NOT read full files unless specifically required.

1. **Grep the WBS row** to extract work package definition, RTM links, dependencies, and completion criteria:
   ```
   Grep "| [WBS ID] |" Docs/05-Development/wbs.md (output_mode: "content", -A 2)
   ```

2. **Extract RTM link IDs** from the WBS row, then grep the RTM file for only those IDs:
   ```
   Grep "[FR-X|INV-X]" Docs/02-Requirements/RTM-requirementes-traceability-matrix.md (output_mode: "content")
   ```

3. **Grep Architecture Invariants** for only the referenced INV-X IDs:
   ```
   Grep "INV-[X]" Docs/03-Architecture/01-architecture-invariants.md (output_mode: "content", -A 3)
   ```

4. **Read Protocol Index** only when Protocol Schema Layer is impacted (determined in Step 2.1):
   ```
   Read Docs/04-Protocol/00-protocol-index.md
   ```

5. **Read API Boundaries** only when Transport is impacted (determined in Step 2.1):
   ```
   Read Docs/03-Architecture/05-api-boundaries.md
   ```

**Path verification rule**: Before reading any required input, verify the path exists. If a listed path does not exist, search for the closest match and record the actual path used in the Inputs Verified table (Step 0.5).

---

## Instructions

**N/A Rule**: If a gate does not apply to this WBS, write: "[Gate Name]: N/A — [one-line reason]." and skip the gate's table.

### Step 0: Receive WBS ID and Load Context

User provides WBS ID (e.g., "2.5.1"). Extract from WBS:
- Work package name and description
- Primary outputs
- RTM links (invariants, requirements)
- Dependencies
- Completion criteria

**Predecessor plan**: If a prior WBS in the same series exists (e.g., 2.4.x before 2.5.x), grep the predecessor plan for `### Canonical Service Pipeline`, `### Scope Lock`, and `### Error Surface Contract` sections to identify established patterns, naming conventions, and structural decisions that this plan should follow for consistency.

---

### Step 0.5: Inputs Verified Gate

Complete this table before proceeding to Step 1. Every row must have a proof line.

| Input | Found | Proof | Notes |
|-------|-------|-------|-------|
| WBS row | [ ] | File, line range, exact WBS ID match | |
| RTM entries | [ ] | File, line range for each linked requirement/invariant | |
| Invariant IDs | [ ] | File, line range for each referenced INV-X | |
| Protocol exports (if relevant) | [ ] | Schema file, export line, confirmed via grep | |
| API boundary surface (if relevant) | [ ] | File, section where boundary is defined | |
| Predecessor WBS plan (if exists) | [ ] | File path, key patterns to follow | |

**Blocking rules with nuance**:

- **If RTM or invariant mapping is missing for a WBS that changes behavior**: Plan is **Blocked**. These inputs are required for behavioral changes.
- **If a required input is missing but the WBS is test-only or refactor-only with no behavior change**: Proceed with a documented exception. Add a mandatory follow-up item to repair traceability.
- **If any row contradicts another input**: Plan is **Blocked** until resolved.

**If all critical rows are checked**: Proceed to Step 0.6.

---

### Step 0.6: Protocol Alignment Gate

**Required whenever ANY errorCode is mentioned in the plan**, even if there are no HTTP endpoints.

**Error Code Inventory**:

| errorCode | Location in Plan | Protocol Proof | Status |
|-----------|------------------|----------------|--------|
| `[code]` | [Plan section] | `grep '[code]' [protocol file]` → line N | [ ] Verified |

**Rules**:
1. Enumerate every `errorCode` string the plan introduces or references
2. For each, provide the grep command and line proof showing it exists in the protocol `ErrorCode` enum
3. If any errorCode is NOT in the protocol enum, the plan is **Blocked**
4. Do not invent error codes like `INTERNAL_ERROR` unless they exist in protocol

**Envelope shape verification** (if service functions return `ServiceResult`):
- Verify `ServiceResult` type definition matches plan's assumed shape
- Grep the actual type file and confirm: `{ ok: true, data: T } | { ok: false, error: ServiceError }`
- Confirm `ServiceError.errorCode` is typed as `ErrorCodeType` from protocol

---

### Step 0.65: Type Boundary Gate

**Required whenever raw string inputs are parsed into branded/refined types.**

For each input that gets parsed into a stronger type, trace its lifecycle:

| Raw Input | Target Type | Conversion Site | Value Used Downstream | Compile Proof |
|-----------|-------------|-----------------|----------------------|---------------|
| `[raw input]` | `[target type]` | [conversion site] | `parsed.data` | typecheck gate |

**Rules**:
1. If the plan parses a value into a stronger type, every downstream call **must** use the parsed value
2. Plans that show raw value usage after parsing are **Blocked**
3. The "Compile Proof" column must reference a verification step (typically `npm run typecheck`)

---

### Step 0.7: Repository Signaling Contract Gate

**Required whenever ANY repository method is called by service code in this WBS.**

For every repository method this WBS will call, complete this matrix:

| Method | Signature | Success Shape | Error Shape | Throws? | Service Handling Rule |
|--------|-----------|---------------|-------------|---------|----------------------|
| `findById` | `Promise<RepositoryResult<T>>` | `ok: true, data: T` | `ok: false, error` | No | `mapRepositoryError` |
| `findAllVersions` | `Promise<T[]>` | Array of artifacts | Empty array (none found) | Yes (infra) | Empty → `NOT_FOUND`; try/catch → `INTERNAL_ERROR` |
| `exists` | `Promise<boolean>` | `true` / `false` | N/A | Yes (infra) | try/catch → `INTERNAL_ERROR` |

**Hard rules**:
1. The service pipeline (Step 3.2) must explicitly match this table
2. Failure Modes (Step 6) must include error handling for every "Throws? Yes" method
3. If a method throws on infra failures, the service plan must include try/catch and define the resulting error surface

**Behavior Ownership** (required for each semantic translation):

| Method | Repository Returns | Service Interpretation | Owner |
|--------|-------------------|----------------------|-------|
| `[method]` | [raw return] | [domain interpretation] | Service |

**Infra Exceptions Policy** (required decision):

| Dependency | Can Throw? | Chosen Policy | How Tested |
|------------|-----------|---------------|------------|
| `[dependency]` | Yes/No | Catch → X / Allow 500 | [test or N/A] |

**Policy options**:
- `Catch → INTERNAL_ERROR`: Service catches and returns structured error
- `Allow framework 500`: Exception propagates to framework error handler
- Either is valid, but must be consistent within the service and tested if caught

---

### Step 0.8: Behavior Guarantee Gate

**Required whenever a completion criterion depends on behavior that could be incidental to a dependency.**

For each behavior the service layer must guarantee, document how it is enforced independently of downstream implementations:

| Behavior | Must Hold Even If Dependency Changes | Where Enforced | Test ID |
|----------|-------------------------------------|----------------|---------|
| `[behavior]` | Yes | [enforcement site] | [test ID] |

**Rules**:
1. If a completion criterion requires a behavior (e.g., "returns artifacts ordered by createdAt"), the plan **must** enforce it at the boundary owner layer
2. The enforcement **must** be proven by a test that does not rely on dependency ordering or incidental behavior
3. If the plan relies on repository ordering without service-layer enforcement, it is **Blocked**

**Test design requirement**: Tests proving behavior guarantees should use fixtures that would expose ordering bugs if the guarantee were removed.

---

### Step 1: Confirm Current State and Classify Work

**1.1 Current State Assessment**

Identify what already exists:
- File paths and short excerpts/summaries
- Existing schemas, types, tests
- Dependencies on this work

**1.2 Work Classification**

Classify as one of:
- New capability
- Refactor
- Bug fix
- Protocol evolution
- API change
- Test coverage

**1.3 ADR Gate**

If any protocol or API contract change is required:
- **STOP** and draft an ADR delta before proposing code
- Include the ADR delta in the plan document

---

### Step 2: Plan the Change with Explicit Boundaries

**2.1 Boundary Surfaces Impacted**

Mark each as impacted or not, with explanation:

```markdown
### Boundary Surfaces Impacted

- [ ] Transport (HTTP handlers, routes)
- [ ] Application (services, orchestration)
- [ ] Protocol Schema Layer (schemas, types, validation)
- [ ] Infrastructure (persistence, adapters)
```

**2.2 Invariants and Enforcement**

| Invariant | How Enforced | What Tests Prove | What Tests Do Not Prove |
|-----------|--------------|------------------|-------------------------|
| INV-X | [mechanism] | [scope of proof] | [limitations] |

**2.3 Contract and Evolution Handling**

- Is behavior being **tightened** or **loosened**?
- If tightening: Who might break? Where?
- If loosening: What new inputs are accepted?

**Semantic Decisions** (document choices that future reviewers might re-debate):

| Topic | Options Considered | Decision | Rationale | Test Coverage |
|-------|-------------------|----------|-----------|---------------|
| `[topic]` | [options] | [decision] | [rationale] | [test IDs] |

**Tightening with Deferred Integration** (required when validation is added but integration to callers is a future WBS):

| Question | Answer |
|----------|--------|
| Future integration entry points | [e.g., `createPlan`, `createCritique`, `createDecision` in WBS 3.2.x] |
| What will start failing there | [e.g., Artifacts with invalid supersession chains] |
| Producer search command for future WBS | `grep -r "repo.create" apps/service/src/service/` |
| How regressions will be detected before merge | [e.g., Integration tests in 3.2.x, existing tests remain green] |

If no tightening or no deferred integration, write: "Tightening impact: N/A."

**2.4 Protocol Change Gate (Conditional — triggered when Protocol Schema Layer is impacted)**

If any schema, DTO, or validation rule is being added or modified, complete these subsections:

**Backward Compatibility Analysis**:

| Change | Tightening or Loosening | Affected Producers | Risk |
|--------|------------------------|-------------------|------|
| [field/schema change] | [Tightening/Loosening] | [List callers/constructors] | [What breaks] |

**If tightening**: Document what fails, where, and how you will detect it before merge. Include grep commands to find all producer sites.

**Migration plan** (if breaking): Steps to update all producers, or justification for why no migration is needed.

**2.5 Scope Lock**

Define the concrete boundary of this WBS item. This section is enforceable, not aspirational.

**In-scope files** (exhaustive list of files that may be created or modified):

| File | Action (Create/Modify) | Justification |
|------|----------------------|---------------|
| `path/to/file.ts` | Create | [Why] |
| `path/to/other.ts` | Modify | [Why] |

**Out-of-scope files** (files that are explicitly NOT touched, even if related):

| File | Reason |
|------|--------|
| `path/to/related.ts` | [Why not touched — e.g., "out of WBS scope", "modification would require separate WBS"] |

**Allowed cross-cutting edits**: Test files and index re-exports that directly support in-scope files are permitted without a separate WBS item. Each must be listed in the in-scope table with justification.

**Scope violation rule**: Any edit to a file not listed in the in-scope table requires either:
1. A new WBS item, OR
2. An addendum approved by the reviewer before the edit is made

**2.6 Interface Contract Gate (Required when any interface is modified or relied upon)**

For each interface method the plan modifies or depends on:

| Method | Exact TypeScript Signature | Async? | Error Signaling Style |
|--------|---------------------------|--------|----------------------|
| `[method]` | `[signature]` | Yes/No | [style] |

**Consistency rules**:
- Implementations must match the signature exactly (including async)
- Error signaling style must be consistent across methods in the same interface (see Non-Negotiable Constraint #6)
- If adding a new method, it must follow the existing interface's signaling style

**Verification gate**: Run `npm run typecheck` immediately after interface edits, before any further implementation work.

**2.7 Method Naming and Semantics Check (Required when adding new methods)**

For each new method introduced:

| Method Name | Implied Semantics | Documented? | Consistent with Existing Methods? |
|-------------|-------------------|-------------|-----------------------------------|
| `[method]` | [semantics] | [Yes/No — JSDoc] | [Yes/No — pattern] |

**Checklist**:
- [ ] Name implies ordering/filtering semantics → documented in JSDoc
- [ ] Return type implies error states that match actual behavior
- [ ] Existing methods use the same naming conventions (e.g., `findX` vs `getX`)
- [ ] If inconsistent, either rename or document the semantic contract explicitly

**2.8 Release and Rollout Section (Protocol Changes Only)**

If this is a protocol package change, include:

| Section | Content |
|---------|---------|
| Versioning Plan | How affected packages will be versioned |
| Downstream Update Plan | How monorepo consumers will be updated |
| Rollback Plan | Steps if downstream failures appear after merge |
| Smoke Verification | Minimum verification beyond unit tests |

---

### Step 3: Implementation Plan

**3.1 Files to Modify or Add**

| File | Change Type | Justification |
|------|-------------|---------------|
| `path/to/file.ts` | Create/Modify | [Why touched] |

**Files NOT touched** (even if tempting): [list with reasons]

**3.2 Pipeline Step Numbering Contract**

If the work includes a multi-step execution pipeline (e.g., service function with validation → persistence → response):

1. Define **canonical step numbers** as a table. This is the single source of truth for execution order.
2. All tests **must reference these step numbers** in their descriptions or comments.
3. Include a **precedence statement** when multiple validations exist (e.g., "Step 1 short-circuits before Step 2").
4. **Behavior ownership statement** required for any step that translates repository semantics to domain semantics.

| Step | Name | Error Code | Triggered When |
|------|------|------------|----------------|
| `[N]` | [name] | `[code]` | [condition] |

**Behavior Ownership** (required inline for translation steps):

> "[Repository] returns [value]. **Service** maps this to `[interpretation]`."

**3.2.5 Validation Ownership Gate**

**Required whenever inputs are validated** (route params, body fields, query strings, etc.).

For each input validated in this WBS, declare the single owner and prohibition on duplicate validation:

| Input | Validation Rule | Owner | Other Layers Must Not Validate | Evidence |
|-------|-----------------|-------|-------------------------------|----------|
| `[input]` | [rule] | [owner] | [prohibition] | [plan section] |

**Rules**:
1. Each input has exactly ONE validation owner
2. If both route and service validate the same field with the same rule, the plan is **Blocked** unless:
   - A documented reason exists (e.g., defense-in-depth for security-critical inputs)
   - The plan shows how drift between the two validations is prevented (shared schema reference)
3. The "Evidence" column must point to specific plan sections or code locations

**Common ownership patterns**:
- **Route owns**: Body schema validation, content-type checks, auth tokens
- **Service owns**: Business rule validation, cross-field validation, type parsing of IDs
- **Shared (with justification)**: Security-critical inputs where defense-in-depth is required

**3.3 Test Strategy Selection**

**Required decision point** whenever timestamps, UUIDs, random values, or external I/O appear in the work:

| Nondeterminism Source | Strategy Options | Selected | Justification |
|----------------------|-----------------|----------|---------------|
| [source] | [options] | [choice] | [why] |

**Consistency rule**: The selected strategy must be applied uniformly across all test suites (unit and endpoint). If unit tests and endpoint tests use different strategies for the same source, document the reason and ensure no test asserts exact values that it cannot control.

**3.4 Error Surface Contract**

**Required** whenever the work includes an HTTP endpoint or service function that returns errors.

**ErrorCode-to-HTTP mapping** (for each error code used in this WBS):

| errorCode | HTTP Status | Triggering Condition | Tests That Prove |
|-----------|-------------|---------------------|-----------------|
| `[code]` | [status] | [condition] | [test IDs] |

**Envelope shape invariants** (verified against protocol):
- Success: `{ ok: true, data: T }` — matches `ServiceResult` in `service/types.ts`
- Error: `{ ok: false, error: { errorCode: ErrorCodeType, message: string, details?: Record<string, unknown> } }`

**Hard rule**: Endpoint tests must assert HTTP status code for at least one representative error per error class. Asserting only the envelope body is insufficient — the status code must be verified to confirm the helper/framework maps errors correctly.

**3.5 Transport Error Flow Gate**

**Required whenever Transport boundary is impacted** (checked in Step 2.1).

**Default rule**: All route errors must flow through `sendServiceResult`, including parameter validation errors.

**Options** (choose one per route):

| Option | When to Use | Requirement |
|--------|-------------|-------------|
| **Preferred**: Shared helper (e.g., `parseParamsOrValidationError`) | Standard param validation | Returns `ServiceResult` for uniform flow |
| **Allowed**: Inline validation | `sendServiceResult` cannot represent the error | Written justification + follow-up WBS to fix |

**Required evidence in plan**:

1. **Route validation table** — For each route in scope:

| Route | Validation Points | Flow Mechanism | Envelope Consistent? |
|-------|-------------------|----------------|---------------------|
| `[route]` | [validations] | `sendServiceResult` | Yes/No |

2. **At least one endpoint test** per route that asserts:
   - HTTP status code for a validation failure
   - Response envelope shape matches `ServiceResult` error format

**3.6 Implementation Order**

Sequence changes to reduce risk:
1. Blast radius discovery before shared primitive edits
2. Tests before implementation when appropriate
3. Incremental verification gates

**3.7 DRY and Helper Policy**

- If adding helpers: define responsibility and location
- Do not introduce new duplication
- If duplication unavoidable: justify and log follow-up WBS

**3.8 Code Proposals**

In the planning phase, propose code as follows:
- **Existing files**: Show diff-style output, marked as **proposed** until plan approval
- **New files**: Show full content with file path and creation justification
- **Unconfirmed files**: Show pseudocode snippets and file path placeholders only

---

### Step 4: Verification Plan with Evidence Gates

**4.1 Completion Criteria Checklist**

For each WBS completion criterion:

| Criterion | Verification Method | Command/Check |
|-----------|---------------------|---------------|
| [Criterion] | [Method] | [Exact command] |

**4.2 Evidence Artifacts**

Define where outputs are saved:
- `Docs/05-Development/WBS-<major>/evidence/<wbs-id>.<topic>.txt`
- Include commands with outputs for reproducibility

**4.3 Producer-Focused Risk Checks (Tightened Validation)**

If tightening a primitive or schema:
- Identify likely producer entry points
- Add targeted repo searches for constructors/mapping functions
- If assuming "low risk", justify with evidence collection steps

**4.4 Test Resilience Rules**

- Assertions on stable outcomes: pass/fail, path terminal segment, message substring
- Avoid assertions on undocumented library internals
- No console output in tests
- Diagnostic detail in comments or explicit debug flag (off by default)

**4.5 Assumption Verification Gates**

List assumptions the plan depends on. Each must be verified before marking the WBS complete:

| Assumption | How to Verify | Verified? |
|-----------|---------------|-----------|
| `[assumption]` | [verification method] | [ ] |

**Categories to include** (check each that applies):
- [ ] Interface signature assumptions
- [ ] Protocol enum assumptions
- [ ] File path assumptions
- [ ] Existing helper pattern assumptions
- [ ] Error signaling style assumptions

**4.6 Smoke Verification**

When unit tests may not catch runtime behavior:
- Minimal smoke step (local service route, extension command)
- Keep minimal and in scope
- Document deferral if runtime not yet available

---

### Step 5: Compliance Checklist

**Four Laws of Protocol-Driven Architecture**

| Law | Status | Notes |
|-----|--------|-------|
| Law 1: Protocols Define Reality | [ ] Verified | [How enforced] |
| Law 2: Artifact Immutability | [ ] Verified / N/A | [How or why N/A] |
| Law 3: Domain Logic Protocol Agnostic | [ ] Verified / N/A | [How or why N/A] |
| Law 4: Evolution Requires Explicit Decisions | [ ] Verified | [ADR if applicable] |

**SOLID Principles**

| Principle | Status | Notes |
|-----------|--------|-------|
| Single Responsibility | [ ] Verified | |
| Open/Closed | [ ] Verified / N/A | |
| Liskov Substitution | [ ] Verified / N/A | |
| Interface Segregation | [ ] Verified / N/A | |
| Dependency Inversion | [ ] Verified / N/A | |

**Repository Error Signaling Consistency**

| Repository | Signaling Style | New Methods Follow Style? |
|------------|-----------------|---------------------------|
| `[repo]` | [style] | [x] Yes / Blocked |

**DRY**

- [ ] No duplication introduced
- [ ] If duplication: justified and follow-up noted

**Non-Compliant?** → Revise the plan to resolve. Do not just note it.

---

### Step 6: Failure Modes with Detection Coverage

List plausible failure modes. Every row must have a detection coverage statement.

**Runtime Failure Modes**:

| ID | Failure Mode | Prevention | Detection Coverage | Risk Accepted? |
|----|-------------|------------|-------------------|----------------|
| FM-1 | [Runtime mode] | [Step X or mechanism] | [detection category] | No |

**Planning Assumption Failure Modes**:

| ID | Assumption Failure | Verification Gate | If Wrong, What Breaks |
|----|-------------------|-------------------|----------------------|
| FM-A1 | [assumption failure] | [verification gate] | [what breaks] |

**Concurrency Notes** (required if plan uses pre-check → create pattern):

| Pattern | Authoritative Guard | Concurrency In Scope? | Notes |
|---------|--------------------|-----------------------|-------|
| `[pattern]` | [guard] | Yes/No | [notes] |

**Detection coverage categories** (use exactly one per runtime failure row):
- `Prevented by validation` — Cannot occur due to schema/type enforcement
- `Detected by unit test [ID]` — Caught by named test
- `Detected by integration test [ID]` — Caught by named endpoint test
- `Not detected — risk accepted` — Must include justification and follow-up work item

**Accepted risk constraint**: Each accepted risk must have a documented follow-up work item. If a WBS has more than two accepted risks, the plan requires explicit reviewer approval before proceeding.

---

### Step 7: Definition of Ready

Before marking the plan as ready for review, verify these objective readiness checks:

- [ ] All Inputs Verified table rows are checked (Step 0.5)
- [ ] Protocol Alignment Gate completed — all error codes verified (Step 0.6)
- [ ] Type Boundary Gate completed — all parsed types propagated downstream (Step 0.65)
- [ ] Repository Signaling Contract Gate completed — all repo methods have handling rules (Step 0.7)
- [ ] Behavior Guarantee Gate completed — all required behaviors enforced at boundary owner (Step 0.8)
- [ ] Interface Contract Gate completed — all signatures verified (Step 2.6)
- [ ] Validation Ownership Gate completed — no duplicate validation without justification (Step 3.2.5)
- [ ] Transport Error Flow Gate completed — all routes use consistent error flow (Step 3.5, if Transport impacted)
- [ ] All assumptions in Assumption Verification Gates have a verification method (Step 4.5)
- [ ] All commands in the verification plan are runnable as written (file paths exist or will be created by prior steps)
- [ ] File list in Scope Lock (Step 2.5) includes every file that will be touched — no unknowns
- [ ] Every accepted risk in Failure Modes has a documented follow-up
- [ ] Any follow-up WBS items discovered during planning are listed with short descriptions

**Follow-up WBS items** (discovered during planning):

| ID | Description | Triggered By |
|----|-------------|-------------|
| [TBD] | [Short description] | [UF-X or FM-X] |

If all checks pass, set plan status to **Plan Review** and present for approval.

If any check fails, set plan status to **Blocked** and list the unresolved items.

---

## Output Format

Save to: `Docs/05-Development/WBS-<major>/<wbs-id>-<name-slug>.md`

Where `<major>` is the first segment of the WBS ID (e.g., WBS 2.5.1 → `WBS-2`).

Follow the section structure from the instructions above. Use lettered sections:
- A. Change Plan (from Steps 1-2)
- B. Implementation Plan (from Step 3)
- C. Verification Plan (from Step 4)
- D. Compliance Checklist (from Step 5)
- E. Failure Modes (from Step 6)
- F. Definition of Ready (from Step 7)
- G. Execution Checklist

Omit gates that are N/A. Include the "Unexpected Findings for Review" table after the header.

---

## Error Handling

### If File Contents Needed
- List exact paths needed and why
- Ask user before assuming content

### If Predecessor WBS Plan Not Found
- Note absence in Inputs Verified table
- Proceed with caution — explicitly document any pattern assumptions

---

**Purpose**: Comprehensive WBS plan authoring for ai-collab
**Status**: Active
