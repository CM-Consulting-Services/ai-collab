# System Architecture

| | |
|------------|----------------------------------------------|
| **Project** | AI Code Collaboration Tool |
| **Status** | Draft |
| **Purpose** | Describe system structure, component responsibilities, and architectural boundaries |

---

## 1. Document Purpose and Scope

This document provides a non-normative overview of the system architecture for the AI Code Collaboration Tool. It describes how the system is composed, how responsibilities are distributed across components, and where trust boundaries exist.

This document does not define behavior. It does not specify schemas, validation rules, API contracts, security controls, or execution policies. Those concerns are addressed by their respective authoritative documents, which this overview references but does not restate.

The intended audience includes engineers joining the project, architects reviewing system boundaries, and auditors assessing separation of concerns.

---

## 2. System Context

The AI Code Collaboration Tool is a local-first developer productivity system. It enables structured collaboration between a human developer and multiple AI models through a controlled orchestration layer.

The system operates entirely on the developer's local machine. No data leaves the local environment except for requests to configured model providers, which occur only when the developer initiates a collaboration session.

### Context Boundaries

The system interacts with three external boundaries:

**The Developer** interacts with the system through a VS Code extension. The extension captures workspace context, displays generated artifacts, and presents patch previews for approval.

**The Local Filesystem** serves as the persistence layer for session state, configuration, and workspace content. The system reads from and writes to designated locations within the developer's project directory.

**External Model Providers** are remote services that generate reasoning artifacts in response to structured prompts. The system treats all model outputs as untrusted claims requiring validation before use.

```
┌─────────────────────────────────────────────────────────────┐
│                     Developer Workstation                    │
│                                                             │
│  ┌───────────────┐      ┌─────────────────────────────┐    │
│  │   VS Code     │◄────►│   Local Orchestration       │    │
│  │   Extension   │      │   Service                   │    │
│  └───────────────┘      └──────────────┬──────────────┘    │
│         │                              │                    │
│         ▼                              ▼                    │
│  ┌───────────────┐      ┌─────────────────────────────┐    │
│  │   Workspace   │      │   Session Storage           │    │
│  │   Files       │      │   (.ai-review/)             │    │
│  └───────────────┘      └─────────────────────────────┘    │
│                                        │                    │
└────────────────────────────────────────┼────────────────────┘
                                         │
                                         ▼
                          ┌─────────────────────────────┐
                          │   External Model Providers  │
                          │   (OpenAI, Anthropic, etc.) │
                          └─────────────────────────────┘
```

---

## 3. Major Architectural Components

### 3.1 VS Code Extension

**Purpose**: Serve as the user interface layer, capturing developer intent and workspace context while presenting system outputs for human review.

**Responsibilities**:
- Capture relevant workspace context for inclusion in model prompts
- Display generated artifacts in a reviewable format
- Present patch previews with clear diff visualization
- Relay user decisions back to the orchestration service
- Manage credential storage using platform-secure mechanisms

**Explicit Non-Responsibilities**:
- The extension does not generate plans, critiques, or decisions
- The extension does not call model providers directly
- The extension does not validate artifacts against protocol schemas
- The extension does not execute commands or apply patches without user confirmation

### 3.2 Local Orchestration Service

**Purpose**: Serve as the authoritative coordinator of all collaboration workflows, enforcing protocol compliance and controlling all interactions with external models.

**Responsibilities**:
- Receive requests from the extension and coordinate multi-step workflows
- Construct prompts using versioned templates and captured context
- Dispatch requests to configured model providers
- Validate all model responses against protocol schemas before acceptance
- Persist validated artifacts to session storage
- Gate command execution through an allowlist mechanism
- Enforce session lifecycle rules

**Explicit Non-Responsibilities**:
- The service does not generate reasoning content; it orchestrates models that do
- The service does not trust model outputs without schema validation
- The service does not render user interfaces
- The service does not execute arbitrary commands

