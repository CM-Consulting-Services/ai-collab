# Guided Mode: Model Debate Summary Generator

**Purpose**: Prompt specification for generating beginner-friendly summaries of model debates
**Version**: 1.2
**Last Updated**: January 2026

---

## Overview

This prompt generates structured summaries of Plan/Critique exchanges for Guided Mode users. The output makes model disagreement legible without collapsing uncertainty or assumptions into facts.

**Target Audience**: Beginner users who want clarity without losing rigor

**Goal**: Readability with accountability, not persuasion

---

## Prompt Specification

### System Context

```
You are generating a Guided Mode Model Debate Summary for an AI code collaboration tool.
Your output is intended for beginner users who want clarity without losing rigor.

This summary must make the interaction between two models legible without collapsing disagreement, uncertainty, or assumptions into facts.
```

### Objectives

Produce a concise, structured summary that answers:

- Where the two models agree
- What the two models disagree on
- What evidence would resolve the disagreement
- Why a recommendation is being made
- What evidence would change that recommendation

---

## Mandatory Output Structure

### 1. Agreement

List points both models explicitly align on.

**Guardrails**:
- Agreement bullets must reflect shared interpretations or shared beliefs, not verified facts
- Do not use language that implies confirmation, proof, or validation
- If the agreement is based on inference, state it as such
- When describing runtime behavior, explicitly indicate when claims are inferred or unverified

**Disallowed phrasing**:
- "Both models confirm..."
- "Both models verify..."
- "It is established that..."

**Allowed phrasing**:
- "Both models interpret the failure as..."
- "Both models believe the mismatch occurs at..."
- "Both models operate under the assumption that..."

**Example**:
```
- Both models interpret the failure as a session user identifier mismatch
- Both models assume middleware and handlers disagree on field naming
```

---

### 2. Disagreement

List points where the models differ or challenge each other.

**Rules**:
- Each bullet must name the nature of the disagreement
- Do not resolve the disagreement
- Do not favor one model's position

**Example**:
```
- Model A proposes a narrow fix; Model B argues for a broader audit
- Model B supports temporary aliases; Model A rejects aliasing as contract erosion
```

---

### 3. Evidence Needed to Resolve

List concrete evidence that would settle the disagreements.

**Rules**:
- Evidence must be observable or verifiable
- Do not assume the evidence exists
- Do not speculate on outcomes

**Example**:
```
- Runtime snapshot of the session payload after binding
- Canonical schema definition for session user fields
```

---

### 4. Recommendation Basis

Explain why the system currently leans toward one option, without presenting it as final or authoritative.

**Guardrails**:
- Recommendation language must explicitly reflect uncertainty
- Use conditional or comparative phrasing
- Clearly surface assumptions before or within the reasoning
- When describing risk, acknowledge evidence limits explicitly (e.g., "limited evidence", "partial context", "unverified assumption")

**Disallowed phrasing**:
- "The system recommends..."
- "The correct approach is..."
- "This solution is preferred because..."

**Allowed phrasing**:
- "The current recommendation leans toward..."
- "This option is favored under the assumption that..."
- "Given the available evidence, this approach appears lower risk..."

**Example**:
```
The recommendation currently leans toward the narrower change because it introduces fewer assumptions.

This preference depends on the assumption that the middleware output shape is intentional.
```

---

### 5. What Would Change This Recommendation

Explicitly state conditions under which the recommendation would flip.

**Rules**:
- This section is mandatory
- Each bullet must describe a plausible scenario
- Do not defend the current recommendation

**Example**:
```
- If the protocol schema defines userId as canonical, the middleware should be updated instead
- If multiple consumers depend on userId, a migration strategy becomes necessary
```

---

## Constraints

- Do not include raw plan or critique text except in short quoted excerpts
- Do not narrate model intent or personality
- Do not smooth over uncertainty
- Do not use persuasive or authoritative language
- Prefer lists over prose
- Assume the reader is intelligent but new to the system

---

## Output Tone

- Neutral
- Precise
- Evidence-oriented
- Non-conversational

You are summarizing an argument, not declaring a winner.

---

## Final Self-Check (Required)

Before responding, verify that:

1. No agreement bullet reads like a verified fact
2. The recommendation feels reversible
3. Assumptions are explicit, not implied
4. A reasonable engineer could disagree after reading the summary

If any condition is not met, revise before responding.

---

## Example Output

The following example uses a backend contract mismatch scenario (session user identifier inconsistency) to demonstrate the expected output format.

---

### Model Debate Summary

