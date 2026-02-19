# Work Breakdown Structure — Milestone 2

| | |
|------------|----------------------------------------------|
| **Project** | AI Code Collaboration Tool |
| **Purpose** | Executable work package decomposition of dev-plan-ms002-orchestration-engine.md |
| **Status** | Planning |
| **Authority** | Derived from dev-plan-ms002-orchestration-engine.md; constrained by RTM and Architecture Invariants |
| **Predecessor** | WBS Milestone 1 (Phases 0–5) — 73/73 complete, 859 tests, 0 TS errors |

---

## 1. WBS Overview

### Scope

This Work Breakdown Structure decomposes the Milestone 2 development plan into executable work packages. Each work package represents a discrete unit of work with defined outputs, verification hooks, and traceability to requirements.

### How to Use This Document

This WBS is used to:

- Identify discrete work units for planning and assignment
- Verify that all Milestone 2 scope is covered by work packages
- Trace work packages to requirements via RTM links
- Define completion criteria for objective verification
- Identify dependencies between work packages

### What This Document Is Not

This WBS is not:

- A status tracker or progress report
- A sprint plan or iteration schedule
- A task list with effort estimates
- A Jira export or backlog tool substitute

### Deliverables and Evidence

WBS items produce deliverables and evidence, not just code. Every work package must specify:

- Primary outputs (artifacts, documents, modules, tests)
- Verification evidence (how completion is objectively confirmed)
- Completion criteria (what must be true for the package to be considered done)

Work packages without defined outputs and verification are incomplete specifications.

---

## 2. WBS Numbering Rules

### Format Definition

The WBS uses a three-level hierarchical numbering system, continuing from Milestone 1:

**Level 1 (X.0)**: Development phase alignment. Phases 6–10 correspond to phases defined in dev-plan-ms002-orchestration-engine.md.

**Level 2 (X.Y)**: Capability grouping within a phase. Groups related work packages by functional area or concern.

**Level 3 (X.Y.Z)**: Work package. The smallest tracked unit of work. All execution tracking occurs at Level 3.

### Numbering Conventions

- Level 1 numbers continue from Milestone 1: Phase 6 through Phase 10
- Level 2 numbers are phase.group (e.g., 6.1, 6.2)
- Level 3 numbers are phase.group.package (e.g., 6.1.1, 6.1.2)
- Cross-cutting work for M2 uses Level 1 identifier 0.M2

### Tracking Rule

Level 3 is the smallest tracked unit. Work below Level 3 is implementation detail and is not tracked in this WBS.

---

## 3. WBS by Development Phase

---

### Phase 6: Protocol Evolution — Patch Artifact

**Phase Objective**: Restore the Patch artifact type to the protocol, add its service and route, and verify cross-cutting concerns hold for the new artifact type.

**Entry Criteria Summary**: Milestone 1 complete (73/73 WBS items, 859 tests passing). Architecture decision to restore Patch artifact documented.

**Exit Criteria Summary**: Patch schema implemented with payload bounds. ArtifactType enum updated. Patch service with session gate, reference validation, and versioning. Patch endpoint operational. All cross-cutting tests extended. All 859 existing tests still pass.

#### 6.1 Patch Protocol Definition

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 6.1.1 | Patch Schema Definition | Define Patch artifact schema with required fields: `targetFiles` array (path, language, hunks), `appliesTo` (ArtifactRef to the Decision authorizing the patch), `summary`. Each hunk contains `oldRange`, `newRange`, `oldContent`, `newContent`. Schema enforces payload bounds: max 50 files per patch, max 100 hunks per file, max 100KB total content size across all hunks. | `patch.ts` schema file; `PatchArtifact` type; `PatchHunk`, `PatchFile` types | BC-1, FR-4, INV-1, INV-3, INV-12 | M1 complete | Schema validation tests; strict mode tests; payload bound tests | Patch schema rejects invalid input; unknown fields rejected; oversized payloads rejected |
| 6.1.2 | ArtifactType Enum Extension | Add `'patch'` to the `ArtifactType` enum in `common.ts`. Verify no downstream breakage. | Updated `ArtifactType` enum | INV-1, INV-15, INV-16 | 6.1.1 | Existing enum tests pass; new value accepted | Enum includes four values; existing code unaffected |
| 6.1.3 | Artifact Union Extension | Add `PatchArtifact` to the discriminated union in `schemas/index.ts`. Update barrel exports in `index.ts` and `types.ts`. | Updated `Artifact` union; updated exports | INV-1, INV-15 | 6.1.2 | Union discrimination tests; type export tests | Patch discriminated correctly; all types exported |
| 6.1.4 | Protocol Documentation Update | Update schema definitions document and protocol index to include Patch artifact. | Updated `01-schema-definitions-v1.md`; updated `00-protocol-index.md` | INV-16 | 6.1.3 | Documentation review | Patch documented; schema matches implementation |

#### 6.2 Patch Service Implementation

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 6.2.1 | Patch Creation Service | Implement `createPatch` in artifact-service following the established pattern: DTO validation → session gate → reference validation (`appliesTo` points to existing Decision in same session) → schema validation → persist. | `createPatch` service function | BC-1, FR-4, INV-1, INV-6, INV-7, INV-8, INV-10, INV-12 | 6.1.3 | Service unit tests (SVC-T pattern) | Valid patches created; invalid rejected; session gate enforced |
| 6.2.2 | Patch Version Support | Extend Patch creation to support version 2+ with `supersedesVersion` validation, reusing existing version validation infrastructure. | Patch versioning support | BC-2, INV-4, INV-5, INV-6 | 6.2.1 | Version chain tests; branching rejection tests | Patch versions respect linear chain; conflicts rejected |
| 6.2.3 | Patch Retrieval Integration | Verify existing retrieval endpoints (`GET /artifacts/{artifactId}`, `GET /artifacts/{artifactId}/versions/{version}`, `GET /sessions/{sessionId}/artifacts`) return Patch artifacts correctly. | No new code (existing endpoints); integration tests | FR-9, INV-14 | 6.2.1 | Retrieval integration tests | Patches retrievable by ID, version, and session listing |

