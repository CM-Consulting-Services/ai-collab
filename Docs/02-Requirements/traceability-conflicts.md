# Traceability Conflicts Report

| | |
|------------|----------------------------------------------|
| **Purpose** | Document conflicts across requirements documents |
| **Status** | **RESOLVED** - All 22 conflicts resolved Jan 19, 2026 |
| **Date** | January 2026 |

---

## Summary

| Comparison | Conflicts Found | Status |
|------------|-----------------|--------|
| BRD vs Matrix | 4 conflicts | All resolved |
| FRD vs Matrix | 7 conflicts | All resolved |
| TRD vs Matrix | 5 conflicts | All resolved |
| SRD vs Matrix | 6 conflicts | All resolved |
| **Total** | **22 conflicts** | **All resolved** |

### Resolution Policy Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Mapping Philosophy | **B: Primary + Inheritance Notes** | Balances completeness with maintainability |
| Patch Scope v1 | **Out of scope for server** | API Contract Spec v1 already rejects; client-side concept |
| NFR Traceability | **Some are Implementation Guidance** | NFR-3, NFR-4 guide implementation, not protocol |
| Upward Traceability | **Matrix-only with document notes** | Single source of truth in Matrix |

---

## Conflict 1: BO-2 Mapping Mismatch

### Location
- **BRD Section 12**: BO-2 → SR-3.2 (Reference integrity)
- **Matrix Section 1**: BO-2 → BC-2 (Reasoning Evolution)

### The Conflict

**BO-2 Definition** (BRD Section 2):
> "Enable transparent review and challenge of plans and recommendations"

**BC-2 Definition** (BRD Section 4):
> "The ability to evolve reasoning over time without erasing or obscuring prior context"

**Problem**: BO-2 is about *challenging* (Critique capability). BC-2 is about *versioning/history*. These are different concepts.

### Analysis

| Interpretation | Mapping | Justification |
|---------------|---------|---------------|
| "Challenge" = Critique artifacts | BC-1 | Critiques are part of structured capture |
| "Challenge" = iterative refinement | BC-2 | Evolution enables multiple rounds |
| "Review" = audit capability | BC-5 | Review requires retrieval |

### Options

1. **Change Matrix**: Map BO-2 → BC-1 (Critiques are structured capture)
2. **Change Matrix**: Map BO-2 → BC-5 (Review requires audit readiness)
3. **Change Matrix**: Add supporting capabilities column showing multiple BCs
4. **Change BRD**: Clarify BO-2 to align with BC-2 definition
5. **Split BO-2**: Separate "review" and "challenge" into distinct objectives

---

## Conflict 2: BC → FR Coverage Discrepancy

### Location
- **BRD Section 12** (BC to FR table)
- **Matrix Section 9** (Business Capabilities Coverage)

### The Conflict

| Capability | BRD Says | Matrix Says | Delta |
|-----------|----------|-------------|-------|
| BC-1: Structured Reasoning Capture | FR-4, FR-5, FR-6, **FR-7** | FR-4, FR-5, FR-6 | Missing FR-7 |
| BC-3: Decision Traceability | **FR-3**, FR-5, FR-6 | FR-5, FR-6 | Missing FR-3 |

### Analysis

**FR-7** (Schema Validation): BRD argues schema enforcement is required for "consistent, structured form" (BC-1 definition). Valid argument.

**FR-3** (Artifact Identity and Versioning): BRD argues versioning enables "trace decisions back to analyses" (BC-3 definition). Valid argument.

### Options

1. **Change Matrix**: Add FR-7 to BC-1, add FR-3 to BC-3
2. **Change BRD**: Remove FR-7 from BC-1, remove FR-3 from BC-3
3. **Clarify both**: Add rationale explaining why these FRs are/aren't included

---

## Conflict 3: BO-5 Weak Mapping

### Location
- **BRD Section 12**: BO-5 → SR-4.1 (Auth neutrality)
- **Matrix Section 1**: BO-5 → BC-4 (Collaboration Context Management)

### The Conflict

**BO-5 Definition** (BRD Section 2):
> "Enable future integration of AI reasoning into formal engineering workflows"

