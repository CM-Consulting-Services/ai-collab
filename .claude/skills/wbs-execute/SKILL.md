# WBS Execute

Structured execution of a single WBS work package with Four Laws compliance, RTM traceability, and verification evidence.

## When to Use This Skill

Activate this skill when the user:
- Says "execute WBS [ID]" or "wbs execute [ID]"
- Wants to implement a specific work package
- Has selected a WBS ID from dev-kickoff and is ready to implement

**Prerequisite**: Use dev-kickoff first to select a WBS ID. This skill executes the selected package.

---

## Non-Negotiable Constraints

1. **No implementation outside this WBS item** — Scope is fixed by WBS definition
2. **No file invention** — Ask for file contents when needed
3. **No assumption of exports, signatures, or behavior** — Do not assume exported symbols, function signatures, validation order, or behavior guarantees without verifying source or tests. Prove assumptions; do not encode them.
4. **Protocol/API changes require ADR first** — Stop and draft ADR delta before coding
5. **Four Laws compliance** — Every change must respect protocol-driven architecture
6. **SOLID and DRY enforcement** — No duplication without justification
7. **RTM traceability required** — Changes must trace to requirements

---

## Execution Mode

This skill supports two interaction modes. Default to **execution mode** unless the user explicitly requests interactive review.

| Mode | Behavior | When to Use |
|------|----------|-------------|
| **Execution mode** (default) | Proceed through all phases automatically. Stop only on STOP conditions (ADR required, blocked dependency, ambiguous requirement). | Normal WBS execution; chained workflows |
| **Interactive mode** | Pause after each phase for user review. | User says "step by step", "review each phase", or "interactive" |

**STOP conditions** (both modes):
- Protocol or API contract change detected → draft ADR delta
- Blocked dependency discovered → report and halt
- Ambiguous or contradictory completion criteria → ask for clarification
- Unexpected finding that changes scope → report before continuing

---

## Reference Files

| File | Purpose | When to Read |
|------|---------|--------------|
| `Docs/02-Requirements/RTM-requirementes-traceability-matrix.md` | Requirement traceability | Always (for RTM links) |
| `Docs/03-Architecture/01-architecture-invariants.md` | Invariant enforcement | Always (for compliance) |
| `Docs/04-Protocol/00-protocol-index.md` | Protocol registry | Schema/protocol work |
| `Docs/03-Architecture/05-api-boundaries.md` | Boundary surfaces | API/transport work |
| `Docs/04-Protocol/01-schema-definitions-v1.md` | Schema specs | Schema work |
| `Docs/04-Protocol/02-api-contract-spec-v1.md` | API contracts | API work |
| `Docs/05-Development/wbs.md` | WBS definitions | Get completion criteria |

---

## Instructions

### Step 0: Receive WBS ID and Classify Work

The user provides a WBS ID (e.g., "0.2.1"). Extract from the WBS:
- Work package name and description
- Primary outputs
- RTM links (invariants, requirements)
- Dependencies
- Verification evidence required
- Completion criteria

```
Grep "| 0.2.1 |" Docs/05-Development/wbs.md (output_mode: "content", -A 1)
```

**Work Classification** — Determine the type before proceeding. This drives which sections are required vs skipped:

| Classification | Boundary Checklist | Compliance Evidence | Example |
|---------------|-------------------|--------------------|---------|
| **Production code** | Full boundary analysis required | Full compliance checklist | New service function, schema change |
| **Test only** | Skip — mark "N/A: test-only WBS" | Reference test file as enforcement point | 0.X.2 fail-closed, 0.X.3 error shape |
| **Documentation only** | Skip — mark "N/A: documentation-only WBS" | Reference document as enforcement point | Governance checklist, ADR |
| **Mixed** | Full boundary analysis for production portions | Full compliance checklist | New feature with tests |

---

### Step 1: Plan the Change (Phase A)

Before any code, produce a structured plan:

```markdown
## Executing: [WBS ID] - [Name]

### A. Change Plan

**Work Classification**: [production code | test only | documentation only | mixed]

**Boundary Surfaces Impacted**:
- [ ] Transport (HTTP handlers, routes)
- [ ] Application (services, orchestration)
- [ ] Domain (schemas, types, validation)
- [ ] Infrastructure (persistence, adapters)

[If test-only or documentation-only: "N/A: [classification] WBS — no production boundaries impacted."]

**Invariants That Must Hold**:
| Invariant | How Enforced |
|-----------|--------------|
| INV-X | [Enforcement mechanism] |

**Protocol/API Changes Required**:
- [ ] None - proceed to implementation
- [ ] Yes - STOP and draft ADR delta first

**RTM Traceability**:
| RTM Link | Requirement | How Addressed |
|----------|-------------|---------------|
| [ID] | [Summary] | [Implementation approach] |
```

**Decision Gate**: If protocol or API contract changes are required, STOP. Output an ADR delta draft instead of proceeding to implementation.

---

### Step 1.5: Unexpected Findings (Phase A.5)

During planning or early implementation, record any discoveries that deviate from the WBS plan's assumptions. This section is mandatory — even if empty, state "No unexpected findings."

```markdown
### A.5 Unexpected Findings

| ID | Finding | Impact | Action |
|----|---------|--------|--------|
| UF-1 | [What was discovered] | [How it affects scope or assumptions] | [Adjust plan / Defer to follow-up WBS / Accept as-is] |

[Or: "No unexpected findings."]
```

**Rules**:
- If a finding changes scope: report and get confirmation before continuing (both modes)
- If a finding invalidates a plan assumption: adjust the implementation, do not silently proceed
- If a finding is out of scope: log it with a follow-up WBS reference and continue