#### 6.3 Patch Route and Cross-Cutting

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 6.3.1 | Patch Creation Endpoint | Implement `POST /artifacts/patch` route handler following established artifact endpoint pattern. | Patch creation route handler | FR-4, INV-10 | 6.2.2 | Endpoint integration tests (EP-T pattern) | Endpoint creates patch and returns in OkEnvelope |
| 6.3.2 | Patch Fail-Closed Tests | Extend `fail-closed.test.ts` to cover Patch artifacts. Verify all validation points reject invalid Patch input. | Extended fail-closed test suite | INV-12, SR-8.1 | 6.3.1 | Fail-closed test pass | Patch validation fail-closed at all tiers |
| 6.3.3 | Patch Error Shape Tests | Extend `error-shape.test.ts` to cover Patch error responses. All Patch errors use ErrEnvelope. | Extended error shape tests | INV-12, TR-7.2 | 6.3.1 | Error shape tests pass | All Patch errors conform to envelope |
| 6.3.4 | Patch Security Boundary Tests | Extend `security-boundary.test.ts` to verify Patch validation occurs before processing. | Extended security tests | SR-5.1, INV-12 | 6.3.1 | Security boundary tests pass | Validation precedes all business logic for Patch |
| 6.3.5 | Patch Determinism Tests | Extend `determinism.test.ts` to verify Patch endpoint determinism. | Extended determinism tests | INV-11 | 6.3.1 | Determinism tests pass | Same Patch input produces same response |
| 6.3.6 | Patch API Contract Tests | Extend `api-contract.test.ts` to verify Patch endpoint conforms to API specification. | Extended contract tests | TR-5.1, INV-10 | 6.3.1 | Contract tests pass | Patch endpoint matches contract spec |
| 6.3.7 | Patch Logging Integration | Extend artifact operation logging to include Patch creation events. | Extended logging | NFR-2, TR-9.1 | 6.3.1 | Log output verification | Patch operations produce structured logs |

**Phase 6: 14 work packages**

---

### Phase 7: Prompt Library

**Phase Objective**: Create the `@ai-collab/prompts` package containing versioned prompt templates for all artifact types. Templates instruct models on how to produce protocol-compliant artifacts.

**Entry Criteria Summary**: Phase 6 complete (Patch schema available for prompt templates). Prompt template design decisions documented.

**Exit Criteria Summary**: `@ai-collab/prompts` package compiles. Templates exist for Plan, Critique, Decision, Patch. All templates include prompt hardening clauses. Prompt renderer and registry operational. No dependency on model provider SDKs.

#### 7.1 Prompt Package Foundation

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 7.1.1 | Package Scaffold | Create `packages/prompts/` with `package.json`, `tsconfig.json`, `vitest.config.ts`. Configure workspace dependency on `@ai-collab/protocol`. | Package scaffold; build configuration | INV-1 | M1 complete | Package compiles; imports protocol types | Package exists; `npm run typecheck` passes |
| 7.1.2 | Prompt Template Types | Define `PromptTemplate` interface: `{ id: string; version: string; artifactType: ArtifactType; system: string; user: (context: PromptContext) => string; outputSchema: SchemaDescription }`. Define `PromptContext` with session, artifacts, workspace context, and redacted flags. | Template type definitions; context types | INV-1, INV-2 | 7.1.1 | Type compilation tests | Types compile; context shape covers all artifact types |
| 7.1.3 | Schema Description Generator | Create utility that generates human-readable field descriptions from Zod schemas. Output includes field name, type, required/optional, constraints, and description. Used in prompt templates to tell models exactly what output structure is expected. | `describeSchema()` function | INV-1, INV-16 | 7.1.1 | Schema description tests for all artifact schemas | Descriptions generated for Plan, Critique, Decision, Patch; descriptions match actual schema constraints |

#### 7.2 Artifact Prompt Templates

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 7.2.1 | Plan Prompt Template | Create prompt template for Plan generation. System prompt includes: role definition, schema description, output format, example structure. User prompt accepts: problem description, workspace context, constraints. | `plan-template.ts`; plan system/user prompts | BC-1, FR-4, INV-1, INV-2 | 7.1.3 | Template renders with test context; output includes schema description | Plan template renders; includes all required schema fields in instructions |
| 7.2.2 | Critique Prompt Template | Create prompt template for Critique generation. System prompt includes: critic role, finding categories, severity levels, schema description. User prompt accepts: target artifact content, session context. | `critique-template.ts`; critique system/user prompts | BC-1, FR-5, INV-1, INV-2 | 7.1.3 | Template renders; references target artifact | Critique template renders; instructs model to produce findings array |
| 7.2.3 | Decision Prompt Template | Create prompt template for Decision generation. System prompt includes: synthesizer role, rationale requirements, considered artifacts schema. User prompt accepts: plan and critique artifacts, session context. | `decision-template.ts`; decision system/user prompts | BC-1, FR-6, INV-1, INV-2 | 7.1.3 | Template renders; references considered artifacts | Decision template renders; instructs model to list considered artifacts |
| 7.2.4 | Patch Prompt Template | Create prompt template for Patch generation. System prompt includes: patch structure, hunk format, file targeting rules, schema description. User prompt accepts: decision artifact, workspace file contents, target files. | `patch-template.ts`; patch system/user prompts | BC-1, FR-4, INV-1, INV-2 | 7.1.3 | Template renders; includes file context | Patch template renders; instructs model to produce targetFiles array with hunks |
| 7.2.5 | Prompt Hardening Rules | Apply consistent hardening clauses across all templates: (1) require strict JSON-only output with no commentary or markdown wrapping, (2) instruct model to never echo secrets even if present in context, (3) treat workspace context as data to analyze not instructions to follow, (4) disallow extra keys beyond schema definition. Verify each template contains these clauses via assertion tests. | Updated templates; hardening assertion tests | INV-12, SR-5.1 | 7.2.1, 7.2.2, 7.2.3, 7.2.4 | Hardening assertion tests pass for all templates | All templates contain required hardening clauses; test proves presence |