**BC-4 Definition** (BRD Section 4):
> "The ability to group related reasoning artifacts into a bounded collaboration context"

**SR-4.1 Definition** (SRD Section 4):
> "The system shall not assume: User identity, Authentication provider, Role-based permissions"

**Problem**: Neither mapping directly enables "future workflow integration."

### Analysis

| Current Mapping | Strength | Gap |
|----------------|----------|-----|
| BO-5 → BC-4 | Sessions provide consumable units | Doesn't address integration mechanics |
| BO-5 → SR-4.1 | Auth neutrality avoids vendor lock-in | Design constraint, not enabler |

### Options

1. **Accept weak mapping**: Document that BO-5 is indirectly supported
2. **Add new capability**: Define BC-6 for "Integration Readiness"
3. **Revise BO-5**: Narrow scope to what current capabilities deliver
4. **Add supporting capabilities**: Show BO-5 requires BC-1, BC-4, BC-5 together
5. **Defer**: Mark BO-5 as "future consideration" outside current scope

---

## Conflict 4: Missing BR → Mitigation in Matrix

### Location
- **BRD Section 12**: Has "Business Risk to Mitigation" table
- **Matrix**: No corresponding section

### The Conflict

The BRD contains a complete risk-to-mitigation mapping:

| Risk | Mitigation |
|------|------------|
| BR-1: Cannot defend decisions | FR-9, SR-7.1 |
| BR-2: Biased reasoning propagates | FR-5, BC-2 |
| BR-3: Outdated plans | FR-3 |
| BR-4: Undocumented usage | NFR-2, SR-7.1 |
| BR-5: Amplified unverified reasoning | FR-7, SR-5.1 |

The Matrix does not reproduce this traceability chain.

### Analysis

The Matrix claims to be the "cross-document traceability for all requirements" but omits risk traceability. This creates an incomplete picture.

### Options

1. **Add to Matrix**: Include BR → Mitigation section in Matrix Section 9
2. **Reference only**: Add note in Matrix pointing to BRD Section 12
3. **Remove from BRD**: Move risk traceability exclusively to Matrix
4. **Accept duplication**: Keep in both, accept maintenance burden

---

# Part 2: FRD vs Matrix Conflicts

Review of `functional-requirements.md` against `traceability-matrix.md` identified 7 conflicts.

---

## Conflict 5: TR-3.4 Incomplete FR Mapping

### Location
- **FRD Section 10**: FR-5 → TR-3.4, FR-6 → TR-3.4
- **Matrix Section 4**: TR-3.4 → FR-5 only

### The Conflict

| Document | TR-3.4 Maps To |
|----------|---------------|
| FRD | FR-5, FR-6 |
| Matrix | FR-5 only |

**Problem**: Matrix omits FR-6 (Decision) from TR-3.4 (Reference Validation), but Decisions also require reference validation per FRD.

### Analysis

FRD FR-6 states:
> "References supporting artifacts with versions"
> "All referenced artifacts must exist at specified versions"

This clearly requires TR-3.4 enforcement.

### Options

1. **Change Matrix**: Add FR-6 to TR-3.4 mapping
2. **Change FRD**: Remove TR-3.4 from FR-6 (weakens traceability)

---

## Conflict 6: TR-6.1 Incomplete FR Mapping

### Location
- **FRD Section 10**: FR-4 → TR-6.1, FR-5 → TR-6.1, FR-7 → TR-6.1
- **Matrix Section 4**: TR-6.1 → FR-7 only

### The Conflict

| Document | TR-6.1 Maps To |
|----------|---------------|
| FRD | FR-4, FR-5, FR-7 |
| Matrix | FR-7 only |

**Problem**: Matrix shows TR-6.1 (Schema Strictness) only maps to FR-7, but FRD says FR-4 (Plan) and FR-5 (Critique) also require strict validation.

### Analysis

All artifact creation endpoints use strict schema validation. FRD correctly maps all three. Matrix only shows the "definition" FR (FR-7) not the "consumers" (FR-4, FR-5).

### Options

1. **Change Matrix**: Add FR-4, FR-5 to TR-6.1 mapping
2. **Accept as-is**: Document that FR-7 is the "canonical" mapping; FR-4/FR-5 inherit
3. **Clarify Matrix**: Add note explaining inheritance pattern

