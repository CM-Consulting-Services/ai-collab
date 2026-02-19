# Versioning and Evolution

| | |
|------------|----------------------------------------------|
| **Project** | AI Code Collaboration Tool |
| **Purpose** | Binding change control contract for protocols, schemas, and APIs |
| **Version** | 1.0 |
| **Status** | Active |
| **Authority** | Governance artifact |

---

## 1. Versioning Philosophy

### Why Explicit Versioning Exists

This system enforces explicit versioning to establish clear contracts between components. Versioning declares what consumers may rely upon and what producers must maintain. Without explicit versioning, compatibility becomes guesswork and integration becomes fragile.

Versioning serves three purposes:

- Communicate intent. A version number signals whether change is expected to be disruptive or compatible.
- Enable reasoning. When multiple components interact, version constraints allow reasoning about compatibility without inspecting implementation.
- Preserve history. Version boundaries mark points in time when contracts were stable, enabling rollback, audit, and comparison.

### Why Silent Change Is Forbidden

Silent change occurs when behavior or structure changes without corresponding version indication. Silent change is forbidden because it violates the contract between producers and consumers. If a consumer relies on documented behavior and that behavior changes without notice, the consumer is broken through no fault of its own.

Silent change also prevents audit. When failures occur, determining which change caused the failure requires a clear record of what changed and when. Silent changes leave no such record.

The prohibition on silent change applies regardless of perceived impact. There is no such thing as a change too small to version. If the change affects behavior, structure, or semantics, it requires explicit acknowledgment.

### How Versioning Supports Long-Term Maintainability

Long-term maintainability requires that future developers can understand past decisions. Version boundaries provide natural documentation points where contracts are specified, compatibility is evaluated, and changes are justified.

Versioning also enables graceful evolution. When breaking changes are necessary, version boundaries allow staged migration. Consumers can continue using older versions while preparing for newer ones, provided the system supports version coexistence.

Versioning disciplines change. The requirement to evaluate compatibility and document changes creates friction that prevents casual modification. This friction is intentional. It ensures changes are deliberate, justified, and communicated.

---

## 2. What Is Versioned

### Versioned Artifacts

The following artifacts are subject to versioning:

**Protocol Schemas**: All schemas defined in the protocol package are versioned. This includes artifact schemas, session schemas, primitive types, error schemas, and response envelopes. Schema versions govern structure, field presence, field types, constraints, and validation refinements.

**API Contracts**: The API contract as a whole is versioned. This includes endpoint paths, request structures, response structures, error codes, and behavioral guarantees. API version governs what clients may rely upon when interacting with the service.

**Artifact Definitions**: The conceptual definition of artifact types is versioned alongside schemas. This includes what fields exist, what they mean, and how they relate to each other. Semantic changes to artifact definitions require versioning even if schema structure remains unchanged.

**Error Semantics**: The meaning and categorization of errors is versioned. Error codes, their mapping to conditions, and client expectations about error handling are part of the versioned contract. Adding new error codes is permitted within a version; changing the meaning of existing codes is not.

### What Is Not Versioned

The following are explicitly not subject to versioning:

**Implementation Details**: How the service implements versioned contracts is not versioned. Database schema, internal data structures, algorithmic choices, and performance characteristics are implementation concerns that may change without version increment.

**Deployment Configuration**: Operational settings such as ports, timeouts, resource limits, and infrastructure choices are not versioned. These may change based on operational needs.

**Documentation Prose**: Explanatory text in documentation may be clarified, expanded, or reorganized without version increment. Only normative statements that define contract behavior are versioned.

**Observability Formats**: Log message formats, metric names, and trace attributes are not versioned unless they become formal protocol. Currently, observability is implementation detail.

**Prompt Templates**: Templates used to instruct models are implementation detail of the orchestration service. Their content may change without protocol version increment.

---

## 3. Version Boundaries and Scope

### Version Per Protocol Category vs Global Version

This system uses version per protocol category, not a single global version. Schema versions, API versions, and individual protocol categories are versioned independently.

The rationale is scope isolation. A change to a single schema should not force version increment for unrelated schemas. Independent versioning allows precise communication about what has changed.

The cost is complexity. Consumers must track multiple version numbers. This cost is accepted because the alternative—global versioning—creates false coupling and excessive version churn.

### Independence Between Versions

Protocol category versions are independent. Schema v1 does not imply API v1 or vice versa. Each category declares its own version and follows its own lifecycle.