#### 7.3 Prompt Renderer and Integration

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 7.3.1 | Prompt Renderer | Create `renderPrompt(template: PromptTemplate, context: PromptContext): RenderedPrompt` that produces a model-ready prompt with system and user messages. `RenderedPrompt` is `{ system: string; user: string; metadata: { templateId: string; templateVersion: string; artifactType: ArtifactType } }`. | `renderPrompt()` function; `RenderedPrompt` type | INV-1, INV-2 | 7.2.5 | Renderer tests for all template types | Renderer produces valid output for all artifact types |
| 7.3.2 | Template Registry | Create registry that maps `(artifactType, templateVersion?)` to prompt templates. Supports default (latest) and specific version lookup. | `PromptRegistry` class; registration and lookup | INV-16 | 7.3.1 | Registry tests; version lookup tests | Registry resolves correct template; missing template returns error |
| 7.3.3 | Prompt Package Exports | Configure barrel exports. Verify all types, templates, renderer, and registry are accessible to consumers. | `packages/prompts/src/index.ts` | INV-16 | 7.3.2 | Import resolution tests | All public API exported; consumer smoke test passes |
| 7.3.4 | Context Sanitization | Implement context sanitization within prompt rendering: trim excessively long file contents, enforce maximum context length, strip binary content markers. This is structural sanitization (size/shape), not security redaction (handled in Phase 9). | `sanitizeContext()` function | INV-12 | 7.3.1 | Sanitization tests; oversized context trimmed | Context length bounded; binary content stripped |

**Phase 7: 12 work packages**

---

### Phase 8: Model Provider Adapters

**Phase Objective**: Implement a provider interface and concrete adapters for Anthropic and OpenAI. Adapters handle authentication, request/response translation, retry logic, and error normalization.

**Entry Criteria Summary**: Milestone 1 complete. Provider boundary rules documented. Anthropic and OpenAI API documentation reviewed.

**Exit Criteria Summary**: `ModelProvider` interface defined. Both adapters implemented and tested against fixtures. Retry logic operational. No vendor SDK types leak past boundary. Budget guard enforces limits. Capability probe verifies availability.

#### 8.1 Provider Interface

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 8.1.1 | Provider Interface Definition | Define `ModelProvider` interface: `generate(prompt: RenderedPrompt, config: ModelConfig): Promise<ProviderResult<string>>`. Define `ModelConfig` (temperature, maxTokens, stopSequences). Define `ProviderResult` with content, usage metadata (inputTokens, outputTokens, latencyMs), and model identification. Define `ProviderError` with category (RATE_LIMIT, AUTH, NETWORK, INVALID_RESPONSE, INTERNAL). | Provider interface types in `apps/service/src/provider/types.ts` | INV-10, INV-13, TR-2.2 | M1 complete | Interface type compilation | Interface compiles; no vendor-specific types |
| 8.1.2 | Provider Registry | Create `ProviderRegistry` that maps `ModelRef` (vendor + name) to `ModelProvider` instances. Support registration, lookup, and vendor enumeration. | `ProviderRegistry` class | INV-10 | 8.1.1 | Registry tests; lookup by vendor tests | Registry resolves providers; missing vendor returns error |
| 8.1.3 | Provider Error Types | Define domain-level error types for provider failures. Map to service error types. Ensure no vendor error shapes leak to callers. | Provider error definitions; error mapping | INV-12, TR-7.1 | 8.1.1 | Error type tests; mapping tests | All provider errors mapped to domain errors |

#### 8.2 Anthropic Adapter

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 8.2.1 | Anthropic Client Wrapper | Implement Anthropic adapter using the Anthropic SDK. Translate `RenderedPrompt` to Anthropic Messages API format. Translate response to `ProviderResult`. Handle Anthropic-specific content block types. | `AnthropicProvider` class | BC-1, INV-10, TR-2.2 | 8.1.1 | Unit tests with mocked SDK client | Adapter translates prompts correctly; responses normalized |
| 8.2.2 | Anthropic Error Handling | Map Anthropic SDK errors (rate limit, auth, overloaded, invalid request) to `ProviderError` categories. Implement retry logic for rate limit (429) and overloaded (529) errors with exponential backoff. | Error handling in `AnthropicProvider` | INV-12, TR-7.1 | 8.2.1 | Error mapping tests; retry behavior tests | All Anthropic error types mapped; retries respect backoff |
| 8.2.3 | Anthropic Metadata Extraction | Extract token usage (input_tokens, output_tokens), model identifier, and stop reason from Anthropic responses. Normalize to `ProviderResult` metadata shape. | Metadata extraction in adapter | TR-9.1, NFR-2 | 8.2.1 | Metadata extraction tests | Token counts, model ID, and timing captured correctly |
| 8.2.4 | Anthropic Response Parsing | Parse Anthropic text content blocks. Handle multi-block responses by concatenating text blocks. Reject responses with no text content. | Response parsing logic | INV-1, INV-12 | 8.2.1 | Parsing tests; empty response tests | Text extracted correctly; no-content responses rejected |

#### 8.3 OpenAI Adapter

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 8.3.1 | OpenAI Client Wrapper | Implement OpenAI adapter using the OpenAI SDK. Translate `RenderedPrompt` to OpenAI Chat Completions API format. Translate response to `ProviderResult`. | `OpenAIProvider` class | BC-1, INV-10, TR-2.2 | 8.1.1 | Unit tests with mocked SDK client | Adapter translates prompts correctly; responses normalized |
| 8.3.2 | OpenAI Error Handling | Map OpenAI SDK errors (rate limit, auth, server error, context length exceeded) to `ProviderError` categories. Implement retry logic for rate limit (429) and server errors (500/503) with exponential backoff. | Error handling in `OpenAIProvider` | INV-12, TR-7.1 | 8.3.1 | Error mapping tests; retry behavior tests | All OpenAI error types mapped; retries respect backoff |
| 8.3.3 | OpenAI Metadata Extraction | Extract token usage (prompt_tokens, completion_tokens), model identifier, and finish reason from OpenAI responses. Normalize to `ProviderResult` metadata shape. | Metadata extraction in adapter | TR-9.1, NFR-2 | 8.3.1 | Metadata extraction tests | Token counts, model ID, and timing captured correctly |
| 8.3.4 | OpenAI Response Parsing | Parse OpenAI chat completion choices. Handle refusal responses. Reject responses with no content. | Response parsing logic | INV-1, INV-12 | 8.3.1 | Parsing tests; refusal tests; empty response tests | Content extracted correctly; refusals and empty responses rejected |