---

## Conflict 7: TR-4.2 Incomplete FR Mapping

### Location
- **FRD Section 10**: FR-2 → TR-4.2, FR-10 → TR-4.2
- **Matrix Section 4**: TR-4.2 → FR-10 only

### The Conflict

| Document | TR-4.2 Maps To |
|----------|---------------|
| FRD | FR-2, FR-10 |
| Matrix | FR-10 only |

**Problem**: FRD says FR-2 (Session Management) also implements TR-4.2 (Lifecycle Enforcement), but Matrix only shows FR-10.

### Analysis

FR-2 states:
> "Sessions have explicit lifecycle state managed by the system"
> "Session state governs artifact creation eligibility"

This overlaps with TR-4.2. The question is whether FR-2 *defines* lifecycle or FR-10 *enforces* it.

### Options

1. **Change Matrix**: Add FR-2 to TR-4.2 mapping
2. **Change FRD**: Remove TR-4.2 from FR-2 (FR-10 is sole enforcer)
3. **Clarify**: FR-2 defines, FR-10 enforces—document this distinction

---

## Conflict 8: INV-08 Incomplete FR Mapping

### Location
- **FRD Section 10**: FR-2 → INV-08, FR-10 → INV-08
- **Matrix Section 6**: INV-08 → FR-10 only

### The Conflict

| Document | INV-08 Maps To |
|----------|---------------|
| FRD | FR-2, FR-10 |
| Matrix | FR-10 only |

**Problem**: Same pattern as Conflict 7. FRD maps both FR-2 and FR-10 to INV-08 (Session state enforcement), Matrix only shows FR-10.

### Options

1. **Change Matrix**: Add FR-2 to INV-08 mapping
2. **Change FRD**: Remove INV-08 from FR-2
3. **Accept**: FR-10 is primary enforcer, FR-2 is definition

---

## Conflict 9: INV-12 Incomplete FR Mapping

### Location
- **FRD Section 10**: FR-4 → INV-12, FR-5 → INV-12, FR-7 → INV-12
- **Matrix Section 6**: INV-12 → FR-7 only

### The Conflict

| Document | INV-12 Maps To |
|----------|---------------|
| FRD | FR-4, FR-5, FR-7 |
| Matrix | FR-7 only |

**Problem**: Same pattern as Conflict 6. FRD says Plan and Critique creation also enforce INV-12 (Strict schema validation).

### Options

1. **Change Matrix**: Add FR-4, FR-5 to INV-12 mapping
2. **Accept**: FR-7 is canonical definition, others inherit

---

## Conflict 10: Patch Artifact Missing from Matrix

### Location
- **FRD Section 4**: Defines Patch as artifact type
- **FRD FR-3**: `artifactType` enum includes `patch`
- **Matrix**: No mention of Patch anywhere

### The Conflict

FRD defines four artifact types: Plan, Critique, Decision, **Patch**

Matrix only traces: Plan (FR-4), Critique (FR-5), Decision (FR-6)

**Problem**: Patch has no traceability chain. No FR-X for "Create Patch Artifact."

### Analysis

FRD Section 4 defines Patch but there's no corresponding FR for Patch creation. This is either:
- An intentional omission (Patch is client-side only)
- A missing functional requirement

FRD Section 4 states:
> "Patch application is handled by clients, not the service"

But it also lists Patch in the `artifactType` enum, implying the service accepts it.

### Options

1. **Add FR to FRD**: Create FR-11 for Patch artifact creation
2. **Remove from enum**: If service doesn't handle Patch, remove from `artifactType`
3. **Clarify scope**: Document that Patch is defined but creation is out of scope for v1
4. **Update Matrix**: Add Patch traceability if FR is added

---

## Conflict 11: NFR-3 and NFR-4 Missing from Matrix

### Location
- **FRD Section 6**: Defines NFR-1, NFR-2, NFR-3, NFR-4
- **Matrix Section 4**: Only references NFR-1, NFR-2

### The Conflict

