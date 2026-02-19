# ai-collab Architecture Design Document

> **Related Documents**
> - Architecture Invariants: `/Docs/03-Architecture/architecture-invariants.md`
> - Artifact Lifecycle Requirements: `/Docs/02-Requirements/artifact-lifecycle-requirements.md`
> - Functional Requirements: `/Docs/02-Requirements/functional-requirements.md`

## Purpose

ai-collab is a local-first developer tool composed of a VS Code extension and a local companion service. It orchestrates two independent model runs, forces structured critique between them, validates outputs against a strict protocol, and optionally produces verified patches after running allowlisted checks.

## Problem Statement

Single-model coding assistants often produce plausible plans and patches without reliable verification. This project aims to improve correctness and reasoning quality by:

- Requiring explicit assumptions and falsifiable hypotheses
- Running cross-critique between two models
- Enforcing schema validation on every artifact
- Gating patch generation behind verification steps and test results

## Assumptions and Challenges

### Assumptions you might be treating as true

**Two models will reliably disagree in useful ways**
They often converge unless the prompts force dissent and evidence.

**Dual model review implies higher correctness**
Shared blind spots are common. Execution-based verification is still required.

**IDE integration is mostly UI work**
The hard part is context selection, data minimization, and safe patch application.

**Local service is automatically safe**
It still needs redaction, key handling, and command sandboxing.

### Design Stance

This system treats model outputs as claims that must be validated by schema and ideally by execution. The orchestrator is the authority, not the models.

## Goals

- Local-first workflow with minimal latency
- Deterministic artifact shapes enforced by Zod schemas
- Repeatable sessions with logs and traceability
- Configurable command allowlist for verification
- Safe diff preview and application in VS Code

## Non-Goals for Early Versions

- Fully autonomous coding agent
- Unrestricted shell execution
- Remote multi-user hosted service
- Full repository indexing for every request by default

## System Overview

### High-Level Components

| Component | Responsibility |
|-----------|----------------|
| **VS Code Extension** | UI, context capture, patch preview, patch application, session browsing |
| **Local Service** | Orchestration, retrieval, schema validation, model calls, command execution, session storage |
| **Protocol Package** | Shared schemas and TypeScript types for Plan, Critique, Decision, Patch |
| **Prompt Library** | Versioned prompt templates for planner, critic, synthesizer roles |
| **Session Store** | Local files on disk storing inputs, outputs, diffs, and run results |

### Boundary Principles

- The extension never generates truth. It displays and applies.
- The service never trusts model-shaped JSON unless it validates against the protocol.
- The service never executes arbitrary commands. Only allowlisted commands.
- Context sent to models is minimized and redacted by default.

## Architecture Diagram

### Logical Flow

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              VS Code Extension                               │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐ │
│  │   Context   │  │   Artifact  │  │    Diff     │  │      Session        │ │
│  │   Capture   │  │   Display   │  │   Preview   │  │      Browser        │ │
│  └──────┬──────┘  └──────▲──────┘  └──────▲──────┘  └──────────▲──────────┘ │
└─────────┼────────────────┼────────────────┼────────────────────┼────────────┘
          │                │                │                    │
          ▼                │                │                    │
┌─────────────────────────────────────────────────────────────────────────────┐
│                              Local Service                                   │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐ │
│  │  Context    │  │   Schema    │  │  Command    │  │      Session        │ │
│  │  Builder    │  │  Validator  │  │  Runner     │  │      Store          │ │
│  └──────┬──────┘  └──────▲──────┘  └─────────────┘  └─────────────────────┘ │
│         │                │                                                   │
│         ▼                │                                                   │
│  ┌─────────────────────────────────────────────────────────────────────────┐│
│  │                         Orchestrator                                     ││
│  │  Plan A ──► Critique B ──┐                                               ││
│  │                          ├──► Decision ──► Patch (if allowed)            ││
│  │  Plan B ──► Critique A ──┘                                               ││
│  └──────┬───────────────────────────────────────────────────────────────────┘│
└─────────┼───────────────────────────────────────────────────────────────────┘
          │
          ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                           Model Providers                                    │
