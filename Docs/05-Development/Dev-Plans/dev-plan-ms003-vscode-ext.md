# Milestone 3: VS Code Extension

| | |
|------------|----------------------------------------------|
| **Project** | AI Code Collaboration Tool |
| **Purpose** | Detailed milestone plan for delivering the VS Code extension — session UI, artifact display, service client, context capture, and patch preview |
| **Status** | Planning |
| **Authority** | Derived from dev-plan-ms001.md; constrained by RTM and Architecture Invariants |
| **Predecessor** | Milestone 2 (Phases 6–10) — Orchestration Engine — model adapters, prompt library, dual-model flow |

---

## 1. Milestone Scope and Intent

### What This Milestone Delivers

Milestone 3 delivers the VS Code extension that serves as the user interface layer for the AI Code Collaboration Tool. At the end of this milestone the developer will be able to:

- Start collaboration sessions from within VS Code
- Capture workspace context (selected files, active editor, project structure) for inclusion in model prompts
- Initiate orchestration flows and observe real-time progress via SSE
- View generated Plan, Critique, Decision, and Patch artifacts in structured panels
- Review proposed patches with diff visualization before approving
- Navigate causal chains between artifacts (Plan → Critique → Decision → Patch)
- Manage session lifecycle (create, view, close)

### What This Milestone Does Not Deliver

- Command execution or automatic patch application (requires explicit user approval per patch)
- Authentication/authorization UI
- Settings for model provider credentials (manual configuration for now)
- Multi-workspace session support
- Extension marketplace publishing
- Debate summary display (Phase 6 of dev-plan-ms001.md)
- Real-time collaboration between multiple users

### Business Capabilities Completed

| BC | Capability | How Completed |
|----|-----------|---------------|
| BC-1 | Structured Reasoning Capture | Developer initiates reasoning flows and views captured artifacts |
| BC-3 | Decision Traceability | Causal chain navigation from Decision back through supporting analyses |
| BC-4 | Collaboration Context Management | Session creation, viewing, and lifecycle management in UI |
| BC-5 | Audit and Review Readiness | All artifacts viewable with full version history |

### Relationship to Prior Milestones

**Milestone 1** delivered the data management layer: protocol schemas, CRUD service, persistence.

**Milestone 2** delivered the orchestration engine: model adapters, prompt library, dual-model flow, SSE progress streaming.

**Milestone 3** delivers the user interface that ties it all together. The extension is a client of the orchestration service — it does not contain business logic, schema validation, or model interaction.

---

## 2. Phase Overview

| Phase | Name | Estimated Tests | Key Deliverable |
|-------|------|----------------|-----------------|
| 11 | Extension Foundation | ~55 | VS Code extension scaffold, service client, configuration |
| 12 | Session Management UI | ~48 | Session creation, listing, detail view, lifecycle controls |
| 13 | Orchestration UI | ~62 | Orchestration trigger, SSE progress display, result presentation |
| 14 | Artifact Display | ~70 | Artifact viewers for Plan, Critique, Decision, Patch; causal chain navigation |
| 15 | Patch Review and Context Capture | ~58 | Diff-based patch review, workspace context capture, file selection |
| **Total** | | **~293** | |

### Phase Dependency Graph

```
Phase 11 ──► Phase 12 ──► Phase 13 ──► Phase 14 ──► Phase 15
                                          │
                                          └──────────► Phase 15
```

- **Phase 11** (Foundation) must come first — all subsequent phases depend on the extension scaffold and service client
- **Phase 12** (Session UI) requires the service client from Phase 11
- **Phase 13** (Orchestration UI) requires session management from Phase 12
- **Phase 14** (Artifact Display) requires orchestration result handling from Phase 13
- **Phase 15** (Patch Review) requires artifact display from Phase 14 and orchestration from Phase 13

---

## 3. Architectural Decisions

### AD-M3-1: Extension Is a Pure UI Layer

The VS Code extension does not contain business logic. Per the system architecture document (§3.1):
- The extension does not generate plans, critiques, or decisions
- The extension does not call model providers directly
- The extension does not validate artifacts against protocol schemas
- The extension does not execute commands or apply patches without user confirmation

All business logic resides in the orchestration service (Milestone 2).

### AD-M3-2: Webview-Based Artifact Display

Artifact display uses VS Code Webview panels rather than TreeView or native editor tabs.

**Rationale**: Artifacts have rich structured content (hypotheses, findings, hunks) that requires custom rendering beyond what TreeView can express. Webview panels provide full HTML/CSS control for structured data presentation.

**Security constraint**: Webview panels use `localResourceRoots` to restrict resource loading. No external resources are loaded in webviews.

### AD-M3-3: Service Client with Typed Responses

The extension communicates with the orchestration service through a typed HTTP client that validates response shapes using protocol schemas.

**Rationale**: Even though the service validates responses, the extension validates incoming data as a defense-in-depth measure. The extension is a semi-trusted zone — it should not blindly trust network responses.

### AD-M3-4: SSE Client for Orchestration Progress

The extension uses an EventSource-compatible client to consume SSE streams from `POST /orchestrate`.

**Rationale**: SSE provides real-time progress without the complexity of WebSockets. The extension displays step-by-step progress as the orchestration flow executes.

### AD-M3-5: Extension Package as Standalone

The extension is a standalone package at `apps/extension/` with its own `package.json`, build configuration, and test setup. It depends on `@ai-collab/protocol` for type definitions but does not depend on `apps/service/` at compile time.

