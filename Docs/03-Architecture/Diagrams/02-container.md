# Container Diagram Explanation

| | |
|------------|----------------------------------------------|
| **Project** | AI Code Collaboration Tool |
| **Purpose** | Explain the container-level architecture diagram |
| **Status** | Active |
| **Authority** | Interpretive; defers to system architecture document |

---

## 1. Diagram Intent

This container diagram shows the major runtime components of the AI Collaboration Service and how they relate to each other. It operates at the container level of abstraction, which sits between the system context level (what the system is) and the component level (what is inside each container).

### Level of Abstraction

The diagram shows separately deployable or replaceable units of functionality. Each container in the diagram represents a cohesive unit with defined responsibilities and interfaces. Containers are not individual classes or functions; they are architectural units that could, in principle, be replaced without affecting other containers if interfaces are preserved.

### Decisions This Diagram Supports

The container diagram supports decisions about:

- Where new functionality belongs when it crosses concerns
- Whether a proposed feature respects container boundaries
- How data flows at a high level during collaboration workflows
- What containers a change might affect

### Questions This Diagram Answers

- What are the major moving parts of the system?
- Which container owns which responsibility?
- Where are the boundaries between user-facing, coordination, and storage concerns?
- What external systems does the architecture depend on?

### Questions This Diagram Does Not Answer

- What classes or modules exist inside each container?
- What specific APIs do containers expose?
- How are errors handled within or between containers?
- What happens when a container fails?
- How is scaling or redundancy handled?

---

## 2. Containers in Scope

The following containers appear in the diagram.

### VS Code Extension

**Responsibility**: Serve as the user interface layer. Captures developer intent and workspace context. Presents system outputs for human review and approval.

**Owns**:
- Workspace context capture and formatting
- Artifact display and diff visualization
- User decision relay
- Credential storage using platform-secure mechanisms

**Does Not Own**:
- Artifact generation or reasoning
- Direct communication with model providers
- Schema validation
- Session state management
- Command execution authorization

### Local Orchestration Service

**Responsibility**: Coordinate all collaboration workflows. Enforce protocol compliance. Control interactions with external models and storage.

**Owns**:
- Workflow coordination and sequencing
- Prompt construction from templates and context
- Model provider dispatch and response handling
- Schema validation of all model outputs
- Session lifecycle enforcement
- Command execution gating through allowlists
- Artifact persistence decisions

**Does Not Own**:
- User interface rendering
- Reasoning content generation
- Storage implementation details
- Direct user interaction

### Protocol Package

**Responsibility**: Define canonical schema definitions and type contracts that all other containers must respect.

**Owns**:
- Artifact schema definitions
- TypeScript types derived from schemas
- Validation functions for runtime enforcement
- Schema versioning

**Does Not Own**:
- I/O operations
- External service communication
- Business logic beyond structural validation
- Persistence or retrieval

### Prompt Library

**Responsibility**: Maintain versioned prompt templates that instruct models on producing protocol-compliant artifacts.

**Owns**:
- Prompt template definitions
- Schema descriptions embedded in prompts
- Output format specifications for models
- Prompt versioning aligned with protocol changes

**Does Not Own**:
- Prompt execution or dispatch
- Model selection
- Response validation
- Context capture

### Session Storage

**Responsibility**: Provide durable, append-oriented persistence for collaboration sessions and artifacts.

**Owns**:
- Session metadata persistence
- Artifact storage with version history
- Artifact identity and reference integrity
- Retrieval by session, type, and identifier

**Does Not Own**:
- Artifact validation (receives pre-validated data)
- Business rule enforcement
- Query capabilities beyond defined retrieval patterns
- Schema definitions

### External Model Providers

**Responsibility**: Generate reasoning content in response to structured prompts.

**Owns**:
- Content generation based on received prompts
- Rate limiting and usage enforcement on provider side

**Does Not Own**:
- Protocol compliance (system validates externally)
- Session state awareness
- Execution capabilities
- Truth determination (outputs are untrusted claims)

---

## 3. Container Interactions

### Extension to Service

The VS Code Extension communicates with the Local Orchestration Service to initiate workflows and receive results.

**Direction**: Bidirectional. Extension sends requests; service sends responses and artifact notifications.

**What Crosses**: Workspace context, user requests, artifact identifiers, artifact content for display, patch previews, user decisions.

**Synchronous Assumption**: Request-response interactions are synchronous from the extension perspective. The extension waits for service responses before proceeding.

### Service to Protocol Package

The Local Orchestration Service uses the Protocol Package to validate artifacts and enforce type contracts.