However, dependency relationships exist. API contracts depend on schemas. When a schema version changes in a breaking manner, API contracts that expose those schemas must also address the change. This creates transitive versioning requirements that must be explicitly managed.

### How Scope Is Determined

A version scope includes all normative statements within that category that define contract behavior. Scope determination follows these rules:

- If a statement declares what clients may rely upon, it is in scope.
- If a statement declares what producers must provide, it is in scope.
- If a statement describes current implementation without commitment, it is out of scope.

When scope is unclear, the statement must be explicitly marked as normative or informational. Unmarked statements are assumed normative.

### Open Decision: Scope Boundaries

The exact boundaries between protocol categories require explicit decision. Currently, the following boundaries are assumed but not formally decided:

- Artifact schemas and session schemas share a schema version
- Error schemas share the same version as other schemas
- Request and response envelopes share the API version
- Provider normalization contracts will have their own version when defined

These boundaries should be formalized through an ADR before v2 development begins.

---

## 4. Backward Compatible Changes

### Definition

A backward compatible change is one that does not break existing consumers. Consumers relying on the previous contract continue to function correctly without modification after the change.

Backward compatible changes may be deployed without coordinating consumer updates. They may occur within a version without triggering version increment.

### Permitted Compatible Changes

The following changes are backward compatible:

**Adding optional fields with defaults**: A new field may be added if it is optional and has a default value that produces equivalent behavior to previous versions. Consumers that do not send or expect the field continue to work.

**Adding new enum values with ignore semantics**: A new value may be added to an enum if the contract specifies that consumers must ignore unknown values. Consumers that encounter the new value gracefully skip it.

**Adding new artifact types**: A new artifact type may be added without affecting existing types. Consumers that do not handle the new type ignore it or filter it.

**Adding new endpoints**: A new API endpoint may be added without affecting existing endpoints. Existing client integrations continue to work.

**Adding new error codes for new conditions**: A new error code may be added for conditions that did not previously produce errors. Existing error handling continues to work for existing conditions.

**Relaxing validation constraints**: A constraint that previously rejected input may be loosened to accept more input. Previously valid input remains valid.

**Clarifying documentation**: Documentation may be clarified to better explain existing behavior. No behavioral change occurs.

### Compatibility Verification

A change is verified as compatible by confirming:

- All existing valid inputs remain valid
- All existing invalid inputs remain invalid unless explicitly relaxed
- All existing consumers can parse responses without modification
- All existing error handling continues to function

Verification may be automated through contract tests or performed through manual analysis.

---

## 5. Breaking Changes

### Definition

A breaking change is one that may cause existing consumers to fail. Consumers relying on the previous contract may malfunction after the change, even if they have no bugs.

Breaking changes require explicit versioning. They cannot be deployed silently or within an existing version.

### Breaking Change Categories

The following changes are breaking:

**Removing fields**: Removing a field from a schema breaks consumers that rely on that field. This applies to both request and response schemas.

**Renaming fields**: Renaming a field is equivalent to removing one field and adding another. Consumers expecting the old name break.

**Changing field types**: Changing the type of a field breaks consumers that parse or produce that type. This includes changing between primitive types, changing array element types, or changing object shapes.

**Adding required fields without defaults**: Adding a required field breaks producers that do not provide it. This applies to request schemas where clients become producers.

**Tightening validation constraints**: A constraint that previously accepted input may reject previously valid input. Consumers sending previously valid input break.

**Changing field semantics**: Changing what a field means, even without structural change, breaks consumers that interpret the field based on previous meaning.

**Removing enum values**: Removing an enum value breaks producers that use that value.

**Changing discriminator values**: Changing the value used to discriminate between types breaks consumers that match on those values.

**Removing or renaming endpoints**: Removing or renaming an API endpoint breaks clients that call that endpoint.

**Changing error code meanings**: Changing what an error code represents breaks clients that handle errors based on code.

**Removing error codes**: Removing an error code that consumers handle breaks that handling.

**Changing envelope structure**: Changing the wrapper structure around responses breaks all consumers.

### Ambiguous Cases

Some changes have ambiguous compatibility impact:

**Adding optional fields without defaults**: May be compatible if consumers ignore unknown fields. May break if consumers fail on unexpected fields. The contract must specify consumer expectations.

**Changing default values**: Compatible if the new default produces equivalent behavior. Breaking if behavior changes.

**Reordering fields**: Compatible for JSON consumers. May break consumers that depend on field order.

When ambiguity exists, the change is treated as breaking until analysis confirms compatibility.