**Rationale**: The extension runs in VS Code's extension host, a separate process from the service. Compile-time independence ensures no accidental coupling to server internals.

---

## 4. Development Phases

---

### Phase 11: Extension Foundation

**Phase Objective**: Create the VS Code extension scaffold with build tooling, service client, configuration management, and extension lifecycle.

**Business Capabilities Covered**: Foundation for BC-4 (Collaboration Context Management)

**Architecture Invariants Exercised**: INV-10, INV-12, INV-13

#### Entry Criteria

- Milestone 2 complete (orchestration service operational with SSE)
- VS Code extension API documentation reviewed
- Extension architecture reviewed against system architecture document §3.1

#### Exit Criteria

- Extension activates in VS Code
- Service client connects to orchestration service
- Configuration supports service URL, provider credentials path
- Extension commands registered (placeholder implementations)
- Extension status bar item shows connection status
- Build and test pipeline operational

#### 11.1 Extension Scaffold

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 11.1.1 | Extension Package Setup | Create `apps/extension/` with `package.json` (VS Code extension manifest), `tsconfig.json`, webpack/esbuild config, vitest config. Register extension in monorepo workspace. | Extension package scaffold | BC-4 | M2 complete | Package compiles; `npm run build` succeeds | Extension package exists; builds without errors |
| 11.1.2 | Extension Entry Point | Create `extension.ts` with `activate()` and `deactivate()` functions. Register disposables. Set up extension context. | `src/extension.ts` | BC-4 | 11.1.1 | Activation test | Extension activates without errors |
| 11.1.3 | Command Registration | Register VS Code commands: `aiCollab.startSession`, `aiCollab.viewSession`, `aiCollab.startOrchestration`, `aiCollab.viewArtifact`, `aiCollab.reviewPatch`. Placeholder implementations that show info messages. | Command registrations | BC-4 | 11.1.2 | Command execution tests | Commands registered and executable |
| 11.1.4 | Status Bar Integration | Create status bar item showing service connection status: `$(plug) AI Collab: Connected` / `$(warning) AI Collab: Disconnected`. Update status on connection state changes. | Status bar item | NFR-2 | 11.1.2 | Status bar rendering tests | Status bar reflects connection state |

**Estimated tests: ~14**

#### 11.2 Service Client

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 11.2.1 | HTTP Client Foundation | Create typed HTTP client for communicating with the orchestration service. Methods for `GET`, `POST`. Response parsing with OkEnvelope/ErrEnvelope discrimination. Configurable base URL. | `ServiceClient` class | INV-10, INV-12 | 11.1.1 | Client tests with mocked HTTP | Client sends requests; parses responses correctly |
| 11.2.2 | Session API Client | Implement session API methods: `createSession()`, `getSession(id)`, `getSessionArtifacts(id)`. Return typed responses using protocol types. | Session methods on `ServiceClient` | BC-4, INV-14 | 11.2.1 | Session API tests | Session methods return typed responses |
| 11.2.3 | Artifact API Client | Implement artifact API methods: `getArtifact(id)`, `getArtifactVersion(id, version)`. Return typed artifact responses. | Artifact methods on `ServiceClient` | BC-3, INV-14 | 11.2.1 | Artifact API tests | Artifact methods return typed responses |
| 11.2.4 | Orchestration API Client | Implement orchestration API methods: `startOrchestration(request)` returning SSE event stream, `startOrchestrationSync(request)` returning completed result. SSE client handles `progress`, `artifact`, `error`, `done` event types. | Orchestration methods on `ServiceClient` | BC-1, INV-14 | 11.2.1 | Orchestration API tests; SSE parsing tests | Orchestration methods handle SSE and sync responses |
| 11.2.5 | Client Error Handling | Handle service errors: network failures, timeout, invalid responses. Map to user-friendly error messages. Show VS Code error notifications for service communication failures. | Error handling in `ServiceClient` | INV-12 | 11.2.1 | Error handling tests | Network errors shown as notifications; invalid responses handled |
| 11.2.6 | Connection Health Check | Implement periodic health check (`GET /health`) to detect service availability. Update status bar. Auto-reconnect logic with backoff. | Health check in `ServiceClient` | NFR-2 | 11.2.1 | Health check tests; reconnect tests | Health check detects service state; status bar updated |

**Estimated tests: ~22**

#### 11.3 Configuration

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 11.3.1 | Extension Settings | Define VS Code settings: `aiCollab.serviceUrl` (default `http://localhost:3333`), `aiCollab.autoConnect` (default true), `aiCollab.healthCheckInterval` (default 30s). Register in `package.json` contributes.configuration. | Extension settings definitions | BC-4 | 11.1.1 | Settings registration tests | Settings appear in VS Code settings UI |
| 11.3.2 | Configuration Manager | Create `ConfigManager` that reads VS Code settings and provides typed access. Listen for setting changes and propagate to service client. | `ConfigManager` class | BC-4 | 11.3.1 | Config read/update tests | Config changes propagate to service client |

**Estimated tests: ~8**

