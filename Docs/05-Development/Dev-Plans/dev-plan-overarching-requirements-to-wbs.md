# Overarching Development Plan: Requirement-to-WBS Crosswalk

| | |
|---|---|
| **Project** | AI Code Collaboration Tool |
| **Purpose** | High-level full-scope outline with direct mapping from requirements to specific WBS items |
| **Status** | Active — M1 Complete, M2 Complete, M3 In Progress, M4 Planned |
| **Created** | 2026-02-18 |
| **Last Updated** | 2026-02-18 |
| **Mapping Basis** | Explicit requirement tags in `wbs-ms001.md`, `wbs-ms002.md`, `wbs-ms003.md`, `wbs-ms004.md` |
| **Execution State** | Snapshot-based; refer to `Docs/05-Development/wbs-status.md` for current counts and per-phase execution details |

---

**Status Note**: This document is a traceability crosswalk. WBS items are listed by requirement mapping regardless of delivery status. For current execution counts and item-level progress, use `Docs/05-Development/wbs-status.md` as the execution source.

---

## 1. Scope Summary

| Milestone | WBS Phases | Scope | Status |
|---|---|---|---|
| MS001 | 0-5 | Protocol/service foundations | **Complete** |
| MS002 | 6-10 | Orchestration engine + API | **Complete** |
| MS003 | 11-15 | VS Code extension UX | **In Progress** |
| MS004 | 16-19 | Verification runner + decision update loop | **Planned** |

---

## 2. Interpretation Rules

- This crosswalk is based on **explicit requirement IDs** tagged in WBS rows.
- If a requirement shows `None (no explicit WBS tag)`, it may still be indirectly covered but is not directly tagged at WBS row level.
- This document is for planning traceability and does not replace RTM authority.

---

## 3. Business Capability -> Specific WBS Items

| Requirement | Specific WBS Items |
|---|---|
| `BC-1` | 0.5.1, 0.5.2, 0.5.3, 0.6.1, 0.6.2, 0.7.1, 2.3.1, 2.4.1, 2.5.1, 6.1.1, 6.2.1, 7.2.1, 7.2.2, 7.2.3, 7.2.4, 8.2.1, 8.3.1, 9.4.1, 9.6.1 |
| `BC-2` | 3.2.1, 3.2.2, 3.2.3, 6.2.2 |
| `BC-3` | 0.6.1, 0.7.1, 2.4.1, 2.5.1, 4.1.1, 4.1.2, 9.6.1 |
| `BC-4` | 0.8.1, 1.2.1 |
| `BC-5` | 4.1.1, 4.1.2, 4.2.1 |

---

## 4. Functional Requirements -> Specific WBS Items

| Requirement | Specific WBS Items |
|---|---|
| `FR-1` | 1.3.3, 12.1.3 — Note: WBS 12.1.3 carries tag `FR-1` in the source WBS, but its actual scope (session creation UI action) aligns with FR-2 (Session Management). This tag should be reviewed in the next WBS audit. |
| `FR-2` | 0.8.1, 0.8.2, 1.2.1, 1.2.2, 1.3.1, 1.3.2 |
| `FR-3` | 0.2.2, 0.2.3, 0.4.1, 0.4.2, 0.4.3, 0.9.1, 3.2.1, 3.2.2, 3.2.3, 19.1.1, 19.1.2, 19.3.2 — Note: FR-3 baseline satisfaction is provided by completed M1/M2 items (0.2.x, 0.4.x, 1.2.x). WBS 19.x items extend this to verification-informed decision supersession. |
| `FR-4` | 0.5.1, 0.5.2, 0.5.3, 2.3.1, 2.3.2, 6.1.1, 6.2.1, 6.3.1, 7.2.1, 7.2.4, 13.1.1, 13.1.2, 13.1.3, 13.2.2, 13.2.3, 13.2.4, 13.3.1, 13.3.4, 13.4.2, 14.2.1, 14.2.4, 15.1.2, 15.1.3, 15.1.4, 15.1.6 |
| `FR-5` | 0.6.1, 0.6.2, 2.4.1, 2.4.2, 7.2.2, 14.2.2 |
| `FR-6` | 0.7.1, 0.7.2, 2.5.1, 2.5.2, 2.5.3, 7.2.3, 14.2.3, 19.1.1, 19.1.2, 19.3.1, 19.3.2 — Note: FR-6 baseline closure/evolution behavior is established in M1/M2 decision and session-lifecycle items (0.7.x, 2.5.x). WBS 19.x extends this into verification-informed supersession and retrieval traceability. |
| `FR-7` | None (no explicit WBS tag) |
| `FR-8` | 0.3.2, 0.3.3, 16.1.1, 16.2.4, 17.1.2, 17.2.2, 17.4.1, 18.2.4, 19.1.3 |
| `FR-9` | 4.1.1, 4.1.2, 4.1.3, 4.2.1, 4.2.2, 6.2.3, 12.2.2, 14.1.3, 14.3.1, 14.3.2, 14.3.3, 14.4.2, 16.1.1, 16.2.3, 17.3.3, 18.1.2, 18.2.2, 18.3.1, 19.2.1, 19.3.1, 19.3.2 |
| `FR-10` | 0.7.2, 0.8.2, 1.2.3, 2.5.2 |