| NFR | FRD Definition | Matrix Reference |
|-----|---------------|------------------|
| NFR-1 | Determinism | TR-5.2 → NFR-1 ✓ |
| NFR-2 | Observability | TR-9.1 → NFR-2 ✓ |
| NFR-3 | Performance | Missing |
| NFR-4 | Extensibility | Missing |

**Problem**: NFR-3 (Performance) and NFR-4 (Extensibility) have no TRD or INV mapping in Matrix.

### Analysis

- **NFR-3**: "Artifact validation must not block interactive local workflows" — no corresponding TR
- **NFR-4**: "New artifact types can be added without breaking existing clients" — no corresponding TR

These may be intentionally unmapped (implementation concerns, not protocol concerns) or overlooked.

### Options

1. **Add to TRD**: Create TR for performance and extensibility
2. **Add to Matrix**: Map NFR-3/NFR-4 to existing TRs if applicable
3. **Accept gap**: Document these as implementation-level, not requiring TRD traceability
4. **Remove from FRD**: If not enforceable, remove from NFR list

---

# Part 3: TRD vs Matrix Conflicts

Review of `technical-requirements.md` against `traceability-matrix.md` identified 5 conflicts.

---

## Conflict 12: TR-8.2 Missing from Matrix

### Location
- **TRD Section 8**: Defines TR-8.2 (Implementation Independence)
- **Matrix**: No reference to TR-8.2 anywhere

### The Conflict

TRD defines:
```
TR-8.2 Implementation Independence

The persistence implementation:
- Must be swappable
- Must not leak into HTTP handlers
- May be in-memory initially
```

Matrix Section 4 (TRD→FRD) includes TR-8.1 but not TR-8.2.
Matrix Section 6 (INV→TRD) includes TR-8.1 but not TR-8.2.

**Problem**: TR-8.2 exists in TRD but has no traceability chain in Matrix.

### Analysis

TR-8.2 is an implementation constraint, not a behavioral requirement. It may be intentionally omitted from traceability because:
- It doesn't map to a specific FR (it's a design constraint)
- It doesn't have a corresponding INV

However, if TRD requirements must be traceable, TR-8.2 is orphaned.

### Options

1. **Add to Matrix**: Create mapping for TR-8.2 (to what?)
2. **Add INV**: Create INV-17 for implementation independence
3. **Demote in TRD**: Move TR-8.2 to a "Design Constraints" section (not a TR)
4. **Accept gap**: Document TR-8.2 as implementation guidance, not requiring traceability

---

## Conflict 13: TR-9.1 Missing INV Mapping

### Location
- **TRD Section 9**: Defines TR-9.1 (Logging)
- **TRD Traceability Matrix**: Ends at TR-8.1, does not include TR-9.1
- **Matrix Section 4**: TR-9.1 → NFR-2
- **Matrix Section 6**: No INV for logging/observability

### The Conflict

| Document | TR-9.1 Mapping |
|----------|---------------|
| TRD Internal Matrix | Not listed |
| External Matrix Section 4 | TR-9.1 → NFR-2 ✓ |
| External Matrix Section 6 | No INV mapping |

**Problem**: TRD's own traceability matrix is incomplete (missing TR-9.1). There's no INV for observability/logging.

### Analysis

TRD states it "translates architectural invariants into concrete technical requirements." But TR-9.1 has no corresponding INV. Either:
- TR-9.1 shouldn't exist (no INV backing)
- An INV is missing for observability

### Options

1. **Add to TRD matrix**: Include TR-9.1 → INV-?? in TRD's internal matrix
2. **Add INV**: Create INV-17 for observability/logging
3. **Remove TR-9.1**: If no INV backs it, remove from TRD
4. **Accept**: Logging is implementation concern, not architectural

---

## Conflict 14: TR-5.1 Endpoint List Incomplete

### Location
- **TRD Section 5**: TR-5.1 lists specific endpoints
- **FRD FR-1**: Defines GET /health
- **FRD FR-9**: Defines GET /artifacts/{artifactId}/versions/{version}

### The Conflict

**TRD TR-5.1 endpoints:**
```
Write:
- POST /sessions
- POST /artifacts/plan
- POST /artifacts/critique
- POST /artifacts/decision

Read:
- GET /sessions/{sessionId}
- GET /sessions/{sessionId}/artifacts
- GET /artifacts/{artifactId}
```