#### 11.4 Extension Testing Infrastructure

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 11.4.1 | Test Utilities | Create test utilities: mock VS Code API (`vscode` module mock), mock service client, fixture factories for sessions and artifacts. | Test utilities package | INV-11 | 11.1.1 | Utility tests | Mocks work correctly; fixtures are valid |
| 11.4.2 | Integration Test Setup | Configure integration test runner that launches VS Code Extension Development Host. Define smoke tests for extension activation. | Integration test configuration | INV-11 | 11.4.1 | Integration smoke test passes | Extension activates in test host |

**Estimated tests: ~11**

**Phase 11 Total: ~55 estimated tests**

---

### Phase 12: Session Management UI

**Phase Objective**: Deliver the user interface for creating, viewing, and managing collaboration sessions.

**Business Capabilities Covered**: BC-4 (Collaboration Context Management)

**Architecture Invariants Exercised**: INV-7, INV-8, INV-9, INV-10, INV-14

#### Entry Criteria

- Phase 11 complete (extension scaffold and service client operational)

#### Exit Criteria

- Session creation via command palette or sidebar action
- Session list in sidebar showing all sessions with state indicators
- Session detail view showing metadata, state, and artifact list
- Session state visually indicated (open = green, closed = gray)
- Auto-refresh of session data

#### 12.1 Session Sidebar

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 12.1.1 | Session Tree View Provider | Implement `SessionTreeDataProvider` for the VS Code sidebar. Shows sessions grouped by state (Open, Closed). Each session node shows sessionId (truncated), creation date, and state icon. | `SessionTreeDataProvider` class | BC-4, INV-14 | Phase 11 | TreeView rendering tests | Sessions displayed in sidebar; grouped by state |
| 12.1.2 | Session Data Refresh | Implement manual and auto-refresh for session list. Manual: refresh button in tree view title. Auto: configurable interval (default 30s) when extension is active. | Refresh logic | BC-4, INV-14 | 12.1.1 | Refresh tests; interval tests | Session list updates on refresh |
| 12.1.3 | Session Creation Action | Implement `aiCollab.startSession` command. Show input box for optional session metadata (description). Call service client to create session. Reveal new session in tree view. | Session creation flow | BC-4, INV-7 | 12.1.1 | Creation flow tests | Session created and shown in tree view |

**Estimated tests: ~14**

#### 12.2 Session Detail View

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 12.2.1 | Session Detail Webview | Create webview panel for session details. Display: sessionId, state (with badge), createdAt, closedAt (if closed), metadata, artifact count by type. | Session detail webview | BC-4, BC-5, INV-14 | 12.1.1 | Webview rendering tests | Session details displayed correctly |
| 12.2.2 | Session Artifact List | Display artifacts in session detail view as a list grouped by type (Plans, Critiques, Decisions, Patches). Each artifact shows: truncated artifactId, version, createdAt, model vendor/name. Clickable to open artifact detail. | Artifact list in session view | BC-3, BC-5, INV-14 | 12.2.1 | Artifact list tests | Artifacts listed by type; clickable |
| 12.2.3 | Session Timeline View | Display session artifacts in chronological order as a timeline. Each entry shows artifact type icon, creation time, and brief summary. Timeline makes the reasoning progression visible. | Timeline component | BC-3, BC-5 | 12.2.1 | Timeline rendering tests | Artifacts shown chronologically |

**Estimated tests: ~16**

#### 12.3 Session State Management

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 12.3.1 | Session State Display | Visual indicators for session state: open sessions show green dot and "Open" label; closed sessions show gray lock icon and "Closed" label with closedAt timestamp. | State indicators | INV-8 | 12.2.1 | State display tests | State visually clear for open and closed |
| 12.3.2 | Session Context Menu | Context menu on session tree items: "View Session", "Start Orchestration" (only for open sessions), "Copy Session ID". Disabled actions for closed sessions clearly indicated. | Context menu registration | BC-4, INV-8 | 12.1.1 | Context menu tests | Correct actions available per state |
| 12.3.3 | Session State Notifications | Show VS Code notifications on session state changes: "Session created", "Session closed by Decision artifact". Use info level for creation, warning level for closure. | Notification logic | NFR-2 | 12.3.1 | Notification tests | Notifications shown at appropriate times |

**Estimated tests: ~10**

#### 12.4 Session Error Handling

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 12.4.1 | Session API Error Display | Handle session API errors gracefully: service unavailable shows reconnection prompt, not found shows "Session not found" message, validation errors show details. | Error display logic | INV-12 | 12.1.3 | Error display tests | Errors shown as user-friendly messages |
| 12.4.2 | Offline Mode Indication | When service is unavailable, show cached session data (if available) with "Offline — data may be stale" indicator. Disable mutation actions. | Offline indicator | NFR-2 | 12.1.2 | Offline mode tests | Stale data shown with indicator; mutations disabled |

**Estimated tests: ~8**

**Phase 12 Total: ~48 estimated tests**

---

### Phase 13: Orchestration UI

**Phase Objective**: Deliver the user interface for initiating orchestration flows and displaying real-time progress.

**Business Capabilities Covered**: BC-1 (Structured Reasoning Capture), BC-3 (Decision Traceability)

**Architecture Invariants Exercised**: INV-1, INV-2, INV-10, INV-12

#### Entry Criteria

- Phase 12 complete (session management operational)
- SSE client operational (Phase 11)

#### Exit Criteria

- Orchestration can be initiated from session context menu or command palette
- Problem description input with workspace context preview
- Real-time progress display showing step-by-step execution
- Completion notification with link to results
- Error display for failed or partial flows
- Cancellation support