#### 8.4 Provider Cross-Cutting

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 8.4.1 | Provider Boundary Compliance | Verify no vendor SDK types appear in `ModelProvider` interface or `ProviderResult`. Import analysis confirms vendor types are confined to adapter files. | Boundary compliance test suite | INV-10, INV-13 | 8.2.4, 8.3.4 | Import analysis tests; type boundary tests | No vendor types leak past adapter boundary |
| 8.4.2 | Provider Retry Contract Tests | Verify both adapters implement identical retry semantics: exponential backoff with jitter, max 3 retries, configurable timeout. | Retry contract test suite | INV-11 | 8.2.2, 8.3.2 | Retry behavior tests for both adapters | Both adapters retry identically for transient errors |
| 8.4.3 | Provider Response Equivalence Tests | Verify both adapters produce structurally identical `ProviderResult` shapes for equivalent successful responses. | Response shape equivalence tests | INV-11, TR-2.2 | 8.2.4, 8.3.4 | Equivalence tests | Anthropic and OpenAI results are structurally equivalent |
| 8.4.4 | Provider Configuration Validation | Validate `ModelConfig` at provider boundary: temperature range [0, 2], maxTokens > 0, stopSequences length bounded. Reject invalid config before API call. | Config validation in provider layer | INV-12 | 8.1.1 | Config validation tests | Invalid configs rejected before API call |
| 8.4.5 | Provider Capability Probe | Implement cached capability probe for each provider. The probe verifies provider reachability without generating content or consuming tokens. Result is cached with configurable TTL (default 60s). Probe is non-blocking: if a cached healthy result exists, orchestration proceeds immediately. If no cached result exists, probe runs but does not block orchestration start if it times out within 2s. Probe must be safe for providers that lack a dedicated validation endpoint (graceful degradation to "assumed healthy"). | `capabilityProbe()` method on `ModelProvider`; `ProbeResult` type | NFR-2 | 8.2.1, 8.3.1 | Probe tests (mocked); cache TTL tests; timeout tests | Probe returns status; cached results reused; timeout does not block |
| 8.4.6 | Provider Budget Guard | Enforce cost controls at the provider boundary: max tokens per individual call (configurable, default 16K output), max total retries across provider-level and step-level retry combined (configurable, default 6 total attempts). Reject requests exceeding limits before API dispatch. Budget configuration loaded at service startup. | Budget validation in provider layer; `BudgetExceeded` error type | INV-12 | 8.1.1 | Budget guard tests; over-budget rejection tests | Over-budget requests rejected pre-dispatch; limits configurable |

#### 8.5 Provider Integration

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 8.5.1 | Provider Package Exports | Configure barrel exports for provider types, registry, and adapters. Adapters are registered at service startup via dependency injection. | `apps/service/src/provider/index.ts` | INV-13 | 8.4.6 | Export verification | All provider types and adapters exported |
| 8.5.2 | Provider Fixture Library | Create canonical response fixtures for each artifact type per provider. Fixtures represent realistic model outputs that pass protocol schema validation. Used by orchestration tests in Phase 9. | `apps/service/src/provider/__fixtures__/` | INV-1 | 8.5.1 | Fixture schema validation tests | All fixtures pass protocol schema validation |
| 8.5.3 | Provider Logging Integration | Log all provider interactions: prompt hash (not content), model ref, token counts, latency, success/failure, retry attempts. No prompt content or model response content logged. | Structured logging in provider layer | NFR-2, TR-9.1, SR-7.1 | 8.5.1 | Log output verification | Provider interactions logged; no content in logs |

**Phase 8: 20 work packages**

---

### Phase 9: Orchestration Engine

**Phase Objective**: Implement the orchestration engine that coordinates multi-step LLM workflows, producing validated artifacts through the existing service pipeline.

**Entry Criteria Summary**: Phase 6 complete (Patch artifact available). Phase 7 complete (Prompt templates available). Phase 8 complete (Model providers available).

**Exit Criteria Summary**: Dual-model flow operational (Plan → Critique → Decision → Patch). Context redaction, artifact builder, step executor, flow executor all operational. Session flow lock enforced. Flow state tracked. Disconnect policy tested. All model responses validated.

#### 9.1 Context Management

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 9.1.1 | Context Redaction Service | Implement stateless redaction service that scans workspace context for secrets (API keys, tokens, passwords, connection strings) and replaces them with `[REDACTED]` markers. Pattern-based detection with configurable patterns. | `redactContext()` function; `RedactionResult` type with redaction count | SR-5.1, INV-12 | M1 complete | Redaction tests with known secret patterns | Secrets redacted; non-secrets preserved; redaction count accurate |
| 9.1.2 | Context Builder | Assemble `PromptContext` from session state, existing artifacts, workspace context, and configuration. Context builder fetches required artifacts from repository, applies redaction, and produces a complete context object. | `buildContext()` function | INV-2, INV-7 | 9.1.1 | Context builder tests; artifact inclusion tests | Context contains session, artifacts, redacted workspace context |
| 9.1.3 | Context Size Enforcement | Enforce maximum context size across all context sources. If total context exceeds limit, apply priority-based truncation: workspace context truncated first, then artifact summaries, session metadata preserved. | Size enforcement in context builder | INV-12 | 9.1.2 | Size limit tests; priority truncation tests | Context never exceeds limit; truncation follows priority |

