# Sequence Diagram: Close Session Flow

```mermaid
sequenceDiagram
  autonumber

  actor Dev as Developer
  participant VSC as VS Code
  participant EXT as AI Collab Extension
  participant SVC as Local Orchestrator Service
  participant VAL as Validation (Protocol Schemas)
  participant UC as Use Case (Close Session)
  participant STORE as Persistence Adapter (optional)
  participant OBS as Observability

  Dev->>VSC: Trigger command (Close Session)
  VSC->>EXT: Dispatch command
  EXT->>SVC: POST /session/close (DTO)

  SVC->>OBS: Start request log (requestId, sessionId)
  SVC->>VAL: Validate close session DTO

  alt Validation fails
    VAL-->>SVC: Validation errors
    SVC->>OBS: Log validation failure
    SVC-->>EXT: 400 ValidationError (standard error shape)
  else Validation succeeds
    VAL-->>SVC: Validated input
    SVC->>UC: Execute close session

    alt Session not found or already closed
      UC-->>SVC: NotFound or NoOp result
      SVC->>OBS: Log close session no-op
      SVC-->>EXT: 404 NotFound or 200 OK (NoOp)
    else Session active
      UC->>STORE: Mark session closed (if enabled)
      STORE-->>UC: Persist close state

      UC->>UC: Release in-memory state
      UC->>OBS: Log session closed (sessionId, artifactCounts)
      UC-->>SVC: Close session result
      SVC-->>EXT: 200 OK (close session response)
    end
  end
```

---

**Diagram Type**: Sequence
**Scope**: Session closure request
**Shows**: Request flow from developer action through validation, state verification, persistence, and response
**Key States**: Validation failure, Session not found/already closed, Session active and closeable
**Invariant Enforced**: INV-8 (A closed session represents finalized reasoning)
