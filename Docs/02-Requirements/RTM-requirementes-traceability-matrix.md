# Requirements Traceability Matrix

| | |
|------------|----------------------------------------------|
| **Project** | AI Code Collaboration Tool |
| **Purpose** | Cross-document traceability for all requirements |
| **Status** | Active |
| **Scope** | BRD, SRD, TRD, FRD, Architecture Invariants |

---

## 1. Business Objectives to Capability Mapping

| BRD ID | Business Objective | Primary Capability | Supporting Capabilities |
|--------|-------------------|---------------------|------------------------|
| BO-1 | Structured, auditable AI reasoning | BC-1: Structured Reasoning Capture | — |
| BO-2 | Transparent review and challenge | BC-1: Structured Reasoning Capture | BC-2, BC-5 (see note 1) |
| BO-3 | Preserve decision lineage | BC-3: Decision Traceability | BC-2 |
| BO-4 | Reduce governance and security risk | BC-5: Audit and Review Readiness | BC-1, BC-3 |
| BO-5 | Enable future workflow integration | BC-4: Collaboration Context Management | BC-1, BC-5 (see note 2) |

**Notes:**
1. BO-2 "review and challenge": BC-1 captures Critiques (the "challenge" mechanism); BC-2 enables historical review via versioning; BC-5 enables audit review.
2. BO-5 is foundational—future integration depends on having structured artifacts (BC-1), bounded contexts (BC-4), and retrievable history (BC-5).

---

## 2. Business Requirements to Security Requirements (SRD)

This table shows **why** security controls exist, not just what they do.

| BRD Section | Business Need | SRD Requirement |
|-------------|---------------|-----------------|
| Section 3: Business Outcomes | Prevent silent modification of reasoning | SR-3.1: Artifact Integrity |
| Section 3: Business Outcomes | Preserve causal reasoning | SR-3.2: Reference Integrity |
| Section 4.4: Collaboration Context | Prevent cross-context contamination | SR-3.2: Reference Integrity |
| Section 4.5: Audit Readiness | Tamper-evident history | SR-7.1: Security Logging |
| Section 6: Business Constraints | Fail-closed behavior | SR-8.1: Fail Closed |
| Section 8: Business Risks | Prevent spoofed decisions | SR-3.3: Session State Protection |
| Section 8: Business Risks | Prevent schema bypass | SR-5.1: Strict Schema Validation |
| Section 2: Business Objectives | Secure future automation | SR-6.1: Secure Build Pipeline |
| Section 2: Business Objectives | Trustworthy artifacts | SR-6.3: Artifact Signing |
| Section 2: Business Objectives (BO-5) | Future integration readiness | SR-4.1: Auth Neutrality |

**Key Insight:** Security requirements are not compliance-driven. They exist to protect reasoning trust, which is a business asset.

**Design Constraint Note:** SR-4.1 (Auth Neutrality) is a design constraint enabling future extensibility, not a behavioral enforcement.

---

## 3. Business Requirements to Technical Requirements (TRD)

This table explains **why** the system is strict.

| BRD Section | Business Requirement | TRD Requirement |
|-------------|---------------------|-----------------|
| Section 6: Business Constraints | Deterministic, reproducible behavior | TR-2.1: Stateless HTTP API |
| Section 4.1: Structured Reasoning | Consistent artifact structure | TR-3.1: Artifact Identity |
| Section 4.2: Reasoning Evolution | Preserve historical context | TR-3.2: Immutability |
| Section 4.2: Reasoning Evolution | Explicit evolution | TR-3.3: Version Supersession |
| Section 4.3: Decision Traceability | Explicit causal links | TR-3.4: Artifact References |
| Section 4.4: Collaboration Context | Bounded reasoning | TR-4.1: Session Creation |
| Section 4.4: Collaboration Context | Prevent accidental mutation | TR-4.2: Session State Enforcement |
| Section 6: Business Constraints | No inferred behavior | TR-6.1: Strict Schema Validation |
| Section 6: Business Constraints | Deterministic behavior | TR-5.2: Endpoint Determinism |
| Section 9: Measures of Success | Reasoning retrievability | TR-5.1: Read Endpoints |
| Section 5: Out of Scope | No AI inference | TR-2.2: Responsibility Boundary |

