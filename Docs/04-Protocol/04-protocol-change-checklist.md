# Protocol Change Checklist

| | |
|------------|----------------------------------------------|
| **Project** | AI Code Collaboration Tool |
| **Purpose** | Step-by-step checklist for making protocol changes |
| **Status** | Active |
| **Authority** | Governance artifact — derived from protocol index, versioning rules, and ADR index |

---

## 1. Purpose

This checklist consolidates governance rules from three authoritative sources into a single actionable reference. Follow this checklist for every protocol change.

**Authoritative sources** (this checklist derives from, does not replace):
- Protocol Index: `Docs/04-Protocol/00-protocol-index.md` — What protocols exist, what requires update/ADR
- Versioning and Evolution: `Docs/04-Protocol/03-versioning-and-evolution.md` — Compatibility rules, version increment rules, evolution process
- ADR Index: `Docs/03-Architecture/09-decision-records/adr-000-index.md` — When and how to write ADRs

---

## 2. Pre-Change Assessment

Complete before writing any code.

- [ ] **Identify affected protocol(s)**: Look up PROTO-ID in `00-protocol-index.md` Section 4
- [ ] **Classify the change**:
  - Compatible: Adding optional fields with defaults, adding new types, relaxing constraints, adding endpoints, adding error codes for new conditions
  - Breaking: Removing/renaming fields, changing types, adding required fields without defaults, tightening constraints, changing semantics, removing enum values
  - If ambiguous: Treat as breaking until analysis confirms otherwise
- [ ] **Determine if ADR is required**:
  - Required if: breaking change, affects multiple protocol categories, establishes new patterns, resolves a Known Gap, multiple valid approaches exist, affects security/trust/invariant boundaries
  - Not required if: backward compatible addition, documentation clarification, bug fix aligning behavior with documented contract
- [ ] **Document the change proposal**: What is changing, why, whether breaking or compatible, affected consumers, how consumers should respond

---

## 3. Change Execution

- [ ] **If ADR required**: Draft and get approval before proceeding
- [ ] **Update schema** in `packages/protocol/src/schemas/`
- [ ] **Update type exports** in `packages/protocol/src/index.ts` if new types added
- [ ] **Run verification**: `npm run typecheck && npm run test`
- [ ] **Update all producers** that construct instances of the changed type
- [ ] **Update all consumers** that parse or validate the changed type
- [ ] **Update test fixtures** that create instances of the changed type
- [ ] **Update prompt templates** in `/prompts/` if the change affects model output

---

## 4. Post-Change Verification

- [ ] **Schema unit tests**: New validation rules have tests; existing valid inputs still pass (for compatible changes)
- [ ] **Negative tests**: Invalid inputs are rejected
- [ ] **Documentation updated**:
  - Schema definitions doc (`01-schema-definitions-v1.md`) if field semantics change
  - Architecture docs if boundaries are affected
  - ADR if breaking or significant
  - Protocol index if new protocol added
- [ ] **Version increment applied** (if breaking): Schema version or API version incremented per `03-versioning-and-evolution.md` Section 6
- [ ] **Protocol index updated**: Protocol status reflects current state

---

## 5. Change Tracking

Protocol changes are tracked through:

1. **Git commits**: Use `feat(protocol):` or `fix(protocol):` commit prefix for all protocol changes
2. **ADR trail**: Breaking changes have an ADR in `Docs/03-Architecture/09-decision-records/`
3. **Protocol index**: `00-protocol-index.md` Section 4 table reflects current protocol status after every change
4. **Implementation status**: `Docs/05-Development/implementation-status.md` records WBS completion evidence
5. **Schema definitions doc**: `01-schema-definitions-v1.md` is the human-readable reference; kept in sync with Zod schemas

**Enforcement checkpoint**:
Every protocol change PR must include either:
- A completed checklist section in the PR description, or
- A direct link to a completed checklist artifact

This checkpoint is required for PR approval and WBS completion evidence. Without it, the PR is not eligible for merge.

**Drift detection** (periodic verification):
- Contract tests validate implementation against protocol schemas
- Code review verifies schema validation is applied at boundaries
- `npm run typecheck` catches structural mismatches at compile time

---

## 6. Quick Reference: Change Classification

| Change Type | Compatible? | Version Increment? | ADR Required? |
|-------------|-------------|-------------------|---------------|
| Add optional field with default | Yes | No | No |
| Add new artifact type | Yes | No | No |
| Add new endpoint | Yes | No | No |
| Add new error code (new condition) | Yes | No | No |
| Relax validation constraint | Yes | No | No |
| Remove field | **No** | **Yes** | **Yes** |
| Rename field | **No** | **Yes** | **Yes** |
| Change field type | **No** | **Yes** | **Yes** |
| Add required field without default | **No** | **Yes** | **Yes** |
| Tighten validation constraint | **No** | **Yes** | Likely |
| Change field semantics | **No** | **Yes** | **Yes** |
| Change enum values | **No** | **Yes** | **Yes** |

---

## 7. Protocol Status Definitions

The following status values are used in the protocol index table:

| Status | Meaning | Implementable? |
|--------|---------|----------------|
| **Implemented** | Formal Zod schemas exist, tests pass, exports available | Yes |
| **Specified (Architecture)** | Protocol rules documented at the architectural level only. No formal schemas exist. This status is non-binding and must not be used as an implementation contract. Formal protocol schemas are required before implementation begins. | **No** |
| **Not Implemented** | No specification or schema exists | No |

---

*This checklist is a convenience consolidation. When this checklist conflicts with its source documents, the source documents govern.*