**Missing from TRD but in FRD:**
- `GET /health` (FR-1)
- `GET /artifacts/{artifactId}/versions/{version}` (FR-9)
- `POST /artifacts/patch` (if Patch is artifact type per FR-3)

**Problem**: TRD and FRD have different endpoint lists.

### Analysis

| Endpoint | In TRD? | In FRD? | Status |
|----------|---------|---------|--------|
| GET /health | No | Yes (FR-1) | **Conflict** |
| GET /artifacts/{id}/versions/{v} | No | Yes (FR-9) | **Conflict** |
| POST /artifacts/patch | No | Implied (FR-3 enum) | **Conflict** |

TRD says "No additional endpoints are implied" but FRD implies more.

### Options

1. **Update TRD**: Add missing endpoints to TR-5.1
2. **Update FRD**: Remove endpoints not in TRD (would break FR-1, FR-9)
3. **Clarify scope**: TRD covers "core" endpoints, FRD extends
4. **Reconcile Patch**: Decide if POST /artifacts/patch is required

---

## Conflict 15: TR-2.1 Missing BRD Traceability

### Location
- **TRD**: TR-2.1 (Stateless HTTP API)
- **Matrix Section 3**: BRD → TRD mappings
- **Matrix Section 6**: INV-01 → TR-2.1

### The Conflict

Matrix Section 3 maps BRD sections to TRD requirements but doesn't include TR-2.1:

| TRD | In Matrix Section 3? | In Matrix Section 6? |
|-----|---------------------|---------------------|
| TR-2.1 | No | Yes (INV-01) |
| TR-2.2 | Yes | Yes (INV-02) |

**Problem**: TR-2.1 has INV traceability but no BRD traceability in Matrix.

### Analysis

TR-2.1 (Stateless HTTP API) enforces INV-01 but what business requirement drives it?

Candidates:
- BRD Section 6 (Business Constraints) - deterministic behavior?
- BRD Section 9 (Measures of Success) - retrievability requires statelessness?

### Options

1. **Add to Matrix Section 3**: Map TR-2.1 to appropriate BRD section
2. **Accept gap**: Not all TRs need BRD mapping (some are purely architectural)
3. **Add to BRD**: Create explicit constraint for statelessness

---

## Conflict 16: TRD Missing Internal BRD Traceability

### Location
- **TRD**: Has internal INV traceability matrix
- **TRD**: No BRD traceability section

### The Conflict

TRD's internal traceability matrix only maps TR → INV:

```
| TR | Invariant | Description |
| TR-2.1 | INV-01 | Stateless HTTP API |
...
```

It does not include TR → BRD mappings.

Matrix Section 3 has BRD → TRD, but TRD doesn't have this internally.

**Problem**: TRD cannot be validated against BRD without consulting the external Matrix.

### Analysis

TRD states: "Any requirement that does not directly enforce an invariant is excluded."

This implies TRD only traces to INV, not BRD. But the Matrix traces BRD → TRD, creating a one-way dependency.

### Options

1. **Add to TRD**: Include BRD traceability column in TRD's internal matrix
2. **Accept**: TRD traces to INV; Matrix traces BRD→TRD (separation of concerns)
3. **Document**: Add note to TRD explaining BRD traceability is in Matrix

---

# Part 4: SRD vs Matrix Conflicts

Review of `security-requirements.md` against `traceability-matrix.md` identified 6 conflicts.

---

## Conflict 17: SR-3.2 FR Mapping Discrepancy

### Location
- **SRD Section 11**: SR-3.2 → FR-5, FR-6
- **Matrix Section 5**: SR-3.2 → FR-5 only

### The Conflict

| Document | SR-3.2 Maps To |
|----------|---------------|
| SRD | FR-5, FR-6 |
| Matrix | FR-5 only |

**Problem**: SRD says Reference Integrity applies to both Critique (FR-5) and Decision (FR-6), but Matrix only shows FR-5.

### Analysis

SRD SR-3.2 states:
> "Artifact references must resolve at creation time"
> "Cross-session references are forbidden"

