# ADR-002: Runner Execution Boundary and Allowlist Enforcement

| | |
|---------------------|----------------------------------------------|
| **ADR ID** | ADR-002 |
| **Status** | Accepted |
| **Date** | 2026-02-19 |
| **Decision Owners** | Architecture lead; Phase 17 implementation team |
| **Supersedes** | None |
| **Superseded By** | None |

---

## 1. Context

The service is being extended in Milestone 4 (Phase 17) to execute verification commands proposed by AI models. The runner component will receive a command request, spawn a subprocess, capture output, and persist an immutable run result artifact.

Without an explicit execution boundary:

- Any command string proposed by a model could be executed against the host system
- Output capture is unbounded and could exhaust memory or storage
- Execution paths are not auditable; there is no formal record of what ran and under what policy
- Timeout behavior is implementation-defined and not governed by protocol

Prior decisions relevant to this context:

- Architecture Invariants (INV-1 through INV-16) are the source of truth for all constraints; see `Docs/03-Architecture/01-architecture-invariants.md`
- The Four Laws of Protocol Driven Architecture require that all valid behavior be representable in the protocol schema and that evolution decisions be explicit; see `Docs/03-Architecture/09-decision-records/four-laws-protocol-driven-architecture.md`
- The API Boundaries document (`Docs/03-Architecture/05-api-boundaries.md`) establishes that domain logic operates behind repository and service interfaces; HTTP handlers orchestrate and do not decide (INV-10)
- WBS 16.2.x defined protocol schemas for run requests, run state, run results, and the bounded output capture model before this ADR was drafted

The allowlist mechanism was informally present in early design discussions but its constraints — what constitutes a valid allowlist entry, where enforcement happens, what constitutes a policy violation, and what artifact is produced — have not been formally recorded. This ADR closes that gap.

---

## 2. Problem Statement

The runner execution boundary and the invariants that govern it are not formally recorded. Implementers in Phase 17 must infer policy from scattered notes and convention, creating design drift risk across 17.x implementation streams.

**Problem**: There is no single authoritative record of: (1) what commands the runner may execute, (2) where enforcement occurs, (3) what output constraints apply, and (4) what artifact is produced as evidence.

**Scope boundaries**:
- In scope: Command allowlist enforcement, execution working directory constraint, timeout bounds, stdout/stderr capture bounds, and the immutable `RunResult` artifact produced upon completion
- Out of scope: AuthN/AuthZ and multi-tenant policy models, remote or cluster execution, CI pipeline replacement, allowlist configuration storage format (that is an implementation detail), and any decision about what specific commands appear in the allowlist

---

## 3. Decision Drivers

- **Security**: AI models must not be able to execute arbitrary host commands through the runner. Every execution must be explicitly pre-approved by operator configuration.
- **Determinism (INV-11)**: Given the same allowlist and input, the policy decision (allow/deny) must be deterministic. Non-deterministic validation is a defect.
- **Fail-closed (INV-12)**: Any ambiguity in the allowlist lookup, any malformed request, or any missing policy entry must result in denial. Allowing by default is forbidden.
- **Audit trail (INV-13)**: Every execution — including denials — must produce a structured, persisted record. Silent execution is forbidden.
- **Protocol-first (INV-1)**: The `RunResult` artifact and all related types must be defined in protocol schemas before the runner is implemented. Behavior that cannot be represented in the protocol cannot exist.
- **Boundary integrity (INV-10)**: Allowlist enforcement is a domain-level policy decision. HTTP handlers must not bypass or short-circuit enforcement.
- **Immutability (INV-4)**: A `RunResult` artifact, once persisted, must not be modified.

---

## 4. Considered Options

### Option A: Allowlist-Only Enforcement with Immutable RunResult Artifact

**Description**: The runner accepts a run request only if the command matches a configured allowlist entry. Execution occurs only in the workspace root. Timeout and output size are hard-bounded. Upon completion (regardless of exit code), an immutable `RunResult` artifact is created and persisted.

**Advantages**:
- Denials are deterministic: anything not on the allowlist is rejected at policy evaluation, before process launch
- The `RunResult` artifact serves as a complete audit record for every execution attempt that passes the boundary
- Timeout and size bounds prevent resource exhaustion
- Fully consistent with INV-1, INV-4, INV-11, INV-12, INV-13, INV-16

**Drawbacks**:
- Operators must explicitly configure the allowlist before any runs succeed; there is no permissive default
- Allowlist management adds operational overhead

---

### Option B: Denylist-Based Enforcement

**Description**: All commands are permitted by default; a configurable denylist prevents specific known-dangerous commands.

**Advantages**:
- Requires no allowlist configuration to start using the runner

