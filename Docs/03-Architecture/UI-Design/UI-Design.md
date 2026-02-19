# UI Design Document

| | |
|------------|----------------------------------------------|
| **Project** | AI Code Collaboration Tool |
| **Status** | Conceptual UI Design |
| **Scope** | VS Code Extension UI only |
| **Non-goal** | Pixel-perfect mockups or theming |

---

## 1. UI Design Goals

The UI exists to support deliberate engineering judgment, not to automate coding.

**Primary goals:**

- Make multi-model reasoning visible and inspectable
- Preserve developer agency at every decision boundary
- Prevent silent or implicit code changes
- Support auditability and replay of reasoning over time
- Integrate naturally into VS Code workflows without replacing them

**Non-goals:**

- Conversational chat UI
- One-click auto-fix behavior
- Continuous background agent activity

This already hints at a key principle: the UI is an evidence review system, not a chat window.

### Automation Bias as a First-Class Risk

Automation bias—the tendency to over-trust system outputs—is a named UX risk for this tool.

Many UI constraints in this document exist specifically to counter automation bias:

- Requiring explicit approval before code changes
- Surfacing disagreement rather than hiding it
- Forcing review of reasoning, not just outcomes
- Preventing one-click acceptance paths

If future contributors ask "why is this so restrictive?", this is the answer. The restrictions exist because users will otherwise defer to the system, and the system is not trustworthy enough to deserve that deference.

---

## 2. Core Assumptions to Question

Before defining UI components, a few assumptions deserve scrutiny.

### Assumption 1: "The user wants to interact with both LLMs directly"

This may not always be true.

What the user actually wants is:

- To compare reasoning
- To understand disagreements
- To approve outcomes

Direct conversational control over each LLM may add cognitive overhead rather than value. The UI should default to structured artifacts, not free-form chat, even if chat-like inputs exist under the hood.

### Assumption 2: "Plans and critiques are read linearly"

In practice, users skim first, then dive deep selectively. The UI must support:

- Progressive disclosure
- Summary-first presentation
- Fast diffing between competing plans

If the UI assumes linear reading, it will be ignored.

---

## 3. UI Invariants

These are non-negotiable rules. Implementations that violate them are defective regardless of user feedback or feature requests.

| Invariant | Rationale |
|-----------|-----------|
| **UI-INV-1**: No artifact is editable after generation | Artifacts are evidence. Editing evidence corrupts auditability. |
| **UI-INV-2**: No model output mutates context | Context defines the reasoning boundary. Mutation breaks traceability. |
| **UI-INV-3**: No code change occurs without explicit user approval | The system proposes; the human disposes. Always. |
| **UI-INV-4**: No background execution without user visibility | Hidden work erodes trust and creates unpredictable state. |
| **UI-INV-5**: Disagreement is always visible, even after decision | Suppressing dissent hides the reasoning that led to the outcome. |
| **UI-INV-6**: Session context is frozen before execution begins | Reasoning against a moving target produces incoherent artifacts. |

These invariants are not preferences. They are architectural constraints expressed in the UI layer.

---

## 4. Session Lifecycle in the UI

The UI must reflect session state explicitly. Sessions are not background bookkeeping—they are the primary unit of reasoning.

### Session States

| State | User Experience |
|-------|-----------------|
| **Draft** | Context is being assembled. User can add/remove inputs. No artifacts exist yet. |
| **Active** | Context is frozen. Artifacts are being generated. User reviews but cannot modify inputs. |
| **Complete** | A closing Decision has been made. Session is read-only. Patches may be pending approval. |
| **Closed** | All actions complete. Full audit trail preserved. Replay only. |

### Lifecycle Rules

1. **Session begins** when the user explicitly initiates it (not on extension load or file open)
2. **Session becomes immutable** when the user freezes context and triggers artifact generation
3. **Session is complete** when a Decision with `closesSession: true` is created
4. **Sessions cannot be resumed**—only replayed read-only or used as reference for a new session

### UI Implications

- The transition from Draft to Active must be an explicit user action with confirmation
- Once Active, the Context Capture panel becomes read-only with a clear visual indicator
- Complete and Closed sessions are visually distinct from Active sessions
- The Session Browser shows lifecycle state prominently

---

## 5. UI Surface Overview in VS Code

The extension UI is composed of four coordinated surfaces, not one monolithic view.

### Primary UI Containers

| Container | Purpose |
|-----------|---------|
| Sidebar View | Session control, context capture, navigation |
| Webview Panel | Artifact display and comparison |
| Diff Viewer | Patch inspection and approval |
| Modal Prompts | High-friction approvals and confirmations |

This separation matters. It prevents accidental actions and reinforces trust boundaries.

---

## 6. Component-Level Design

### 6.1 Context Capture Panel (Sidebar)