---

## 4. Technical Requirements to Functional Requirements (FRD)

This table shows how enforcement manifests.

| TRD ID | Technical Requirement | FRD Reference | Notes |
|--------|----------------------|---------------|-------|
| TR-3.1 | Artifact Identity | FR-3: Artifact Identity and Versioning | — |
| TR-3.2 | Immutability | FR-3: Acceptance Criteria | — |
| TR-3.3 | Version Supersession | FR-3: Requirements | — |
| TR-3.4 | Reference Validation | FR-5, FR-6 | Both Critique and Decision have references |
| TR-4.1 | Session Creation | FR-2: Session Management | — |
| TR-4.2 | Lifecycle Enforcement | FR-2 (defines), FR-10 (enforces) | FR-2 defines state, FR-10 enforces rules |
| TR-4.3 | Session Closure | FR-10: Requirements | — |
| TR-5.1 | Retrieval Endpoints | FR-9: Artifact Retrieval | — |
| TR-5.2 | Endpoint Determinism | NFR-1: Determinism | — |
| TR-6.1 | Schema Strictness | FR-7 (primary) | FR-4, FR-5, FR-6 inherit via FR-7 |
| TR-6.2 | Shared Schema Source | FR-7: Requirements | — |
| TR-7.1 | Error Classification | FR-8: Error Handling | — |
| TR-7.2 | Error Shape | FR-8: Acceptance Criteria | — |
| TR-8.1 | Persistence Abstraction | FR-9: Rationale | — |
| TR-8.2 | Implementation Independence | — | Design constraint; no FRD enforcement |
| TR-9.1 | Logging | NFR-2: Observability | Operational requirement |
| TR-10.1 | Runner Timeout and Determinism | FR-11, FR-12 | Timeout produces `timeout` run state (FR-11); surfaces `ORCHESTRATION_TIMEOUT` error class (FR-12) |

---

## 5. Security Requirements to Functional Enforcement

This table shows where security is enforced **behaviorally**, not just documented.

| SRD ID | Security Requirement | Enforced In FRD | Notes |
|--------|---------------------|-----------------|-------|
| SR-3.1 | Artifact Integrity | FR-3: Immutability | — |
| SR-3.2 | Reference Integrity | FR-5, FR-6 | Both Critique and Decision require reference validation |
| SR-3.3 | Session State Protection | FR-10: Session Lifecycle | — |
| SR-5.1 | Schema Security | FR-7: Strict Validation | — |
| SR-5.2 | Payload Limits | FR-7: Requirements | — |
| SR-7.1 | Audit Logging | NFR-2: Observability | — |
| SR-7.2 | Log Integrity | — | Operational; no FRD behavioral enforcement |
| SR-8.1 | Fail Closed | FR-7 + FR-8 | — |
| SR-8.2 | Explicit Opt-In | NFR-4 | Design principle for extensibility |
| SR-9.1 | Command Execution Audit Log | FR-11, FR-12 | Audit log entries are required for every run state transition (FR-11) and every error class (FR-12) |

**Security Requirement Classifications:**
- **Behavioral**: SR-3.x, SR-5.x, SR-8.1 — Enforced through FRD
- **Operational**: SR-7.2 — Implementation-level logging controls
- **DevSecOps**: SR-6.x — Pipeline/supply chain controls, not runtime behavior
- **Design Constraint**: SR-4.1, SR-8.2 — Enable future extensibility

---

## 6. Architecture Invariants to Requirements