### 3.3 Protocol Package

**Purpose**: Define the canonical schema definitions and type contracts that all components must respect.

**Responsibilities**:
- Define artifact schemas as the source of structural truth
- Export TypeScript types derived from schemas
- Provide validation functions for runtime enforcement
- Version schema changes explicitly

**Explicit Non-Responsibilities**:
- The protocol package does not perform I/O operations
- The protocol package does not call external services
- The protocol package does not contain business logic beyond validation

### 3.4 Prompt Library

**Purpose**: Maintain versioned prompt templates that instruct models on how to produce protocol-compliant artifacts.

**Responsibilities**:
- Define prompt structures for each artifact generation task
- Include schema descriptions and output format requirements
- Version prompts alongside protocol changes

**Explicit Non-Responsibilities**:
- The prompt library does not execute prompts
- The prompt library does not select which model receives a prompt
- The prompt library does not validate model responses

### 3.5 Session Storage

**Purpose**: Provide durable, append-oriented persistence for collaboration sessions and their artifacts.

**Responsibilities**:
- Store session metadata and configuration
- Persist all validated artifacts with full version history
- Maintain artifact identity and reference integrity
- Support retrieval by session, artifact type, and artifact identifier

**Explicit Non-Responsibilities**:
- Session storage does not validate artifacts; it stores pre-validated data
- Session storage does not enforce business rules beyond structural integrity
- Session storage does not provide query capabilities beyond defined retrieval patterns

### 3.6 External Model Providers

**Purpose**: Generate reasoning artifacts in response to structured prompts.

**Responsibilities**:
- Accept prompt inputs and return generated content
- Respect rate limits and usage constraints

**Explicit Non-Responsibilities**:
- Model providers are not trusted sources of truth
- Model providers do not enforce protocol compliance
- Model providers do not have access to session state or execution capabilities

---

## 4. Boundary and Trust Model

### 4.1 Trust Boundaries

The architecture defines three distinct trust zones:

**Trusted Zone**: The orchestration service, protocol package, and session storage operate within the trusted zone. Data within this zone has been validated and can be relied upon for decision-making.

**Semi-Trusted Zone**: The VS Code extension operates in a semi-trusted capacity. It is trusted to accurately relay user intent and workspace context, but it cannot bypass service-level validation or directly modify session state.

**Untrusted Zone**: External model providers exist entirely outside the trust boundary. All data received from models must be validated before it enters the trusted zone.

### 4.2 Authority Model

The orchestration service is the sole authority for:
- Determining whether a model response is valid
- Deciding when an artifact should be persisted
- Approving transitions in session state
- Authorizing command execution

No other component may assume these authorities. The extension may request actions, but the service decides whether to fulfill them.

### 4.3 Input Classification

**Trusted Inputs**: Configuration loaded at service startup, validated artifacts retrieved from session storage.

**Validated Inputs**: User-provided context and extension requests that pass input validation before processing.

**Untrusted Inputs**: All model responses, regardless of apparent correctness, until schema validation succeeds.

---

## 5. High-Level Runtime Interaction

A typical collaboration flow begins when the developer initiates a request through the extension. The extension gathers relevant workspace context and forwards the request to the local orchestration service.

The service constructs a prompt by combining the request context with a versioned prompt template. This prompt is dispatched to a configured model provider. The model generates a response, which returns to the service as raw, unvalidated content.

The service validates the response against the appropriate protocol schema. If validation fails, the service may retry with adjusted prompting or report the failure. If validation succeeds, the resulting artifact is persisted to session storage and its identifier is returned to the extension.

For workflows involving multiple models, the service may dispatch the initial artifact to a second model for critique. The critique response undergoes the same validation process. The service then synthesizes a decision artifact based on the plan and critique, again validating before persistence.

When a decision authorizes a patch, the service generates or validates the patch artifact and presents it to the extension for user review. The developer examines the proposed changes through the extension's diff interface. Only upon explicit user approval does the service authorize patch application.