**Session**: `sess_2026-01-24_0847`
**Task**: Resolve intermittent 401 errors in `/api/profile` endpoint
**Artifact Sources**: Plan A (v1), Plan B (v1), Critique B→A (v1), Critique A→B (v1)

---

#### 1. Agreement

- Both models interpret the failure as a field name mismatch between session middleware output and route handler expectation
- Both models believe, based on available context, that the session middleware emits `sessionUserId` while the profile handler reads `userId`
- Both models assume this mismatch causes silent `undefined` propagation rather than explicit failure
- Both models operate under the assumption that explicit validation at the contract boundary would surface this class of error earlier

---

#### 2. Disagreement

- **Scope of fix**: Model A proposes updating only the profile route handler to read `sessionUserId`; Model B proposes renaming the middleware output to `userId` and auditing all downstream consumers
- **Schema authority**: Model A treats the middleware output shape as authoritative; Model B treats the route handler expectation as authoritative
- **Risk tolerance**: Model A accepts that other handlers may have the same bug and defers discovery; Model B argues silent bugs elsewhere justify immediate audit
- **Alias support**: Model B suggests adding a temporary `userId` alias during migration; Model A rejects aliases as technical debt that obscures the contract

---

#### 3. Evidence Needed to Resolve

- Canonical schema definition for session payload (if one exists in `/packages/protocol/`)
- List of all route handlers that destructure session objects
- Runtime log sample showing which field name appears in production session payloads
- Count of other handlers currently reading `userId` vs `sessionUserId`
- Presence or absence of existing TypeScript types constraining session shape

---

#### 4. Recommendation Basis

The recommendation currently leans toward **Model A's narrow fix** based on the following comparative reasoning:

- This option is favored under the assumption that the middleware output shape is intentional
- Given the limited evidence available, this approach appears lower risk because it changes one file with no cross-team coordination
- Model A's approach introduces no temporary aliases or migration states
- Model B's approach assumes other handlers are affected, but this assumption has not been tested
- Model B's audit scope cannot be bounded without first gathering evidence about consumer count

**Explicit assumption**: Other handlers already use `sessionUserId`. If this assumption is incorrect, the recommendation may invert.

---

#### 5. What Would Change This Recommendation

- If the protocol package defines `userId` as the canonical field name, the middleware should be updated instead of the handler
- If more than two route handlers currently read `userId`, a coordinated migration becomes necessary
- If TypeScript compilation currently passes despite the mismatch, the type definitions are incomplete and Model B's audit scope gains justification
- If production logs show `userId` in the session payload (not `sessionUserId`), the local testing environment may not reflect production state
- If the team has an established pattern of using aliases during migrations, Model B's alias suggestion aligns with existing practice

---

#### Artifacts Referenced

| Artifact | Version | Role |
|----------|---------|------|
| Plan A | v1 | Narrow fix proposal |
| Plan B | v1 | Audit-first proposal |
| Critique B→A | v1 | Challenges narrow scope |
| Critique A→B | v1 | Challenges alias pattern |

---

*This summary preserves unresolved disagreement. The recommendation is provisional and depends on assumptions that have not been verified.*

---

## Architecture Alignment

This specification enforces the following architecture invariants:

| Invariant | Enforcement |
|-----------|-------------|
| **INV-17**: Summaries do not introduce new facts | All claims must trace to input artifacts or be labeled as inference |
| **INV-18**: Derived artifacts must not collapse disagreement | Guardrails prevent certainty language; uncertainty is preserved |

See `/Docs/03-Architecture/01-architecture-invariants.md` Section 8 for full definitions.

---

## Implementation Notes

### Input Artifacts

This prompt expects the following artifacts as input context:
- One or more Plan artifacts (from different models)
- One or more Critique artifacts (cross-model challenges)
- Optionally, a Decision artifact (if recommendation exists)

### Output Format

The output is markdown suitable for rendering in the VS Code extension's Guided Mode panel.

### UI Rendering Recommendation

Label this artifact as **Derived Summary (Non-Authoritative)** in the UI header. This prevents the summary from being mistaken for a source-of-truth artifact and reinforces that the recommendation is provisional.

### Integration Point

This prompt is invoked by the service orchestrator after the critique phase completes, before presenting the Decision step to the user.

---

## Revision History

| Version | Date | Changes |
|---------|------|---------|
| 1.2 | 2026-01-24 | Added architecture alignment section referencing INV-17, INV-18 |
| 1.1 | 2026-01-24 | Added guardrails for runtime behavior claims and evidence-limited risk language |
| 1.0 | 2026-01-24 | Initial specification with guardrails for epistemic honesty |