│         ┌─────────────┐                    ┌─────────────┐                   │
│         │   Model A   │                    │   Model B   │                   │
│         │  (OpenAI)   │                    │ (Anthropic) │                   │
│         └─────────────┘                    └─────────────┘                   │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Core Data Model

### Artifact Identity and Versioning

All artifacts share a common base structure that enables traceability and evolution:

| Field | Type | Description |
|-------|------|-------------|
| `artifactId` | UUID | Stable identifier across versions |
| `artifactType` | enum | `plan`, `critique`, `decision`, `patch` |
| `sessionId` | string | Owning session |
| `version` | integer | Monotonically increasing within an artifact |
| `supersedesVersion` | integer \| null | Version this supersedes (null for v1) |
| `createdAt` | ISO 8601 | Creation timestamp |

**Versioning Rules**
- Artifact payloads are immutable once created
- Evolution is modeled through explicit versioning, not mutation
- Version 1 has `supersedesVersion: null`
- Subsequent versions reference the prior version they supersede

### Artifact Types

#### Plan
Base fields plus:
- `problemSummary` - Concise problem statement
- `assumptions` - Explicit assumptions being made
- `unknowns` - Acknowledged gaps in knowledge
- `hypotheses` - Claims with falsification criteria
- `steps` - Proposed approach
- `verificationPlan` - How to validate the approach
- `patchScope` - Files/areas that would change
- `risks` - Potential issues

#### Critique
Base fields plus:
- `targetArtifactId` - UUID of artifact being critiqued
- `targetVersion` - Specific version being critiqued
- `disagreements` - Points of contention
- `challengedAssumptions` - Assumptions that may be wrong
- `missingVerification` - Gaps in verification plan
- `edgeCases` - Unconsidered scenarios
- `confidenceByClaim` - Assessment of each claim's reliability

#### Decision
Base fields plus:
- `consideredArtifacts` - Array of `{ artifactId, version }` references
- `chosenHypotheses` - Selected approaches
- `requiredChecks` - Verification steps that must pass
- `patchAllowed` - Boolean gating patch generation
- `nextSteps` - Recommended actions
- `stopConditions` - When to halt
- `closesSession` - Whether this decision closes the session
- `notes` - Additional context

#### Patch
Base fields plus:
- `decisionArtifactId` - Decision that authorized this patch
- `decisionVersion` - Specific decision version
- `summary` - What the patch accomplishes
- `files` - List of affected files
- `unifiedDiff` - The actual diff content
- `risks` - Potential issues with applying
- `verificationCommands` - Commands to run after applying

### Session Model

#### Session Lifecycle

Sessions have explicit states:

| State | Description |
|-------|-------------|
| `open` | Active session; artifacts can be added |
| `closed` | Complete session; read-only |

**Lifecycle Rules**
1. Sessions are created in `open` state
2. Artifacts can only be added to `open` sessions
3. A Decision with `closesSession: true` transitions session to `closed`
4. Closed sessions reject artifact creation (HTTP 409)
5. Closed sessions remain fully readable

#### Session Schema

| Field | Type | Description |
|-------|------|-------------|
| `sessionId` | string | Unique identifier |
| `state` | enum | `open` or `closed` |
| `createdAt` | ISO 8601 | Creation timestamp |
| `closedAt` | ISO 8601 \| null | When closed (if applicable) |
| `closedByDecisionId` | UUID \| null | Decision that closed the session |
| `repoRoot` | string | Repository path |
| `commitHash` | string | Git commit at session start |
| `branchName` | string | Git branch |

#### Context Packet

Each session contains a context packet:
- User prompt
- Selected text
- Diff
- Stack traces
- Retrieved snippets

#### Execution Record

Command execution results:
- Command runs
- Exit codes
- Output excerpts
- Duration

### Storage Layout

Recommended local folder structure:

```
.ai-review/sessions/<sessionId>/
├── session.json              # Session metadata and state
├── context.json              # Input context packet
├── artifacts/
│   ├── <artifactId>.json     # Each artifact by ID
│   └── ...
├── runs/
│   └── <runId>.json          # Command execution results
└── summary.md                # Human-readable session summary
```

> **Note**: Artifacts are stored by `artifactId`, not by model provider. This supports the versioning model where the same artifact may have multiple versions.

## Interfaces

### Extension to Service API

#### Write Endpoints

| Method | Endpoint | Input | Output |
|--------|----------|-------|--------|
| `GET` | `/health` | - | Health status |
| `POST` | `/sessions` | Repo metadata | Session (state: open) |
| `POST` | `/sessions/{sessionId}/plans` | Context | Plan artifact |
| `POST` | `/sessions/{sessionId}/critiques` | `targetArtifactId`, `targetVersion` | Critique artifact |
| `POST` | `/sessions/{sessionId}/decisions` | `consideredArtifacts` array | Decision artifact |
| `POST` | `/sessions/{sessionId}/patches` | `decisionArtifactId`, `decisionVersion` | Patch artifact |
| `POST` | `/sessions/{sessionId}/runs` | Command labels | Run results |

#### Read Endpoints

| Method | Endpoint | Output |
|--------|----------|--------|
| `GET` | `/sessions/{sessionId}` | Session metadata and state |
| `GET` | `/sessions/{sessionId}/artifacts` | All artifacts in session (ordered by createdAt) |
| `GET` | `/artifacts/{artifactId}` | Latest version of artifact |
| `GET` | `/artifacts/{artifactId}/versions/{version}` | Specific version of artifact |

**Retrieval Guarantees**
- Results ordered by `createdAt` ascending
- Each artifact includes `artifactType`, `version`, and references
- 404 for unknown IDs (not empty arrays)
- No filtering/query language in v1

### Service to Model Providers

Two adapters with a shared interface:

```typescript
generatePlan(context): Plan
generateCritique(context, targetPlan): Critique
synthesizeDecision(context, plans, critiques, runResults): Decision
generatePatch(context, decision): Patch
```

All outputs must be validated with `@ai-collab/protocol` schemas. Invalid outputs cause a structured failure response back to the extension.

## Context Management

### Context Sources

- Explicit user prompt
- Selected text and active file
- Git diff and changed files
- Terminal error output pasted by user
- Repo search snippets keyed off symbols in errors
- Optional embedding retrieval (later)

### Minimization Policy

**Default send:**
- Prompt
- Stack trace or error text
- Diff for relevant files
- Small surrounding code window for referenced symbols

**Escalate context only when:**
- Two plans disagree materially
- Verification fails and needs deeper inspection
- User requests broader refactor

### Redaction Policy

Block or scrub:
- `.env` and secret files
- High entropy strings likely to be tokens
- Credential patterns and private keys
- Any configured path patterns in `.ai-review/config.json`

## Verification and Execution

### Allowlisted Commands

Service reads a repo-local config. Example:

```json
{
  "allowlist": ["lint", "typecheck", "test", "build"]
}
```

Only these labels may be executed. Models may propose commands, but execution is restricted to the allowlist.

### Execution Constraints

- Run from repo root
- Timeout per command
- Capture stdout and stderr
- No network by default unless explicitly allowed
- Record results in session store

### Patch Gating Rules

Patch is allowed only if:
1. Decision says `patchAllowed: true`
2. Required checks list is satisfied
3. Risk threshold is acceptable
4. User approves in the extension UI

## Security Model

### Key Management

- Keys stored in VS Code SecretStorage
- Extension passes short-lived tokens to local service or service reads from env
- Keys never written to session logs
- Service logs redact any accidental leakage

### Threats and Mitigations

| Threat | Mitigation |
|--------|------------|
| **Prompt injection through repo content** | Sanitize context, strip instructions from code comments, system prompts enforce role |
| **Data exfiltration** | Redaction rules, user-visible preview of outbound context, optional offline mode |
| **Unsafe command execution** | Strict allowlist and timeout, no arbitrary shell |
| **Patch abuse** | Diff preview, apply only after user confirmation, rollback support |

