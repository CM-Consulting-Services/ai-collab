# The Four Laws of Protocol Driven Architecture

**Project**: AI Code Collaboration Tool
**Purpose**: Enforceable architectural rules that preserve protocol authority, artifact immutability, and clean boundary discipline
**Status**: Draft v1
**Enforcement**: Static analysis + contract tests (planned)

---

## Invariants Mapping Summary

| Law | Intent | Enforced By Invariants | Notes |
|-----|--------|------------------------|-------|
| Law 1: Protocol Supremacy | The protocol defines truth; no layer may reinterpret or extend it | INV-1, INV-2, INV-11, INV-12, INV-16 | |
| Law 2: Artifact Immutability | Artifacts are immutable facts; change occurs only by supersession | INV-3, INV-4, INV-5, INV-6 | |
| Law 3: Lifecycle Enforcement Belongs to Application | Lifecycle rules are enforced centrally in the application layer | INV-7, INV-8, INV-9, INV-10 | |
| Law 4: Infrastructure Is Replaceable | Persistence and transport are implementation details | INV-10, INV-13, INV-14 | INV-10 shared with Law 3 |

---

## Requirements Alignment

This architecture directly enforces:

- **Architecture Invariants** INV-1 through INV-16
- **BRD** Business Objectives for auditability, traceability, and disciplined reasoning
- **FRD** Artifact lifecycle, validation, and retrieval requirements
- **TRD** Layering, statelessness, and repository isolation
- **SRD** Reference integrity, immutability, and DevSecOps controls

**Traceability Authority**: Formal Traceability Matrix v2

---

## Ownership Rule (Non-Negotiable)

> Every behavior belongs to exactly one layer.
> Protocol rules belong to protocol.
> Lifecycle rules belong to application.
> Persistence belongs to infrastructure.

**If a rule can be violated by bypassing a layer, the architecture is broken.**

---

## Law 1: Protocol Supremacy

### Rule

> The protocol is the product.
> No layer may reinterpret, relax, or extend protocol rules.

### Mapped Architecture Invariants

- **INV-1: No behavior is valid unless enforceable in the protocol schema**
  - Ensures the protocol schema is the sole authority for valid behavior, preventing any layer from inventing rules outside the schema.

- **INV-2: All meaningful reasoning inputs must be captured as structured data**
  - Prevents bypass of protocol authority by requiring all inputs to flow through schema-defined structures.

- **INV-11: Non-deterministic validation is a defect**
  - Guarantees that protocol enforcement produces consistent results, preventing interpretation drift across implementations.

- **INV-12: The system fails fast and loudly**
  - Ensures protocol violations are immediately rejected rather than silently accommodated or coerced.

- **INV-16: Clients must never guess how the protocol changed**
  - Prevents implicit protocol extension by requiring all changes to be explicit and versioned.

### What this means

- JSON Schema and Zod schemas define truth, not examples
- HTTP handlers do not invent defaults
- Repositories do not enforce business semantics
- Clients do not infer behavior from examples

### Trap Guards

| Trap | Why it violates the law |
|------|-------------------------|
| Adding optional fields not in schema | Silent contract drift |
| Coercing types | Breaks determinism |
| Allowing partial artifacts | Breaks auditability |
| Accepting unknown artifact types | Breaks protocol authority |

### Sanity Tests

- Could two independent implementations reach different conclusions?
- Could a client bypass a rule by crafting JSON?
- Would removing a validation step change meaning?

**If yes, the rule is not enforced at the protocol boundary.**

---

## Law 2: Artifact Immutability

### Rule

> Artifacts are immutable facts. Change only occurs by supersession.

### Mapped Architecture Invariants

- **INV-3: Artifacts are first-class entities; anonymous artifacts are forbidden**
  - Establishes artifact identity as a prerequisite for immutability; you cannot make something immutable if it has no stable identity.

- **INV-4: Artifacts are immutable records**
  - Directly enforces the law by prohibiting payload modification or history rewriting.

- **INV-5: The system never guesses which artifact is current; currency is explicit**
  - Enforces the supersession model by requiring explicit version declarations rather than implicit latest-wins semantics.

- **INV-6: All causal relationships are explicit and validated**
  - Ensures version references and supersession chains are tracked and verifiable, preventing hidden mutations through reference manipulation.

### What this means

- No update endpoints
- No soft edits
- No overwrite semantics
- Version is part of identity

### Trap Guards

| Trap | Why it violates the law |
|------|-------------------------|
| Updating an artifact in place | Erases reasoning history |
| Treating latest as mutable | Loses traceability |
| Allowing missing supersedesVersion | Breaks evolution chain |

### Sanity Tests

- Can I reconstruct every decision from stored artifacts?
- Can I prove which version was critiqued?
- Can history be altered without detection?

**If yes, immutability is broken.**

---

## Law 3: Lifecycle Enforcement Belongs to Application

### Rule

> Lifecycle rules are enforced centrally in the application layer.

### Mapped Architecture Invariants