---

## 6. Version Increment Rules

### When Schema Version Increments

Schema version must increment when:

- Any breaking change occurs to any schema within the version scope
- The interpretation of existing fields changes
- Validation rules change in ways that reject previously valid data
- Cross-field constraints are added or modified in breaking ways

Schema version should not increment for:

- Adding optional fields with defaults
- Clarifying documentation
- Adding new independent schema types

### When API Contract Version Increments

API contract version must increment when:

- Any endpoint is removed or renamed
- Any endpoint changes its request or response structure in a breaking way
- Error code semantics change
- Behavioral guarantees change

API contract version should not increment for:

- Adding new endpoints
- Adding optional response fields
- Adding new error codes for new conditions
- Performance improvements

### Protocol Index Updates

The protocol index must be updated whenever:

- A new protocol is defined
- An existing protocol changes version
- A protocol is deprecated or removed
- Protocol governance rules change

Protocol index updates are not themselves versioned but must accurately reflect the current state of all protocols.

### Version Number Format

Version numbers follow semantic versioning principles where applicable:

- Major version indicates breaking changes
- Minor version indicates backward compatible additions
- Patch version indicates backward compatible fixes

For v1, only major version is tracked. Minor and patch granularity may be adopted in future versions if warranted.

Version numbers are sequential integers starting at 1. Version 0 is not used. There is no draft version.

### Version Replacement vs Coexistence

Currently, versions replace each other. Only one version is active at a time. Old versions are not maintained after new versions are released.

Version coexistence, where multiple versions are simultaneously supported, is not implemented. If required in the future, explicit coexistence rules must be defined.

---

## 7. Evolution Process and Governance

### Change Initiation

Any proposed change to a versioned artifact must be documented before implementation. The documentation must include:

- What is being changed
- Why the change is necessary
- Whether the change is breaking or compatible
- What consumers are affected
- How affected consumers should respond

Undocumented changes are not permitted. Implementation must not proceed until documentation exists.

### When an ADR Is Required

An Architecture Decision Record is required when:

- The change is breaking
- The change affects multiple protocol categories
- The change establishes new patterns or precedents
- The change resolves a Known Gap from existing documentation
- There are multiple valid approaches and a choice must be justified
- The change affects security, trust, or invariant boundaries

An ADR is not required for:

- Backward compatible additions
- Documentation clarifications
- Bug fixes that align behavior with documented contract

### Required Documentation Updates

Every versioned change requires updates to:

- The relevant protocol specification document
- The protocol index if new protocols are added
- This versioning document if version rules change
- Related architecture documentation if boundaries are affected

Changes without documentation updates are incomplete and must not be released.

### Review and Approval

Changes to versioned artifacts require review before deployment. Review must verify:

- Documentation is complete and accurate
- Compatibility assessment is correct
- Affected consumers are identified
- Migration path exists for breaking changes

Approval authority depends on change scope. Compatible changes may be approved by any qualified reviewer. Breaking changes require explicit acknowledgment of impact.

### Tooling

No automated version management tooling currently exists. Version tracking and enforcement are manual processes.

If tooling is implemented in the future, it must enforce these rules, not replace them. Tooling may automate compatibility checking, documentation generation, and version tracking, but human judgment remains required for compatibility assessment and approval.

---

## 8. Deprecation and Removal Policy

### Current State

No formal deprecation mechanism exists. This section defines the mechanism to be used when deprecation becomes necessary.

### Deprecation Declaration

A protocol element is deprecated by explicit declaration in documentation. Deprecation must specify:

- What is deprecated
- Why it is deprecated
- What replaces it, if anything
- When removal is planned, if known

Deprecation does not remove functionality. Deprecated elements continue to work but are no longer recommended.

### Overlap Period

When a deprecated element has a replacement, both must coexist for at least one version cycle. This allows consumers to migrate.

The overlap period begins when deprecation is declared and ends when removal occurs. During overlap:

- Deprecated elements function normally
- New functionality should use replacements
- Documentation should guide migration

### Removal Communication

Removal of deprecated elements requires:

- Notice in release documentation
- Update to protocol specifications
- Breaking version increment

Removal without prior deprecation is permitted only for security issues or critical defects where continued availability causes harm.

### Current Deprecations

No protocol elements are currently deprecated. This list will be maintained as deprecations occur.

---

## 9. Compatibility Guarantees and Non-Guarantees

### What Is Guaranteed

Within a version, the following compatibility is guaranteed:

