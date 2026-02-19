---
name: dev-kickoff
description: Development session kickoff for structured WBS-driven work. Anchors Claude to authoritative artifacts, selects a work package, and enforces Four Laws compliance. Use when user says "dev kickoff" or "kickoff".
---

# Dev Kickoff

Development session kickoff that anchors Claude to authoritative artifacts and initiates structured, traceable work against the Work Breakdown Structure.

## When to Use This Skill

Activate this skill when the user:
- Says "dev kickoff" or "kickoff"
- Wants to start implementation work on a specific WBS item
- Needs to select and execute a work package

**Note**: This is a standalone alternative to the general onboarding skill. Use this when starting focused development work rather than general project catch-up.

---

## Non-Negotiable Constraints

These constraints apply to ALL work performed after kickoff:

1. **Follow the Four Laws of Protocol-Driven Architecture**
2. **Enforce SOLID and DRY** - If proposing duplication, justify it or refactor
3. **RTM Traceability Required** - No implementation work may introduce new behaviors not traceable to RTM
4. **ADR for Protocol Changes** - No protocol or API contract changes without an ADR entry and explicit note
5. **Small, Reviewable Commits** - Prefer deterministic behavior and incremental changes

---

## Token Efficiency Rules

**Target: ~5K tokens for standard kickoff**

| Rule | Do | Don't |
|------|-----|-------|
| Core files | Read automatically with limits | Read entire files |
| Reference files | Ask before reading | Assume content |
| Output | Concise, structured | Long explanations |

---

## Authoritative Artifacts

### Core Development Files (Read Automatically)

| Artifact | Path | Read Limit |
|----------|------|------------|
| WBS | `Docs/05-Development/wbs.md` | 150 lines |
| Implementation Status | `Docs/05-Development/implementation-status.md` | 100 lines |
| RTM | `Docs/02-Requirements/RTM-requirementes-traceability-matrix.md` | 80 lines |

### Reference Files (Read on Demand)

| Artifact | Path | When to Read |
|----------|------|--------------|
| Development Plan | `Docs/05-Development/development-plan.md` | Phase context needed |
| Four Laws | `Docs/03-Architecture/09-decision-records/four-laws-protocol-driven-architecture.md` | Compliance check |
| Laws to Invariants | `Docs/03-Architecture/laws-to-invariants-mapping.md` | Constraint validation |
| Protocol Index | `Docs/04-Protocol/00-protocol-index.md` | Schema work |
| Schema Definitions | `Docs/04-Protocol/01-schema-definitions-v1.md` | Schema work |
| API Contract | `Docs/04-Protocol/02-api-contract-spec-v1.md` | API work |
| Versioning Rules | `Docs/04-Protocol/03-versioning-and-evolution.md` | Breaking changes |
| Security Boundaries | `Docs/03-Architecture/08-security-and-trust-boundaries.md` | Security work |
| Observability | `Docs/03-Architecture/09-observability.md` | Logging/metrics work |
| Container Diagram | `Docs/03-Architecture/Diagrams/02-container.md` | Architecture context |
| Component Diagram | `Docs/03-Architecture/Diagrams/component-diagram.md` | Component work |
| Sequence: Create Artifact | `Docs/03-Architecture/Diagrams/sequence-create-artifact.md` | Flow understanding |
| Sequence: Close Session | `Docs/03-Architecture/Diagrams/sequence-close-session.md` | Flow understanding |
| ADR Index | `Docs/03-Architecture/09-decision-records/adr-000-index.md` | Decision context |
| ADR Template | `Docs/03-Architecture/09-decision-records/adr-001-template.md` | Creating ADRs |

---

## Instructions

### Step 1: Read Core Files

Read these files automatically to understand current state:

```
Read Docs/05-Development/wbs.md (limit: 150)
Read Docs/05-Development/implementation-status.md (limit: 100)
Read Docs/02-Requirements/RTM-requirementes-traceability-matrix.md (limit: 80)
```

**Token Budget**: ~3K tokens

---

### Step 2: Identify Available Work Packages

From implementation-status.md, identify:
- Work packages with status "Not Started" or "In Progress"
- Any blocked items and their blockers
- Current phase focus