#### 13.1 Orchestration Input

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 13.1.1 | Orchestration Request Form | Create webview panel for composing orchestration requests. Fields: problem description (multiline text), file selection (checkbox list of workspace files), model preferences (optional). Pre-populate with active editor context. | Orchestration input webview | BC-1, INV-2 | Phase 12 | Form rendering tests; input validation tests | Form accepts problem description and file selection |
| 13.1.2 | Workspace Context Preview | Show preview of captured workspace context in the request form. Display: selected files with sizes, total context size, redaction warnings if applicable. Allow removing files from context. | Context preview component | INV-2 | 13.1.1 | Context preview tests | Context preview shows files and sizes |
| 13.1.3 | Orchestration Submission | On form submission: validate inputs (problem description required, at least one file selected), construct `OrchestrationRequest`, dispatch via service client. Transition to progress view. | Submission logic | INV-1, INV-12 | 13.1.1 | Submission tests; validation tests | Valid requests submitted; invalid requests rejected with messages |

**Estimated tests: ~16**

#### 13.2 Progress Display

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 13.2.1 | Progress Webview | Create webview panel for orchestration progress. Display step list with status indicators: pending (circle), running (spinner), completed (checkmark), failed (X), skipped (dash). | Progress webview | BC-1, NFR-2 | 13.1.3 | Progress rendering tests | Steps displayed with correct status icons |
| 13.2.2 | SSE Event Handling | Connect progress webview to SSE event stream. Update step status on `progress` events. Show artifact summary on `artifact` events. Show error details on `error` events. Close stream on `done` event. | SSE integration in progress view | BC-1, INV-14 | 13.2.1 | SSE event tests | Events update progress display in real-time |
| 13.2.3 | Step Detail Expansion | Allow expanding each step in progress view to see details: provider used, timing, token count, validation result. Collapsed by default; expand on click. | Step detail component | NFR-2 | 13.2.1 | Step expansion tests | Step details shown on expansion |
| 13.2.4 | Progress Notifications | Show VS Code progress notification during orchestration: "AI Collab: Generating Plan..." → "Generating Critique..." → "Generating Decision..." → "Generating Patch...". Use `withProgress` API with cancellation token. | Progress notifications | NFR-2 | 13.2.2 | Notification tests | Notifications track current step |

**Estimated tests: ~18**

#### 13.3 Completion and Error Handling

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 13.3.1 | Flow Completion View | On flow completion: show success summary with artifact links. "View Plan", "View Critique", "View Decision", "Review Patch" buttons. Transition progress webview to result view. | Completion view | BC-1, BC-3, INV-14 | 13.2.2 | Completion view tests | Completion shows artifact links |
| 13.3.2 | Partial Failure View | On partial failure: show which steps completed (with artifact links) and which failed (with error details). Show "Retry Failed Steps" button. | Partial failure view | INV-12 | 13.3.1 | Partial failure tests | Failed and completed steps distinguished |
| 13.3.3 | Flow Cancellation | Implement cancellation via `withProgress` cancellation token or cancel button in progress webview. Send cancellation to service. Show cancelled state with completed artifacts. | Cancellation logic | INV-12 | 13.2.4 | Cancellation tests | Cancellation stops flow; completed artifacts shown |
| 13.3.4 | Error Recovery Guidance | On flow failure, show actionable guidance: "Service unavailable — check service status", "Model returned invalid output — retry with different model", "Session closed — create new session". | Error guidance messages | INV-12 | 13.3.2 | Guidance message tests | Guidance messages match error categories |

**Estimated tests: ~16**

#### 13.4 Orchestration History

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 13.4.1 | Flow History in Session View | Add "Orchestration Flows" section to session detail view. Show each flow with: timestamp, status (completed/partial/failed), artifact count, total duration. Clickable to re-open result view. | Flow history component | BC-5, INV-14 | 13.3.1 | History display tests | Flow history shown in session view |
| 13.4.2 | Re-orchestration Support | Allow re-running orchestration on the same session with a different problem description or updated files. Reuse existing session context. New flow produces new artifact versions. | Re-orchestration flow | BC-2 | 13.4.1 | Re-orchestration tests | New flow runs in existing session |

**Estimated tests: ~12**

**Phase 13 Total: ~62 estimated tests**

---

### Phase 14: Artifact Display

**Phase Objective**: Deliver rich artifact viewers for all artifact types with causal chain navigation.

**Business Capabilities Covered**: BC-1, BC-3, BC-5 (Audit and Review Readiness)

**Architecture Invariants Exercised**: INV-1, INV-3, INV-5, INV-6, INV-14

#### Entry Criteria

- Phase 13 complete (orchestration results available)
- Artifact data accessible via service client

#### Exit Criteria

- Dedicated viewers for Plan, Critique, Decision, and Patch artifacts
- Each viewer displays all artifact fields in structured format
- Version navigation (view previous/next versions)
- Causal chain navigation (click references to open linked artifacts)
- Artifact metadata display (model, timestamps, version)