- **INV-7: Artifacts cannot exist outside a session**
  - Establishes the session as the lifecycle boundary, ensuring all artifacts are subject to session-level lifecycle rules.

- **INV-8: A closed session represents finalized reasoning**
  - Enforces lifecycle state semantics at the application level, ensuring closure is meaningful and enforced.

- **INV-9: Sessions are protocol constructs, not identity constructs**
  - Keeps lifecycle rules protocol-driven rather than coupled to external identity systems that might impose different rules.

- **INV-10: HTTP handlers orchestrate; they do not decide**
  - Prevents lifecycle rules from leaking into the transport layer by restricting HTTP handlers to orchestration only.

### What this means

- Session state gates artifact creation
- Closure is atomic with decision creation
- Cross-session references are forbidden
- Reference resolution happens before persistence

### Trap Guards

| Trap | Why it violates the law |
|------|-------------------------|
| Enforcing lifecycle in controllers | Leaks rules to HTTP |
| Enforcing lifecycle in repositories | Persistence deciding meaning |
| Allowing writes after closure | Breaks semantic finality |

### Sanity Tests

- Could a different transport bypass lifecycle rules?
- Does repository code know about session state?
- Could a test persist invalid history?

**If yes, lifecycle is in the wrong layer.**

---

## Law 4: Infrastructure Is Replaceable

### Rule

> Persistence and transport are implementation details.

### Mapped Architecture Invariants

- **INV-10: HTTP handlers orchestrate; they do not decide**
  - Ensures transport is a delivery mechanism only, making it replaceable without affecting business logic. (Also enforces Law 3; the invariant serves both by keeping HTTP handlers thin.)

- **INV-13: No HTTP handler directly accesses storage**
  - Enforces separation between transport and persistence, ensuring both can be replaced independently.

- **INV-14: Write-only behavior is invalid**
  - Guarantees are defined at the application level (read-your-writes), not tied to specific storage semantics.

### What this means

- Repositories implement ports
- Application never imports infrastructure
- No persistence semantics in domain or protocol
- Storage swaps must not change behavior

### Trap Guards

| Trap | Why it violates the law |
|------|-------------------------|
| Application code mentioning storage | Coupling |
| Repositories shaping artifacts | Persistence rewriting truth |
| Controllers calling repositories | Bypassing rules |

### Sanity Tests

- Could we replace storage with in-memory or event store?
- Would tests still pass?
- Would protocol behavior change?

**If yes, infrastructure is leaking.**

---

## Coverage Gaps

| Law Affected | What Is Missing | Closest Invariants | Risk of Leaving Unmapped |
|--------------|-----------------|-------------------|--------------------------|
| Law 4 | Explicit invariant prohibiting application layer from importing infrastructure modules | INV-13 | Dependency inversion violations may go undetected without static analysis rules. |

---

## Universal Stop Signs

Treat any of the following as immediate blockers.

| Red Flag | Why |
|----------|-----|
| Artifact modified after creation | History corruption |
| Missing version in references | Nondeterminism |
| Unknown fields accepted | Contract drift |
| Session state ignored | Lifecycle violation |
| Repository enforcing protocol rules | Wrong layer |
| Controller enforcing business logic | Wrong layer |

---

## Layer Import Matrix

| Layer | May Import |
|-------|------------|
| Protocol | Shared primitives only |
| Application | Protocol, Ports |
| Infrastructure | Everything |
| HTTP/API | Application, Protocol |

---

## Folder Structure Guidance

```
src/
├── protocol/          # Schemas and contract definitions
│   └── ❌ No business logic
│
├── application/       # Lifecycle enforcement and orchestration
│   ├── services/
│   ├── commands/
│   └── ports/
│
├── infrastructure/    # Persistence, logging, adapters
│   └── repositories/
│
└── api/               # HTTP mapping only
    ├── routes/
    └── controllers/
```

---

## Enforcement Strategy

Enforcement must be mechanical:

1. Schema validation at ingress
2. Contract tests for every endpoint
3. Architecture checks for forbidden imports
4. CI gates for dependency hygiene
5. Explicit ADRs for any invariant change

**No exceptions without written approval.**

---

## Migration Notes

Temporary violations must be:

- Explicitly documented
- Time-boxed
- Tracked with removal criteria

**The target state is zero violations.**

---

## Why This Matters for This Project

> This system's value is discipline.
> If the architecture allows shortcuts, the product fails.

This Four Laws document is the guardrail that keeps reasoning auditable, deterministic, and defensible.

---

## Traceability Note

The Architecture Invariants file (`/Docs/03-Architecture/architecture-invariants.md`) remains the authoritative source of truth for invariant definitions. This mapping document is interpretive documentation that connects the Four Laws to specific invariants for enforcement guidance. If any conflict arises between this document and the invariants file, the invariants file governs.

---

## Completion Checklist

- [x] Every law has at least one invariant mapped or a Coverage Gap entry
- [x] Every mapped invariant ID exists in the invariants file
- [x] Invariant titles are copied exactly
- [x] No law text was changed
- [x] No invariants were added, removed, or renumbered
