# Container Diagram

```mermaid
flowchart LR
  %% AI Collaboration Service: Container Diagram

  subgraph DevMachine[Developer Machine]
    U[Developer]
    VSC[VS Code]
    EXT[VS Code Extension\nai-collab]
    SVC[Local Orchestrator Service\nFastify API]
    PROTO[Protocol Package\nschemas and types]
    PROMPTS[Prompts Package\nprompt templates]
    STORE[(Local Storage\nfilesystem or sqlite optional)]
  end

  subgraph Providers[External Providers]
    OAI[LLM Provider\nOpenAI]
    ANT[LLM Provider\nAnthropic]
  end

  U -->|uses| VSC
  VSC -->|hosts| EXT

  EXT -->|HTTP requests\nplan critique decision| SVC
  EXT -->|imports| PROTO
  SVC -->|imports| PROTO
  SVC -->|reads templates| PROMPTS

  SVC -->|optional persist\nartifacts sessions| STORE

  SVC -->|provider adapter calls| OAI
  SVC -->|provider adapter calls| ANT
```

---

**Diagram Type**: Container
**Scope**: Full system at container level
**Explanation**: See `02-container.md` for detailed interpretation