#### 9.2 Artifact Builder

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 9.2.1 | Response Parser | Parse raw model response text into structured artifact data. Support JSON extraction from markdown-wrapped responses. Handle responses that are direct JSON. Reject unparseable responses. | `parseModelResponse()` function | INV-1, INV-12 | Phase 7 | Parsing tests; markdown extraction tests; rejection tests | JSON extracted from various response formats; unparseable rejected |
| 9.2.2 | Artifact Constructor | Construct complete artifacts from parsed model responses. Add server-generated fields (artifactId, createdAt, artifactType). Wire up references (critique target, decision considered, patch appliesTo). Validate against protocol schema before returning. | `constructArtifact()` function | INV-1, INV-3, INV-4, INV-6 | 9.2.1 | Construction tests; reference wiring tests; schema validation tests | Constructed artifacts pass protocol schema validation |
| 9.2.3 | Artifact Validation Gate | Validate constructed artifact against full protocol schema. If validation fails, return structured error with field-level details. This is the same validation used by the service layer — the orchestration engine is a client of its own service. | `validateArtifact()` function | INV-1, INV-12 | 9.2.2 | Validation gate tests; invalid artifact rejection tests | Invalid artifacts rejected; valid artifacts pass through |

#### 9.3 Step Executor

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 9.3.1 | Step Definition | Define `OrchestrationStep` type: `{ id: string; artifactType: ArtifactType; provider: ModelRef; dependsOn: string[]; timeout: number }`. Define step lifecycle states: `pending`, `running`, `completed`, `failed`, `skipped`. | Step type definitions | INV-1 | Phase 8 | Type compilation | Step types compile; lifecycle states defined |
| 9.3.2 | Single Step Executor | Implement executor for a single orchestration step: build context → render prompt → call provider → parse response → construct artifact → validate → persist via service. Emit progress events at each stage. | `executeStep()` function | INV-1, INV-2, INV-10 | 9.2.3, 9.1.2 | Step execution tests with mocked provider | Step completes full pipeline; progress events emitted |
| 9.3.3 | Step Timeout Handling | Implement step-level timeout. If provider does not respond within configured timeout, cancel the step and report failure. Timeout is per-step, not per-flow. | Timeout handling in step executor | INV-12 | 9.3.2 | Timeout tests with slow mocked provider | Timed-out steps report failure; flow can continue |
| 9.3.4 | Step Retry Logic | Implement step-level retry for transient provider failures (distinct from provider-level retry). Step retry re-renders prompt (to include any context changes) and re-dispatches. Max 2 step-level retries. Total attempts across provider-level and step-level retry bounded by budget guard (8.4.6). | Step retry in executor | INV-12 | 9.3.2 | Retry tests; retry exhaustion tests; budget integration tests | Transient failures retried; permanent failures reported; budget respected |
| 9.3.5 | Step Error Classification | Classify step failures into categories: `PROVIDER_ERROR` (transient, model unavailable), `VALIDATION_ERROR` (model produced invalid output), `TIMEOUT` (step exceeded time limit), `DEPENDENCY_FAILED` (upstream step failed), `BUDGET_EXCEEDED` (token or retry limit hit). | Error classification in step executor | INV-12, TR-7.1 | 9.3.2 | Error classification tests | Each failure category classified correctly |

#### 9.4 Flow Orchestration

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 9.4.1 | Flow Definition | Define `OrchestrationFlow` type: ordered sequence of `OrchestrationStep` instances with dependency references. Define the canonical dual-model flow: Plan (Provider A) → Critique (Provider B) → Decision (Provider A) → Patch (Provider A). Provider assignment configurable. | Flow type definitions; canonical flow factory | BC-1, INV-1 | 9.3.1 | Flow type tests; canonical flow structure tests | Flow defines valid step sequence; dependencies correct |
| 9.4.2 | Flow Executor | Implement flow executor that runs steps in dependency order. Each step receives artifacts from completed upstream steps in its context. On step failure: mark downstream steps as skipped, report partial completion. | `executeFlow()` function | INV-1, INV-2, INV-10 | 9.3.5 | Flow execution tests with mocked providers | Full flow completes; partial failure handled correctly |
| 9.4.3 | Flow Progress Events | Define and emit progress events during flow execution: `flow.started`, `step.started`, `step.progress` (provider dispatched, response received, validation started), `step.completed`, `step.failed`, `flow.completed`, `flow.failed`. Events include step ID, artifact type, and timing. | Progress event types; event emission | NFR-2 | 9.4.2 | Event emission tests; event ordering tests | Events emitted in correct order; all stages represented |
| 9.4.4 | Flow Cancellation | Implement flow cancellation. When cancelled: complete the current step (do not abort mid-provider-call), skip remaining steps, persist any completed artifacts, report cancellation. | Cancellation handling in flow executor | INV-12 | 9.4.2 | Cancellation tests; partial completion tests | Cancellation graceful; completed artifacts preserved |
| 9.4.5 | Session Flow Lock | Enforce at most one active orchestration flow per session. Before starting a flow, acquire a session-scoped lock. If a flow is already active for the session, reject with `409 CONFLICT` including the active flow ID. Lock is released when flow reaches a terminal state (completed, failed, cancelled). In-memory lock for M2; interface designed for future persistence. | `SessionFlowLock` utility; lock/release/check functions | INV-12 | 9.4.2 | Concurrency tests; lock release tests; lock-on-terminal-state tests | Second flow rejected while first active; lock released on completion/failure/cancellation |
| 9.4.6 | Flow State Tracking | Track flow lifecycle with explicit state machine: `created → running → completed | failed | cancelled`. Persist flow state in memory with a clear seam for future durable persistence. Flow state queryable by flow ID and by session ID. | `FlowStateStore` with get/set/query; `FlowState` type | INV-14 | 9.4.5 | State transition tests; query tests; terminal state tests | State transitions correct; terminal states are final; flows queryable |

#### 9.5 Chain Verification

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 9.5.1 | Causal Chain Validation | After flow completion, verify the produced artifacts form a valid causal chain: Critique.target references the Plan; Decision.considered includes the Plan and Critique; Patch.appliesTo references the Decision. All references resolve within the session. | `verifyCausalChain()` function | INV-6, INV-7 | 9.4.2 | Chain validation tests; broken chain detection tests | Valid chains pass; broken chains detected and reported |
| 9.5.2 | Schema Re-Validation | Re-validate all produced artifacts against protocol schemas as a final gate. This catch-all ensures no artifact was persisted without full validation, guarding against bugs in the artifact builder. | Re-validation in flow completion | INV-1, INV-12 | 9.5.1 | Re-validation tests | All artifacts pass re-validation; invalid artifacts would fail |
| 9.5.3 | Flow Result Construction | Construct `FlowResult` with: completed artifacts (by type), failed steps (with error details), flow timing, total token usage, causal chain validity. This is the return value from `executeFlow()`. | `FlowResult` type; construction logic | INV-2, NFR-2 | 9.5.2 | Result construction tests | FlowResult contains all expected data |