#### 14.1 Artifact Viewer Framework

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 14.1.1 | Artifact Webview Base | Create base webview class for artifact display. Common elements: artifact header (type badge, ID, version, createdAt, model info), version navigation controls, reference links. CSS styling for consistent artifact presentation. | `ArtifactWebviewBase` class; shared CSS | INV-3, INV-14 | Phase 13 | Base rendering tests | Common elements render correctly |
| 14.1.2 | Artifact Header Component | Display artifact metadata: type-colored badge (Plan=blue, Critique=orange, Decision=green, Patch=purple), artifactId (truncated with copy), version number with navigation arrows, createdAt timestamp, model vendor and name. | Header component | INV-3, INV-5 | 14.1.1 | Header rendering tests | All metadata fields displayed correctly |
| 14.1.3 | Reference Link Component | Display artifact references as clickable links. Show reference type (target, considered, appliesTo), referenced artifact type badge, truncated ID, and version. Click opens the referenced artifact in a new webview. | Reference link component | INV-6 | 14.1.1 | Link rendering tests; navigation tests | References clickable; linked artifact opens |
| 14.1.4 | Version Navigation | Implement version navigation: left/right arrows to view previous/next versions. Show version count ("v2 of 3"). Fetch version data from service client on navigation. | Version navigation component | INV-5 | 14.1.1 | Navigation tests | Version navigation works; boundary versions handled |

**Estimated tests: ~18**

#### 14.2 Type-Specific Viewers

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 14.2.1 | Plan Artifact Viewer | Display Plan artifact: problem summary in callout box, hypotheses as expandable cards (statement, falsification test, expected outcomes), steps as ordered list (if present), assumptions and unknowns in collapsible sections. | `PlanViewer` webview | BC-1, FR-4 | 14.1.4 | Plan viewer tests with fixture data | All Plan fields displayed; hypotheses expandable |
| 14.2.2 | Critique Artifact Viewer | Display Critique artifact: target reference as linked card, summary in callout, findings as cards with severity-colored borders (critical=red, major=orange, minor=yellow, observation=blue). Each finding shows: category, statement, evidence, recommendation. | `CritiqueViewer` webview | BC-1, FR-5 | 14.1.4 | Critique viewer tests with fixture data | Findings displayed with severity colors; target linked |
| 14.2.3 | Decision Artifact Viewer | Display Decision artifact: decision statement highlighted, rationale in detail section, considered artifacts as linked list, `closesSession` indicator (if true, show "This decision closed the session" banner). | `DecisionViewer` webview | BC-1, FR-6, INV-8 | 14.1.4 | Decision viewer tests with fixture data | Decision and rationale displayed; considered artifacts linked |
| 14.2.4 | Patch Artifact Viewer | Display Patch artifact: summary, `appliesTo` reference as linked card, target files as collapsible sections. Each file shows: path, language tag, hunks with syntax-highlighted diff view (old content in red, new content in green). | `PatchViewer` webview | BC-1, FR-4 | 14.1.4 | Patch viewer tests with fixture data | Patch files and hunks displayed with diff highlighting |

**Estimated tests: ~24**

#### 14.3 Causal Chain Navigation

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 14.3.1 | Chain Visualization | Display causal chain as a horizontal flow diagram in session detail view: Plan → Critique → Decision → Patch. Each node shows artifact type badge and truncated ID. Highlighted node indicates currently viewed artifact. | Chain visualization component | BC-3, INV-6 | 14.2.4 | Chain rendering tests | Chain displayed with correct connections |
| 14.3.2 | Chain Navigation | Click any node in the chain visualization to navigate to that artifact's detail view. Update chain highlighting to show new current position. Breadcrumb trail shows navigation history. | Chain navigation logic | BC-3, INV-6 | 14.3.1 | Navigation tests | Chain nodes clickable; navigation tracks position |
| 14.3.3 | Cross-Version Chain Resolution | When viewing a versioned artifact, resolve the causal chain for that version. If artifact v2 was critiqued differently than v1, show the correct chain for the selected version. | Version-aware chain resolution | INV-5, INV-6 | 14.3.2 | Cross-version tests | Correct chain shown for each version |

**Estimated tests: ~14**

#### 14.4 Artifact Search and Filter

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 14.4.1 | Artifact Type Filter | Filter artifacts in session view by type (Plan, Critique, Decision, Patch). Toggle buttons in session detail view header. Filter applies to both list and timeline views. | Type filter component | BC-5 | 14.2.4 | Filter tests | Filters show/hide artifacts by type |
| 14.4.2 | Artifact Quick Open | Implement `aiCollab.viewArtifact` command with quick pick (artifact ID search). Show recent artifacts first, then all artifacts in active session. | Quick open logic | BC-5, INV-14 | 14.2.4 | Quick open tests | Artifacts findable by ID search |

**Estimated tests: ~14**

**Phase 14 Total: ~70 estimated tests**

---

### Phase 15: Patch Review and Context Capture

**Phase Objective**: Deliver the patch review experience with diff visualization and the workspace context capture system.

**Business Capabilities Covered**: BC-1, BC-5

**Architecture Invariants Exercised**: INV-2, INV-10, INV-12

#### Entry Criteria

- Phase 14 complete (Patch artifact viewer available)
- Phase 13 complete (orchestration flow operational)

#### Exit Criteria

- Patch review with inline diff visualization
- Accept/reject per-file and per-hunk controls
- Workspace context capture with file selection
- Context preview showing what will be sent to models
- File content reading with size limits
- Binary file detection and exclusion