| Invariant | Description | TRD | FRD | SRD | Notes |
|-----------|-------------|-----|-----|-----|-------|
| INV-01 | Stateless HTTP API | TR-2.1 | — | — | — |
| INV-02 | No AI inference | TR-2.2 | — | — | — |
| INV-03 | Artifact identity fields | TR-3.1 | FR-3 | — | — |
| INV-04 | Artifact immutability | TR-3.2 | FR-3 | SR-3.1 | — |
| INV-05 | Version supersession | TR-3.3 | FR-3 | — | — |
| INV-06 | Reference validation | TR-3.4 | FR-5, FR-6 | SR-3.2 | — |
| INV-07 | Session creation | TR-4.1 | FR-2 | — | — |
| INV-08 | Session state enforcement | TR-4.2 | FR-2, FR-10 | SR-3.3 | FR-2 defines state; FR-10 enforces |
| INV-09 | Session closure | TR-4.3 | FR-10 | SR-3.3 | — |
| INV-10 | Required endpoints | TR-5.1 | FR-9 | — | — |
| INV-11 | Endpoint determinism | TR-5.2 | NFR-1 | — | — |
| INV-12 | Strict schema validation | TR-6.1 | FR-7 | SR-5.1 | FR-4, FR-5, FR-6 inherit via FR-7 |
| INV-13 | Shared schema source | TR-6.2 | FR-7 | — | — |
| INV-14 | Error classification | TR-7.1 | FR-8 | SR-8.1 | — |
| INV-15 | Error shape | TR-7.2 | FR-8 | — | — |
| INV-16 | Repository interface | TR-8.1 | FR-9 | — | — |
| INV-12 | Strict schema validation | TR-6.1, TR-10.1 | FR-11, FR-12 | SR-5.1, SR-9.1 | FR-11/12 and TR-10.1 extend INV-12 enforcement to runner request and result schemas |
| INV-14 | Error classification | TR-7.1, TR-10.1 | FR-12 | SR-8.1, SR-9.1 | FR-12 maps runner error classes; SR-9.1 requires audit on each class; TR-10.1 adds timeout classification |
| INV-16 | Repository interface | TR-8.1 | FR-9, FR-11 | SR-9.1 | FR-11 terminal states must be persisted via repository abstraction; SR-9.1 audit log writes must use the same abstraction boundary |

---

## 7. Many-to-One and One-to-Many Clarifications

These are intentional, not mistakes.

### Many Functional to One Business Requirement

**Example:**
- FR-4: Create Plan
- FR-5: Create Critique
- FR-6: Create Decision

All trace back to **BRD Section 4.1: Structured Reasoning Capture**

**Rationale:** Business requirements define capabilities, not endpoints.

### One Business to Many Security Controls

**Example:**
- BRD Section 8: Business Risks

Maps to:
- SR-3.1: Artifact Integrity
- SR-3.2: Reference Integrity
- SR-3.3: Session State Protection
- SR-5.1: Strict Schema Validation

**Rationale:** This reflects defense in depth, not redundancy.

### One Technical to Many Functional

**Example:**
- TR-3.4: Reference Validation

Maps to:
- FR-5: Critique (target artifact reference)
- FR-6: Decision (considered artifacts reference)

**Rationale:** The same technical constraint applies to multiple artifact types.

---

## 8. Traceability Path Examples

### Path 1: Artifact Immutability

```
BRD Section 3 (Prevent silent modification)
    ↓
SRD SR-3.1 (Artifact Integrity)
    ↓
TRD TR-3.2 (Immutability Enforcement)
    ↓
FRD FR-3 (Artifact Identity and Versioning)
    ↓
INV-04 (Architecture Invariant)
```

### Path 2: Session Lifecycle

```
BRD Section 4.4 (Collaboration Context)
    ↓
TRD TR-4.2 (Session State Enforcement)
    ↓
SRD SR-3.3 (Session State Protection)
    ↓
FRD FR-10 (Session Lifecycle)
    ↓
INV-08, INV-09 (Architecture Invariants)
```

### Path 3: Schema Strictness

```
BRD Section 6 (No inferred behavior)
    ↓
TRD TR-6.1 (Strict Schema Validation)
    ↓
SRD SR-5.1 (Schema Security)
    ↓
FRD FR-7 (Schema Validation and Strictness)
    ↓
INV-12 (Architecture Invariant)
```

---

## 9. Coverage Verification

