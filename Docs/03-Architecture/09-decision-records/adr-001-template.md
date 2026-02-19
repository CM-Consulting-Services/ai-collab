# ADR-[NNN]: [Decision Title]

| | |
|---------------------|----------------------------------------------|
| **ADR ID** | ADR-[NNN] |
| **Status** | [Proposed / Accepted / Superseded / Deprecated] |
| **Date** | [YYYY-MM-DD] |
| **Decision Owners** | [Names or roles responsible for this decision] |
| **Supersedes** | [ADR-NNN if applicable, otherwise "None"] |
| **Superseded By** | [ADR-NNN if applicable, otherwise "None"] |

---

## 1. Context

[Describe the situation, background, and constraints that led to the need for this decision.]

[Include only objective facts. Do not include opinions, justifications, or proposed solutions in this section.]

[Address:]
- [What is the current state?]
- [What external constraints exist?]
- [What prior decisions or dependencies are relevant?]
- [What triggered the need for this decision now?]

---

## 2. Problem Statement

[State the specific problem this ADR addresses in one or two sentences.]

[The problem statement must be:]
- **Singular**: Addresses exactly one problem
- **Falsifiable**: Can be objectively verified as solved or not solved
- **Scoped**: Has clear boundaries on what is and is not included

**Problem**: [Clear, concise statement of the problem]

**Scope boundaries**:
- In scope: [What this decision covers]
- Out of scope: [What this decision explicitly does not cover]

---

## 3. Decision Drivers

[List the forces, requirements, and constraints that influence this decision.]

[Each driver should be a factor that matters for evaluating options.]

- [Driver 1: e.g., "Performance: System must handle N requests per second"]
- [Driver 2: e.g., "Maintainability: Solution must be understandable by team"]
- [Driver 3: e.g., "Security: Must not introduce new attack surfaces"]
- [Driver 4: e.g., "Time: Must be implementable within current milestone"]
- [Driver 5: e.g., "Compatibility: Must not break existing clients"]

[Add or remove drivers as appropriate. Each driver must be concrete and measurable where possible.]

---

## 4. Considered Options

### Option A: [Option Name]

**Description**: [Brief description of this option]

**Advantages**:
- [Advantage 1]
- [Advantage 2]

**Drawbacks**:
- [Drawback 1]
- [Drawback 2]

---

### Option B: [Option Name]

**Description**: [Brief description of this option]

**Advantages**:
- [Advantage 1]
- [Advantage 2]

**Drawbacks**:
- [Drawback 1]
- [Drawback 2]

---

### Option C: [Option Name]

**Description**: [Brief description of this option]

**Advantages**:
- [Advantage 1]
- [Advantage 2]

**Drawbacks**:
- [Drawback 1]
- [Drawback 2]

---

[Add additional options as needed. Remove Option C if only two options were seriously considered.]

[Do not include strawman options that were never viable. Every listed option must have been genuinely considered.]

---

## 5. Decision

**Selected Option**: [Option Name]

[State the decision in clear, unambiguous terms.]

[The decision statement must:]
- Name exactly one selected option
- Use declarative language ("We will..." or "The system shall...")
- Contain no conditional or hedging language ("might", "could", "probably")

---

## 6. Rationale

[Explain why the selected option was chosen over the alternatives.]

[Connect the rationale directly to decision drivers:]

- **[Driver 1]**: [How the selected option addresses this driver better than alternatives]
- **[Driver 2]**: [How the selected option addresses this driver better than alternatives]
- **[Driver 3]**: [How the selected option addresses this driver better than alternatives]

[Do not repeat the option descriptions. Focus on comparative reasoning.]

[If the selected option has drawbacks acknowledged in Section 4, explain why those drawbacks are acceptable.]

---

## 7. Consequences

### Positive Outcomes

- [Positive consequence 1]
- [Positive consequence 2]
- [Positive consequence 3]

### Negative Tradeoffs

- [Negative tradeoff 1: What capability is reduced or lost]
- [Negative tradeoff 2: What complexity is introduced]
- [Negative tradeoff 3: What technical debt is accepted]

### New Constraints Introduced

- [Constraint 1: What future decisions are now constrained by this decision]
- [Constraint 2: What implementation patterns are now required]
- [Constraint 3: What alternatives are now foreclosed]

[If any subsection has no items, state "None identified" rather than omitting the subsection.]

---

## 8. Compliance and Enforcement

### How This Decision Is Enforced

- [Enforcement mechanism 1: e.g., "Code review checklist item"]
- [Enforcement mechanism 2: e.g., "Automated linting rule"]
- [Enforcement mechanism 3: e.g., "Architecture boundary in module structure"]

### What Constitutes a Violation

- [Violation 1: Specific example of non-compliant implementation]
- [Violation 2: Specific example of non-compliant implementation]

### Exceptions Process

[Describe how exceptions to this decision are handled, if exceptions are permitted.]

[If no exceptions are permitted, state: "No exceptions. Changing this decision requires a new ADR that supersedes this one."]

---

## 9. Follow-Up Actions

### Immediate Tasks

- [ ] [Task 1: Description and owner if known]
- [ ] [Task 2: Description and owner if known]

### Future ADRs Required

- [ADR topic 1: Why a future ADR is needed]
- [ADR topic 2: Why a future ADR is needed]

### Validation Steps

- [Validation 1: How to verify the decision was implemented correctly]
- [Validation 2: How to verify the decision achieves its goals]

[If any subsection has no items, state "None required" rather than omitting the subsection.]

---

## Template Usage Notes

**These notes must be removed from actual ADRs.**

### Completing This Template

1. Replace all bracketed placeholders with actual content
2. Remove template instructions and examples
3. Remove unused options from Section 4
4. Remove this "Template Usage Notes" section entirely

### Section Applicability

If a section is not applicable to a specific decision:

1. Do not remove the section
2. Include the section header
3. State "Not Applicable" as the section content
4. Provide a one-sentence justification for why it does not apply

Example:
```
## 9. Follow-Up Actions

Not Applicable. This decision is self-contained and requires no implementation changes or future decisions.
```

### Review Checklist

Before submitting an ADR for review, verify:

- [ ] All placeholders have been replaced
- [ ] Problem statement is singular and falsifiable
- [ ] At least two genuine options were considered
- [ ] Decision is unambiguous with no hedging language
- [ ] Rationale connects to stated decision drivers
- [ ] Negative tradeoffs are honestly acknowledged
- [ ] Enforcement mechanisms are concrete
- [ ] Template usage notes have been removed

---

*Template Version: 1.0 | Last Updated: January 2026*