**Drawbacks**:
- Fail-open by default: any command not on the denylist can execute
- Directly violates INV-12 (system must fail fast and loudly; ambiguity must deny)
- Enumerating all dangerous commands is impossible; novel attack strings are not on the denylist
- Incompatible with INV-16 (protocol cannot change silently; by extension, execution policy cannot be open-ended)

---

### Option C: Sandbox Execution Without an Allowlist

**Description**: Commands are executed inside a containerized or OS-level sandbox. Any command is permitted inside the sandbox.

**Advantages**:
- Strongest host isolation for arbitrary commands

**Drawbacks**:
- Out of scope for Milestone 4; sandbox infrastructure is not available
- Does not eliminate the need for an audit record (the `RunResult` artifact is still required)
- Does not address the protocol-first requirement: behavior inside the sandbox is still unrepresentable in the schema
- Deferred to a future milestone if the security model evolves

---

## 5. Decision

**Selected Option**: Option A — Allowlist-Only Enforcement with Immutable RunResult Artifact

All command execution by the runner shall conform to the following rules, effective from Phase 17 implementation onward:

1. **Allowlist gate**: A run request must match an entry in the operator-configured allowlist. Any request whose command does not match is denied before process launch. There is no permissive default. (Enforces INV-12, INV-16)

2. **Working directory constraint**: Execution occurs only in the workspace root. The runner must not accept a working directory argument from the run request. (Enforces INV-12)

3. **Timeout enforcement**: Every execution is subject to a configurable timeout with a default of 60 seconds and a hard maximum of 300 seconds. A run that exceeds the timeout is terminated and its `RunResult` records a `timeout` terminal state. (Enforces INV-11)

4. **Output capture bounds**: stdout and stderr are captured separately with a size cap of 50 KB each. If either stream exceeds the cap, capture stops, the output is truncated, and the `RunResult` includes a `truncated: true` metadata flag for the affected stream. (Enforces INV-12, INV-4)

5. **Immutable RunResult artifact**: Upon completion — regardless of exit code, timeout, or denial — the runner produces a `RunResult` artifact conforming to the protocol schema. The artifact is persisted immediately and is immutable thereafter. (Enforces INV-1, INV-4, INV-13)

---

## 6. Rationale

**Security / fail-closed**: Option B (denylist) is directly incompatible with INV-12. Option C (sandbox) is deferred infrastructure work outside Milestone 4 scope. Option A is the only option that is fail-closed by construction: the default posture is denial.

**Determinism**: Option A's allowlist lookup produces the same allow/deny result for the same input, every time. This satisfies INV-11 and is not achievable with a denylist whose coverage is inherently incomplete.

**Audit trail**: The immutable `RunResult` artifact satisfies INV-13. Because the artifact is created for every resolved execution — including denials — there is no execution path that leaves no record. Options B and C do not inherently guarantee this; it would need to be added separately.

**Protocol-first**: By defining the `RunResult` schema in Phase 16 (WBS 16.2.x) before Phase 17 implementation, this decision conforms to Law One. Execution behavior is representable in the protocol before any runner code is written.

**Acknowledged tradeoff**: Option A requires operators to configure the allowlist before any run succeeds. This is accepted. The operational overhead of allowlist management is preferable to fail-open execution behavior. The drawback does not outweigh the security invariant requirements.

---

## 7. Consequences

### Positive Outcomes

- AI models cannot execute arbitrary commands; the attack surface is bounded to operator-approved commands only
- Every execution produces a structured, immutable evidence artifact, enabling audit and causal traceability
- Timeout and output bounds prevent resource exhaustion from long-running or verbose commands
- The decision is fully representable in the protocol schema (INV-1 satisfied before implementation)

### Negative Tradeoffs

- The runner is non-functional until the operator configures a non-empty allowlist; there is no permissive fallback
- Allowlist entry format and storage must be defined and maintained by operators; this is operational overhead not present in simpler designs
- Truncated output (when the 50 KB cap is reached) may require operators to inspect raw logs for full output

### New Constraints Introduced

- All Phase 17 runner implementation must validate against the allowlist before spawning a process; shortcuts or "debug modes" that bypass the allowlist are prohibited
- The `RunResult` protocol schema is now a required dependency for any runner implementation; the schema cannot be deferred past WBS 16.2.x
- Future changes to timeout defaults, output caps, or allowlist semantics require a new ADR that supersedes this one

---

## 8. Compliance and Enforcement

### How This Decision Is Enforced

- WBS 16.2.x (Verification Run Schema Set) must define the `RunResult` schema, including `truncated` metadata flags and `timeout` terminal state, before Phase 17 begins
- WBS 17.1.1 (Allowlist Policy Model) and WBS 17.1.2 (Run Request Validator) implement this decision; their completion criteria reference this ADR explicitly
- Phase 17 code review checklist must include: "Does this execution path pass through the allowlist validator before process launch?"
- The DoR gate artifact for Phase 17 (`WBS-16/evidence/16.3.governance-ready-gate.txt`) confirms this ADR is approved