**Direction**: Service invokes protocol. Protocol does not call service.

**What Crosses**: Raw data for validation, validation results, typed artifacts after successful validation.

**Nature**: Library dependency. The protocol package is imported and used directly; there is no network communication.

### Service to Prompt Library

The Local Orchestration Service uses the Prompt Library to construct prompts for model dispatch.

**Direction**: Service retrieves templates. Prompt library does not call service.

**What Crosses**: Template identifiers, context parameters, constructed prompt content.

**Nature**: Library dependency. Templates are retrieved and instantiated locally.

### Service to Session Storage

The Local Orchestration Service persists and retrieves artifacts through Session Storage.

**Direction**: Bidirectional. Service writes validated artifacts; service reads artifacts for retrieval requests.

**What Crosses**: Validated artifacts for storage, retrieval queries, artifact data for responses.

**Synchronous Assumption**: Storage operations are synchronous. The service waits for persistence confirmation before acknowledging artifact creation.

### Service to External Model Providers

The Local Orchestration Service dispatches prompts to External Model Providers and receives generated content.

**Direction**: Bidirectional. Service sends prompts; providers return generated content.

**What Crosses**: Outbound: structured prompts with context. Inbound: raw generated content requiring validation.

**Synchronous Assumption**: Model calls are synchronous from the service perspective. The service waits for model responses before proceeding. Timeouts apply.

---

## 4. Trust and Boundary Model

### Trust Zones

The diagram reflects three trust zones.

**Trusted Zone**: The Local Orchestration Service, Protocol Package, and Session Storage operate within the trusted zone. Data within this zone has passed validation and can be relied upon for decision-making.

**Semi-Trusted Zone**: The VS Code Extension operates in a semi-trusted capacity. It accurately relays user intent and workspace context, but cannot bypass service validation or directly modify session state.

**Untrusted Zone**: External Model Providers exist outside the trust boundary. All data from providers is untrusted until validated by the service using the protocol package.

### Trust Relationships

**Service trusts Protocol Package**: The protocol package is a compile-time dependency. Its validation logic is trusted as correct.

**Service trusts Session Storage**: Storage contains previously validated artifacts. The service trusts storage to preserve what was stored without modification.

**Service partially trusts Extension**: The extension is trusted to relay user decisions accurately but cannot perform privileged operations directly.

**Service does not trust Model Providers**: All model outputs are validated before use. The service treats model responses as claims, not facts.

### Trust Reset Points

Trust resets occur at:

- The boundary between Extension and Service (extension requests are validated)
- The boundary between Model Providers and Service (model responses are validated)

Data crossing these boundaries must be validated before entering the trusted zone.

### Validation and Normalization Requirements

**Extension to Service Boundary**: Input validation ensures requests conform to expected structure. Context is accepted but treated as untrusted content passed through to models.

**Model Provider to Service Boundary**: Schema validation ensures model outputs conform to protocol definitions. Invalid responses are rejected; they do not enter storage.

---

## 5. External Dependencies

### External Model Providers

**Why External**: Model providers are third-party services outside the system boundary. They are accessed over the network and are not controlled by the system.

**Role**: Generate reasoning content (plans, critiques, decisions) in response to structured prompts. The system cannot function without at least one configured provider.

**Assumptions**:
- Providers are available when needed (subject to network and rate limits)
- Providers accept the prompt formats the system sends
- Providers return content that can be parsed as text
- Provider outputs may not conform to protocol schemas (validation handles this)
- Providers do not have access to session state or prior artifacts unless explicitly included in prompts

### Local Filesystem

**Why External**: The filesystem is an operating system resource outside the container abstraction. It persists data beyond process lifetime.

**Role**: Provides durable storage for Session Storage. Provides workspace content for Extension context capture. Stores configuration.

**Assumptions**:
- Filesystem is available and writable in designated locations
- Filesystem operations are reliable within normal operating conditions
- Filesystem does not independently modify stored data

---

## 6. Runtime Responsibilities at Container Level

### Request Initiation

Requests originate from the VS Code Extension when the developer initiates a collaboration action. The extension captures relevant workspace context and formulates a request to the service.

The extension is responsible for gathering context. It is not responsible for determining what to do with that context.

### Coordination Responsibilities

The Local Orchestration Service owns coordination. When a request arrives, the service:

- Determines the appropriate workflow
- Retrieves prompt templates from the Prompt Library
- Constructs prompts with context
- Dispatches to model providers
- Validates responses using the Protocol Package
- Persists valid artifacts to Session Storage
- Returns results to the Extension