## Technology Choices

### Current Baseline

- Monorepo with npm workspaces
- TypeScript across packages
- Zod schemas in `@ai-collab/protocol`
- Fastify local server in `@ai-collab/service`

### Planned

- VS Code extension (TypeScript)
- Webview UI for artifact display and diff preview
- Optional retrieval indexing (later)

## Persistence Architecture

### Repository Pattern

HTTP handlers do not know how artifacts are stored. All persistence goes through repository interfaces.

```typescript
interface ArtifactRepository {
  saveArtifact(artifact: Artifact): Promise<Artifact>;
  getArtifact(artifactId: string, version?: number): Promise<Artifact | null>;
  listArtifactsBySession(sessionId: string): Promise<Artifact[]>;
}

interface SessionRepository {
  createSession(metadata: SessionMetadata): Promise<Session>;
  getSession(sessionId: string): Promise<Session | null>;
  updateSessionState(sessionId: string, state: SessionState): Promise<Session>;
  listSessions(options?: ListOptions): Promise<Session[]>;
}
```

### Implementation Strategy

| Phase | Implementation | Notes |
|-------|---------------|-------|
| v1 | In-memory | Fast iteration, tests |
| v1.1 | File-based | `.ai-review/sessions/` persistence |
| Future | SQLite or similar | If query needs grow |

### Architectural Invariant

Route handlers call repository methods. They never:
- Import `fs` or storage modules directly
- Construct file paths
- Know about storage format

This ensures the service is testable and the storage layer is swappable.

## Operational Workflow

### Typical Bug Fix Cycle

1. Start session from VS Code
2. Capture context and run Plan from both models
3. Review cross-critique and Decision
4. Run allowlisted checks
5. If Decision allows, generate Patch
6. Preview and apply patch
7. Re-run checks
8. Save summary to session log

### Observability

- Service logs requests and validation failures
- Session store captures all artifacts and command outputs
- Extension displays validation errors with actionable messages
- Optional metrics file for:
  - Success rate
  - Verification pass rate
  - Time to resolution
  - Most common failure modes

## Risks and Failure Modes

| Risk | Mitigation |
|------|------------|
| **False consensus** | Require `challengedAssumptions` and `missingVerification` fields, penalize empty critiques |
| **Schema-compliant but wrong content** | Execution gating and test-driven falsification |
| **Context bloat** | Tiered context and retrieval, strict size caps |
| **Developer confusion from too much output** | Decision artifact is the single recommended next-action source |

## Roadmap

**Detailed Plan**: See `/Docs/03-Architecture/implementation-plan.md` for outcome-aligned activities with invariant mappings and verification criteria.

### Milestone 1
- Service endpoints for session create, plan, critique, decision
- Protocol validation enforced for all responses
- Basic session storage

### Milestone 2
- Extension scaffold
- Render artifacts in a panel
- Call service endpoints and display results

### Milestone 3
- Patch endpoint and diff preview
- Apply patch and rollback

### Milestone 4
- Allowlisted command runner and run results UI
- Decision updates based on run results

### Milestone 5
- Context retrieval improvements
- Prompt template versioning and evaluation harness

## Resolved Decisions

| Question | Resolution | Reference |
|----------|------------|-----------|
| How are artifacts persisted? | Repository abstraction, in-memory first, file-based for sessions | Persistence Architecture section |
| Is there a retrieval API? | Yes, mandatory from v1 | Interfaces section |
| How will versioning work? | Immutable payloads, explicit version numbers, supersedes references | Core Data Model section |
| Who owns a session? | Sessions have explicit state; closure is semantic | Session Lifecycle section |
| What happens when schemas evolve? | Version field enables schema evolution detection | Artifact Identity section |

## Open Decisions

- How to represent disagreement severity in Critique and Decision
- Whether to store full command output or truncated excerpts by default
- Whether to support multiple repo roots concurrently
- Whether to add a third role model for synthesis or keep synthesis in service logic