---

## 5. Technical Requirements -> Specific WBS Items

| Requirement | Specific WBS Items |
|---|---|
| `TR-2.1` | None (no explicit WBS tag) |
| `TR-2.2` | 8.1.1, 8.2.1, 8.3.1, 8.4.3 |
| `TR-3.1` | 0.2.1, 0.2.2, 0.4.1, 0.5.1 |
| `TR-3.2` | 2.1.3, 3.1.3 |
| `TR-3.3` | 0.4.2, 3.1.1, 3.1.2 |
| `TR-3.4` | 0.2.3, 0.6.1, 0.7.1, 2.2.1, 2.2.2 |
| `TR-4.1` | 0.8.1, 1.2.1 |
| `TR-4.2` | 0.8.2, 1.2.3 |
| `TR-4.3` | 0.7.2, 2.5.2 |
| `TR-5.1` | 1.2.2, 1.3.1, 1.3.2, 1.3.3, 2.3.2, 2.4.2, 2.5.3, 4.1.3, 4.2.2, 6.3.6, 10.4.4, 16.2.3, 17.3.3, 19.1.3 |
| `TR-5.2` | 0.X.5 |
| `TR-6.1` | 0.1.3 |
| `TR-6.2` | 0.9.2 |
| `TR-7.1` | 0.3.1, 0.3.3, 1.1.3, 8.1.3, 8.2.2, 8.3.2, 9.3.5, 10.4.5, 16.2.4, 17.4.1 |
| `TR-7.2` | 0.3.1, 0.3.2, 6.3.3, 10.4.1, 11.2.5, 12.4.1, 16.2.4, 17.4.1, 19.1.3 |
| `TR-8.1` | 1.1.1, 1.1.2, 2.1.1, 2.1.2, 5.1.1, 5.1.2, 5.1.3 |
| `TR-8.2` | 1.1.1, 1.1.2, 2.1.2, 5.1.1, 5.1.2, 5.1.3, 5.2.3 |
| `TR-9.1` | 4.3.1, 4.3.2, 4.3.3, 6.3.7, 8.2.3, 8.3.3, 8.5.3, 9.6.3 |

---

## 6. Non-Functional Requirements -> Specific WBS Items

