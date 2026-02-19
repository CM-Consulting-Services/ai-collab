# ADR-000: Architecture Decision Record Index

| | |
|------------|----------------------------------------------|
| **Status** | Accepted |
| **Date** | January 2026 |
| **Purpose** | Canonical index of all Architecture Decision Records |

---

## 1. ADR Purpose and Scope

An Architecture Decision Record (ADR) documents a significant architectural decision along with its context and consequences.

### When an ADR Is Required

An ADR is required when:

- A decision constrains future implementation options
- A decision establishes a pattern that others must follow
- A decision resolves a conflict between competing approaches
- A decision affects multiple components or packages
- A decision cannot be easily reversed

### What Qualifies as an Architectural Decision

- Technology selection (frameworks, libraries, protocols)
- Structural choices (package boundaries, layer responsibilities)
- Integration patterns (how components communicate)
- Data model choices (schema design, identity rules)
- Security boundaries (trust model, authentication approach)
- API design choices (versioning, error handling patterns)

### What Does Not Require an ADR

- Implementation details within established patterns
- Bug fixes that do not change architecture
- Refactoring that preserves behavior and boundaries
- Documentation updates
- Dependency version updates (unless changing major versions with breaking changes)

---

## 2. ADR Lifecycle and Status Definitions

### Proposed

**Meaning**: The decision is under consideration but not yet accepted.

**When used**: A decision has been drafted and is awaiting review or discussion.

**Who can change**: Any contributor may propose; reviewers may request changes.

**Transitions to**: Accepted (if approved) or remains Proposed (if discussion continues).

### Accepted

**Meaning**: The decision is in effect and governs implementation.

**When used**: The decision has been reviewed, approved, and merged.

**Who can change**: Requires a new ADR to supersede or a formal deprecation process.

**Transitions to**: Superseded (if replaced) or Deprecated (if no longer applicable).

### Superseded

**Meaning**: The decision has been replaced by a newer decision.

**When used**: A new ADR explicitly supersedes this one with updated guidance.

**Who can change**: Set when the superseding ADR is accepted.

**Note**: Superseded ADRs remain in the index for historical context. The superseding ADR ID must be recorded.

### Deprecated

**Meaning**: The decision is no longer applicable but was not replaced.

**When used**: Circumstances changed such that the decision no longer applies (feature removed, component deleted).

**Who can change**: Requires documented justification in the ADR or a linked issue.

**Note**: Deprecated ADRs remain in the index for historical context.

---

## 3. ADR Numbering and Naming Convention

### Numbering

- ADRs are numbered sequentially starting from 001
- Numbers are zero-padded to three digits (001, 002, ..., 099, 100)
- ADR-000 is reserved for this index
- Numbers are never reused, even for superseded or deprecated ADRs
- Numbers are assigned when an ADR is merged, not when proposed

### File Naming

Format: `adr-NNN-short-title.md`

- `NNN`: Zero-padded ADR number
- `short-title`: Lowercase, hyphen-separated summary (2-5 words)

Examples:
- `adr-001-protocol-first-architecture.md`
- `adr-002-session-immutability.md`
- `adr-003-provider-adapter-pattern.md`

### Title Structure

ADR documents must begin with a title in the format:

`# ADR-NNN: Descriptive Title`

The title should be a noun phrase describing the decision, not a question or action.

Good: `ADR-001: Protocol-First Architecture`
Bad: `ADR-001: Should We Use Protocol-First?`

---

## 4. ADR Index Table

| ADR | Title | Status | Date | Summary |
|-----|-------|--------|------|---------|
| 000 | Architecture Decision Record Index | Accepted | January 2026 | This document; defines ADR process and index |
| ADR-002 | Runner Execution Boundary and Allowlist Enforcement | Accepted | 2026-02-19 | Defines allowlist gate placement, timeout/output bounds, and RunResult immutability for Phase 17 runner implementation |

---

## 5. Updating the ADR Index

### Adding New ADRs

When a new ADR is accepted:

1. Assign the next sequential number
2. Create the ADR file with correct naming convention
3. Add a row to the index table in this document
4. Update this document in the same commit as the new ADR

The index must always reflect the current state of ADR files in the repository.

### Removal Policy

ADRs are never removed from the index. Historical decisions provide context for current architecture.

- Superseded ADRs remain listed with status "Superseded" and a reference to the superseding ADR
- Deprecated ADRs remain listed with status "Deprecated" and a brief explanation

### Handling Superseded ADRs

When an ADR is superseded:

1. Update the original ADR's status to "Superseded"
2. Add a note in the original ADR referencing the superseding ADR
3. Update the index table to reflect the status change
4. The new ADR should reference the ADR it supersedes

### Index Integrity

The index table must match the ADR files in the repository:

- Every ADR file must have an index entry
- Every index entry must have a corresponding file
- Status in the index must match status in the ADR document

---

## 6. Relationship to Other Documentation

### Relationship to Architecture Documents

ADRs document *why* decisions were made. Architecture documents describe *what* the system is.

- Architecture documents may reference ADRs for rationale
- ADRs should not duplicate content from architecture documents
- When architecture documents change, check if an ADR is needed

### Relationship to Code Changes

Significant architectural changes in code should reference the relevant ADR:

- Pull requests may link to ADRs in their description
- Code comments may reference ADR numbers for context
- ADRs do not replace code review

### Relationship to Reviews

ADRs are reviewed through the standard review process:

- Proposed ADRs are reviewed before acceptance
- ADR acceptance does not bypass code review for implementation
- Reviewers may request an ADR for changes that lack one

### Precedence

When conflicts exist:

1. Architecture Invariants take precedence over ADRs
2. ADRs take precedence over implementation convenience
3. Newer accepted ADRs take precedence over older ones (through supersession)
4. Code must conform to accepted ADRs; non-conforming code is a defect

If an ADR conflicts with an Architecture Invariant, the ADR must be revised or rejected.

---

## Maintenance

This index document is maintained alongside the ADR collection. Any change to an ADR's status or the addition of new ADRs must include an update to this index.

Last updated: 2026-02-19