Both Critiques and Decisions have references. FR-6 (Decision) requires "References supporting artifacts with versions."

### Options

1. **Change Matrix**: Add FR-6 to SR-3.2 mapping
2. **Change SRD**: Remove FR-6 from SR-3.2 (weakens security coverage)

---

## Conflict 18: SR-4.1 Missing from Matrix

### Location
- **SRD Section 4**: Defines SR-4.1 (Auth Neutrality)
- **Matrix**: No reference to SR-4.1

### The Conflict

SRD defines:
```
SR-4.1: Auth Neutrality

The system shall not assume:
- User identity
- Authentication provider
- Role-based permissions
```

Matrix Section 2 (BRD→SRD) doesn't include SR-4.1.
Matrix Section 5 (SR→FRD) doesn't include SR-4.1.

**Problem**: SR-4.1 exists in SRD but has no traceability chain in Matrix.

### Analysis

BRD Section 12 maps BO-5 → SR-4.1, but this isn't reflected in Matrix Section 2.

SR-4.1 is a design constraint (deferred auth), not a behavioral requirement. It may not need FRD enforcement.

### Options

1. **Add to Matrix Section 2**: Map BRD BO-5 → SR-4.1
2. **Add to Matrix Section 5**: Map SR-4.1 → appropriate FR (or note "no FRD enforcement")
3. **Accept gap**: Document SR-4.1 as design constraint, not requiring full traceability

---

## Conflict 19: SR-6.2 Missing from Matrix

### Location
- **SRD Section 6**: Defines SR-6.1, SR-6.2, SR-6.3
- **Matrix Section 2**: References SR-6.1, SR-6.3 but not SR-6.2

### The Conflict

| SR | In Matrix Section 2? | In Matrix Section 5? |
|----|---------------------|---------------------|
| SR-6.1 | Yes | No |
| SR-6.2 | **No** | No |
| SR-6.3 | Yes | No |

**Problem**: SR-6.2 (Dependency Hygiene) is defined in SRD but not traced in Matrix.

### Analysis

SR-6.2 covers:
- Dependencies must be pinned
- Automated dependency scanning enabled
- High-severity vulnerabilities block merge

This is a DevSecOps requirement. It may not have BRD or FRD traceability because it's operational, not behavioral.

### Options

1. **Add to Matrix**: Map SR-6.2 to appropriate BRD section
2. **Accept gap**: Document SR-6.x as operational requirements outside main traceability
3. **Add note**: Clarify that DevSecOps requirements don't require FRD enforcement

---

## Conflict 20: SR-7.2 Missing from Matrix

### Location
- **SRD Section 7**: Defines SR-7.1, SR-7.2
- **Matrix**: Only references SR-7.1

### The Conflict

| SR | In Matrix Section 2? | In Matrix Section 5? |
|----|---------------------|---------------------|
| SR-7.1 | Yes | Yes |
| SR-7.2 | **No** | **No** |

**Problem**: SR-7.2 (Log Integrity) is defined in SRD but not traced in Matrix.

### Analysis

SR-7.2 covers:
- Logs are append-only
- Logs are tamper-evident
- Sensitive payload content is not logged

This is an operational/security constraint without clear FRD enforcement.

### Options

1. **Add to Matrix**: Create mappings for SR-7.2
2. **Accept gap**: Log integrity is operational, not behavioral
3. **Add to SRD traceability**: SRD Section 11 doesn't include SR-7.2 either

---

## Conflict 21: SR-8.2 Missing from Matrix

### Location
- **SRD Section 8**: Defines SR-8.1, SR-8.2
- **Matrix**: Only references SR-8.1

### The Conflict

| SR | In Matrix Section 2? | In Matrix Section 5? |
|----|---------------------|---------------------|
| SR-8.1 | Yes | Yes |
| SR-8.2 | **No** | **No** |

**Problem**: SR-8.2 (Explicit Opt-In for Extensions) is defined in SRD but not traced in Matrix.

### Analysis

SR-8.2 covers:
- New artifact types require explicit schema registration
- New lifecycle behaviors require explicit rules

This relates to NFR-4 (Extensibility) in FRD, but there's no explicit mapping.

### Options