| Requirement | Specific WBS Items |
|---|---|
| `NFR-1` | 16.1.3, 17.2.2, 17.2.4, 17.4.3, 19.3.2 |
| `NFR-2` | 4.3.1, 4.3.2, 4.3.3, 6.3.7, 8.2.3, 8.3.3, 8.4.5, 8.5.3, 9.4.3, 9.5.3, 9.6.3, 10.2.4, 11.2.1, 11.2.4, 11.2.6, 12.1.2, 12.4.2, 13.2.1, 13.2.2, 16.1.3, 17.2.3, 17.4.2, 18.2.3, 19.2.3 |
| `NFR-3` | 11.1.1, 11.1.2, 11.1.3, 11.1.4, 11.3.1, 11.3.2, 12.1.1, 12.1.2, 12.2.1, 12.2.3, 12.3.1, 12.3.2, 12.3.3, 12.4.1, 12.4.2, 13.1.1, 13.1.2, 13.2.1, 13.2.3, 13.2.4, 13.3.1, 13.3.2, 13.3.3, 13.3.4, 13.4.1, 13.4.2, 14.1.1, 14.1.2, 14.1.3, 14.1.4, 14.2.1, 14.2.2, 14.2.3, 14.2.4, 14.3.1, 14.3.2, 14.4.1, 14.4.2, 15.1.1, 15.1.2, 15.1.3, 15.1.4, 15.1.5, 15.1.6, 15.2.1, 15.2.2, 15.2.3, 15.2.4, 15.2.5, 15.3.1, 15.3.2, 16.1.3, 18.1.1, 18.1.2, 18.2.1, 18.2.2, 18.2.3, 18.2.4, 18.3.2, 18.3.3, 19.3.1 |
| `NFR-4` | None (no explicit WBS tag) |

---

## 7. Security Requirements -> Specific WBS Items

| Requirement | Specific WBS Items |
|---|---|
| `SR-3.1` | 2.1.3, 5.2.1, 5.2.2 |
| `SR-3.2` | 2.2.1, 2.2.2 |
| `SR-3.3` | 1.2.3, 2.5.2 |
| `SR-4.1` | None (no explicit WBS tag) |
| `SR-5.1` | 6.3.4, 7.2.5, 9.1.1, 10.4.2, 16.1.1, 17.1.1, 17.1.2 |
| `SR-5.2` | 16.1.1, 17.2.1, 17.2.3 |
| `SR-6.1` | None (no explicit WBS tag) |
| `SR-6.2` | None (no explicit WBS tag) |
| `SR-6.3` | None (no explicit WBS tag) |
| `SR-7.1` | 4.3.1, 4.3.2, 4.3.3, 8.5.3, 9.6.3, 16.1.1, 17.4.2, 19.2.3 |
| `SR-7.2` | None (no explicit WBS tag) |
| `SR-8.1` | 0.3.1, 0.3.3, 6.3.2, 16.1.1, 17.1.1, 17.2.1, 17.4.3 |
| `SR-8.2` | None (no explicit WBS tag) |

---

## 8. Explicit Gap Signals (From WBS Tagging)

These currently have no explicit WBS requirement tags and should be reviewed for either:
- intentional deferral, or
- missing requirement tags in existing WBS rows.

- `FR-7`: No WBS row carries an explicit FR-7 tag. However, Zod schema validation across the protocol package (WBS 0.2.x, 0.4.x, 3.1.x, and the complete `packages/protocol/src/schemas/` tree, all now delivered as M1/M2) directly implements FR-7's strictness mandate. Consider backfilling the tag in WBS 0.4.x items during the next audit.
- `TR-2.1`
- `NFR-4`
- `SR-4.1`, `SR-6.1`, `SR-6.2`, `SR-6.3`, `SR-7.2`, `SR-8.2`: Deferred: Security requirements SR-4.1, SR-6.x, SR-7.2, SR-8.2 have no explicit WBS tag. Coverage is partially implicit through the service security model (allowlist enforcement, SecretStorage, context redaction) implemented in M2. Explicit verification WBS items are deferred to post-M4 security audit scope. Action required: create explicit WBS items in a future security hardening phase or document accepted risk.
- `WBS 16.1.2` (RTM Link Expansion): No explicit requirement tag in wbs-ms004.md. Included for implementation completeness but not directly traceable to a named FR/NFR/SR. Flag for next WBS audit.

---

## 9. References

- `Docs/05-Development/wbs-ms001.md`
- `Docs/05-Development/wbs-ms002.md`
- `Docs/05-Development/wbs-ms003.md`
- `Docs/05-Development/wbs-ms004.md`
- `Docs/02-Requirements/RTM-requirementes-traceability-matrix.md`
