# Sequence Diagram: Create Artifact Flow

```mermaid
sequenceDiagram
  autonumber

  actor Dev as Developer
  participant VSC as VS Code
  participant EXT as AI Collab Extension
  participant SVC as Local Orchestrator Service
  participant VAL as Validation (Protocol Schemas)
  participant UC as Use Case (Create Artifact)
  participant PROM as Prompts Package
  participant PAD as Provider Adapter
  participant LLM as LLM Provider
  participant STORE as Persistence Adapter (optional)
  participant OBS as Observability

  Dev->>VSC: Trigger command (Create Artifact)
  VSC->>EXT: Dispatch command
  EXT->>SVC: POST /plan or /critique or /decision (DTO)

  SVC->>OBS: Start request log (requestId, sessionId)
  SVC->>VAL: Validate request DTO against protocol schema

  alt Validation fails
    VAL-->>SVC: Validation errors
    SVC->>OBS: Log validation failure
    SVC-->>EXT: 400 ValidationError (standard error shape)
  else Validation succeeds
    VAL-->>SVC: Validated DTO
    SVC->>UC: Execute use case with validated input
    UC->>PROM: Load and assemble prompt template
    PROM-->>UC: Prompt content and parameters

    UC->>PAD: Call provider with normalized request
    PAD->>LLM: Inference request
    LLM-->>PAD: Raw provider response
    PAD-->>UC: Normalized model result

    UC->>UC: Construct artifact (Plan Critique Decision)
    UC->>STORE: Persist artifact (if enabled)
    STORE-->>UC: Persist result (artifactId, timestamps)

    UC->>OBS: Log success (artifactId, latency)
    UC-->>SVC: Artifact result
    SVC-->>EXT: 200 OK (artifact envelope)
  end
```

---

**Diagram Type**: Sequence
**Scope**: Single artifact creation request (Plan, Critique, or Decision)
**Shows**: Request flow from developer action through validation, LLM call, persistence, and response
**Key Boundaries**: Transport (EXT→SVC), Validation (SVC→VAL), Provider (PAD→LLM)
