# Component Diagram: Local Orchestrator Service

```mermaid
flowchart TB
  %% 03 Component Diagram: Local Orchestrator Service (ai-collab)

  subgraph Extension["VS Code Extension"]
    ExtUI["Command UI"]
    ExtClient["Service Client"]
  end

  subgraph Service["Local Orchestrator Service"]
    Http["HTTP Routes\n(Transport Boundary)"]
    Val["Request Validation\n(Protocol Schemas)"]
    UC["Use Cases\n(Application Layer)"]

    subgraph Domain["Domain"]
      Artifacts["Artifact Model\nPlan Critique Decision"]
      Rules["Domain Rules\nInvariants"]
    end

    subgraph Infra["Infrastructure"]
      Providers["Provider Adapters"]
      Store["Persistence Adapter\n(optional)"]
      Obs["Logging and Metrics"]
      Clock["Clock\n(optional)"]
    end

    Proto["Protocol Package\nSchemas and Types"]
    Prompts["Prompts Package\nTemplates"]
  end

  subgraph External["External Systems"]
    LLM1["LLM Provider A"]
    LLM2["LLM Provider B"]
  end

  %% Extension to Service
  ExtUI --> ExtClient
  ExtClient -->|HTTP| Http

  %% Service internal flow
  Http --> Val
  Val --> UC

  %% Use case interactions
  UC --> Artifacts
  UC --> Rules
  UC --> Providers
  UC --> Prompts
  UC --> Store
  UC --> Obs
  UC --> Clock

  %% Protocol usage
  Val --> Proto
  UC --> Proto
  Artifacts --> Proto

  %% Provider calls
  Providers -->|HTTPS| LLM1
  Providers -->|HTTPS| LLM2
```

---

**Diagram Type**: Component
**Scope**: Internal structure of the Local Orchestrator Service
**Focus**: Layer separation, boundary enforcement, and dependency direction
**Explanation**: See `03-component.md` for detailed interpretation (if available)