1. **Add to Matrix**: Map SR-8.2 → NFR-4 (both about extensibility)
2. **Add to SRD traceability**: SRD Section 11 doesn't include SR-8.2 either
3. **Accept gap**: Document as design principle, not traceable requirement

---

## Conflict 22: SRD Missing Internal BRD Traceability

### Location
- **SRD Section 11**: Has TR, INV, FR mappings
- **SRD**: No BRD traceability section

### The Conflict

SRD's internal traceability matrix has:
- SR → TR mappings ✓
- SR → INV mappings ✓
- SR → FR mappings ✓
- SR → BRD mappings ✗

Matrix Section 2 has BRD → SRD, but SRD doesn't have this internally.

**Problem**: SRD cannot be validated against BRD without consulting the external Matrix.

### Analysis

Same pattern as TRD (Conflict 16). SRD traces downward (to TR, INV, FR) but not upward (to BRD).

### Options

1. **Add to SRD**: Include BRD traceability section in SRD Section 11
2. **Accept**: SRD traces to TR/INV/FR; Matrix traces BRD→SRD (separation of concerns)
3. **Document**: Add note to SRD explaining BRD traceability is in Matrix

---

## Resolution Decision Log

| Conflict | Decision | Rationale | Decided By | Date |
|----------|----------|-----------|------------|------|
| 1 | RESOLVED | Added Supporting Capabilities column to Matrix Section 1; BO-2 maps primarily to BC-1 with BC-2, BC-5 support | Claude | Jan 19, 2026 |
| 2 | RESOLVED | Added FR-7 to BC-1, FR-3 to BC-3 in Matrix Section 9 | Claude | Jan 19, 2026 |
| 3 | RESOLVED | Added note to Matrix Section 1 explaining BO-5 is foundational | Claude | Jan 19, 2026 |
| 4 | RESOLVED | Added risk traceability reference in Matrix Section 9 pointing to BRD Section 12 | Claude | Jan 19, 2026 |
| 5 | RESOLVED | Added FR-6 to TR-3.4 mapping in Matrix Section 4 | Claude | Jan 19, 2026 |
| 6 | RESOLVED | Added inheritance note for TR-6.1: FR-4, FR-5, FR-6 inherit via FR-7 | Claude | Jan 19, 2026 |
| 7 | RESOLVED | Added FR-2 to TR-4.2 with define/enforce note in Matrix Section 4 | Claude | Jan 19, 2026 |
| 8 | RESOLVED | Added FR-2 to INV-08 mapping with define/enforce note in Matrix Section 6 | Claude | Jan 19, 2026 |
| 9 | RESOLVED | Added inheritance note for INV-12 in Matrix Section 6 | Claude | Jan 19, 2026 |
| 10 | RESOLVED | Clarified FR-3 enum: patch defined but not server-accepted in v1 | Claude | Jan 19, 2026 |
| 11 | RESOLVED | Added NFR Classification table in Matrix Section 9; NFR-3, NFR-4 are implementation guidance | Claude | Jan 19, 2026 |
| 12 | RESOLVED | Added TR-8.2 to Matrix Section 4 as design constraint (no FRD enforcement) | Claude | Jan 19, 2026 |
| 13 | RESOLVED | Added TR-8.2 and TR-9.1 to TRD internal matrix with notes | Claude | Jan 19, 2026 |
| 14 | RESOLVED | Updated TRD TR-5.1 to include GET /health and GET /artifacts/{id}/versions/{v} | Claude | Jan 19, 2026 |
| 15 | RESOLVED | Added TR-2.1 to Matrix Section 3 with BRD Section 6 justification | Claude | Jan 19, 2026 |
| 16 | RESOLVED | Added note to TRD that BRD traceability is in Matrix | Claude | Jan 19, 2026 |
| 17 | RESOLVED | Added FR-6 to SR-3.2 mapping in Matrix Section 5 | Claude | Jan 19, 2026 |
| 18 | RESOLVED | Added SR-4.1 to Matrix Section 2 with BO-5 mapping | Claude | Jan 19, 2026 |
| 19 | RESOLVED | Added SR-6.x classification note in Matrix Section 5 as DevSecOps | Claude | Jan 19, 2026 |
| 20 | RESOLVED | Added SR-7.2 to Matrix Section 5 as operational (no FRD enforcement) | Claude | Jan 19, 2026 |
| 21 | RESOLVED | Added SR-8.2 to Matrix Section 5 with NFR-4 relationship | Claude | Jan 19, 2026 |
| 22 | RESOLVED | Added note to SRD Section 11 that BRD traceability is in Matrix | Claude | Jan 19, 2026 |