#### 15.1 Patch Review Experience

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 15.1.1 | Diff View Integration | Open VS Code diff editor for each file in a Patch artifact. Show original file content (from workspace) alongside proposed changes (from patch hunks). Use VS Code's built-in diff editor API. | Diff view opener | BC-1 | Phase 14 | Diff view tests | Diff editor opens with correct content |
| 15.1.2 | Patch Review Panel | Create webview panel for patch review workflow. Show all patch files in a list with status (pending, accepted, rejected). Summary statistics: "3 files, 2 accepted, 1 pending". | Review panel webview | BC-1 | 15.1.1 | Review panel tests | All files listed with status indicators |
| 15.1.3 | Per-File Accept/Reject | Add accept/reject buttons per file in review panel. Accepted files shown in green; rejected in red; pending in gray. "Accept All" and "Reject All" buttons. | Per-file controls | BC-1 | 15.1.2 | Accept/reject tests | File status changes on button click |
| 15.1.4 | Per-Hunk Accept/Reject | For files with multiple hunks, allow per-hunk accept/reject. Show each hunk as a collapsible section with its own accept/reject controls. Accepted hunks compose the final patch. | Per-hunk controls | BC-1 | 15.1.3 | Per-hunk tests | Hunk-level controls work correctly |
| 15.1.5 | Patch Application Preview | After accept/reject decisions, show a final preview of the composed patch (only accepted hunks). "Apply Patch" button creates the actual file modifications. Confirmation dialog before applying. | Application preview | BC-1, INV-10 | 15.1.4 | Preview tests; confirmation tests | Preview shows only accepted changes; confirmation required |
| 15.1.6 | Patch Application | Apply accepted patch hunks to workspace files. Use VS Code's `WorkspaceEdit` API for atomic file modifications. Report success/failure per file. Undo support via VS Code's built-in undo. | Patch application logic | BC-1, INV-10 | 15.1.5 | Application tests | Files modified correctly; undo available |

**Estimated tests: ~26**

#### 15.2 Workspace Context Capture

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 15.2.1 | File Discovery | Discover workspace files for context inclusion. Respect `.gitignore` patterns. Exclude `node_modules`, `dist`, `.git`, and other standard exclusions. Support configurable exclusion patterns via settings. | `discoverFiles()` function | INV-2 | Phase 11 | Discovery tests with mock workspace | Files discovered; exclusions respected |
| 15.2.2 | File Content Reading | Read file contents for context inclusion. Enforce maximum file size (configurable, default 100KB). Detect and exclude binary files. Report truncated files. | `readFileContent()` function | INV-2, INV-12 | 15.2.1 | Content reading tests; size limit tests; binary detection tests | Content read correctly; large files truncated; binaries excluded |
| 15.2.3 | Active Editor Context | Capture active editor context: file path, language, selected text (if any), cursor position, visible range. Include in orchestration request as primary context. | `captureEditorContext()` function | INV-2 | 15.2.2 | Editor context tests | Editor state captured correctly |
| 15.2.4 | Context Assembly | Assemble workspace context from selected files and editor context into `OrchestrationRequest.workspaceContext` shape. Include file metadata (path, language, size) and content. | `assembleContext()` function | INV-2 | 15.2.3 | Assembly tests | Context assembled in correct shape |
| 15.2.5 | Context Size Display | Show total context size in orchestration request form. Warn when context exceeds 80% of configured limit. Show per-file size contribution. Allow removing files to reduce size. | Size display component | INV-2, INV-12 | 15.2.4 | Size display tests; warning tests | Size displayed; warnings shown at threshold |

**Estimated tests: ~20**

#### 15.3 Context Capture Cross-Cutting

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|
| 15.3.1 | Context Capture Settings | Add settings: `aiCollab.contextMaxFileSize` (default 100KB), `aiCollab.contextExcludePatterns` (default list), `aiCollab.contextMaxTotalSize` (default 500KB). | Extension settings | INV-12 | 11.3.1 | Settings tests | Settings configurable and respected |
| 15.3.2 | Context Capture Error Handling | Handle file read errors gracefully: permission denied, file deleted between discovery and read, encoding errors. Report errors without blocking context assembly. | Error handling | INV-12 | 15.2.4 | Error handling tests | Errors reported; assembly continues with available files |

**Estimated tests: ~12**

**Phase 15 Total: ~58 estimated tests**

---

## 5. Quality Gates

### Gate 11: Extension Foundation Complete

**Required Artifacts**:
- Extension package with build pipeline
- Service client with typed methods
- Configuration management
- Test infrastructure

**Required Verification Evidence**:
- Extension activates without errors (~55 tests)
- Service client communicates with service
- Health check updates status bar
- Commands registered and executable

**Architecture Invariant Checks**:
- INV-10: Extension delegates all logic to service
- INV-12: Client validates response shapes
- INV-13: No direct storage access from extension

---

### Gate 12: Session Management Complete

**Required Artifacts**:
- Session tree view in sidebar
- Session detail webview
- Session creation flow
- Session state indicators

**Required Verification Evidence**:
- Sessions created, listed, and viewed (~48 tests)
- State indicators correct for open/closed
- Error handling shows user-friendly messages
- Offline mode indicates stale data

**Architecture Invariant Checks**:
- INV-7: Sessions shown as artifact containers
- INV-8: Closed session state visually distinct
- INV-14: Session data retrievable and displayed

---

### Gate 13: Orchestration UI Complete

**Required Artifacts**:
- Orchestration request form
- Progress display with SSE integration
- Completion and error views
- Flow history