No other container coordinates workflows. The extension requests; the service coordinates.

### Orchestration vs Execution

**Orchestration**: The service orchestrates by sequencing operations, making validation decisions, and controlling flow. It decides what happens when.

**Execution**: Model providers execute content generation. Storage executes persistence. The extension executes display. These containers perform specific functions under service coordination.

The service does not generate reasoning content. It orchestrates containers that do.

### Artifact Lifecycle at Container Level

1. Extension sends request with context
2. Service constructs prompt using Prompt Library
3. Service dispatches to Model Provider
4. Model Provider returns raw content
5. Service validates using Protocol Package
6. If valid, Service persists to Session Storage
7. Service returns artifact identifier to Extension
8. Extension retrieves and displays artifact content

Each container performs its specific role. The service sequences the overall flow.

---

## 7. Diagram Constraints and Omissions

The container diagram intentionally omits the following.

### Internal Modules

The diagram does not show modules, classes, or components inside containers. A container labeled "Local Orchestration Service" may contain multiple modules (routes, services, adapters), but these are not visible at the container level.

### Persistence Implementation

The diagram shows Session Storage as a container but does not show whether it uses files, SQLite, or another mechanism. Persistence technology is an implementation detail.

### Error Handling

The diagram does not show error paths, retry logic, or failure recovery. These are runtime behaviors that occur within and between containers but are not visible at this abstraction level.

### Scaling Characteristics

The diagram does not show whether containers run as single instances or multiple. Scaling is a deployment concern outside container architecture.

### Network Topology

The diagram does not show network configuration, ports, or protocols. The Extension and Service communicate; how they communicate at the network level is not shown.

### Authentication Flows

The diagram does not show how credentials are obtained, stored, or used when communicating with model providers. Authentication is a security implementation detail.

### Conditional Flows

The diagram does not show branching based on conditions. Whether a flow proceeds to critique after plan generation, or terminates early, is not visible.

---

## 8. Alignment With Architecture Doctrine

### Alignment With the Four Laws

**Law One (Protocols Define Reality)**: The Protocol Package container embodies Law One. All containers that handle artifacts depend on protocol definitions. The diagram shows the Protocol Package as distinct from other containers, reinforcing that protocol is not embedded in business logic.

**Law Two (Translation at Boundaries)**: The diagram shows clear boundaries where translation occurs—between Extension and Service, between Service and Model Providers. Trust zones align with translation requirements.

**Law Three (Domain Logic Is Protocol Agnostic)**: The Service container orchestrates without generating content. Domain logic (artifact creation, validation) does not depend on transport or storage specifics visible in the diagram.

**Law Four (Evolution Requires Explicit Decisions)**: The diagram does not show evolution mechanisms, but container boundaries support independent evolution. Containers can change internally without affecting others if interfaces are preserved.

### Alignment With API Boundaries

The API boundaries document defines where validation occurs and what crosses boundaries. The container diagram reflects these boundaries:

- Extension-to-Service boundary aligns with the transport boundary in API documentation
- Service-to-Provider boundary aligns with the provider boundary in API documentation

### Alignment With Persistence Architecture

The Session Storage container reflects the persistence architecture. The diagram shows storage as a distinct container with defined interface to the service, consistent with repository abstraction in persistence documentation.

### Alignment With Security and Trust Boundaries

The trust zones in the diagram (trusted, semi-trusted, untrusted) align with the security and trust boundaries document. The diagram visually represents what the security documentation describes textually.

### Precedence

This diagram does not override written doctrine. If the diagram appears to show a trust relationship or boundary that conflicts with written documentation, the written documentation governs. The diagram is updated to match doctrine; doctrine is not relaxed to match diagrams.

---

## Relationship to Other Documents

This document explains the container diagram. Related documents provide authoritative definitions:

- **Diagram Context** (`01-context.md`): Rules for interpreting all diagrams in this folder
- **System Architecture** (`02-system-architecture.md`): Authoritative description of components and boundaries
- **API Boundaries** (`05-api-boundaries.md`): Boundary rules the diagram reflects
- **Security and Trust Boundaries** (`08-security-and-trust-boundaries.md`): Trust model the diagram visualizes
- **Persistence Architecture** (`06-persistence-architecture.md`): Storage concerns the diagram abstracts

The diagram illustrates what these documents define. The documents govern when questions arise.

---

*This document explains the container diagram. The diagram provides visual orientation; written architecture documents provide authoritative definitions. Consult both for complete understanding.*