### Business Capabilities Coverage

| Business Capability | Has TRD? | Has FRD? | Has SRD? |
|--------------------|----------|----------|----------|
| BC-1: Structured Reasoning Capture | TR-3.1 | FR-4, FR-5, FR-6, FR-7 | SR-5.1 |
| BC-2: Reasoning Evolution | TR-3.2, TR-3.3 | FR-3 | SR-3.1 |
| BC-3: Decision Traceability | TR-3.4 | FR-3, FR-5, FR-6 | SR-3.2 |
| BC-4: Collaboration Context | TR-4.1, TR-4.2 | FR-2, FR-10 | SR-3.3 |
| BC-5: Audit and Review Readiness | TR-5.1, TR-9.1 | FR-9, NFR-2 | SR-7.1 |

**Notes:**
- BC-1 includes FR-7 (schema validation ensures consistent structured form)
- BC-3 includes FR-3 (versioning enables tracing decisions to analyses)

### Business Constraints Coverage

| Business Constraint | Enforced By |
|--------------------|-------------|
| BCN-1: No silent alteration | INV-04, TR-3.2, FR-3, SR-3.1 |
| BCN-2: Explicit decisions | INV-09, TR-4.3, FR-10 |
| BCN-3: No informal conventions | INV-12, TR-6.1, FR-7 |
| BCN-4: Vendor neutrality | INV-02, TR-2.2 |

### Business Risk Traceability

Risk-to-mitigation traceability is maintained in **BRD Section 12** ("Business Risk to Mitigation" table). The Matrix does not duplicate this table; refer to BRD for:
- BR-1 through BR-5 with mitigating FRs, SRs, and BCs

### Non-Functional Requirements Classification

| NFR | Type | Traceable To | Notes |
|-----|------|--------------|-------|
| NFR-1 | Protocol Constraint | TR-5.2, INV-11 | Determinism is enforced |
| NFR-2 | Operational | TR-9.1, SR-7.1 | Observability is enforced |
| NFR-3 | Implementation Guidance | — | Performance target; no protocol enforcement |
| NFR-4 | Implementation Guidance | SR-8.2 | Extensibility design principle; no protocol enforcement |

**Note:** NFR-3 and NFR-4 are implementation guidance—they describe desired system qualities but do not map to specific protocol-level invariants or technical requirements. They guide implementation choices.

---

## 10. Governance Statement

This traceability matrix demonstrates that:

1. **No technical or functional requirement exists without business justification**
2. **Security controls are business-driven, not bolted on**
3. **Architectural strictness is intentional and defensible**
4. **Future changes can be impact-assessed by tracing upward**

**Principle:** Any new requirement must be added to this matrix or rejected.

---

## 11. Change Impact Assessment Guide

When proposing changes, trace the impact:

| Change Type | Trace Path | Review Required |
|-------------|-----------|-----------------|
| New artifact field | FRD → TRD → BRD | Architecture + Product |
| New endpoint | FRD → TRD → BRD | Architecture |
| Security control change | SRD → BRD | Security + Architecture |
| Relaxing validation | FRD → TRD → SRD → BRD | All stakeholders |
| New artifact type | FRD → TRD → BRD | Architecture + Product |

**Warning:** Changes that cannot trace to BRD should be rejected or the BRD should be updated first.

---

## Document References

| Document | Path | Purpose |
|----------|------|---------|
| Business Requirements | `Docs/02-Requirements/business-requirements.md` | Authoritative business source |
| Functional Requirements | `Docs/02-Requirements/functional-requirements.md` | Behavioral specifications |
| Technical Requirements | `Docs/02-Requirements/technical-requirements.md` | Technical constraints |
| Security Requirements | `Docs/02-Requirements/security-requirements.md` | Security controls |
| Architecture Invariants | `Docs/03-Architecture/architecture-invariants.md` | Non-negotiable constraints |
| Artifact Lifecycle | `Docs/02-Requirements/artifact-lifecycle-requirements.md` | Lifecycle specifications |

---

**Last Updated**: January 2026