---

### Step 2: Implement (Phase B)

Provide code changes as patch-style output:

```markdown
### B. Implementation

**Files Changed**:
| File | Change Type | Description |
|------|-------------|-------------|
| `path/to/file.ts` | Create/Modify | [Brief description] |

**Patch Output**:
```diff
--- a/path/to/file.ts
+++ b/path/to/file.ts
@@ -0,0 +1,N @@
+[new content]
```

**Duplication Check**:
- [ ] No duplication introduced
- [ ] Duplication unavoidable - Justification: [reason] - Follow-up WBS: [ID or "propose new"]
```

**Implementation Rules**:
- Prefer pure functions
- Explicit boundaries between layers
- Minimal change set
- Reversible changes (no destructive refactoring)

---

### Step 3: Verify (Phase C)

Provide concrete verification tied to WBS completion criteria. **Evidence must include raw command output or file paths, not just assertions that checks passed.**

```markdown
### C. Verification

**Completion Criteria** (from WBS):
- [ ] [Criterion 1]
- [ ] [Criterion 2]

**Verification Steps**:
1. [Step]: `[command]` → Expected: [outcome]
2. [Step]: `[command]` → Expected: [outcome]

**Evidence** (raw output required):
| Check | Command | Result | Pass? |
|-------|---------|--------|-------|
| TypeScript compiles | `npm run typecheck` | [paste output or summary] | [x] |
| Tests pass | `npm test` | [N passed, 0 failed] | [x] |
| No production files modified | `git diff --name-only -- '*.ts' ':!*.test.ts'` | [output] | [x] |
```

**Evidence rules**:
- Every verification step must be executed, not just described
- Raw command output (or meaningful summary with counts) is required
- If a check fails, the WBS is NOT complete — fix the issue or document why it is accepted

---

### Step 4: Compliance Checklist (Phase D)

Confirm compliance with architectural constraints. **Every "Compliant" row must reference a concrete enforcement point.**

```markdown
### D. Compliance Checklist

**Four Laws of Protocol-Driven Architecture**:
| Law | Status | Enforcement Point |
|-----|--------|-------------------|
| Law 1: Protocol Supremacy | [ ] Compliant | [File:line or test ID that proves it] |
| Law 2: Artifact Immutability | [ ] Compliant / N/A | [File:line or why N/A] |
| Law 3: Lifecycle in Application | [ ] Compliant / N/A | [File:line or why N/A] |
| Law 4: Infrastructure Replaceable | [ ] Compliant / N/A | [File:line or why N/A] |

**SOLID Principles**:
| Principle | Status | Enforcement Point |
|-----------|--------|-------------------|
| Single Responsibility | [ ] Compliant | [File:line or test ID] |
| Open/Closed | [ ] Compliant / N/A | |
| Liskov Substitution | [ ] Compliant / N/A | |
| Interface Segregation | [ ] Compliant / N/A | |
| Dependency Inversion | [ ] Compliant / N/A | |

**DRY (Don't Repeat Yourself)**:
- [ ] No duplication introduced
- [ ] If duplication: justified and follow-up noted
```

**Compliance evidence rule**: A row marked "Compliant" without a file path, line reference, or test ID is incomplete. N/A rows require a one-line justification (e.g., "No artifacts created — test-only WBS").

---

### Step 5: Update Implementation Status

After verification passes, update `implementation-status.md`:

```markdown
### E. Status Update

**Edit**: `Docs/05-Development/implementation-status.md`

| WBS ID | Status | Evidence Link | Notes |
|--------|--------|---------------|-------|
| [ID] | Complete | [evidence path] | [brief note] |

**Change Log Entry**:
`YYYY-MM-DD | [WBS ID] | Complete | [Brief description of what was delivered]`
```

---

## Output Template

When executing, produce this structured output:

```markdown
# WBS Execution: [ID] - [Name]

## A. Change Plan
[Plan content with work classification]

## A.5 Unexpected Findings
[Findings table or "No unexpected findings."]

## B. Implementation
[Patches and file changes]

## C. Verification
[Steps, evidence table with raw output]

## D. Compliance Checklist
[Four Laws, SOLID, DRY — with enforcement points]

## E. Status Update
[implementation-status.md changes]
```

---

## Error Handling

### If RTM Links Cannot Be Traced
- Stop and ask user to clarify requirement mapping
- Do not implement without traceability

### If Protocol/API Change Required
- Stop implementation
- Output ADR delta draft with:
  - Decision to make
  - Options considered
  - Recommended option
  - Impact on existing contracts
- Wait for user approval before proceeding

### If Completion Criteria Unclear
- Ask user for clarification
- Do not mark complete without clear criteria

### If Duplication Is Unavoidable
- Document justification
- Propose follow-up WBS item for consolidation
- Proceed only with user acknowledgment

### If Unexpected Finding Changes Scope
- Log finding in A.5 table
- Report to user with impact assessment
- Do not proceed past the affected phase until resolved

---

## Success Criteria

The skill has successfully executed when:
- WBS item is implemented per its definition
- Work classification determined and checklist behavior driven from it
- Unexpected findings captured (or explicitly "none")
- All completion criteria are met
- Verification evidence is documented **with raw command output**
- Four Laws compliance confirmed **with enforcement points**
- SOLID/DRY compliance confirmed **with enforcement points**
- implementation-status.md updated to Complete
- Change log entry added

---

**Purpose**: Disciplined, traceable WBS execution for ai-collab
**Status**: Active