From wbs.md, understand:
- Work package descriptions and outputs
- Dependencies between packages
- Completion criteria

---

### Step 3: Present WBS Selection

Present available work packages to the user:

```markdown
## Dev Kickoff

**Current Phase**: [Phase name from WBS]
**Status Summary**: [X] Not Started | [Y] In Progress | [Z] Blocked

**Available Work Packages** (Phase [N]):

| WBS ID | Name | Status | Dependencies |
|--------|------|--------|--------------|
| X.Y.Z | [Name] | Not Started | [Deps or "None"] |
| ... | ... | ... | ... |

Which WBS ID would you like to execute today?
```

**Token Budget**: ~0.5K tokens

---

### Step 4: After User Selects WBS ID

Once the user selects a WBS ID:

1. **Read the full WBS entry** for that ID (use Grep to locate it)
2. **Extract RTM mappings** from the WBS entry
3. **Read relevant RTM entries** to understand requirements
4. **Read any reference files** needed for the work type

Then present the execution plan:

```markdown
## Executing: [WBS ID] - [Name]

**RTM Traceability**:
- [RTM-ID]: [Requirement summary]
- [RTM-ID]: [Requirement summary]

**Preconditions**:
- [ ] [Precondition 1]
- [ ] [Precondition 2]

**Acceptance Criteria**:
- [ ] [Criterion 1]
- [ ] [Criterion 2]

**Planned Changes**:
1. [Change 1]
2. [Change 2]

**Verification Evidence**:
- [How completion will be verified]

Ready to proceed?
```

---

### Step 5: Execute Work

During execution:
- Produce the minimal change set needed
- Follow Four Laws and SOLID/DRY
- Document any deviations or decisions
- If protocol/API changes needed, create ADR entry first

---

### Step 6: Update Implementation Status

After completing work, automatically update `implementation-status.md`:

1. Change status from "Not Started" to "In Progress" or "Complete"
2. Add evidence links if completing
3. Update the Change Log section with date and note
4. Update the summary counts

**Edit Pattern**:
```
Edit Docs/05-Development/implementation-status.md
- Update status for WBS ID
- Add Change Log entry: YYYY-MM-DD | [WBS ID] | [Status] | [Brief note]
```

---

## Session Output Format

Each dev session should produce:

1. **WBS Selection**: One Level 3 work package identified
2. **RTM Mapping**: Requirement IDs the work traces to
3. **Preconditions**: Listed and verified
4. **Change Set**: Minimal, focused changes
5. **Verification Evidence**: How completion is confirmed
6. **Status Update**: implementation-status.md updated

---

## Error Handling

### If RTM Mapping Not Found
- Stop and ask user to clarify requirements
- Do not proceed without traceability

### If Files Missing
- Report which files are missing
- Ask user to provide content or create files

### If Dependencies Blocked
- Report the blocker
- Suggest alternative work packages
- Do not proceed on blocked items

### If Scope Creep Detected
- Stop and discuss with user
- Scope changes require WBS update first

---

## Example Session

**User**: "kickoff"

**Claude**:
```
## Dev Kickoff

**Current Phase**: Phase 0 - Protocol Foundation
**Status Summary**: 72 Not Started | 0 In Progress | 0 Blocked

**Available Work Packages** (Phase 0):

| WBS ID | Name | Status | Dependencies |
|--------|------|--------|--------------|
| 0.1.1 | Define base artifact schema | Not Started | None |
| 0.1.2 | Define Plan schema | Not Started | 0.1.1 |
| 0.1.3 | Define Critique schema | Not Started | 0.1.1 |
| 0.2.1 | Define error code enum | Not Started | None |
| ... | ... | ... | ... |

Which WBS ID would you like to execute today?
```

**User**: "0.1.1"

**Claude**: [Reads full WBS entry, RTM mappings, presents execution plan, then executes]

---

## Success Criteria

The skill has successfully kicked off when:
- Core files read and understood
- Available work packages presented
- User has selected a WBS ID
- RTM traceability established
- Preconditions and acceptance criteria clear
- Ready to execute minimal change set

---

**Purpose**: Structured, traceable development sessions for ai-collab
**Status**: Active