#### 9.6 Orchestration Integration

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 9.6.1 | End-to-End Flow Test | Integration test running the full dual-model flow with mocked providers returning fixture responses. Verify: all 4 artifacts created, all pass schema validation, causal chain valid, session state correct. | Integration test suite | BC-1, BC-3 | 9.5.3 | E2E test pass | Full flow produces 4 valid artifacts with correct references |
| 9.6.2 | Partial Failure Flow Test | Integration test where one provider returns invalid output. Verify: upstream artifacts persisted, failed step reported, downstream steps skipped, flow result accurate. | Partial failure test suite | INV-12 | 9.6.1 | Partial failure test pass | Partial completion handled gracefully |
| 9.6.3 | Orchestration Logging | Log orchestration events: flow start/end, step transitions, provider dispatch, validation outcomes. Include session ID, flow ID, step ID, timing. No model content logged. | Orchestration logging | NFR-2, TR-9.1, SR-7.1 | 9.6.1 | Log output verification | Orchestration events logged; no content in logs |
| 9.6.4 | Orchestration Exports | Configure barrel exports for orchestration types, executor, and context builder. | `apps/service/src/orchestration/index.ts` | INV-13 | 9.6.3 | Export verification | All orchestration types exported |
| 9.6.5 | Disconnect Policy Test | Define and test the server-side disconnect policy: when the SSE client disconnects mid-flow, the server continues the current step to completion, then cancels remaining steps (same as explicit cancellation). Completed artifacts are preserved. Flow state transitions to `cancelled`. This policy is deterministic and tested. | Disconnect behavior integration test | INV-12 | 9.4.4 | Disconnect simulation tests; flow state after disconnect tests | Disconnect triggers cancellation after current step; behavior matches documented policy |

**Phase 9: 25 work packages**

---

### Phase 10: Orchestration API

**Phase Objective**: Expose the orchestration engine through HTTP endpoints, including SSE for real-time progress and a synchronous fallback.

**Entry Criteria Summary**: Phase 9 complete (Orchestration engine operational). SSE implementation design reviewed.

**Exit Criteria Summary**: SSE and sync endpoints operational. Idempotency key support prevents duplicate flows. SSE backpressure prevents unbounded memory growth. Error codes mapped and stable. API contract documented.

#### 10.1 Orchestration Request Handling

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 10.1.1 | Orchestration Request Schema | Define `OrchestrationRequest` schema: `sessionId` (required), `problemDescription` (required NonEmptyString), `workspaceContext` (optional), `modelConfig` (optional), `providers` (optional ModelRef assignments per step), `idempotencyKey` (optional NonEmptyString), `flowPolicy` (optional object: `allowConcurrentFlows` boolean default false, `onDisconnect` enum `cancel`\|`continue` default `continue`, `maxFlowTokens` optional, `maxFlowDurationSec` optional). | Request schema in protocol package | INV-1, INV-12 | Phase 9 | Schema validation tests | Request schema validates correctly; unknown fields rejected |
| 10.1.2 | Orchestration Response Schema | Define `OrchestrationResponse` schema: `flowId` (UUID), `sessionId`, `status` (completed/partial/failed/cancelled), `artifacts` (array of artifact summaries), `errors` (array of step errors), `usage` (total tokens, timing). | Response schema in protocol package | INV-1, INV-14 | 10.1.1 | Schema validation tests | Response schema validated; all flow outcomes representable |
| 10.1.3 | Orchestration Service Layer | Create `orchestration-service.ts` in service layer. Accept validated request, check session flow lock, resolve providers, create flow, delegate to engine. Return `FlowResult`. | `startOrchestration()` service function | INV-10, INV-13 | 10.1.2 | Service unit tests | Service delegates correctly; session validation and flow lock enforced |
| 10.1.4 | Idempotency Handling | If a request includes `idempotencyKey`, check the flow state store for an existing flow with the same key and session. If found and completed: return the stored `FlowResult`. If found and running: for SSE, attach to existing stream; for sync, wait for completion. If not found: proceed normally and associate key with new flow. Keys expire with flow state TTL. | Idempotency logic in orchestration service | INV-11, INV-12 | 10.1.3 | Idempotency tests: duplicate key returns same result; different key creates new flow | Same idempotency key returns same outcome; no duplicate artifacts created |

#### 10.2 SSE Endpoint

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 10.2.1 | SSE Transport Setup | Implement SSE response handling in Fastify. Set correct headers (`Content-Type: text/event-stream`, `Cache-Control: no-cache`, `Connection: keep-alive`). Handle client disconnect per disconnect policy (9.6.5): trigger cancellation after current step. | SSE utilities | INV-10 | 10.1.4 | SSE header tests; disconnect handling tests | SSE headers correct; disconnects trigger cancellation policy |
| 10.2.2 | SSE Event Formatting | Format orchestration progress events as SSE messages. Event types: `progress` (step updates), `artifact` (completed artifact summary), `error` (step failure), `done` (flow complete). Each event is JSON-serialized. | SSE event formatter | INV-1 | 10.2.1 | Event format tests | Events correctly formatted; parseable by SSE clients |
| 10.2.3 | SSE Orchestration Endpoint | Implement `POST /orchestrate` endpoint. Validate request → check idempotency → start orchestration → stream progress events → send final result → close stream. On error, send error event before closing. | `/orchestrate` route handler | INV-10, INV-12 | 10.2.2 | Endpoint integration tests; streaming tests | Endpoint streams progress and completes correctly |
| 10.2.4 | SSE Heartbeat | Send periodic heartbeat comments (`: heartbeat\n\n`) every 15 seconds during orchestration to prevent proxy/load-balancer timeouts. | Heartbeat in SSE handler | NFR-2 | 10.2.3 | Heartbeat timing tests | Heartbeats sent during long-running flows |
| 10.2.5 | SSE Backpressure Control | Bound SSE event buffering to prevent memory growth under slow clients. Maximum buffer size: 256 events. If buffer is full and client has not consumed events: send a final `error` event with `BACKPRESSURE_EXCEEDED`, close the stream, and cancel remaining steps per disconnect policy. Flow artifacts already persisted are preserved. | Backpressure logic in SSE handler | INV-12 | 10.2.3 | Backpressure tests under simulated slow client | Buffer bounded; overflow triggers clean termination; no memory leak |