Command execution, when permitted by the decision artifact, is gated by the configured allowlist. The service verifies that each proposed command appears on the allowlist before execution. Commands not on the allowlist are rejected regardless of model recommendations.

Throughout this flow, validation occurs at every boundary crossing. No artifact enters storage without passing schema validation. No command executes without allowlist verification. No patch applies without user confirmation.

---

## 6. Architectural Constraints

The following constraints derive from the architecture invariants and govern all implementation decisions.

**Protocol Primacy**: The protocol schema is the authoritative definition of valid artifacts. Code adapts to the protocol; the protocol does not adapt to code convenience.

**Orchestrator Authority**: The orchestration service is the single point of authority for validation, persistence, and execution decisions. No component may bypass the service to perform these functions.

**Immutable Artifacts**: Once persisted, artifacts are never modified. Changes produce new versions that reference their predecessors. History is preserved, not overwritten.

**Session as Boundary**: Each session is a self-contained reasoning context. Artifacts belong to exactly one session. Cross-session references are prohibited.

**Explicit Reasoning**: All meaningful reasoning must be captured as structured artifacts. Implicit decisions, undocumented assumptions, and untracked state changes violate architectural intent.

**Validation at Boundaries**: Every transition from untrusted to trusted zones requires explicit validation. There are no exceptions for performance, convenience, or apparent correctness.

**Gated Execution**: Command execution and patch application require explicit authorization checks. The system defaults to denial; permission must be explicitly granted.

**Local-First Operation**: The system operates entirely on the developer's machine. External dependencies are limited to model provider APIs. No telemetry, analytics, or remote state synchronization occurs.

---

## 7. What This Architecture Does Not Decide

This architecture intentionally leaves the following concerns unspecified:

**Model Selection**: Which model providers to use, how to configure them, and how to balance between them are operational decisions outside this architecture.

**Prompt Content**: The specific wording, structure, and optimization of prompts are concerns of the prompt library, not the architecture.

**User Interface Design**: How the extension presents information, which workflows it supports, and how it handles user interaction are implementation concerns.

**Command Allowlists**: Which commands are safe to execute is a deployment-time configuration decision, not an architectural constant.

**Storage Technology**: Whether session storage uses files, SQLite, or another mechanism is an implementation choice that does not affect architectural boundaries.

**Authentication Mechanisms**: How credentials are obtained, stored, and refreshed for model providers is a security implementation detail.

**Error Recovery Strategies**: How the system handles transient failures, retries, and degraded operation are operational concerns addressed in implementation.

**Performance Characteristics**: Response times, concurrency limits, and resource utilization are implementation and deployment concerns.

---

## 8. Relationship to Other Documents

This document provides architectural context but does not establish binding requirements or constraints. The following documents are authoritative for their respective concerns:

**Architecture Invariants** (`01-architecture-invariants.md`) defines the non-negotiable constraints that govern all architectural decisions. This document must remain consistent with those invariants.

**Artifact Lifecycle Requirements** (`artifact-lifecycle-requirements.md`) specifies how artifacts are created, versioned, retrieved, and managed throughout their lifecycle.

**Functional Requirements** (`functional-requirements.md`) defines what the system must do in behavioral terms, with acceptance criteria.

**Security Requirements** (`security-requirements.md`) specifies security controls, threat mitigations, and compliance constraints.

**Traceability Matrix** (`traceability-matrix.md`) maps requirements to architectural components and implementation artifacts.

**Protocol Definitions** (`packages/protocol/`) contain the canonical schema definitions that this architecture references.

**Implementation Plans** document the sequencing and approach for realizing this architecture in code.

When this document and an authoritative document conflict, the authoritative document governs. This overview exists to aid understanding, not to establish new constraints.

---

*This document describes architecture as designed. Implementation may reveal necessary refinements, which should be reflected in updated versions of this and related documents.*