**User Intent**
Define the problem space explicitly.

**User Actions**

- Select files or code regions
- Paste error logs or stack traces
- Enter a structured prompt or goal
- Choose scope boundaries

**UI Characteristics**

- Structured input fields, not free chat
- Clear indicators of what will be sent to models
- Explicit "freeze context" action before execution

**Design Constraint**
Context is immutable once the session starts. Any changes require a new session.

**Why this matters:**
It preserves artifact integrity and prevents reasoning drift.

#### Defensive Specifications

The Context Capture panel must prevent, not just omit, problematic behaviors:

| Prevention | How the UI Enforces It |
|------------|------------------------|
| Partial context capture | All selected inputs are shown; user confirms completeness before freeze |
| Hidden context | A "Preview Frozen Context" action shows exactly what each model will receive |
| Post-freeze modification | The panel becomes read-only after freeze, with visual lock indicator |
| Accidental freeze | Freeze requires confirmation: "This context cannot be changed after confirmation" |
| Unclear scope | Selected files/regions are listed explicitly, not summarized |

The user must be able to answer: "What exactly did the models see?" at any point in the session.

### 6.2 Artifact Display Panel (Webview)

This is the heart of the UI.

**Displayed Artifacts**

- Plan A
- Plan B
- Critique A
- Critique B
- Synthesized Decision

**Default Layout**

- Two-column comparison for Plans
- Side-by-side or tabbed Critiques
- Single authoritative Decision view

**Key UI Behaviors**

- Collapsible sections
- Highlighted disagreements
- Explicit hypothesis references
- Traceability back to context inputs

**Critical Rule**
Artifacts are read-only. No inline editing.

This reinforces that reasoning is evaluated, not negotiated.

### 6.3 Cross-Critique Visualization

This deserves special attention because it is easy to underspecify.

**User Needs**

- See where models agree
- See where they disagree
- Understand why one path was chosen

**UI Pattern**

- Critique mapped directly to plan sections
- Visual markers for rejected hypotheses
- Explicit rationale blocks in the Decision artifact

Avoid summarizing disagreement away. Tension is the value.

#### Disagreement Preservation Requirements

The UI must preserve disagreement visually, not just textually. Specific requirements:

| Requirement | Implementation Approach |
|-------------|------------------------|
| Structural highlighting | Disagreements are marked at the hypothesis/claim level, not buried in prose |
| Rejected hypothesis visibility | Hypotheses not chosen are visually marked (e.g., strikethrough, dimmed, or labeled "not selected") but remain visible |
| Post-decision dissent access | Even after a Decision is made, the user can expand to see the full critique that opposed the chosen path |
| Agreement vs. silence distinction | Explicit agreement is visually distinct from "not addressed" |
| Severity indication | Major disagreements are visually distinguished from minor objections |

**Anti-pattern to prevent:**
A "clean" Decision view that hides the messy deliberation. The mess is the point.

### 6.4 Diff Preview Panel

**User Intent**
Verify impact before change.

**UI Characteristics**

- Native VS Code diff view
- No auto-apply
- Clear file boundaries
- Ability to reject partially by restarting session

**Approval Model**

- Explicit approve or reject
- No silent fallback
- Approval recorded as part of the session artifact

### 6.5 Session Browser

**User Intent**
Recall and audit past decisions.

**Capabilities**

- Chronological session list
- Filter by project, file, or outcome
- Open any artifact read-only
- Replay reasoning without re-execution

This supports long-term maintainability and team discussions.

---

## 7. Multi-Model Interaction Model

The user does not manage models directly.

Instead, the user interacts with:

- Inputs
- Artifacts
- Decisions

The orchestrator manages:

- Model invocation
- Cross-critique sequencing
- Synthesis rules

This separation is essential. If the UI exposes model control too directly, architectural discipline will erode.

---

## 8. Safety and Trust Boundaries in the UI

The UI must make safety constraints obvious, not implicit.

**Visible Protections**

- Allowlisted commands shown before execution
- Patch approval required
- Clear error surfaces when validation fails
- No background execution indicators

**UI Anti-Patterns to Avoid**

- Auto-run tests without confirmation
- Inline patch application buttons
- Chat-like continuous suggestion feeds

---

## 9. What This Document Intentionally Avoids

- Visual theming
- Iconography choices
- Panel positioning specifics
- Keyboard shortcut definitions

Those belong in an implementation or UX iteration phase.

This document defines interaction contracts, not aesthetics.

---

## 10. Open Questions Worth Keeping Open

These should stay unresolved until early prototyping:

- Should Plans be tabbed or always side-by-side?
- How much critique detail is shown by default?
- When disagreements are minor, should the UI compress them?
- Should sessions be shareable across machines?

Do not answer these prematurely. They require real usage feedback.