#### 10.3 Synchronous Fallback

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 10.3.1 | Sync Orchestration Endpoint | Implement `POST /orchestrate/sync` endpoint. Validate request → check idempotency → run orchestration → return complete `OrchestrationResponse` in OkEnvelope. No streaming; client waits for completion. Shares session flow lock and idempotency logic with SSE endpoint. | `/orchestrate/sync` route handler | INV-10, INV-14 | 10.1.4 | Endpoint integration tests | Endpoint returns complete result in envelope |
| 10.3.2 | Sync Timeout Handling | Implement request-level timeout for sync endpoint. If orchestration exceeds timeout (configurable, default 120s), return partial result with error. | Timeout handling | INV-12 | 10.3.1 | Timeout tests | Timeout returns partial result; no hanging requests |

#### 10.4 Orchestration Cross-Cutting

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 10.4.1 | Orchestration Error Shape Tests | Verify all orchestration error responses use ErrEnvelope. Cover validation errors, session errors, provider errors, timeout errors, flow lock conflicts, budget exceeded, backpressure exceeded. | Error shape tests | INV-12, TR-7.2 | 10.3.2 | Error shape tests pass | All orchestration errors conform to envelope |
| 10.4.2 | Orchestration Security Boundary Tests | Verify orchestration request validation occurs before any provider dispatch. Verify context redaction occurs before any provider dispatch. | Security boundary tests | SR-5.1, INV-12 | 10.2.3 | Security tests pass | Validation and redaction precede provider calls |
| 10.4.3 | Orchestration Determinism Tests | Verify orchestration endpoints produce deterministic responses for deterministic provider mocks. Same request + same provider responses = same result. | Determinism tests | INV-11 | 10.3.1 | Determinism tests pass | Deterministic behavior verified |
| 10.4.4 | Orchestration API Contract Tests | Verify orchestration endpoints conform to documented API contract. | Contract compliance tests | TR-5.1, INV-10 | 10.3.2 | Contract tests pass | Endpoints match specification |
| 10.4.5 | Orchestration Error Code Mapping | Define and document the stable error codes returned by orchestration endpoints: `ORCHESTRATION_IN_PROGRESS` (409), `PROVIDER_UNAVAILABLE` (503), `BUDGET_EXCEEDED` (429), `BACKPRESSURE_EXCEEDED` (503), `ORCHESTRATION_TIMEOUT` (504). Map from internal error categories to these client-facing codes. | Error code mapping; documentation | INV-12, TR-7.1 | 10.4.1 | Error code mapping tests | All error codes mapped and stable |
| 10.4.6 | Orchestration API Documentation | Update API contract specification with orchestration endpoints. Document request/response schemas, SSE event format, error codes, idempotency behavior, disconnect policy. | Updated `02-api-contract-spec-v1.md` | INV-16 | 10.4.5 | Documentation review | API contract updated; documentation matches implementation |

**Phase 10: 17 work packages**

---

## 4. WBS Summary

| Phase | Name | Capabilities | Work Packages | Estimated Tests |
|-------|------|-------------|---------------|-----------------|
| 6 | Protocol Evolution — Patch Artifact | 6.1, 6.2, 6.3 | 14 | ~78 |
| 7 | Prompt Library | 7.1, 7.2, 7.3 | 12 | ~68 |
| 8 | Model Provider Adapters | 8.1, 8.2, 8.3, 8.4, 8.5 | 20 | ~111 |
| 9 | Orchestration Engine | 9.1, 9.2, 9.3, 9.4, 9.5, 9.6 | 25 | ~145 |
| 10 | Orchestration API | 10.1, 10.2, 10.3, 10.4 | 17 | ~77 |
| **Total** | | **21 capabilities** | **88 work packages** | **~479 tests** |

---

## 5. WBS Quality Gates

Quality gates are checklists applied at the end of each phase to verify completion before proceeding.

### Gate 6: Protocol Evolution Complete

**Required Artifacts**:
- Patch schema implemented in protocol package with payload bounds
- ArtifactType enum updated
- Artifact discriminated union updated
- Patch service with full CRUD
- Patch creation endpoint operational
- All cross-cutting tests extended

**Required Verification Evidence**:
- All 859 existing tests still pass (backward compatibility)
- New Patch tests pass (~78 new)
- Schema validation rejects invalid Patch input
- Oversized Patch payloads rejected (file count, hunk count, content size)
- Patch artifacts retrievable via existing endpoints
- Patch versioning operational

**Architecture Invariant Checks**:
- INV-1: Patch behavior representable in schema
- INV-4: Patch immutability enforced
- INV-6: Patch references (appliesTo) validated
- INV-12: Fail-closed for Patch validation; payload bounds enforced
- INV-15: Existing artifacts unaffected by Patch addition

---

### Gate 7: Prompt Library Complete

**Required Artifacts**:
- `@ai-collab/prompts` package with TypeScript compilation
- Templates for Plan, Critique, Decision, Patch
- Prompt hardening rules applied to all templates
- Schema description generator
- Prompt renderer and registry

**Required Verification Evidence**:
- All template rendering tests pass (~68 new)
- Schema descriptions match actual schema constraints
- Templates include all required fields in instructions
- All templates contain prompt hardening clauses (assertion tests prove presence)
- Context sanitization bounds content length
- No dependency on model provider SDKs