### What Constitutes a Violation

- A run request that reaches process launch without passing the allowlist validator
- A run whose working directory is set to anything other than the workspace root
- A run that completes without producing a persisted `RunResult` artifact
- A `RunResult` artifact that is modified after initial persistence
- An execution path that has a permissive fallback when the allowlist is empty or missing

### Exceptions Process

No exceptions. Changing this decision requires a new ADR that supersedes this one.

---

## 9. Follow-Up Actions

### Immediate Tasks

- [x] Confirm `RunResult` schema (WBS 16.2.x) includes `truncated` flag, `timeout` state, and `exitCode` field — confirmed complete per 16.2.x gate
- [x] Add this ADR ID to the ADR index (`adr-000-index.md`) — completed as part of WBS 16.3.x
- [ ] Reference this ADR (ADR-002) in WBS 17.1.1 and WBS 17.1.2 completion criteria

### Future ADRs Required

- Allowlist configuration storage format: when the runner is extended to support non-filesystem allowlist sources (e.g., remote policy service), a new ADR will be needed
- Sandbox execution model: if a containerized execution option is added in a future milestone, a new ADR superseding or extending this one will be required

### Validation Steps

- WBS 17.1.2 test suite must include: a test that demonstrates a non-allowlisted command is denied before process launch
- WBS 17.2.2 test suite must include: a test demonstrating the `timeout` state is recorded in `RunResult` after the timeout expires
- WBS 17.2.3 test suite must include: a test demonstrating that output exceeding 50 KB is truncated and `truncated: true` appears in the artifact

---

## Invariant Mapping

| Invariant | Statement (abbreviated) | How This ADR Upholds It |
|-----------|--------------------------|-------------------------|
| INV-1 | No behavior is valid unless enforceable in the protocol schema | `RunResult` schema is defined in WBS 16.2.x before runner implementation; all execution outcomes are protocol-representable |
| INV-4 | Artifacts are immutable records | `RunResult` is persisted once and never modified; there is no update operation |
| INV-10 | HTTP handlers orchestrate; they do not decide | Allowlist enforcement is owned by the policy/domain layer; HTTP handlers pass validated run requests to the service and do not perform allowlist lookups |
| INV-11 | Non-deterministic validation is a defect | Allowlist lookup is deterministic: same input, same policy entry, same result, every time |
| INV-12 | The system fails fast and loudly | Any ambiguity, missing entry, or malformed request results in denial before process launch |
| INV-13 | No HTTP handler directly accesses storage | `RunResult` persistence is handled by the repository layer; handlers receive the artifact reference from the service |
| INV-16 | Clients must never guess how the protocol changed | Allowlist entries are explicit operator configuration; the runner policy is not implicit or inferred |

---

## Four Laws Compliance

| Law | Statement | Compliance |
|-----|-----------|------------|
| Law 1: Protocols Define Reality | Nothing exists in the system unless representable in the protocol | `RunResult`, bounded output metadata, terminal states (`timeout`, `cancelled`, exit codes), and the `truncated` flag are all defined in protocol schema (WBS 16.2.x) before implementation. No runner behavior is unrepresentable. |
| Law 2: Translation Happens at the Boundary | Data crossing a boundary must be validated against protocol types | Run requests are validated against the `RunRequest` schema at the HTTP boundary before reaching the policy layer. `RunResult` artifacts are constructed from domain types and validated before persistence. Raw subprocess output (bytes) is translated to bounded, protocol-valid output metadata at the runner boundary. |
| Law 3: Domain Logic Is Protocol Agnostic | Domain logic operates on domain concepts, not schemas | The allowlist validator and runner service operate on validated domain types (allowed command list, run parameters). They do not import Zod schemas or invoke schema validation internally. |
| Law 4: Evolution Requires Explicit Decisions | Protocol changes require deliberate architectural decisions | This ADR is the explicit decision record for runner execution semantics. Any change to timeout defaults, output caps, or allowlist semantics requires a new ADR superseding this one. Silent drift is prohibited. |

---

## Review Checklist

Before submitting this ADR for review, verify:

- [x] All placeholders have been replaced
- [x] Problem statement is singular and falsifiable
- [x] At least two genuine options were considered
- [x] Decision is unambiguous with no hedging language
- [x] Rationale connects to stated decision drivers
- [x] Negative tradeoffs are honestly acknowledged
- [x] Enforcement mechanisms are concrete
- [x] ADR index (`adr-000-index.md`) updated to include this entry
- [x] WBS 16.2.x `RunResult` schema confirmed to include all fields referenced in Section 5