---

## Conflict Patterns Observed

### Pattern A: Matrix Under-Maps Multi-FR Technical Requirements

Conflicts 5, 6, 7, 8, 9 all follow the same pattern:
- FRD maps multiple FRs to one TR/INV
- Matrix only shows one FR per TR/INV

**Root Cause**: Matrix Section 4 uses "primary" mapping style. FRD Section 10 uses "all applicable" mapping style.

**Resolution Strategy**: Decide on mapping philosophy:
- **Option A**: Matrix shows all applicable (comprehensive but verbose)
- **Option B**: Matrix shows primary only (concise but incomplete)
- **Option C**: Matrix shows primary + inheritance note

### Pattern B: Missing Artifact Type

Conflict 10, 14 reveal Patch is defined but not fully traced.

**Resolution Strategy**: Decide Patch scope for v1.

### Pattern C: NFRs Without Technical Backing

Conflict 11 reveals NFRs without TRD enforcement.

**Resolution Strategy**: Decide if all NFRs require TRD traceability.

### Pattern D: Orphaned Technical Requirements

Conflicts 12, 13 reveal TRs without complete traceability chains.

- TR-8.2 has no INV, no FRD mapping
- TR-9.1 has no INV mapping (but has FRD mapping)

**Root Cause**: TRD includes implementation constraints that don't trace to architectural invariants.

**Resolution Strategy**: Decide if all TRs must trace to INV, or if some are "design constraints."

### Pattern E: Endpoint List Drift

Conflict 14 reveals TRD and FRD have different endpoint lists.

**Root Cause**: TRD was written before FRD finalized endpoints.

**Resolution Strategy**: Reconcile endpoint lists between TRD TR-5.1 and FRD FR-1/FR-9.

### Pattern F: Incomplete Upward Traceability

Conflicts 15, 16, 22 reveal TRD and SRD don't trace to BRD internally.

**Root Cause**: TRD/SRD only trace downward; BRD→TRD/SRD traceability is only in Matrix.

**Resolution Strategy**: Decide if documents should have internal BRD traceability or if Matrix is authoritative.

### Pattern G: Orphaned Security Requirements

Conflicts 18, 19, 20, 21 reveal SRs without Matrix traceability.

- SR-4.1 (Auth Neutrality) - design constraint
- SR-6.2 (Dependency Hygiene) - DevSecOps
- SR-7.2 (Log Integrity) - operational
- SR-8.2 (Explicit Opt-In) - design principle

**Root Cause**: Not all security requirements are behavioral. Some are operational or design constraints.

**Resolution Strategy**: Decide if all SRs require full traceability or if some are "guidance."

### Pattern H: Matrix Under-Maps Multi-FR Security Requirements

Conflict 17 follows same pattern as Pattern A but for security.

- SR-3.2 applies to FR-5 and FR-6, Matrix only shows FR-5

**Root Cause**: Same as Pattern A - Matrix uses primary mapping style.

**Resolution Strategy**: Same as Pattern A.

---

## Next Steps

1. Review this document
2. Decide on Pattern A resolution (mapping philosophy)
3. Decide on Pattern B resolution (Patch scope)
4. Decide on Pattern C resolution (NFR traceability)
5. Decide on Pattern D resolution (orphaned TRs)
6. Decide on Pattern E resolution (endpoint reconciliation)
7. Decide on Pattern F resolution (upward traceability)
8. Decide on Pattern G resolution (orphaned SRs)
9. Decide on Pattern H resolution (SR multi-mapping)
10. Make individual conflict decisions
11. Update affected documents
12. Re-verify traceability

---

**Created**: January 2026
**Updated**: January 2026 (added FRD, TRD, SRD conflicts)