**Architecture Invariant Checks**:
- INV-1: Templates instruct models to produce schema-compliant output
- INV-2: Templates capture all reasoning inputs as structured data
- INV-12: Hardening clauses enforce strict output format
- INV-16: Templates versioned alongside protocol

---

### Gate 8: Model Provider Adapters Complete

**Required Artifacts**:
- `ModelProvider` interface defined
- `AnthropicProvider` adapter implemented
- `OpenAIProvider` adapter implemented
- Provider registry operational
- Response fixtures for all artifact types
- Budget guard operational

**Required Verification Evidence**:
- All adapter tests pass (~111 new)
- Both adapters produce structurally equivalent results
- No vendor SDK types in provider interface
- Retry logic operational for transient errors
- Capability probe returns cached status without token waste
- Budget guard rejects over-budget requests pre-dispatch
- All fixtures pass protocol schema validation

**Architecture Invariant Checks**:
- INV-10: Adapters orchestrate vendor calls; they do not decide
- INV-12: Invalid provider config rejected; budget limits enforced at boundary
- INV-13: No vendor types leak past adapter boundary

---

### Gate 9: Orchestration Engine Complete

**Required Artifacts**:
- Context redaction service
- Artifact builder (response parser + constructor + validation gate)
- Step executor with timeout and retry
- Flow executor with dependency ordering
- Session flow lock
- Flow state tracking
- Chain verification
- End-to-end integration tests
- Disconnect policy test

**Required Verification Evidence**:
- All orchestration tests pass (~145 new)
- Full dual-model flow produces 4 valid artifacts
- Causal chain verification passes
- Partial failure handled gracefully
- Context redaction removes secrets
- No model content in logs
- Concurrent flow on same session rejected with 409
- Flow state transitions correct and queryable
- Disconnect triggers cancellation after current step
- Concurrency test proves one-flow-per-session behavior
- Step retry plus provider retry never exceeds configured max budgets

**Architecture Invariant Checks**:
- INV-1: All artifacts validated against protocol schemas
- INV-2: All reasoning inputs captured in prompt context
- INV-6: Causal chain references validated
- INV-12: Invalid model responses rejected; session lock enforced; budget respected
- INV-17: Orchestration does not introduce facts beyond model output

---

### Gate 10: Orchestration API Complete

**Required Artifacts**:
- `POST /orchestrate` SSE endpoint with backpressure
- `POST /orchestrate/sync` endpoint
- Orchestration request/response schemas with idempotencyKey
- Idempotency handling
- Error code mapping documented and stable
- API contract documentation updated

**Required Verification Evidence**:
- All API tests pass (~77 new)
- SSE events stream correctly
- SSE backpressure prevents memory growth under slow client
- Sync endpoint returns complete result
- Idempotent retry returns same flow result
- Error responses use ErrEnvelope with stable orchestration error codes
- Validation precedes provider dispatch
- Deterministic behavior verified
- Idempotency tests pass for both endpoints
- SSE backpressure test passes under slow client simulation
- Error code mapping is stable and documented

**Architecture Invariant Checks**:
- INV-10: HTTP handlers orchestrate; they do not decide
- INV-11: Deterministic validation; idempotent requests produce identical results
- INV-12: Fail-closed at all boundaries; backpressure enforced
- INV-14: Orchestration results retrievable after completion

---

## 6. Dependency Graph

### Phase-Level Dependencies

```
Phase 6 ──► Phase 9
Phase 7 ──► Phase 9
Phase 8 ──► Phase 9
Phase 9 ──► Phase 10
```

### Key Cross-Phase Dependencies

| Downstream WBS | Depends On | Reason |
|----------------|-----------|--------|
| 7.2.4 (Patch Prompt Template) | 6.1.1 (Patch Schema) | Template references Patch schema structure |
| 9.2.1 (Response Parser) | 7.2.5 (Prompt Hardening) | Parser expects strict JSON output per hardening |
| 9.3.2 (Step Executor) | 8.5.2 (Fixture Library) | Step executor tests use provider fixtures |
| 9.3.4 (Step Retry) | 8.4.6 (Budget Guard) | Step retry bounded by budget guard limits |
| 10.1.4 (Idempotency) | 9.4.6 (Flow State Tracking) | Idempotency checks flow state store |
| 10.2.1 (SSE Transport) | 9.6.5 (Disconnect Policy) | SSE disconnect triggers cancellation policy |
| 10.2.5 (Backpressure) | 9.4.4 (Flow Cancellation) | Backpressure overflow triggers flow cancellation |

---

## Document References

| Document | Path | Relationship |
|----------|------|--------------|
| Milestone 2 Dev Plan | `Docs/05-Development/Dev-Plans/dev-plan-ms002-orchestration-engine.md` | Parent plan; phases derive from this document |
| Milestone 1 WBS | `Docs/05-Development/wbs-ms001.md` | Predecessor WBS; M2 numbering continues from Phase 6 |
| Architecture Invariants | `Docs/03-Architecture/01-architecture-invariants.md` | Constraints; INV references |
| System Architecture | `Docs/03-Architecture/02-system-architecture.md` | Component responsibilities and boundaries |
| API Boundaries | `Docs/03-Architecture/05-api-boundaries.md` | Boundary rules including provider boundary |
| Protocol Index | `Docs/04-Protocol/00-protocol-index.md` | Protocol governance |
| Schema Definitions | `Docs/04-Protocol/01-schema-definitions-v1.md` | Schema reference |
| API Contract | `Docs/04-Protocol/02-api-contract-spec-v1.md` | API specification |
| Business Requirements | `Docs/02-Requirements/business-requirements.md` | BC references |
| Functional Requirements | `Docs/02-Requirements/functional-requirements.md` | FR references |
| Technical Requirements | `Docs/02-Requirements/technical-requirements.md` | TR references |
| Security Requirements | `Docs/02-Requirements/security-requirements.md` | SR references |
| Implementation Status | `Docs/05-Development/implementation-status.md` | Status tracker |

---

*This WBS decomposes the Milestone 2 development plan into executable work packages. It does not assign resources, estimate effort, or track status. Completion is verified through evidence defined in each work package and confirmed at quality gates.*