- Schema structure remains stable for implemented schemas
- Required fields remain required; optional fields remain optional
- Field types do not change
- Validation constraints do not become more restrictive
- Error codes retain their meaning
- API endpoints retain their paths and methods
- Response envelope structure remains stable

### What Is Not Guaranteed

The following compatibility is explicitly not guaranteed:

- **Cross-version compatibility**: No guarantee that data from version N is valid in version N+1 without migration.
- **Implementation stability**: Internal implementation may change at any time without notice.
- **Performance characteristics**: Response times, throughput, and resource usage may vary.
- **Error message text**: Human-readable error messages may change.
- **Field ordering**: The order of fields in responses is not guaranteed.
- **Optional field presence**: Optional fields may be absent; consumers must handle absence.
- **Timing of deprecation**: No guarantee of minimum time between deprecation and removal.
- **Provider adapter compatibility**: Provider-specific behavior may change without protocol version increment.
- **Extension interface stability**: Extension APIs are not currently versioned and may change.

### Client Responsibilities

Clients are responsible for:

- Ignoring unknown fields in responses
- Handling optional fields being absent
- Not parsing error message text programmatically
- Tracking version dependencies for their integrations
- Testing against documented contracts, not observed behavior

### Producer Responsibilities

Producers (the service) are responsible for:

- Validating all input against declared schemas
- Producing output conforming to declared schemas
- Maintaining backward compatibility within versions
- Communicating breaking changes through versioning
- Documenting all normative behavior

---

## 10. Known Gaps and Open Decisions

### Protocol Version Embedding

**Status**: Undecided

**Question**: Should protocol versions be embedded in artifact payloads?

**Options**:
- Include a protocolVersion field in all artifacts
- Infer version from context or configuration
- Require version to be negotiated at session level

**Impact**: Affects how artifacts from different protocol versions are handled and whether artifacts are self-describing.

### API Path Versioning

**Status**: Undecided

**Question**: Should API paths include version prefixes?

**Options**:
- Version in path (e.g., /v1/sessions)
- Version in header (e.g., Accept-Version: v1)
- No path versioning; version implicit in deployment

**Impact**: Affects API routing, documentation structure, and client migration patterns.

### Version Negotiation

**Status**: Not Implemented

**Question**: Can clients request specific versions or negotiate compatible versions?

**Current State**: No negotiation exists. Clients use whatever version is deployed.

**Future Consideration**: If multiple versions coexist, negotiation mechanism will be required.

### Schema Registry

**Status**: Not Implemented

**Question**: Should schemas be published to a registry for validation and documentation?

**Current State**: Schemas exist only in source code.

**Impact**: Affects how consumers discover and validate against schemas.

### Migration Tooling

**Status**: Not Implemented

**Question**: How are breaking changes migrated?

**Current State**: No migration tooling exists. Breaking changes require manual consumer updates.

**Future Consideration**: Data migration utilities may be needed for breaking schema changes.

### Patch Artifact Versioning

**Status**: Deferred

**Question**: How will Patch artifacts be versioned when implemented?

**Current State**: Patch artifacts are not implemented. Version rules will be defined with implementation.

### Provider Contract Versioning

**Status**: Deferred

**Question**: How will provider normalization contracts be versioned when formalized?

**Current State**: Provider contracts exist only in implementation. Formal versioning will be defined with formalization.

### Observability Contract Versioning

**Status**: Deferred

**Question**: If observability formats become protocol, how will they be versioned?

**Current State**: Observability is not protocol. This question is deferred until formalization.

---

## Relationship to Other Documents

This document governs change control. Related documents provide:

- **Protocol Index** (`00-protocol-index.md`): Inventory of protocols subject to these rules
- **Schema Definitions** (`01-schema-definitions-v1.md`): Schema content governed by these rules
- **API Contract** (`02-api-contract-spec-v1.md`): API content governed by these rules
- **Architecture Invariants** (`/Docs/03-Architecture/01-architecture-invariants.md`): Constraints that versioning must respect
- **Four Laws Doctrine** (`/Docs/03-Architecture/four-laws-protocol-architecture.md`): Principles underlying version authority
- **ADR Index** (`/Docs/03-Architecture/09-decision-records/adr-index.md`): Decisions affecting versioned artifacts

This document defines how change occurs. The Protocol Index defines what is changed. Schema and API documents define current state. ADRs document why changes were made.

---

*This document is a binding change control contract. Changes to versioned artifacts that violate these rules are defects. When implementation and this contract conflict, implementation must be corrected.*