**Required Verification Evidence**:
- Orchestration initiated and progress displayed (~62 tests)
- SSE events update UI in real-time
- Partial failures shown correctly
- Cancellation works gracefully

**Architecture Invariant Checks**:
- INV-1: Orchestration request validated before submission
- INV-2: Workspace context captured in structured form
- INV-10: Extension triggers orchestration; service executes

---

### Gate 14: Artifact Display Complete

**Required Artifacts**:
- Viewers for Plan, Critique, Decision, Patch
- Causal chain visualization and navigation
- Version navigation
- Artifact search and filter

**Required Verification Evidence**:
- All artifact types display correctly (~70 tests)
- References navigable between artifacts
- Version history browsable
- Chain visualization shows correct connections

**Architecture Invariant Checks**:
- INV-3: Artifacts displayed with stable identity
- INV-5: Version navigation shows currency
- INV-6: References displayed as navigable links
- INV-14: All artifact data retrievable and displayed

---

### Gate 15: Patch Review and Context Capture Complete

**Required Artifacts**:
- Diff view for patch review
- Per-file and per-hunk accept/reject
- Patch application with confirmation
- Workspace context capture

**Required Verification Evidence**:
- Patch review workflow complete (~58 tests)
- Diff view shows correct changes
- Accept/reject controls work at file and hunk level
- Context capture respects size limits and exclusions
- Binary files excluded

**Architecture Invariant Checks**:
- INV-2: Workspace context captured as structured data
- INV-10: Extension presents changes; user decides; service applies nothing automatically
- INV-12: Size limits enforced; binary files excluded

---

## 6. New and Modified Files

### New Package

| Package | Path | Purpose |
|---------|------|---------|
| `apps/extension` | `apps/extension/` | VS Code extension |

### New Files in `apps/extension/`

| File | Purpose | Phase |
|------|---------|-------|
| `package.json` | Extension manifest with VS Code contributions | 11 |
| `tsconfig.json` | TypeScript configuration | 11 |
| `webpack.config.js` | Extension bundling | 11 |
| `vitest.config.ts` | Test configuration | 11 |
| `.vscodeignore` | Files excluded from extension package | 11 |
| `src/extension.ts` | Entry point with activate/deactivate | 11 |
| `src/client/service-client.ts` | HTTP + SSE client for service communication | 11 |
| `src/client/service-client.test.ts` | Client tests | 11 |
| `src/config/config-manager.ts` | Configuration management | 11 |
| `src/config/config-manager.test.ts` | Config tests | 11 |
| `src/status/status-bar.ts` | Status bar item management | 11 |
| `src/status/status-bar.test.ts` | Status bar tests | 11 |
| `src/test/mocks.ts` | VS Code API mocks for testing | 11 |
| `src/test/fixtures.ts` | Session and artifact test fixtures | 11 |
| `src/views/session-tree-provider.ts` | Session sidebar tree view | 12 |
| `src/views/session-tree-provider.test.ts` | Tree view tests | 12 |
| `src/views/session-detail.ts` | Session detail webview | 12 |
| `src/views/session-detail.test.ts` | Session detail tests | 12 |
| `src/views/session-timeline.ts` | Session timeline component | 12 |
| `src/views/session-timeline.test.ts` | Timeline tests | 12 |
| `src/views/orchestration-input.ts` | Orchestration request form webview | 13 |
| `src/views/orchestration-input.test.ts` | Input form tests | 13 |
| `src/views/orchestration-progress.ts` | Progress display webview | 13 |
| `src/views/orchestration-progress.test.ts` | Progress tests | 13 |
| `src/views/orchestration-result.ts` | Completion/failure result view | 13 |
| `src/views/orchestration-result.test.ts` | Result view tests | 13 |
| `src/views/artifact-base.ts` | Base artifact webview class | 14 |
| `src/views/artifact-base.test.ts` | Base tests | 14 |
| `src/views/plan-viewer.ts` | Plan artifact viewer | 14 |
| `src/views/plan-viewer.test.ts` | Plan viewer tests | 14 |
| `src/views/critique-viewer.ts` | Critique artifact viewer | 14 |
| `src/views/critique-viewer.test.ts` | Critique viewer tests | 14 |
| `src/views/decision-viewer.ts` | Decision artifact viewer | 14 |
| `src/views/decision-viewer.test.ts` | Decision viewer tests | 14 |
| `src/views/patch-viewer.ts` | Patch artifact viewer | 14 |
| `src/views/patch-viewer.test.ts` | Patch viewer tests | 14 |
| `src/views/chain-visualization.ts` | Causal chain display | 14 |
| `src/views/chain-visualization.test.ts` | Chain tests | 14 |
| `src/views/patch-review.ts` | Patch review panel | 15 |
| `src/views/patch-review.test.ts` | Review panel tests | 15 |
| `src/context/file-discovery.ts` | Workspace file discovery | 15 |
| `src/context/file-discovery.test.ts` | Discovery tests | 15 |
| `src/context/content-reader.ts` | File content reading | 15 |
| `src/context/content-reader.test.ts` | Content reader tests | 15 |
| `src/context/editor-context.ts` | Active editor context capture | 15 |
| `src/context/editor-context.test.ts` | Editor context tests | 15 |
| `src/context/assembler.ts` | Context assembly | 15 |
| `src/context/assembler.test.ts` | Assembler tests | 15 |
| `src/styles/` | CSS for webview panels | 14 |
| `media/` | Icons and static assets | 11 |

---

