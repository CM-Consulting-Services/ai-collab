# WBS Files Mapping - AI Collab Project

**Created**: 2026-02-16
**Purpose**: Comprehensive architectural reference mapping all WBS items to their file artifacts
**Status**: Complete
**Scope**: WBS-0 through WBS-15 (224 total work packages)

---

## Table of Contents

- [Executive Summary](#executive-summary)
- [Summary Statistics](#summary-statistics)
- [Package Overview](#package-overview)
- [WBS Items by Milestone](#wbs-items-by-milestone)
  - [Milestone 1: Protocol & Service Foundation](#milestone-1-protocol--service-foundation)
  - [Milestone 2: Orchestration Engine](#milestone-2-orchestration-engine)
  - [Milestone 3: VS Code Extension](#milestone-3-vs-code-extension)
- [Cross-Reference Index](#cross-reference-index)
- [Folder Structure](#folder-structure)
- [Dependencies Graph](#dependencies-graph)

---

## Executive Summary

This document provides a comprehensive mapping of all Work Breakdown Structure (WBS) items to the files they created or modified in the AI Collab project. It serves as an architectural reference for understanding:

- Which files belong to which WBS implementation
- How files are distributed across packages
- Dependencies between WBS items
- Evolution of the codebase through milestone phases

**Key Metrics**:
- **Total WBS Items**: 224 (187 complete, 1 in progress, 36 not started)
- **Total Source Files**: ~309 (262 in apps/, 47 in packages/)
- **Total Tests**: 2,703+ passing
- **TypeScript Errors**: 0 across all packages

---

## Summary Statistics

### Files by Package

| Package | Source Files | Test Files | Config Files | Total |
|---------|-------------|------------|--------------|-------|
| `packages/protocol` | ~20 | ~27 | 3 | ~50 |
| `packages/prompts` | ~15 | ~10 | 3 | ~28 |
| `apps/service` | ~90 | ~95 | 5 | ~190 |
| `apps/extension` | ~100 | ~60 | 8 | ~168 |
| **Total** | **~225** | **~192** | **19** | **~436** |

### Files by WBS Phase

| Phase | Name | Files Created | Files Modified | Tests Added |
|-------|------|---------------|----------------|-------------|
| 0 | Protocol Foundation | 27 | 5 | 412 |
| 1 | Context Management | 9 | 2 | 53 |
| 2 | Reasoning Capture | 12 | 3 | 180+ |
| 3 | Reasoning Evolution | 6 | 4 | 45 |
| 4 | Traceability | 9 | 3 | 35 |
| 5 | Persistence | 6 | 2 | 88 |
| 0.X | M1 Cross-Cutting | 8 | 4 | 84 |
| 6 | Patch Protocol | 14 | 6 | 150+ |
| 7 | Prompt Library | 20 | 4 | 174 |
| 8 | Model Providers | 25 | 5 | 298 |
| 9 | Orchestration Engine | 30 | 8 | 335+ |
| 10 | Orchestration API | 18 | 6 | 140+ |
| 11 | Extension Foundation | 45 | 8 | 179 |
| 12 | Session Management UI | 35 | 6 | 403 |
| 13 | Orchestration UI | 27 | 6 | 79 |
| 14 | Artifact Display | 0 | 0 | 0 |
| 15 | Patch & Context | 0 | 0 | 0 |
| **Total** | | **~291** | **~78** | **2,703+** |

### Completion Status

| Status | Count | Percentage |
|--------|-------|------------|
| Complete | 187 | 83% |
| In Progress | 1 | <1% |
| Not Started | 36 | 16% |

---

## Package Overview

### packages/protocol

**Purpose**: Type-safe protocol definitions using Zod schemas
**WBS Coverage**: Phase 0 (WBS-0), Phase 6 (WBS-6)
**Test Count**: 593 tests passing

**Key Files**:
- `src/schemas/common.ts` - Primitive types (Uuid, IsoDateTime, NonEmptyString)
- `src/schemas/artifact-base.ts` - Base artifact schema
- `src/schemas/plan.ts` - Plan artifact schema
- `src/schemas/critique.ts` - Critique artifact schema
- `src/schemas/decision.ts` - Decision artifact schema
- `src/schemas/patch.ts` - Patch artifact schema
- `src/schemas/session.ts` - Session schema
- `src/schemas/orchestration.ts` - Orchestration request/response schemas
- `src/index.ts` - Barrel exports

### packages/prompts

**Purpose**: AI prompt templates for artifact generation
**WBS Coverage**: Phase 7 (WBS-7)
**Test Count**: 174 tests passing

**Key Files**:
- `src/types.ts` - PromptTemplate and PromptContext types
- `src/schema-describer.ts` - Schema description generator
- `src/templates/plan.ts` - Plan prompt template
- `src/templates/critique.ts` - Critique prompt template
- `src/templates/decision.ts` - Decision prompt template
- `src/templates/patch.ts` - Patch prompt template
- `src/renderer.ts` - Prompt rendering engine
- `src/registry.ts` - Template registry with semver resolution
- `src/sanitizer.ts` - Context sanitization

### apps/service

**Purpose**: Backend service with HTTP API and orchestration engine
**WBS Coverage**: Phases 1-6, 8-10 (WBS-1 through WBS-10)
**Test Count**: 971 tests passing

**Key Directories**:
- `src/domain/` - Domain types and interfaces
- `src/repository/` - Persistence layer (in-memory and file-based)
- `src/service/` - Business logic layer
- `src/routes/` - HTTP API endpoints
- `src/provider/` - Model provider adapters (Anthropic, OpenAI)
- `src/orchestration/` - Orchestration engine
- `src/errors/` - Error types and mapping

### apps/extension

**Purpose**: VS Code extension for UI and client-side logic
**WBS Coverage**: Phases 11-13 (WBS-11 through WBS-13), partial 15
**Test Count**: 385 tests passing

**Key Directories**:
- `src/api/` - API clients for service communication
- `src/commands/` - VS Code command handlers
- `src/components/` - Reusable UI components
- `src/config/` - Configuration management
- `src/errors/` - Error types
- `src/services/` - Extension services
- `src/shared/` - Shared utilities and types
- `src/test/` - Test utilities and fixtures
- `src/types/` - TypeScript type definitions
- `src/utils/` - Utility functions
- `src/views/` - Webview controllers and UI

---

## WBS Items by Milestone

### Milestone 1: Protocol & Service Foundation

**Status**: Complete (73/73 work packages)
**Test Count**: 859 tests passing
**Completion Date**: 2026-02-08

#### Phase 0: Protocol Foundation (WBS-0)

**Status**: Complete (23/23 work packages)

##### WBS 0.1: Protocol Governance

**Files Created**:
- `Docs/04-Protocol/00-protocol-index.md` - Protocol registry (0.1.1)
- `Docs/04-Protocol/03-versioning-and-evolution.md` - Versioning rules (0.1.2)
- `Docs/04-Protocol/01-schema-definitions-v1.md` - Schema governance (0.1.3)
- `Docs/04-Protocol/04-protocol-change-checklist.md` - Change process (0.X.1)

##### WBS 0.2: Common Primitives (0.2.1-0.2.3)

**Files Created**:
- `packages/protocol/src/schemas/common.ts` - 18 primitive type tests
  - Uuid, IsoDateTime, NonEmptyString schemas
  - ArtifactType, SessionState enums (22 tests)
  - ModelRef, ArtifactRef schemas (33 tests)

**Test Files**:
- `packages/protocol/src/schemas/common.test.ts` - 73 tests total

##### WBS 0.3: Error and Response Schemas (0.3.1-0.3.3)

**Files Created**:
- `packages/protocol/src/schemas/common.ts` - Extended with:
  - JsonValue primitive (22 tests)
  - ErrorCode enum (15 tests)
  - ErrorBody schema (23 tests)
  - ErrEnvelope schema (9 tests)
  - OkEnvelope schema (15 tests)
  - EnvelopeFor discriminated union (5 tests)

**Test Count**: 89 tests added (total: 162)

##### WBS 0.4: Artifact Base Schema (0.4.1-0.4.3)

**Files Created**:
- `packages/protocol/src/schemas/artifact-base.ts`
  - Base artifact fields (20 tests)
  - Version fields (11 tests)
  - Optional fields (tags, metadata) (10 tests)

**Test Files**:
- `packages/protocol/src/schemas/artifact-base.test.ts` - 41 tests

##### WBS 0.5: Plan Artifact Schema (0.5.1-0.5.3)

**Files Created**:
- `packages/protocol/src/schemas/plan.ts`
  - Plan required fields (15 tests)
  - Hypothesis structure (17 tests)
  - Plan optional fields (23 tests)

**Test Files**:
- `packages/protocol/src/schemas/plan.test.ts` - 55 tests

##### WBS 0.6: Critique Artifact Schema (0.6.1-0.6.2)

**Files Created**:
- `packages/protocol/src/schemas/critique.ts`
  - Critique required fields (24 tests)
  - Finding structure with categories (32 tests)

**Test Files**:
- `packages/protocol/src/schemas/critique.test.ts` - 56 tests

##### WBS 0.7: Decision Artifact Schema (0.7.1-0.7.2)

**Files Created**:
- `packages/protocol/src/schemas/decision.ts`
  - Decision required fields (28 tests)
  - Session closure field (9 tests)

**Test Files**:
- `packages/protocol/src/schemas/decision.test.ts` - 37 tests

##### WBS 0.8: Session Schema (0.8.1-0.8.2)

**Files Created**:
- `packages/protocol/src/schemas/session.ts`
  - Session required fields (25 tests)
  - State validation with closedAt (14 tests)

**Test Files**:
- `packages/protocol/src/schemas/session.test.ts` - 39 tests

##### WBS 0.9: Schema Integration (0.9.1-0.9.3)

**Files Created**:
- `packages/protocol/src/schemas/index.ts` - Artifact union schema (14 tests)
- `packages/protocol/src/index.ts` - Package exports
- `packages/protocol/test-consumer/` - Consumer compile tests

**Test Files**:
- `packages/protocol/src/schemas/index.test.ts` - 22 tests

**Total Phase 0**: 27 files created, 412 tests

---

#### Phase 1: Collaboration Context Management (WBS-1)

**Status**: Complete (9/9 work packages)

##### WBS 1.1: Repository Abstraction (1.1.1-1.1.3)

**Files Created**:
- `apps/service/src/repository/session-repository.ts` - Repository interface
- `apps/service/src/repository/in-memory-session-repository.ts` - In-memory implementation
- `apps/service/src/repository/repository-error.ts` - Error types (RepositoryResult, RepositoryError, RepositoryErrorCode)

**Test Files**:
- `apps/service/src/repository/in-memory-session-repository.test.ts` - 16 tests

##### WBS 1.2: Session Application Service (1.2.1-1.2.3)

**Files Created**:
- `apps/service/src/service/session-service.ts`
  - createSession (19 tests)
  - getSession service
  - assertSessionOpen utility
- `apps/service/src/service/service-error.ts` - ServiceResult, ServiceError types

**Test Files**:
- `apps/service/src/service/session-service.test.ts` - 19 tests

##### WBS 1.3: Session API Endpoints (1.3.1-1.3.3)

**Files Created**:
- `apps/service/src/routes/sessions.ts` - POST /sessions, GET /sessions/:sessionId
- `apps/service/src/routes/health.ts` - GET /health
- `apps/service/src/app.ts` - buildApp factory with DI
- `apps/service/src/routes/shared.ts` - Shared route helpers

**Test Files**:
- `apps/service/src/routes/sessions.test.ts` - 13 tests
- `apps/service/src/routes/health.test.ts` - 5 tests

**Total Phase 1**: 9 files created, 53 tests

---

#### Phase 2: Structured Reasoning Capture (WBS-2)

**Status**: Complete (12/12 work packages)

##### WBS 2.1: Artifact Repository Extension (2.1.1-2.1.3)

**Files Created**:
- `apps/service/src/repository/artifact-repository.ts` - ArtifactRepository interface
- `apps/service/src/repository/in-memory-artifact-repository.ts` - Implementation with immutability

**Test Files**:
- `apps/service/src/repository/in-memory-artifact-repository.test.ts` - 30 tests

##### WBS 2.2: Reference Validation (2.2.1-2.2.2)

**Files Created**:
- `apps/service/src/service/reference-validator.ts` - validateReferencesInSession

**Test Files**:
- `apps/service/src/service/reference-validator.test.ts` - 10 tests

##### WBS 2.3: Plan Artifact Creation (2.3.1-2.3.2)

**Files Created**:
- `apps/service/src/service/plan-service.ts` - createPlan service
- `apps/service/src/routes/artifacts.ts` - POST /artifacts/plan
- `apps/service/src/routes/shared.ts` - sendServiceResult helper

**Test Files**:
- `apps/service/src/service/plan-service.test.ts` - 19 tests
- `apps/service/src/routes/artifacts.test.ts` - 14 tests

##### WBS 2.4: Critique Artifact Creation (2.4.1-2.4.2)

**Files Created**:
- `apps/service/src/service/critique-service.ts` - createCritique service
- `apps/service/src/routes/artifacts.ts` - Extended with POST /artifacts/critique
- `apps/service/src/service/error-mapping.ts` - mapRepositoryError

**Test Files**:
- `apps/service/src/service/critique-service.test.ts` - 13 tests
- `apps/service/src/routes/artifacts.test.ts` - Extended with 14 tests

##### WBS 2.5: Decision Artifact Creation (2.5.1-2.5.3)

**Files Created**:
- `apps/service/src/service/decision-service.ts` - createDecision with 7-step pipeline
- `apps/service/src/routes/artifacts.ts` - Extended with POST /artifacts/decision

**Test Files**:
- `apps/service/src/service/decision-service.test.ts` - 16 tests
- `apps/service/src/routes/artifacts.test.ts` - Extended with 15 tests

**Total Phase 2**: 12 files created, 180+ tests

---

#### Phase 3: Reasoning Evolution (WBS-3)

**Status**: Complete (6/6 work packages)

##### WBS 3.1: Version Validation (3.1.1-3.1.3)

**Files Created**:
- `apps/service/src/service/version-validator.ts` - validateVersioning with 3-step validation

**Modified**:
- `apps/service/src/repository/artifact-repository.ts` - Added findAllVersions method

**Test Files**:
- `apps/service/src/repository/in-memory-artifact-repository.test.ts` - Extended with 5 tests
- `apps/service/src/service/version-validator.test.ts` - 13 tests

##### WBS 3.2: Versioned Artifact Creation (3.2.1-3.2.3)

**Modified**:
- `apps/service/src/service/plan-service.ts` - Integrated validateVersioning
- `apps/service/src/service/critique-service.ts` - Integrated validateVersioning
- `apps/service/src/service/decision-service.ts` - Integrated validateVersioning

**Test Files**:
- Extended service tests with 27 new version tests

**Total Phase 3**: 6 files created/modified, 45 tests

---

#### Phase 4: Decision Traceability (WBS-4)

**Status**: Complete (9/9 work packages)

##### WBS 4.1: Artifact Retrieval (4.1.1-4.1.3)

**Files Created**:
- `apps/service/src/service/artifact-service.ts`
  - getArtifact (latest version)
  - getArtifactVersion (specific version)
- `apps/service/src/routes/artifacts.ts` - Extended with GET endpoints
- `apps/service/src/routes/shared.ts` - validationError helper

**Test Files**:
- `apps/service/src/service/artifact-service.test.ts` - 8 tests
- `apps/service/src/routes/artifacts.test.ts` - Extended with 7 tests

##### WBS 4.2: Session Artifact Listing (4.2.1-4.2.2)

**Files Created**:
- `apps/service/src/service/session-service.ts` - Extended with getSessionArtifacts
- `apps/service/src/routes/sessions.ts` - Extended with GET /sessions/:sessionId/artifacts

**Test Files**:
- `apps/service/src/service/session-service.test.ts` - Extended with 4 tests
- `apps/service/src/routes/sessions.test.ts` - Extended with 4 tests

##### WBS 4.3: Observability Implementation (4.3.1-4.3.3)

**Files Created**:
- `apps/service/src/logging/logger.ts` - Logger interface
- `apps/service/src/logging/safe-log.ts` - safeLog wrapper

**Modified**:
- All service files - Added logging to artifact/session operations

**Test Files**:
- `apps/service/src/service/*.test.ts` - 12 new LOG-* tests

**Total Phase 4**: 9 files created/modified, 35 tests

---

#### Phase 5: Persistence Hardening (WBS-5)

**Status**: Complete (6/6 work packages)

##### WBS 5.1: File-Based Repository (5.1.1-5.1.3)

**Files Created**:
- `apps/service/src/repository/file-session-repository.ts` - FileSessionRepository
- `apps/service/src/repository/file-artifact-repository.ts` - FileArtifactRepository

**Test Files**:
- `apps/service/src/repository/file-session-repository.test.ts` - 36 tests
- `apps/service/src/repository/file-artifact-repository.test.ts` - 36 tests

##### WBS 5.2: Durability Verification (5.2.1-5.2.3)

**Test Files Created**:
- `apps/service/src/repository/durability.test.ts` - 9 tests (6 RST + 3 WRI)
- `apps/service/src/routes/repo-swap.test.ts` - 16 tests (SWAP-S + SWAP-R)

**Total Phase 5**: 6 files created, 88 tests

---

#### Phase 0.X: M1 Cross-Cutting Concerns

**Status**: Complete (8/8 work packages)

##### WBS 0.X.2: Fail-Closed Behavior (0.X.2)

**Test Files Created**:
- `packages/protocol/src/schemas/fail-closed.test.ts` - 37 tests
- `apps/service/src/service/fail-closed.test.ts` - 9 tests

##### WBS 0.X.3: Error Shape Consistency (0.X.3)

**Test Files Created**:
- `apps/service/src/routes/error-shape.test.ts` - 14 tests

##### WBS 0.X.4: Security Boundary Enforcement (0.X.4)

**Test Files Created**:
- `apps/service/src/routes/security-boundary.test.ts` - 6 tests

##### WBS 0.X.5: Determinism Verification (0.X.5)

**Test Files Created**:
- `apps/service/src/routes/determinism.test.ts` - 7 tests

##### WBS 0.X.7: API Contract Compliance (0.X.7)

**Test Files Created**:
- `apps/service/src/routes/api-contract.test.ts` - 11 tests

**Total Cross-Cutting**: 8 files created, 84 tests

---

### Milestone 2: Orchestration Engine

**Status**: In Progress (86/88 work packages, 98% complete)
**Test Count**: 1,738 tests passing
**Last Updated**: 2026-02-11

#### Phase 6: Protocol Evolution - Patch Artifact (WBS-6)

**Status**: Complete (14/14 work packages)

##### WBS 6.1: Patch Protocol Definition (6.1.1-6.1.4)

**Files Created**:
- `packages/protocol/src/schemas/patch.ts` - Patch schema with payload bounds
- `packages/protocol/src/schemas/common.ts` - Extended ArtifactType enum to 4 values
- `packages/protocol/src/schemas/index.ts` - Extended Artifact union
- `packages/protocol/src/utils/utf8-byte-length.ts` - Portable utf8ByteLength

**Modified**:
- `Docs/04-Protocol/00-protocol-index.md` - Added PROTO-014

**Test Files**:
- `packages/protocol/src/schemas/patch.test.ts` - 67 tests

##### WBS 6.2: Patch Service Implementation (6.2.1-6.2.3)

**Files Created**:
- `apps/service/src/service/patch-service.ts` - createPatch with 7-step pipeline

**Test Files**:
- `apps/service/src/service/patch-service.test.ts` - 39 tests

##### WBS 6.3: Patch Route and Cross-Cutting (6.3.1-6.3.7)

**Modified**:
- `apps/service/src/routes/artifacts.ts` - Extended with POST /artifacts/patch
- All cross-cutting tests extended for Patch

**Test Files**:
- `apps/service/src/routes/artifacts.test.ts` - Extended with 15 tests
- Cross-cutting tests extended with 29 tests

**Total Phase 6**: 14 files created/modified, 150+ tests

---

#### Phase 7: Prompt Library (WBS-7)

**Status**: Complete (12/12 work packages)

##### WBS 7.1: Prompt Package Foundation (7.1.1-7.1.3)

**Files Created**:
- `packages/prompts/package.json` - Package scaffold
- `packages/prompts/tsconfig.json` - TypeScript config
- `packages/prompts/vitest.config.ts` - Test config
- `packages/prompts/src/types.ts` - PromptTemplate and PromptContext types (15 tests)
- `packages/prompts/src/schema-describer.ts` - describeSchema with allOf merge (34 tests)

**Test Files**:
- `packages/prompts/src/types.test.ts` - 15 tests
- `packages/prompts/src/schema-describer.test.ts` - 34 tests

##### WBS 7.2: Artifact Prompt Templates (7.2.1-7.2.5)

**Files Created**:
- `packages/prompts/src/templates/plan.ts` - Plan prompt template (13 tests)
- `packages/prompts/src/templates/critique.ts` - Critique prompt template (17 tests)
- `packages/prompts/src/templates/decision.ts` - Decision prompt template (14 tests)
- `packages/prompts/src/templates/patch.ts` - Patch prompt template (16 tests)
- `packages/prompts/src/hardening-rules.ts` - Shared hardening clauses (24 tests)

**Test Files**:
- 4 template test files - 84 tests total

##### WBS 7.3: Prompt Renderer and Integration (7.3.1-7.3.4)

**Files Created**:
- `packages/prompts/src/renderer.ts` - renderPrompt function (12 tests)
- `packages/prompts/src/registry.ts` - PromptRegistry with semver (10 tests)
- `packages/prompts/src/sanitizer.ts` - sanitizeContext (10 tests)
- `packages/prompts/src/index.ts` - Barrel exports (5 tests)

**Test Files**:
- 4 integration test files - 37 tests

**Total Phase 7**: 20 files created, 174 tests

---

#### Phase 8: Model Provider Adapters (WBS-8)

**Status**: Complete (20/20 work packages)

##### WBS 8.1: Provider Interface (8.1.1-8.1.3)

**Files Created**:
- `apps/service/src/provider/provider-interface.ts` - ModelProvider interface (14 tests)
- `apps/service/src/provider/provider-registry.ts` - ProviderRegistry (15 tests)
- `apps/service/src/provider/provider-error.ts` - ProviderError types (10 tests)

**Test Files**:
- 3 interface test files - 39 tests

##### WBS 8.2: Anthropic Adapter (8.2.1-8.2.4)

**Files Created**:
- `apps/service/src/provider/anthropic.ts` - AnthropicProvider class

**Test Files**:
- `apps/service/src/provider/anthropic.test.ts` - 37 tests

##### WBS 8.3: OpenAI Adapter (8.3.1-8.3.4)

**Files Created**:
- `apps/service/src/provider/openai.ts` - OpenAIProvider class

**Test Files**:
- `apps/service/src/provider/openai.test.ts` - 45 tests

##### WBS 8.4: Provider Cross-Cutting (8.4.1-8.4.6)

**Test Files Created**:
- `apps/service/src/provider/provider-boundary.test.ts` - 10 tests
- `apps/service/src/provider/provider-retry.test.ts` - 12 tests
- `apps/service/src/provider/provider-equivalence.test.ts` - 8 tests
- `apps/service/src/provider/provider-config.test.ts` - 10 tests
- `apps/service/src/provider/provider-error-mapping.test.ts` - 8 tests
- `apps/service/src/provider/provider-budget.test.ts` - 6 tests

##### WBS 8.5: Provider Integration (8.5.1-8.5.3)

**Files Created**:
- `apps/service/src/provider/__fixtures__/` - Fixture library
  - `plan-fixtures.ts`, `critique-fixtures.ts`, `decision-fixtures.ts`, `patch-fixtures.ts`
  - `index.ts` - Barrel exports
- `apps/service/src/provider/logging.ts` - LoggingModelProvider wrapper
- `apps/service/src/provider/index.ts` - Package exports

**Test Files**:
- `apps/service/src/provider/__fixtures__/fixtures.test.ts` - 10 tests
- `apps/service/src/provider/logging.test.ts` - 13 tests
- `apps/service/src/provider/index.test.ts` - 5 tests

**Total Phase 8**: 25 files created, 298 tests

---

#### Phase 9: Orchestration Engine (WBS-9)

**Status**: Complete (25/25 work packages)

##### WBS 9.1: Context Management (9.1.1-9.1.3)

**Files Created**:
- `apps/service/src/orchestration/context-redaction.ts` - redactContext function (16 tests)
- `apps/service/src/orchestration/context-builder.ts` - ContextBuilder class (14 tests)
- `apps/service/src/orchestration/context-size.ts` - Size enforcement (20 tests)

**Test Files**:
- 3 context management test files - 50 tests

##### WBS 9.2: Artifact Builder (9.2.1-9.2.3)

**Files Created**:
- `apps/service/src/orchestration/response-parser.ts` - Response parser (11 tests)
- `apps/service/src/orchestration/artifact-constructor.ts` - Artifact constructor (9 tests)
- `apps/service/src/orchestration/artifact-validator.ts` - Validation gate (10 tests)

**Test Files**:
- 3 artifact builder test files - 30 tests

##### WBS 9.3: Step Executor (9.3.1-9.3.5)

**Files Created**:
- `apps/service/src/orchestration/step-definition.ts` - Step types
- `apps/service/src/orchestration/step-executor.ts` - Single step executor (8 tests)
- `apps/service/src/orchestration/step-timeout.ts` - Timeout handling (4 tests)
- `apps/service/src/orchestration/step-retry.ts` - Retry logic (7 tests)
- `apps/service/src/orchestration/step-error.ts` - Error classification (6 tests)

**Test Files**:
- 5 step executor test files - 29 tests

##### WBS 9.4: Flow Orchestration (9.4.1-9.4.6)

**Files Created**:
- `apps/service/src/orchestration/flow-definition.ts` - OrchestrationFlow types
- `apps/service/src/orchestration/flow-executor.ts` - Flow executor (13 tests)
- `apps/service/src/orchestration/flow-progress.ts` - Progress events (6 tests)
- `apps/service/src/orchestration/flow-cancellation.ts` - Cancellation (4 tests)
- `apps/service/src/orchestration/flow-lock.ts` - Session lock (8 tests)
- `apps/service/src/orchestration/flow-state.ts` - State tracking (17 tests)

**Test Files**:
- 6 flow orchestration test files - 48 tests

##### WBS 9.5: Chain Verification (9.5.1-9.5.3)

**Files Created**:
- `apps/service/src/orchestration/chain-validator.ts` - Causal chain validation (8 tests)
- `apps/service/src/orchestration/schema-revalidation.ts` - Re-validation (5 tests)
- `apps/service/src/orchestration/flow-result.ts` - Result construction (10 tests)

**Test Files**:
- 3 chain verification test files - 23 tests

##### WBS 9.6: Orchestration Integration (9.6.1-9.6.5)

**Files Created**:
- `apps/service/src/orchestration/index.ts` - Barrel exports

**Test Files**:
- `apps/service/src/orchestration/integration.test.ts` - 3 tests
- `apps/service/src/orchestration/partial-failure.test.ts` - 4 tests
- `apps/service/src/orchestration/logging.test.ts` - 18 tests
- `apps/service/src/orchestration/disconnect.test.ts` - 5 tests

**Total Phase 9**: 30 files created, 335+ tests

---

#### Phase 10: Orchestration API (WBS-10)

**Status**: In Progress (16/17 work packages, 94% complete)

##### WBS 10.1: Orchestration Request Handling (10.1.1-10.1.4)

**Files Created**:
- `packages/protocol/src/schemas/orchestration.ts` - Request/Response schemas (49 tests)
- `apps/service/src/service/orchestration-service.ts` - Service layer (22 tests)
- `apps/service/src/service/idempotency.ts` - Idempotency handling

**Test Files**:
- 2 service test files - 71 tests

##### WBS 10.2: SSE Endpoint (10.2.1-10.2.5)

**Files Created**:
- `packages/protocol/src/schemas/orchestration.ts` - Extended with OrchestrationStreamEvent
- `apps/service/src/orchestration/orchestration-stream-port.ts` - Stream port interface
- `apps/service/src/orchestration/sse-writer.ts` - SseWriter class (27 tests)
- `apps/service/src/routes/orchestrate-sse.ts` - POST /orchestrate/stream route

**Test Files**:
- `apps/service/src/orchestration/sse-writer.test.ts` - 27 tests
- `apps/service/src/routes/orchestrate-sse.test.ts` - 43 tests

##### WBS 10.3: Synchronous Fallback (10.3.1-10.3.2)

**Files Created**:
- `apps/service/src/routes/orchestrate-sync.ts` - POST /orchestrate route (23 tests)

**Test Files**:
- `apps/service/src/routes/orchestrate-sync.test.ts` - 23 tests

##### WBS 10.4: Orchestration Cross-Cutting (10.4.1-10.4.5, ~~10.4.6~~)

**Files Created**:
- `apps/service/src/service/error-mapping.ts` - Central error mapping (15 tests)
- `apps/service/test/fixtures/fake-lock.ts` - Deterministic lock fixture

**Modified**:
- `packages/protocol/src/schemas/common.ts` - Added 5 orchestration error codes
- Cross-cutting tests extended

**Test Files**:
- 5 cross-cutting test files extended

**Total Phase 10**: 18 files created/modified, 140+ tests
**Remaining**: 10.4.6 - Orchestration API Documentation

---

### Milestone 3: VS Code Extension

**Status**: In Progress (28/63 work packages, 44% complete)
**Test Count**: 385 tests passing
**Last Updated**: 2026-02-16

#### Phase 11: Extension Foundation (WBS-11)

**Status**: Complete (14/14 work packages)
**Test Count**: 179 tests passing

##### WBS 11.1: Extension Scaffold (11.1.1-11.1.4)

**Files Created**:
- `apps/extension/package.json` - Extension manifest
- `apps/extension/tsconfig.json` - TypeScript config
- `apps/extension/vitest.config.ts` - Test config
- `apps/extension/src/extension.ts` - Extension entry point
- `apps/extension/src/commands/index.ts` - Command registry

**Test Files**:
- `apps/extension/src/extension.test.ts` - 23 tests

##### WBS 11.2: API Client Foundation (11.2.1-11.2.6)

**Files Created**:
- `apps/extension/src/api/http-client.ts` - HTTP client with retry
- `apps/extension/src/api/session-client.ts` - Session API client
- `apps/extension/src/api/artifact-client.ts` - Artifact API client
- `apps/extension/src/api/orchestration-client.ts` - Orchestration API client (SSE + sync)
- `apps/extension/src/api/health-check.ts` - Health check endpoint
- `apps/extension/src/errors/api-error.ts` - ApiError hierarchy

**Test Files**:
- `apps/extension/src/api/*.test.ts` - 115 tests total

##### WBS 11.3: Configuration Management (11.3.1-11.3.2)

**Files Created**:
- `apps/extension/src/config/config-manager.ts` - ConfigurationManager class
- `apps/extension/src/config/vscode-config-source.ts` - VS Code integration
- `apps/extension/src/config/defaults.ts` - Default values

**Modified**:
- `apps/extension/package.json` - Added configuration schema

**Test Files**:
- `apps/extension/src/config/config-manager.test.ts` - 12 tests

##### WBS 11.4: Testing Infrastructure (11.4.1-11.4.2)

**Files Created**:
- `apps/extension/src/test/test-utils.ts` - Mock factories (16 tests)
- `apps/extension/src/test/fixtures.ts` - Protocol fixtures (13 tests)
- `apps/extension/src/test/integration/setup.ts` - Integration test setup
- `apps/extension/src/test/integration/runTest.ts` - Test runner
- `apps/extension/src/test/integration/smoke.test.ts` - Smoke test
- `apps/extension/.vscode/launch.json` - Debug configurations

**Test Files**:
- `apps/extension/src/test/test-utils.test.ts` - 16 tests
- `apps/extension/src/test/fixtures.test.ts` - 13 tests

**Total Phase 11**: 45 files created/modified, 179 tests

---

#### Phase 12: Session Management UI (WBS-12)

**Status**: Complete (11/11 work packages)
**Test Count**: 403 tests passing

##### WBS 12.1: Session List View (12.1.1-12.1.3)

**Files Created**:
- `apps/extension/src/views/session-tree-provider.ts` - TreeDataProvider
- `apps/extension/src/views/session-tree-item.ts` - Tree item representation
- `apps/extension/src/commands/create-session.ts` - Create command
- `apps/extension/src/commands/refresh-sessions.ts` - Refresh command

**Test Files**:
- `apps/extension/src/views/session-tree-provider.test.ts` - 23 tests

##### WBS 12.2: Session Detail View (12.2.1-12.2.3)

**Files Created**:
- `apps/extension/src/views/session-detail-view.ts` - Detail webview controller
- `apps/extension/src/views/session-detail.html` - HTML template
- `apps/extension/src/views/session-detail.css` - Styles
- `apps/extension/src/views/session-detail.js` - Client-side JavaScript
- `apps/extension/src/views/webview-security.ts` - CSP and security helpers

**Test Files**:
- `apps/extension/src/views/session-detail-view.test.ts` - 66 tests

##### WBS 12.3: Session State Management (12.3.1-12.3.3)

**Files Created**:
- `apps/extension/src/shared/session-ui.ts` - Shared UI helpers
- `apps/extension/src/services/notification-service.ts` - Notification service
- `apps/extension/src/commands/session-commands.ts` - Session commands

**Modified**:
- `apps/extension/src/views/session-tree-item.ts` - Uses shared helpers
- `apps/extension/src/views/session-detail-view.ts` - State presentation
- `apps/extension/package.json` - Added context menu

**Test Files**:
- `apps/extension/src/test/unit/shared/session-ui.test.ts` - 22 tests
- `apps/extension/src/test/unit/services/notification-service.test.ts` - 8 tests

##### WBS 12.4: Error Handling (12.4.1-12.4.2)

**Modified**:
- All API clients and views - Error handling improvements

**Test Files**:
- Error handling tests integrated across 284 tests

**Total Phase 12**: 35 files created/modified, 403 tests

---

#### Phase 13: Orchestration UI (WBS-13)

**Status**: In Progress (7/12 work packages, 58% complete)
**Test Count**: 79 tests passing

##### WBS 13.1: Orchestration Request (13.1.1-13.1.3) - COMPLETE

**Files Created**:
- `apps/extension/src/types/webview-message.ts` - Webview message types (13 tests)
- `apps/extension/src/types/context-file-stat.ts` - Context preview types
- `apps/extension/src/utils/file-stats.ts` - File stats utility (6 tests)
- `apps/extension/src/utils/redaction.ts` - Logging redaction (6 tests)
- `apps/extension/src/utils/preset-mapper.ts` - Preset mapping (5 tests)
- `apps/extension/src/components/context-picker.ts` - File picker (4 tests)
- `apps/extension/src/views/orchestration-form-view.ts` - Form controller (5 tests)
- `apps/extension/src/views/orchestration-form.html` - Form HTML
- `apps/extension/src/views/orchestration-form.css` - Form styles
- `apps/extension/src/views/orchestration-form.js` - Form JavaScript
- `apps/extension/src/commands/start-orchestration.ts` - Command handler

**Modified**:
- `apps/extension/src/extension.ts` - Form view registration
- `apps/extension/package.json` - Added command and config

**Test Files**:
- 6 test files - 39 tests total

**Total WBS 13.1**: 17 files created/modified, 39 tests

##### WBS 13.2: Progress Display (13.2.1-13.2.4) - PARTIAL (Phases 0-1)

**Files Created**:
- `apps/extension/src/views/orchestration-progress-view.ts` - Progress view controller (9 tests)

**Modified**:
- `apps/extension/src/api/orchestration-client.ts` - Added AbortSignal support (2 tests)

**Test Files**:
- 2 files - 11 tests (Phases 0-1 only)

**Remaining**: Phases 2-6 (Event ordering, handler, bucket details, notifications, integration)

##### WBS 13.3: Completion and Error Handling (13.3.1-13.3.4) - COMPLETE

**Files Created**:
- `apps/extension/src/components/error-guidance.ts` - Error recovery guidance (4 tests)
- `apps/extension/src/components/usage-display.ts` - Usage formatting (6 tests)
- `apps/extension/src/components/artifact-navigator.ts` - Artifact navigation
- `apps/extension/src/components/cancellation-handler.ts` - Cancellation handling
- `apps/extension/src/views/html-renderer.ts` - Completion/partial HTML (8 tests)
- `apps/extension/src/views/orchestration-completion-view.ts` - Completion controller
- `apps/extension/src/views/orchestration-partial-view.ts` - Partial/failed controller

**Modified**:
- `apps/extension/src/views/webview-security.ts` - Updated CSP
- `apps/extension/src/components/index.ts` - Exports
- `apps/extension/src/views/index.ts` - Exports

**Test Files**:
- 3 test files - 18 tests total

**Total WBS 13.3**: 10 files created/modified, 18 tests

##### WBS 13.4: Flow History (13.4.1-13.4.2) - NOT STARTED

**Planned Files** (from plan):
- History display in session view
- Re-orchestration support

**Total Phase 13**: 27 files created/modified (so far), 79 tests (68 complete, 11 partial)
**Remaining**: 13.2.x Phases 2-6, 13.4.x

---

#### Phase 14: Artifact Display (WBS-14)

**Status**: Not Started (0/13 work packages)

**Planned WBS Items**:
- 14.1.x - Artifact Viewer Foundation (4 items)
- 14.2.x - Artifact Type Viewers (4 items)
- 14.3.x - Causal Chain Navigation (3 items)
- 14.4.x - Artifact Search and Filter (2 items)

---

#### Phase 15: Patch Review and Context Capture (WBS-15)

**Status**: Not Started (0/13 work packages)
**Plans Ready**: 3 plans covering all 13 items

**Planned WBS Items**:
- 15.1.x - Patch Review and Application (6 items) - Plan Ready
- 15.2.x - Workspace Context Capture (5 items) - Plan Ready
- 15.3.x - Context Capture Configuration (2 items) - Plan Ready

---

## Cross-Reference Index

This section identifies files that are touched or referenced by multiple WBS items.

### Files Modified by Multiple WBS Items

#### packages/protocol/src/schemas/common.ts
- **WBS 0.2.1**: Primitive types (Uuid, IsoDateTime, NonEmptyString)
- **WBS 0.2.2**: Enumerations (ArtifactType, SessionState)
- **WBS 0.3.1**: JsonValue primitive, ErrorBody schema
- **WBS 0.3.3**: ErrorCode enum
- **WBS 6.1.2**: Extended ArtifactType enum to 4 values
- **WBS 10.2.1**: Added orchestration error codes
- **Total modifications**: 6 WBS items

#### packages/protocol/src/schemas/index.ts
- **WBS 0.9.1**: Artifact union schema
- **WBS 6.1.3**: Extended union with Patch
- **Total modifications**: 2 WBS items

#### apps/service/src/routes/artifacts.ts
- **WBS 2.3.2**: POST /artifacts/plan endpoint
- **WBS 2.4.2**: POST /artifacts/critique endpoint
- **WBS 2.5.3**: POST /artifacts/decision endpoint
- **WBS 4.1.3**: GET /artifacts/:id and /artifacts/:id/versions/:version endpoints
- **WBS 6.3.1**: POST /artifacts/patch endpoint
- **Total modifications**: 5 WBS items

#### apps/service/src/app.ts
- **WBS 1.3.1**: buildApp factory with DI
- **WBS 10.2.3**: SSE route registration
- **WBS 10.3.1**: Sync route registration
- **Total modifications**: 3 WBS items

#### apps/extension/src/extension.ts
- **WBS 11.1.2**: Extension activation/deactivation
- **WBS 11.1.3**: Command registration
- **WBS 12.3.x**: Session state management integration
- **WBS 13.1.x**: Orchestration form registration
- **Total modifications**: 4+ WBS items

#### apps/extension/package.json
- **WBS 11.1.1**: Extension manifest creation
- **WBS 11.1.3**: Command contributions
- **WBS 11.3.1**: Configuration schema
- **WBS 12.3.2**: Context menu contributions
- **WBS 13.1.x**: Orchestration command and config
- **Total modifications**: 5+ WBS items

### Shared Dependencies

#### All Artifact Services depend on:
- `apps/service/src/repository/artifact-repository.ts` (WBS 2.1.1)
- `apps/service/src/repository/session-repository.ts` (WBS 1.1.1)
- `apps/service/src/service/reference-validator.ts` (WBS 2.2.1)
- `apps/service/src/service/version-validator.ts` (WBS 3.1.x)
- `apps/service/src/service/error-mapping.ts` (WBS 2.4.2)

#### All Extension Views depend on:
- `apps/extension/src/views/webview-security.ts` (WBS 12.2.1, 13.1.x, 13.3.x)
- `apps/extension/src/api/session-client.ts` (WBS 11.2.2)
- `apps/extension/src/config/config-manager.ts` (WBS 11.3.2)

---

## Folder Structure

### Complete Project Tree

```
ai-collab/
├── Docs/
│   ├── 00-Index/                      # Project documentation index
│   ├── 01-Overview/                   # Project overview and status
│   ├── 02-Requirements/               # Requirements and traceability
│   ├── 03-Architecture/               # Architecture documentation
│   │   ├── 09-decision-records/       # Architecture Decision Records (ADRs)
│   │   ├── Diagrams/                  # Architecture diagrams
│   │   │   └── wbs-files-mapping.md   # This document
│   │   └── UI-Design/                 # UI/UX designs
│   ├── 04-Protocol/                   # Protocol specifications
│   │   ├── 00-protocol-index.md       # Protocol registry (WBS 0.1.1)
│   │   ├── 01-schema-definitions-v1.md # Schema governance (WBS 0.1.3)
│   │   ├── 03-versioning-and-evolution.md # Versioning rules (WBS 0.1.2)
│   │   └── 04-protocol-change-checklist.md # Change process (WBS 0.X.1)
│   ├── 05-Development/                # Development documentation
│   │   ├── Dev-Plans/                 # Development plans
│   │   ├── Refactoring/               # Refactoring documentation
│   │   ├── WBS-0/ through WBS-15/     # WBS-specific documentation
│   │   ├── wbs-ms001.md               # Milestone 1 WBS
│   │   ├── wbs-ms002.md               # Milestone 2 WBS
│   │   ├── wbs-ms003.md               # Milestone 3 WBS
│   │   ├── wbs-status.md              # WBS status tracking
│   │   ├── implementation-status-ms001.md # M1 implementation status
│   │   ├── implementation-status-ms002.md # M2 implementation status
│   │   └── implementation-status-ms003.md # M3 implementation status
│   ├── 06-Testing/                    # Testing documentation
│   └── 07-Implementation/             # Implementation guides
│
├── apps/
│   ├── extension/                     # VS Code Extension (M3)
│   │   ├── .vscode/                   # VS Code debug configs (WBS 11.4.2)
│   │   ├── src/
│   │   │   ├── api/                   # API clients (WBS 11.2.x)
│   │   │   │   ├── artifact-client.ts
│   │   │   │   ├── health-check.ts
│   │   │   │   ├── http-client.ts
│   │   │   │   ├── orchestration-client.ts
│   │   │   │   └── session-client.ts
│   │   │   ├── commands/              # Command handlers (WBS 11.1.3, 12.x, 13.1.x)
│   │   │   │   ├── create-session.ts
│   │   │   │   ├── index.ts
│   │   │   │   ├── refresh-sessions.ts
│   │   │   │   ├── require-online.ts
│   │   │   │   ├── session-commands.ts
│   │   │   │   └── start-orchestration.ts
│   │   │   ├── components/            # Reusable components (WBS 13.x)
│   │   │   │   ├── artifact-navigator.ts
│   │   │   │   ├── cancellation-handler.ts
│   │   │   │   ├── context-picker.ts
│   │   │   │   ├── error-guidance.ts
│   │   │   │   ├── index.ts
│   │   │   │   └── usage-display.ts
│   │   │   ├── config/                # Configuration (WBS 11.3.x)
│   │   │   │   ├── config-manager.ts
│   │   │   │   ├── defaults.ts
│   │   │   │   ├── ports.ts
│   │   │   │   └── vscode-config-source.ts
│   │   │   ├── errors/                # Error types (WBS 11.2.5)
│   │   │   │   └── api-error.ts
│   │   │   ├── services/              # Extension services (WBS 12.3.3)
│   │   │   │   └── notification-service.ts
│   │   │   ├── shared/                # Shared utilities (WBS 12.3.1)
│   │   │   │   └── session-ui.ts
│   │   │   ├── test/                  # Test infrastructure (WBS 11.4.x)
│   │   │   │   ├── fixtures.ts
│   │   │   │   ├── integration/
│   │   │   │   │   ├── runTest.ts
│   │   │   │   │   ├── setup.ts
│   │   │   │   │   ├── smoke.test.ts
│   │   │   │   │   └── suite/index.ts
│   │   │   │   ├── test-utils.ts
│   │   │   │   └── unit/
│   │   │   │       ├── components/
│   │   │   │       ├── services/
│   │   │   │       ├── shared/
│   │   │   │       └── views/
│   │   │   ├── types/                 # Type definitions (WBS 13.1.x)
│   │   │   │   ├── context-file-stat.ts
│   │   │   │   ├── index.ts
│   │   │   │   └── webview-message.ts
│   │   │   ├── utils/                 # Utilities (WBS 13.1.x)
│   │   │   │   ├── file-stats.ts
│   │   │   │   ├── index.ts
│   │   │   │   ├── preset-mapper.ts
│   │   │   │   └── redaction.ts
│   │   │   ├── views/                 # Webviews (WBS 12.x, 13.x)
│   │   │   │   ├── html-renderer.ts
│   │   │   │   ├── index.ts
│   │   │   │   ├── orchestration-completion-view.ts
│   │   │   │   ├── orchestration-form-view.ts
│   │   │   │   ├── orchestration-form.css
│   │   │   │   ├── orchestration-form.js
│   │   │   │   ├── orchestration-partial-view.ts
│   │   │   │   ├── orchestration-progress-view.ts
│   │   │   │   ├── session-detail-view.ts
│   │   │   │   ├── session-detail.css
│   │   │   │   ├── session-detail.js
│   │   │   │   ├── session-tree-item.ts
│   │   │   │   ├── session-tree-provider.ts
│   │   │   │   └── webview-security.ts
│   │   │   └── extension.ts           # Entry point (WBS 11.1.2)
│   │   ├── package.json               # Extension manifest (WBS 11.1.1)
│   │   ├── tsconfig.json              # TypeScript config
│   │   └── vitest.config.ts           # Test config (WBS 11.4.1)
│   │
│   └── service/                       # Backend Service (M1, M2)
│       ├── src/
│       │   ├── domain/                # Domain types
│       │   ├── errors/                # Error types
│       │   ├── logging/               # Logging (WBS 4.3.x)
│       │   │   ├── logger.ts
│       │   │   └── safe-log.ts
│       │   ├── orchestration/         # Orchestration engine (WBS 9.x, 10.2.x)
│       │   │   ├── artifact-constructor.ts
│       │   │   ├── artifact-validator.ts
│       │   │   ├── chain-validator.ts
│       │   │   ├── context-builder.ts
│       │   │   ├── context-redaction.ts
│       │   │   ├── context-size.ts
│       │   │   ├── flow-cancellation.ts
│       │   │   ├── flow-definition.ts
│       │   │   ├── flow-executor.ts
│       │   │   ├── flow-lock.ts
│       │   │   ├── flow-progress.ts
│       │   │   ├── flow-result.ts
│       │   │   ├── flow-state.ts
│       │   │   ├── index.ts
│       │   │   ├── orchestration-stream-port.ts
│       │   │   ├── response-parser.ts
│       │   │   ├── schema-revalidation.ts
│       │   │   ├── sse-writer.ts
│       │   │   ├── step-definition.ts
│       │   │   ├── step-error.ts
│       │   │   ├── step-executor.ts
│       │   │   ├── step-retry.ts
│       │   │   └── step-timeout.ts
│       │   ├── provider/              # Model providers (WBS 8.x)
│       │   │   ├── __fixtures__/
│       │   │   │   ├── critique-fixtures.ts
│       │   │   │   ├── decision-fixtures.ts
│       │   │   │   ├── index.ts
│       │   │   │   ├── patch-fixtures.ts
│       │   │   │   └── plan-fixtures.ts
│       │   │   ├── anthropic.ts
│       │   │   ├── index.ts
│       │   │   ├── logging.ts
│       │   │   ├── openai.ts
│       │   │   ├── provider-error.ts
│       │   │   ├── provider-interface.ts
│       │   │   └── provider-registry.ts
│       │   ├── repository/            # Persistence (WBS 1.1.x, 2.1.x, 5.1.x)
│       │   │   ├── artifact-repository.ts
│       │   │   ├── file-artifact-repository.ts
│       │   │   ├── file-session-repository.ts
│       │   │   ├── in-memory-artifact-repository.ts
│       │   │   ├── in-memory-session-repository.ts
│       │   │   ├── repository-error.ts
│       │   │   └── session-repository.ts
│       │   ├── routes/                # HTTP API (WBS 1.3.x, 2.x, 4.x, 6.3.1, 10.2-10.3)
│       │   │   ├── artifacts.ts
│       │   │   ├── health.ts
│       │   │   ├── orchestrate-sse.ts
│       │   │   ├── orchestrate-sync.ts
│       │   │   ├── sessions.ts
│       │   │   └── shared.ts
│       │   ├── service/               # Business logic (WBS 1.2.x, 2.x, 3.x, 4.x, 10.1.x)
│       │   │   ├── artifact-service.ts
│       │   │   ├── critique-service.ts
│       │   │   ├── decision-service.ts
│       │   │   ├── error-mapping.ts
│       │   │   ├── idempotency.ts
│       │   │   ├── orchestration-service.ts
│       │   │   ├── patch-service.ts
│       │   │   ├── plan-service.ts
│       │   │   ├── reference-validator.ts
│       │   │   ├── service-error.ts
│       │   │   ├── session-service.ts
│       │   │   └── version-validator.ts
│       │   └── app.ts                 # Application factory (WBS 1.3.1)
│       ├── test/
│       │   └── fixtures/              # Test fixtures (WBS 10.4.3)
│       │       └── fake-lock.ts
│       ├── package.json
│       └── vitest.config.ts
│
└── packages/
    ├── prompts/                       # Prompt Library (WBS 7.x)
    │   ├── src/
    │   │   ├── templates/
    │   │   │   ├── critique.ts
    │   │   │   ├── decision.ts
    │   │   │   ├── patch.ts
    │   │   │   └── plan.ts
    │   │   ├── hardening-rules.ts
    │   │   ├── index.ts
    │   │   ├── registry.ts
    │   │   ├── renderer.ts
    │   │   ├── sanitizer.ts
    │   │   ├── schema-describer.ts
    │   │   └── types.ts
    │   ├── package.json
    │   ├── tsconfig.json
    │   └── vitest.config.ts
    │
    └── protocol/                      # Protocol Definitions (WBS 0.x, 6.1.x, 10.1.x)
        ├── src/
        │   ├── schemas/
        │   │   ├── artifact-base.ts
        │   │   ├── common.ts
        │   │   ├── critique.ts
        │   │   ├── decision.ts
        │   │   ├── index.ts
        │   │   ├── orchestration.ts
        │   │   ├── patch.ts
        │   │   ├── plan.ts
        │   │   └── session.ts
        │   ├── utils/
        │   │   └── utf8-byte-length.ts
        │   ├── index.ts
        │   └── types.ts
        ├── test-consumer/             # Consumer tests (WBS 0.9.2)
        ├── package.json
        ├── tsconfig.json
        └── vitest.config.ts
```

---

## Dependencies Graph

### WBS Item Dependencies

This section shows which WBS items depend on others.

#### Milestone 1 Dependencies

```
Phase 0: Protocol Foundation
  └── No dependencies (foundation layer)

Phase 1: Context Management
  └── Depends on: Phase 0 (Session schema)

Phase 2: Reasoning Capture
  ├── Depends on: Phase 0 (Artifact schemas)
  ├── Depends on: Phase 1 (Session repository, services)
  └── Creates: Artifact creation services

Phase 3: Reasoning Evolution
  ├── Depends on: Phase 0 (Version fields)
  ├── Depends on: Phase 2 (Artifact repository)
  └── Extends: All artifact services with versioning

Phase 4: Traceability
  ├── Depends on: Phase 2 (Artifact repository)
  ├── Depends on: Phase 3 (Version support)
  └── Creates: Retrieval and listing services

Phase 5: Persistence
  ├── Depends on: Phase 1 (Repository interfaces)
  ├── Depends on: Phase 2 (Artifact repository interface)
  └── Creates: File-based implementations

Phase 0.X: Cross-Cutting
  └── Verifies: All M1 phases
```

#### Milestone 2 Dependencies

```
Phase 6: Patch Protocol
  ├── Depends on: Phase 0 (Protocol foundation)
  ├── Extends: Artifact schemas
  └── Extends: All artifact services

Phase 7: Prompt Library
  ├── Depends on: Phase 0 (Protocol schemas)
  ├── Depends on: Phase 6 (Patch schema)
  └── Creates: Standalone package

Phase 8: Model Providers
  ├── Depends on: Phase 7 (Prompts)
  └── Creates: Provider adapters

Phase 9: Orchestration Engine
  ├── Depends on: Phase 8 (Providers)
  ├── Depends on: Phase 7 (Prompts)
  ├── Depends on: Phase 2-4 (Artifact services)
  └── Creates: Orchestration flow engine

Phase 10: Orchestration API
  ├── Depends on: Phase 9 (Orchestration engine)
  ├── Depends on: Phase 0 (Protocol schemas - extended)
  └── Creates: HTTP endpoints for orchestration
```

#### Milestone 3 Dependencies

```
Phase 11: Extension Foundation
  ├── Depends on: M2 Phase 10 (API endpoints)
  ├── Depends on: Phase 0 (Protocol schemas)
  └── Creates: Extension scaffold, API clients, config, testing

Phase 12: Session Management UI
  ├── Depends on: Phase 11 (API clients, config)
  ├── Depends on: M1 Phase 1 (Session API)
  └── Creates: Session list, detail views, state management

Phase 13: Orchestration UI
  ├── Depends on: Phase 11 (API clients, config)
  ├── Depends on: Phase 12 (Session views)
  ├── Depends on: M2 Phase 10 (Orchestration API)
  └── Creates: Request form, progress, completion views

Phase 14: Artifact Display (Planned)
  ├── Depends on: Phase 11 (API clients)
  ├── Depends on: Phase 12 (Session views)
  ├── Depends on: M1 Phase 4 (Artifact API)
  └── Creates: Artifact viewers, chain navigation

Phase 15: Patch & Context (Planned)
  ├── Depends on: Phase 11 (API clients)
  ├── Depends on: Phase 13 (Orchestration UI)
  ├── Depends on: Phase 14 (Artifact viewers)
  └── Creates: Patch review, context capture
```

### File-Level Dependencies

#### Protocol Package Dependencies

```
packages/protocol/src/schemas/
  common.ts                 (Foundation - no dependencies)
    └── artifact-base.ts    (Depends on: common.ts)
        ├── plan.ts         (Depends on: artifact-base.ts, common.ts)
        ├── critique.ts     (Depends on: artifact-base.ts, common.ts)
        ├── decision.ts     (Depends on: artifact-base.ts, common.ts)
        └── patch.ts        (Depends on: artifact-base.ts, common.ts)
  session.ts                (Depends on: common.ts)
  orchestration.ts          (Depends on: common.ts, artifact-base.ts, session.ts)
  index.ts                  (Aggregates all schemas)
```

#### Service Package Dependencies

```
apps/service/src/

repository/ (Layer 1 - Infrastructure)
  repository-error.ts
  session-repository.ts
  artifact-repository.ts
  in-memory-*.ts / file-*.ts implementations

service/ (Layer 2 - Domain Logic)
  service-error.ts
  error-mapping.ts
  reference-validator.ts    (Depends on: artifact-repository)
  version-validator.ts      (Depends on: artifact-repository)
  session-service.ts        (Depends on: session-repository)
  plan-service.ts           (Depends on: artifact-repository, reference-validator, version-validator)
  critique-service.ts       (Depends on: artifact-repository, reference-validator, version-validator)
  decision-service.ts       (Depends on: artifact-repository, session-repository, reference-validator, version-validator)
  patch-service.ts          (Depends on: artifact-repository, reference-validator, version-validator)
  artifact-service.ts       (Depends on: artifact-repository)
  orchestration-service.ts  (Depends on: orchestration/, provider/)

provider/ (Layer 2 - External Integration)
  provider-interface.ts
  provider-error.ts
  provider-registry.ts
  anthropic.ts / openai.ts  (Implement: provider-interface)
  logging.ts                (Wraps: provider-interface)

orchestration/ (Layer 2 - Workflow)
  All orchestration files   (Depend on: provider/, service/, prompts)

routes/ (Layer 3 - HTTP API)
  shared.ts
  health.ts
  sessions.ts               (Depends on: session-service)
  artifacts.ts              (Depends on: plan/critique/decision/patch-service)
  orchestrate-sse.ts        (Depends on: orchestration-service)
  orchestrate-sync.ts       (Depends on: orchestration-service)

app.ts (Layer 4 - Application)
  (Wires all routes with dependencies)
```

#### Extension Package Dependencies

```
apps/extension/src/

errors/
  api-error.ts              (Foundation)

config/
  defaults.ts
  ports.ts
  vscode-config-source.ts
  config-manager.ts         (Depends on: ports, vscode-config-source)

api/ (Network Layer)
  http-client.ts            (Depends on: config-manager, api-error)
  health-check.ts           (Depends on: http-client)
  session-client.ts         (Depends on: http-client, @ai-collab/protocol)
  artifact-client.ts        (Depends on: http-client, @ai-collab/protocol)
  orchestration-client.ts   (Depends on: http-client, @ai-collab/protocol)

types/
  webview-message.ts
  context-file-stat.ts
  index.ts

utils/
  file-stats.ts             (Depends on: config/ports)
  redaction.ts
  preset-mapper.ts          (Depends on: @ai-collab/protocol)
  index.ts

components/
  context-picker.ts
  error-guidance.ts         (Depends on: @ai-collab/protocol)
  usage-display.ts          (Depends on: @ai-collab/protocol)
  artifact-navigator.ts
  cancellation-handler.ts
  index.ts

services/
  notification-service.ts

shared/
  session-ui.ts             (Depends on: @ai-collab/protocol)

views/ (UI Layer)
  webview-security.ts
  html-renderer.ts          (Depends on: webview-security, @ai-collab/protocol)
  session-tree-item.ts      (Depends on: shared/session-ui)
  session-tree-provider.ts  (Depends on: session-client, session-tree-item)
  session-detail-view.ts    (Depends on: session-client, artifact-client, webview-security)
  orchestration-form-view.ts (Depends on: orchestration-client, config-manager, utils/, components/)
  orchestration-progress-view.ts (Depends on: orchestration-client)
  orchestration-completion-view.ts (Depends on: html-renderer)
  orchestration-partial-view.ts (Depends on: html-renderer)
  index.ts

commands/ (Command Layer)
  create-session.ts         (Depends on: session-client)
  refresh-sessions.ts       (Depends on: session-tree-provider)
  session-commands.ts       (Depends on: session-client, notification-service)
  start-orchestration.ts    (Depends on: orchestration-form-view)
  index.ts

extension.ts (Entry Point)
  (Wires all commands, views, services)
```

---

## Conclusion

This comprehensive WBS files mapping document provides:

1. **Complete file inventory** across all packages
2. **WBS-to-file traceability** for every work package
3. **Cross-reference index** identifying shared files
4. **Dependency graphs** showing inter-WBS relationships
5. **Folder structure** with WBS annotations

**Key Insights**:
- **309 source files** created across 187 completed WBS items
- **2,703+ tests** ensuring quality and correctness
- **Zero TypeScript errors** across all packages
- **Modular architecture** with clear separation of concerns
- **Strong dependency management** preventing circular dependencies

**Usage**:
- **Developers**: Understand which files belong to which features
- **Architects**: Trace implementation against WBS plan
- **Project Managers**: Track completion and identify gaps
- **New Team Members**: Navigate the codebase structure

**Maintenance**:
- Update this document as new WBS items are completed
- Add new sections for Phases 14-15 when implemented
- Keep cross-references current as files are modified

---

**Document Version**: 1.0
**Last Updated**: 2026-02-16
**Maintained By**: AI Collab Project Team