## 7. Architecture Invariant Coverage

| Invariant | How Exercised in M3 | Primary Phases |
|-----------|---------------------|----------------|
| INV-1 | Extension validates orchestration request structure before submission | 13 |
| INV-2 | Workspace context captured as structured data; editor context included | 13, 15 |
| INV-3 | Artifacts displayed with stable identity (artifactId, type badge) | 14 |
| INV-5 | Version navigation shows all versions with explicit currency | 14 |
| INV-6 | Artifact references displayed as navigable links; causal chain visualization | 14 |
| INV-7 | Sessions shown as artifact containers; artifacts grouped by session | 12, 14 |
| INV-8 | Closed sessions visually distinct; mutation actions disabled | 12 |
| INV-9 | Sessions are protocol constructs — no user identity in session UI | 12 |
| INV-10 | Extension delegates all logic to service; presents information and relays decisions | 11, 12, 13, 15 |
| INV-12 | Client validates response shapes; file size limits enforced; binary files excluded | 11, 15 |
| INV-13 | Extension does not access storage; all data via service API | 11 |
| INV-14 | All session and artifact data retrievable and displayed | 11, 12, 14 |

---

## 8. New Dependencies

| Dependency | Purpose | Phase | Scope |
|------------|---------|-------|-------|
| `@anthropic-ai/sdk` | Not used — extension does not call providers | — | — |
| `@vscode/test-electron` | VS Code extension integration testing | 11 | `apps/extension` (devDep) |
| `webpack` or `esbuild` | Extension bundling | 11 | `apps/extension` (devDep) |

The extension depends on `@ai-collab/protocol` at compile time for type definitions. It does not depend on `apps/service/` or `@ai-collab/prompts`.

---

## 9. Risk Assessment

### Risk: Webview State Management

**Description**: Webview panels lose state when hidden and re-shown. Complex artifact viewers may need to re-fetch and re-render data.

**Mitigation**: Use `retainContextWhenHidden` option for critical webviews (orchestration progress). For artifact viewers, re-fetch data on reveal — the service is the source of truth. Cache recently viewed artifacts in memory with short TTL.

### Risk: SSE Reliability in VS Code

**Description**: VS Code's extension host may not handle long-lived SSE connections reliably, especially during sleep/wake or network changes.

**Mitigation**: Implement SSE reconnection logic in the service client. On disconnect, show "Reconnecting..." status. If orchestration was in progress, poll for completion status via sync endpoint. Provide sync fallback for environments where SSE is unreliable.

### Risk: Extension Size and Load Time

**Description**: Including protocol package and dependencies may bloat extension size and slow activation.

**Mitigation**: Use webpack/esbuild to bundle extension with tree-shaking. Protocol package is already small (schemas only). Lazy-load webview code on demand. Target < 1MB bundle size.

### Risk: Workspace Context Size

**Description**: Large workspaces may produce context that exceeds model context windows or causes slow extension performance.

**Mitigation**: File discovery respects exclusion patterns. File content reading enforces per-file size limits. Context assembly enforces total size limit. Context size preview warns users before submission.

### Risk: Patch Application Errors

**Description**: Patch hunks may not apply cleanly if workspace files have changed since the patch was generated.

**Mitigation**: Before application, verify file content matches expected state. If mismatch detected, show warning with diff. Allow user to proceed with force-apply or cancel. All changes via `WorkspaceEdit` are atomic and undoable.

---

## 10. WBS Summary

| Phase | Capabilities | Work Packages | Estimated Tests |
|-------|-------------|---------------|-----------------|
| 11 | 11.1, 11.2, 11.3, 11.4 | 14 | ~55 |
| 12 | 12.1, 12.2, 12.3, 12.4 | 10 | ~48 |
| 13 | 13.1, 13.2, 13.3, 13.4 | 12 | ~62 |
| 14 | 14.1, 14.2, 14.3, 14.4 | 13 | ~70 |
| 15 | 15.1, 15.2, 15.3 | 13 | ~58 |
| **Total** | **20 capabilities** | **62 work packages** | **~293 tests** |

---

## Document References

| Document | Path | Relationship |
|----------|------|--------------|
| Development Plan | `Docs/05-Development/Dev-Plans/dev-plan-ms001.md` | Parent plan |
| Milestone 2 | `Docs/05-Development/Dev-Plans/dev-plan-ms002-orchestration-engine.md` | Predecessor milestone |
| Work Breakdown Structure (M1) | `Docs/05-Development/wbs-ms001.md` | Original WBS; M3 numbering continues from Phase 11 |
| Architecture Invariants | `Docs/03-Architecture/01-architecture-invariants.md` | Non-negotiable constraints |
| System Architecture | `Docs/03-Architecture/02-system-architecture.md` | Component responsibilities (§3.1 for extension) |
| API Boundaries | `Docs/03-Architecture/05-api-boundaries.md` | Boundary rules |
| Protocol Index | `Docs/04-Protocol/00-protocol-index.md` | Protocol governance |
| API Contract | `Docs/04-Protocol/02-api-contract-spec-v1.md` | API specification |
| Implementation Status | `Docs/05-Development/implementation-status.md` | Status tracker |

---

*This milestone document is a planning artifact. It defines what will be built and in what sequence, constrained by architecture and justified by requirements. Changes to this plan require compliance with Architecture Invariants. Implementation status is tracked in `implementation-status.md`.*
