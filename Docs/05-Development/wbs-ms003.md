# Work Breakdown Structure — Milestone 3

| | |
|------------|----------------------------------------------|
| **Project** | AI Code Collaboration Tool |
| **Purpose** | Executable work package decomposition of dev-plan-ms003-vscode-ext.md |
| **Status** | Planning |
| **Authority** | Derived from dev-plan-ms003-vscode-ext.md; constrained by RTM and Architecture Invariants |
| **Predecessor** | WBS Milestone 2 (Phases 6–10) — 88/88 complete, ~479 tests, 0 TS errors |

---

## 1. WBS Overview

### Scope

This Work Breakdown Structure decomposes the Milestone 3 development plan into executable work packages. Each work package represents a discrete unit of work with defined outputs, verification hooks, and traceability to requirements.

### How to Use This Document

This WBS is used to:

- Identify discrete work units for planning and assignment
- Verify that all Milestone 3 scope is covered by work packages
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

The WBS uses a three-level hierarchical numbering system, continuing from Milestone 2:

**Level 1 (X.0)**: Development phase alignment. Phases 11–15 correspond to phases defined in dev-plan-ms003-vscode-ext.md.

**Level 2 (X.Y)**: Capability grouping within a phase. Groups related work packages by functional area or concern.

**Level 3 (X.Y.Z)**: Work package. The smallest tracked unit of work. All execution tracking occurs at Level 3.

### Numbering Conventions

- Level 1 numbers continue from Milestone 2: Phase 11 through Phase 15
- Level 2 numbers are phase.group (e.g., 11.1, 11.2)
- Level 3 numbers are phase.group.package (e.g., 11.1.1, 11.1.2)
- Cross-cutting work for M3 uses Level 1 identifier 0.M3

### Tracking Rule

Level 3 is the smallest tracked unit. Work below Level 3 is implementation detail and is not tracked in this WBS.

---

## 3. WBS by Development Phase

---

### Phase 11: Extension Foundation

**Phase Objective**: Establish the VS Code extension scaffold with command registration, API client foundation, configuration management, and testing infrastructure.

**Entry Criteria Summary**: Milestone 2 complete (88/88 WBS items, orchestration engine operational). VS Code extension API reviewed. Extension architecture decisions documented.

**Exit Criteria Summary**: Extension package compiles and activates in VS Code. HTTP client connects to service endpoints. Configuration reads user settings. Test utilities operational. All foundation components pass unit tests.

#### 11.1 Extension Scaffold

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria | Est (days) |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|-----------|
| 11.1.1 | Extension Package Setup | Create `apps/vscode-ext/` with `package.json` (VS Code extension manifest), `tsconfig.json`, extension dependencies (@vscode/vscode-languageserver-protocol, axios for HTTP client). Configure workspace references. Define extension activation events. | Extension package scaffold; `package.json` with VS Code metadata | INV-1, NFR-3 | M2 complete | Package compiles; VS Code recognizes as valid extension | 1 |
| 11.1.2 | Extension Entry Point | Implement `extension.ts` with `activate()` and `deactivate()` lifecycle hooks. Initialize extension context, register disposables. Log activation/deactivation events. | `extension.ts` with lifecycle hooks | INV-1, NFR-3 | 11.1.1 | Extension activates without error; lifecycle logs emitted | 0.5 |
| 11.1.3 | Command Registration | Register extension commands: `ai-collab.createSession`, `ai-collab.startOrchestration`, `ai-collab.viewArtifact`, `ai-collab.applyPatch`. Commands initially no-op with notification placeholders. | Command registration in `activate()`; command handler stubs | INV-10, NFR-3 | 11.1.2 | Commands appear in VS Code command palette; invocation triggers handler | 1 |
| 11.1.4 | Status Bar Integration | Create status bar item showing connection status to orchestration service. States: "Connected", "Disconnected", "Connecting". Item clickable to show connection details. | Status bar component; connection status display | NFR-3 | 11.1.2 | Status bar item visible; click action opens output channel | 1 |

#### 11.2 API Client Foundation

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria | Est (days) |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|-----------|
| 11.2.1 | HTTP Client Foundation | Implement HTTP client wrapper using axios. Configure base URL from settings. Set timeout (default 30s). Add request/response interceptors for logging. Return typed responses. | `http-client.ts`; `HttpClient` class | INV-10, NFR-2 | 11.1.1 | HTTP client tests with mocked server | 1.5 |
| 11.2.2 | Session API Client | Implement client methods for session endpoints: `createSession()`, `getSession()`, `listSessions()`, `closeSession()`. Map responses to TypeScript types imported from `@ai-collab/protocol`. | `session-client.ts`; session methods | INV-10, INV-14 | 11.2.1 | Session client tests with fixtures | 1.5 |
| 11.2.3 | Artifact API Client | Implement client methods for artifact endpoints: `getArtifact()`, `getArtifactVersion()`, `listSessionArtifacts()`. Parse discriminated union responses. | `artifact-client.ts`; artifact methods | INV-10, INV-14 | 11.2.1 | Artifact client tests with fixtures | 1.5 |
| 11.2.4 | Orchestration API Client | Implement client for orchestration endpoints: `startOrchestration()` (SSE), `startOrchestrationSync()`. SSE client handles `EventSource`, reconnection, event parsing. Emit typed progress events. | `orchestration-client.ts`; SSE handling | INV-10, NFR-2 | 11.2.1 | Orchestration client tests; SSE event parsing tests | 2.5 |
| 11.2.5 | Client Error Handling | Implement error handling for all API clients. Parse `ErrEnvelope` responses. Map HTTP status codes to user-friendly messages. Retry logic for transient network errors (3 retries with exponential backoff). | Error handling in all clients; `ApiError` type | INV-12, TR-7.2 | 11.2.4 | Error handling tests; retry tests | 1.5 |
| 11.2.6 | Connection Health Check | Implement connection health check using orchestration service health endpoint. Check runs on extension activation and periodically (every 60s). Update status bar on connectivity change. | `health-check.ts`; connection probe | NFR-2 | 11.2.1, 11.1.4 | Health check tests; status bar update tests | 1 |

#### 11.3 Configuration Management

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria | Est (days) |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|-----------|
| 11.3.1 | Extension Settings | Define extension configuration schema in `package.json`: `ai-collab.serviceUrl` (string, default "http://localhost:3000"), `ai-collab.timeout` (number, default 30000), `ai-collab.autoRefresh` (boolean, default true), `ai-collab.maxContextFiles` (number, default 20). | Configuration schema in `package.json` | INV-1, NFR-3 | 11.1.1 | Settings appear in VS Code settings UI | 0.5 |
| 11.3.2 | Configuration Manager | Implement configuration manager that reads VS Code settings, provides typed access, emits change events. Handle configuration updates without restart where possible. | `config-manager.ts`; `ConfigManager` class | INV-1, NFR-3 | 11.3.1 | Config manager tests; change event tests | 1 |

#### 11.4 Testing Infrastructure

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria | Est (days) |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|-----------|
| 11.4.1 | Test Utilities | Create VS Code extension test utilities: mock extension context, mock configuration, mock output channel, fixture helpers for API responses. | `test-utils.ts`; mock factories | INV-1 | 11.1.2 | Test utilities compile; used in other tests | 1.5 |
| 11.4.2 | Integration Test Setup | Configure VS Code extension integration tests using `@vscode/test-electron`. Create test workspace. Setup/teardown for local test service instance. | Integration test configuration; test workspace | INV-1 | 11.4.1 | Integration tests run in CI | 1.5 |

**Phase 11: 14 work packages | Est: 17 days**

---

### Phase 12: Session Management UI

**Phase Objective**: Implement UI for session lifecycle: create sessions, view session details, list artifacts, display session state, handle session errors.

**Entry Criteria Summary**: Phase 11 complete (Extension foundation operational). Session API client tested and functional.

**Exit Criteria Summary**: Session tree view displays active sessions. Session creation command operational. Session detail webview shows artifacts and timeline. Session state changes reflected in UI. Error states displayed clearly.

#### 12.1 Session List View

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria | Est (days) |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|-----------|
| 12.1.1 | Session Tree View Provider | Implement `TreeDataProvider` for sessions. Display session list with: session ID (truncated), creation time, state, artifact count. Group by state: Active, Closed. | `session-tree-provider.ts`; tree view registration | NFR-3, INV-14 | 11.2.2 | Tree view appears in VS Code sidebar; sessions listed | 2 |
| 12.1.2 | Session Data Refresh | Implement session list refresh: manual via command, automatic on interval (configurable, default 30s if `autoRefresh` enabled), automatic after session operations. | Refresh logic in tree provider | NFR-2, NFR-3 | 12.1.1 | Refresh command works; auto-refresh updates tree | 1 |
| 12.1.3 | Session Creation Action | Implement session creation flow: command opens input box for optional session metadata, calls API client, refreshes session list, shows success notification, opens session detail view. | Session creation command handler | FR-1, INV-10 | 12.1.1, 11.2.2 | Command creates session; new session appears in tree | 1.5 |

#### 12.2 Session Detail View

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria | Est (days) |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|-----------|
| 12.2.1 | Session Detail Webview | Create webview panel for session details. Display: session ID, creation time, state, metadata, close button. Use VS Code webview API with HTML/CSS. | `session-detail-view.ts`; webview HTML template | NFR-3, INV-14 | 12.1.1 | Clicking session in tree opens detail view | 2.5 |
| 12.2.2 | Session Artifact List | Add artifact list to session detail webview. For each artifact: type icon, ID (truncated), created timestamp, version, clickable to open artifact viewer. | Artifact list component in webview | FR-9, INV-14 | 12.2.1, 11.2.3 | Artifacts listed; clicking artifact opens viewer (placeholder) | 2 |
| 12.2.3 | Session Timeline View | Add chronological timeline to session webview showing: session created, artifacts created, orchestrations started/completed. Timeline entries include timestamp and description. | Timeline component in webview | NFR-3, INV-14 | 12.2.1 | Timeline displays session events in order | 2 |

#### 12.3 Session State Management

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria | Est (days) |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|-----------|
| 12.3.1 | Session State Display | Display session state badges in tree view and detail view. States: Active (green), Closed (gray). State changes update UI immediately. | State badge rendering | INV-14, NFR-3 | 12.1.1, 12.2.1 | State badges visible; color-coded correctly | 1 |
| 12.3.2 | Session Context Menu | Add context menu to session tree items: "View Details", "Start Orchestration", "Close Session", "Copy Session ID". | Context menu registration; menu item handlers | NFR-3, INV-10 | 12.1.1 | Right-click session shows menu; menu items trigger actions | 1.5 |
| 12.3.3 | Session State Notifications | Show notifications for session lifecycle events: session created, session closed, orchestration completed for session. Notifications link to relevant views. | Notification logic | NFR-3 | 12.1.3, 12.3.2 | Notifications appear on session events | 1 |

#### 12.4 Error Handling

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria | Est (days) |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|-----------|
| 12.4.1 | Session API Error Display | Display user-friendly error messages for session API failures: network errors, validation errors, server errors. Show error in detail view and as notification. Include retry action where appropriate. | Error display in session views | INV-12, TR-7.2, NFR-3 | 12.2.1 | API errors displayed; retry action works | 1.5 |
| 12.4.2 | Offline Mode Indication | When service is unreachable, show "Offline" in status bar and session tree view. Disable actions requiring API. Show reconnection notification when service available again. | Offline state handling | NFR-2, NFR-3 | 11.2.6, 12.1.1 | Offline state shown; actions disabled; reconnect notification works | 1 |

**Phase 12: 11 work packages | Est: 17.5 days**

---

### Phase 13: Orchestration UI

**Phase Objective**: Implement UI for orchestration workflows: submit orchestration requests, display real-time progress via SSE, show completion/failure states, support cancellation and re-orchestration.

**Entry Criteria Summary**: Phase 12 complete (Session UI operational). Orchestration API client tested and functional.

**Exit Criteria Summary**: Orchestration request form submits to service. Progress webview streams SSE events. Step-by-step progress displayed. Completion view shows artifacts. Partial failure handled gracefully. Cancellation works. Flow history queryable.

#### 13.1 Orchestration Request

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria | Est (days) |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|-----------|
| 13.1.1 | Orchestration Request Form | Create webview form for orchestration input: problem description (required textarea), workspace context selection (file picker showing selected files), model configuration (provider selection, temperature slider, max tokens input), idempotency key (optional). Form validation before submission. | `orchestration-form-view.ts`; form HTML/CSS | FR-4, INV-1, NFR-3 | 12.2.1 | Form displays; validation works; can submit | 3 |
| 13.1.2 | Workspace Context Preview | Add workspace context preview to form: list selected files, show total size, indicate if truncation will occur, allow file deselection. Context assembly uses active editor files, open files, and user-selected files (max from settings). | Context preview component | FR-4, INV-2, NFR-3 | 13.1.1 | Context preview shows files; size displayed; deselection works | 2 |
| 13.1.3 | Orchestration Submission | Implement form submission: assemble `OrchestrationRequest`, call API client, open progress view, handle submission errors (validation, network, session not found). | Submission handler | FR-4, INV-10, INV-12 | 13.1.1, 11.2.4 | Submission triggers orchestration; progress view opens | 1.5 |

#### 13.2 Progress Display

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria | Est (days) |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|-----------|
| 13.2.1 | Progress Webview | Create progress webview displaying orchestration flow state: flow ID, current step, progress bar, step list with statuses (pending/running/completed/failed/skipped). Real-time updates via SSE. | `orchestration-progress-view.ts`; progress HTML/CSS | NFR-2, NFR-3 | 13.1.3 | Progress view opens; displays flow info | 2.5 |
| 13.2.2 | SSE Event Handling | Connect progress webview to SSE event stream from orchestration client. Handle event types: `flow.started`, `step.started`, `step.progress`, `step.completed`, `step.failed`, `flow.completed`, `flow.failed`. Update UI for each event. | SSE event handlers in progress view | INV-10, NFR-2 | 13.2.1, 11.2.4 | SSE events update progress view in real-time | 2 |
| 13.2.3 | Step Detail Expansion | Add expandable detail sections for each step in progress view: artifact type, provider used, token usage, timing, error details (if failed). Initially collapsed; expand on click. | Step detail component | NFR-3, INV-14 | 13.2.2 | Step details expandable; show relevant data | 2 |
| 13.2.4 | Progress Notifications | Show notifications for orchestration milestones: flow started, flow completed, flow failed. Notifications link to progress view or completion view. | Notification logic | NFR-3 | 13.2.2 | Notifications appear on milestones | 1 |

#### 13.3 Completion and Error Handling

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria | Est (days) |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|-----------|
| 13.3.1 | Flow Completion View | Display completion summary: success badge, list of produced artifacts (clickable), total tokens used, total time, link to session view. Replace progress view with completion view on `flow.completed`. | Completion view component | FR-4, INV-14, NFR-3 | 13.2.2 | Completion view shows on success; artifacts listed | 2 |
| 13.3.2 | Partial Failure View | Display partial failure summary: warning badge, completed artifacts (clickable), failed steps with error messages, option to retry failed steps or cancel remaining. Show which downstream steps were skipped. | Partial failure view component | INV-12, NFR-3 | 13.2.2 | Partial failure view shows; error details visible | 2.5 |
| 13.3.3 | Flow Cancellation | Add cancellation button to progress view. On click: confirm dialog, call cancellation (via closing SSE connection per disconnect policy), update progress view to show cancellation in progress, display cancelled state when confirmed. | Cancellation handler | INV-12, NFR-3 | 13.2.1 | Cancellation button works; flow cancels gracefully | 1.5 |
| 13.3.4 | Error Recovery Guidance | For each error category (provider unavailable, validation error, timeout, budget exceeded), display context-specific recovery guidance: "Check provider credentials", "Simplify problem description", "Reduce context size", etc. | Error guidance messages | INV-12, NFR-3 | 13.3.2 | Error messages include actionable guidance | 1 |

#### 13.4 Flow History

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria | Est (days) |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|-----------|
| 13.4.1 | Flow History in Session View | Add flow history section to session detail webview: list past orchestration flows with flow ID, start time, status (completed/partial/failed/cancelled), link to view flow result. | Flow history component | INV-14, NFR-3 | 12.2.1 | Flow history listed in session view | 2 |
| 13.4.2 | Re-orchestration Support | Add "Re-run" action to flow history items. Re-run opens orchestration form pre-filled with previous request (problem description, context, config). User can edit before submission. New idempotency key generated. | Re-orchestration handler | FR-4, NFR-3 | 13.4.1, 13.1.1 | Re-run opens form with previous data | 1.5 |

**Phase 13: 12 work packages | Est: 23.5 days**

---

### Phase 14: Artifact Display

**Phase Objective**: Implement artifact viewers for all artifact types (Plan, Critique, Decision, Patch), artifact reference navigation, version navigation, causal chain visualization, and artifact search/filter.

**Entry Criteria Summary**: Phase 12 complete (Session UI operational). Artifact API client tested and functional.

**Exit Criteria Summary**: Each artifact type has a dedicated viewer. References clickable for navigation. Version history navigable. Causal chain visualized. Artifact filtering operational.

#### 14.1 Artifact Viewer Foundation

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria | Est (days) |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|-----------|
| 14.1.1 | Artifact Webview Base | Create base artifact webview component. Common elements: artifact header, metadata sidebar, content area. Use VS Code webview API. Support artifact type discrimination for content rendering. | `artifact-viewer-base.ts`; base HTML/CSS | NFR-3, INV-1 | 11.2.3 | Base viewer opens for any artifact | 2.5 |
| 14.1.2 | Artifact Header Component | Implement artifact header showing: artifact type icon, artifact ID (full, with copy button), creation timestamp, version badge, author/source (if available). Consistent across all artifact types. | Header component in webview | NFR-3, INV-14 | 14.1.1 | Header displays for all artifact types | 1.5 |
| 14.1.3 | Reference Link Component | Implement clickable reference links for artifact fields like `target`, `appliesTo`, `considered`. Clicking reference opens the referenced artifact viewer. Handle missing references gracefully (show ID with "not found" indicator). | Reference link component | FR-9, INV-6, NFR-3 | 14.1.1 | References clickable; navigation works | 2 |
| 14.1.4 | Version Navigation | Add version navigation controls: version dropdown showing all versions of current artifact, "Previous"/"Next" buttons. Selecting version loads that version in viewer. Show version diff indicator (changes from previous version). | Version navigation component | INV-4, INV-5, NFR-3 | 14.1.1, 11.2.3 | Version dropdown populated; navigation works | 2 |

#### 14.2 Artifact Type Viewers

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria | Est (days) |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|-----------|
| 14.2.1 | Plan Artifact Viewer | Implement Plan artifact content rendering: display title, description, tasks (with task details: title, description, dependencies, acceptance criteria), success criteria, constraints. Format as structured outline. | Plan viewer component | FR-4, INV-1, NFR-3 | 14.1.1 | Plan artifacts display with all fields | 2 |
| 14.2.2 | Critique Artifact Viewer | Implement Critique artifact content rendering: display target reference (clickable), findings list (category, severity, location, description, suggestion), overall assessment. Color-code severity (high=red, medium=yellow, low=blue). | Critique viewer component | FR-5, INV-1, NFR-3 | 14.1.1, 14.1.3 | Critique artifacts display with findings; severity color-coded | 2 |
| 14.2.3 | Decision Artifact Viewer | Implement Decision artifact content rendering: display rationale, choice description, considered artifacts (clickable references), impact assessment, risks. | Decision viewer component | FR-6, INV-1, NFR-3 | 14.1.1, 14.1.3 | Decision artifacts display with rationale and references | 2 |
| 14.2.4 | Patch Artifact Viewer | Implement Patch artifact content rendering: display appliesTo reference (clickable), summary, target files list. For each file: path, language, hunks (with oldRange, newRange, diff preview). Integrate with diff view (Phase 15). | Patch viewer component | FR-4, INV-1, NFR-3 | 14.1.1, 14.1.3 | Patch artifacts display with file and hunk details | 2.5 |

#### 14.3 Causal Chain Navigation

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria | Est (days) |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|-----------|
| 14.3.1 | Chain Visualization | Implement causal chain visualization in artifact viewer: display chain as horizontal flow diagram (Plan → Critique → Decision → Patch) with current artifact highlighted. Nodes clickable to navigate chain. | Chain visualization component | FR-9, INV-6, NFR-3 | 14.1.3 | Chain diagram displays; shows artifact relationships | 3 |
| 14.3.2 | Chain Navigation | Add "Next in Chain" / "Previous in Chain" navigation buttons. Buttons follow causal references: Plan → Critique (via target), Critique → Decision (via considered), Decision → Patch (via appliesTo). Disabled if no reference exists. | Chain navigation buttons | FR-9, INV-6, NFR-3 | 14.3.1 | Chain navigation buttons work; traverse references | 1.5 |
| 14.3.3 | Cross-Version Chain Resolution | When navigating chain, resolve references across versions: if current artifact is version 2+, navigate to artifacts referenced by this version (not base version). Handle version branches (if Decision v2 references Critique v1, navigation follows v2's references). | Cross-version reference resolution | INV-4, INV-5, INV-6 | 14.3.2, 14.1.4 | Cross-version chain navigation correct | 2 |

#### 14.4 Artifact Search and Filter

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria | Est (days) |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|-----------|
| 14.4.1 | Artifact Type Filter | Add artifact type filter to session artifact list: checkboxes for Plan, Critique, Decision, Patch. Filter updates list in real-time. Persist filter state in workspace state. | Filter component in session view | NFR-3, INV-14 | 12.2.2 | Filter works; artifact list updates | 1.5 |
| 14.4.2 | Artifact Quick Open | Implement artifact quick open command: opens VS Code quick pick showing all artifacts in session with artifact type icon, ID, and creation time. Selecting artifact opens viewer. Supports fuzzy search by ID. | Quick open command handler | NFR-3, INV-14 | 14.1.1 | Quick open command works; search functional | 2 |

**Phase 14: 13 work packages | Est: 27 days**

---

### Phase 15: Patch Review and Context Capture

**Phase Objective**: Implement patch application workflow: display diffs, review per-file or per-hunk, preview changes, apply patches to workspace. Implement workspace context capture: discover files, read content, assemble context, respect size limits.

**Entry Criteria Summary**: Phase 14 complete (Artifact viewers operational). Patch artifact viewer displays hunks.

**Exit Criteria Summary**: Patch diff view integrated. Patch review panel with accept/reject per file or hunk. Patch application applies changes to workspace files. Context capture discovers workspace files, reads content, respects size limits. Context size displayed in orchestration form.

#### 15.1 Patch Review and Application

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria | Est (days) |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|-----------|
| 15.1.1 | Diff View Integration | Integrate VS Code diff view for patch hunks. For each hunk: show side-by-side diff (old content vs new content). Use VS Code TextDocument API to create virtual documents for diff display. | Diff view integration | NFR-3 | 14.2.4 | Diff view opens for patch hunks | 2.5 |
| 15.1.2 | Patch Review Panel | Create patch review panel: list all files in patch, show file status (pending/accepted/rejected), file-level accept/reject buttons, hunk-level accept/reject (expand file to see hunks). Selection state persisted. | `patch-review-panel.ts`; review UI | FR-4, NFR-3 | 15.1.1 | Review panel displays; accept/reject buttons work | 3 |
| 15.1.3 | Per-File Accept/Reject | Implement per-file accept/reject: accepting file marks all hunks in file for application; rejecting file skips entire file. Toggle state reflected in UI. | File-level selection logic | FR-4, NFR-3 | 15.1.2 | File accept/reject works; hunks updated | 1.5 |
| 15.1.4 | Per-Hunk Accept/Reject | Implement per-hunk accept/reject: user can accept/reject individual hunks within a file. Hunk selection independent of file selection (file accepted but hunk rejected = apply only accepted hunks). | Hunk-level selection logic | FR-4, NFR-3 | 15.1.2 | Hunk accept/reject works independently | 2 |
| 15.1.5 | Patch Application Preview | Add preview mode: show which files will be modified, what changes will be applied, and which hunks are selected. Preview does not modify workspace; preview is read-only. | Preview component | NFR-3 | 15.1.4 | Preview shows intended changes without applying | 2 |
| 15.1.6 | Patch Application | Implement patch application: read workspace files, apply accepted hunks using hunk ranges, write modified files back to workspace. Handle conflicts (file modified since patch created): show conflict warning, allow user to abort or force apply. Create backup before application (optional via setting). | Patch application logic | FR-4, INV-12, NFR-3 | 15.1.5 | Patch application modifies workspace files; conflicts detected | 3.5 |

#### 15.2 Workspace Context Capture

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria | Est (days) |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|-----------|
| 15.2.1 | File Discovery | Implement file discovery for workspace context: use VS Code workspace API to list files, respect `.gitignore` and VS Code exclude patterns, filter by file type (code files only, configurable extensions), limit to `maxContextFiles` from settings. | `context-capture.ts`; file discovery function | INV-2, NFR-3 | 11.3.2 | File discovery returns workspace files; respects exclusions | 2 |
| 15.2.2 | File Content Reading | Implement file content reading: read discovered files using VS Code file system API, handle large files (skip if > 1MB), handle binary files (skip), handle encoding errors (skip with warning). | Content reading function | INV-2, INV-12, NFR-3 | 15.2.1 | Content reading returns file contents; large/binary files skipped | 1.5 |
| 15.2.3 | Active Editor Context | Capture active editor context: include currently open files in editor, include active cursor position and selection if present. Active files prioritized in context (included first). | Active editor context function | INV-2, NFR-3 | 11.1.2 | Active editor files captured; cursor position included | 1.5 |
| 15.2.4 | Context Assembly | Assemble complete workspace context: combine discovered files, active editor files (deduplicated), apply size limits (total context size from protocol), truncate if necessary (truncation order: oldest non-active files first). Format context as JSON with file path, language, content. | Context assembly function | INV-2, INV-12, NFR-3 | 15.2.2, 15.2.3 | Context assembly produces valid context object; size limited | 2 |
| 15.2.5 | Context Size Display | Display context size in orchestration form: show file count, total character count, indicate if at size limit. Update in real-time as files selected/deselected. | Context size display component | NFR-3 | 13.1.2, 15.2.4 | Context size displayed and updates correctly | 1 |

#### 15.3 Context Capture Configuration

| WBS ID | Work Package Name | Description | Primary Outputs | RTM Links | Dependencies | Verification Evidence | Completion Criteria | Est (days) |
|--------|-------------------|-------------|-----------------|-----------|--------------|----------------------|---------------------|-----------|
| 15.3.1 | Context Capture Settings | Add extension settings for context capture: `ai-collab.context.maxFiles` (number, default 20), `ai-collab.context.maxFileSize` (number KB, default 1024), `ai-collab.context.includeExtensions` (string array, default common code extensions), `ai-collab.context.excludePatterns` (string array, additional exclude globs). | Settings in `package.json` | INV-1, NFR-3 | 11.3.1 | Settings appear in VS Code settings UI | 0.5 |
| 15.3.2 | Context Capture Error Handling | Handle context capture errors: file read errors (permission denied, file not found), encoding errors, timeout (if discovery takes > 10s). Show warnings in output channel. Continue with partial context if some files fail. | Error handling in context capture | INV-12, NFR-3 | 15.2.2 | Errors logged; partial context returned on failure | 1.5 |

**Phase 15: 12 work packages | Est: 24.5 days**

---

## 4. WBS Summary

| Phase | Name | Capabilities | Work Packages | Estimated Days | Estimated Tests |
|-------|------|-------------|---------------|----------------|-----------------|
| 11 | Extension Foundation | 11.1, 11.2, 11.3, 11.4 | 14 | 17 | ~95 |
| 12 | Session Management UI | 12.1, 12.2, 12.3, 12.4 | 11 | 17.5 | ~75 |
| 13 | Orchestration UI | 13.1, 13.2, 13.3, 13.4 | 12 | 23.5 | ~85 |
| 14 | Artifact Display | 14.1, 14.2, 14.3, 14.4 | 13 | 27 | ~90 |
| 15 | Patch Review and Context Capture | 15.1, 15.2, 15.3 | 12 | 24.5 | ~80 |
| **Total** | | **19 capabilities** | **62 work packages** | **109.5 days** | **~425 tests** |

---

## 5. WBS Quality Gates

Quality gates are checklists applied at the end of each phase to verify completion before proceeding.

### Gate 11: Extension Foundation Complete

**Required Artifacts**:
- Extension package compiles and activates in VS Code
- HTTP client configured and tested
- Session, Artifact, and Orchestration API clients implemented
- Configuration manager reads VS Code settings
- Test utilities operational
- Health check monitors service connection

**Required Verification Evidence**:
- Extension activates without errors in VS Code
- All API client tests pass (~65 new)
- Commands registered and appear in command palette
- Status bar shows connection status
- Configuration changes reflected without restart
- Integration tests run in CI

**Architecture Invariant Checks**:
- INV-1: All API types derived from protocol schemas
- INV-10: Extension orchestrates API calls; does not decide
- INV-12: Client validates configuration before use
- NFR-3: Extension follows VS Code UX patterns

---

### Gate 12: Session Management UI Complete

**Required Artifacts**:
- Session tree view displays sessions
- Session creation command operational
- Session detail webview implemented
- Session timeline shows events
- Session state changes reflected in UI
- Error states displayed clearly

**Required Verification Evidence**:
- All Session UI tests pass (~75 new)
- Session list refreshes automatically and manually
- Session creation flow works end-to-end
- Session artifacts listed and clickable
- Offline mode indication works
- Context menu actions functional

**Architecture Invariant Checks**:
- INV-10: UI calls service API; does not manage session state directly
- INV-12: API errors displayed with context
- INV-14: Session data retrieved via API
- NFR-3: UI consistent with VS Code design patterns

---

### Gate 13: Orchestration UI Complete

**Required Artifacts**:
- Orchestration request form with validation
- Progress webview with SSE integration
- Completion and partial failure views
- Flow cancellation operational
- Flow history queryable
- Re-orchestration support

**Required Verification Evidence**:
- All Orchestration UI tests pass (~85 new)
- Form submits orchestration request successfully
- SSE events update progress view in real-time
- Completion view shows produced artifacts
- Partial failure view displays error details
- Cancellation triggers disconnect policy
- Flow history displays past orchestrations

**Architecture Invariant Checks**:
- FR-4: Orchestration request captures problem description and context
- INV-2: All reasoning inputs assembled into context
- INV-10: UI submits request and displays results; does not orchestrate
- INV-12: Validation errors displayed before submission
- NFR-2: Progress events streamed via SSE

---

### Gate 14: Artifact Display Complete

**Required Artifacts**:
- Artifact viewer for each artifact type (Plan, Critique, Decision, Patch)
- Reference navigation operational
- Version navigation with version dropdown
- Causal chain visualization
- Artifact filtering and quick open

**Required Verification Evidence**:
- All Artifact Display tests pass (~90 new)
- All artifact types display correctly
- References clickable and navigate to target artifacts
- Version history navigable
- Causal chain diagram shows relationships
- Artifact filter updates list in real-time
- Quick open command works with fuzzy search

**Architecture Invariant Checks**:
- INV-1: Artifact display reflects protocol schemas
- INV-4: Version navigation respects immutability
- INV-6: Reference links resolve correctly
- INV-14: Artifacts retrieved via API
- NFR-3: Artifact viewers follow VS Code webview patterns

---

### Gate 15: Patch Review and Context Capture Complete

**Required Artifacts**:
- Patch diff view integrated
- Patch review panel with per-file and per-hunk selection
- Patch application modifies workspace files
- Workspace context discovery and reading
- Context assembly with size limits
- Context capture configuration

**Required Verification Evidence**:
- All Patch and Context tests pass (~80 new)
- Diff view displays patch hunks
- File and hunk accept/reject works
- Patch application applies changes to workspace
- Conflicts detected and handled
- File discovery respects exclusions
- Context size limits enforced
- Active editor files prioritized in context

**Architecture Invariant Checks**:
- FR-4: Patch application modifies workspace per user review
- INV-2: Workspace context captured as structured data
- INV-12: Patch application handles conflicts; context capture errors logged
- NFR-3: Patch review UI follows VS Code patterns

---

## 6. Dependency Graph

### Phase-Level Dependencies

```
Phase 11 ──► Phase 12
Phase 11 ──► Phase 13
Phase 12 ──► Phase 13
Phase 12 ──► Phase 14
Phase 14 ──► Phase 15
Phase 13 ──► Phase 15 (Context Capture)
```

### Key Cross-Phase Dependencies

| Downstream WBS | Depends On | Reason |
|----------------|-----------|--------|
| 12.1.1 (Session Tree View) | 11.2.2 (Session API Client) | Tree view fetches sessions via API |
| 12.2.2 (Session Artifact List) | 11.2.3 (Artifact API Client) | Artifact list fetches artifacts via API |
| 13.1.3 (Orchestration Submission) | 11.2.4 (Orchestration API Client) | Submission uses orchestration client |
| 13.2.2 (SSE Event Handling) | 11.2.4 (Orchestration API Client) | SSE events from orchestration client |
| 14.1.1 (Artifact Webview Base) | 11.2.3 (Artifact API Client) | Viewer fetches artifact data via API |
| 14.1.3 (Reference Link Component) | 11.2.3 (Artifact API Client) | Reference navigation fetches referenced artifacts |
| 15.1.1 (Diff View Integration) | 14.2.4 (Patch Artifact Viewer) | Diff view extends patch viewer |
| 15.2.4 (Context Assembly) | 13.1.2 (Workspace Context Preview) | Context assembly used in orchestration form |

---

## 7. Prerequisites

### Milestone 2 Completion

Milestone 3 requires the following Milestone 2 deliverables:

- Orchestration service operational at `/orchestrate` (SSE) and `/orchestrate/sync`
- Session endpoints operational: `POST /sessions`, `GET /sessions/{id}`, `GET /sessions`
- Artifact endpoints operational: `GET /artifacts/{id}`, `GET /artifacts/{id}/versions/{v}`, `GET /sessions/{id}/artifacts`
- `@ai-collab/protocol` package published with all artifact schemas
- Protocol schemas: Plan, Critique, Decision, Patch

### Development Environment

- VS Code version 1.85.0 or higher
- Node.js 20.x or higher
- TypeScript 5.3 or higher
- VS Code Extension Host for testing
- Local orchestration service instance for integration tests

### External Dependencies

- `@types/vscode`: VS Code extension API types
- `axios`: HTTP client
- `eventsource` or native `EventSource`: SSE client (browser API available in webviews)
- `@ai-collab/protocol`: Protocol types and schemas (workspace dependency)

---

## 8. Completion Criteria

Milestone 3 is complete when:

1. **All 62 work packages are Complete** with verification evidence linked
2. **All 5 quality gates passed** with checklist items confirmed
3. **All ~425 tests passing** (unit tests and integration tests)
4. **Extension compiles and activates** in VS Code without errors
5. **End-to-end workflow functional**:
   - User can create session via extension
   - User can submit orchestration request with workspace context
   - Extension displays real-time orchestration progress
   - Extension displays produced artifacts (Plan, Critique, Decision, Patch)
   - User can navigate causal chain between artifacts
   - User can review and apply patch to workspace
6. **Architecture invariants verified**:
   - INV-1: Extension behavior representable in protocol
   - INV-2: All reasoning inputs captured in orchestration context
   - INV-10: Extension orchestrates API calls; does not decide
   - INV-12: All validation and error handling operational
   - INV-14: All data retrieved via service API
   - NFR-3: Extension follows VS Code UX patterns
7. **Integration tests validate**:
   - Session management flow
   - Orchestration submission and progress display
   - Artifact display and navigation
   - Patch review and application
   - Context capture and assembly
8. **Documentation complete**:
   - Extension README with installation and usage instructions
   - Architecture decision records for extension design choices
   - API integration documentation
9. **No regressions**: All Milestone 1 and Milestone 2 tests still pass

---

## 9. Notes

### Scope Boundaries

**In Scope**:
- VS Code extension UI for all protocol capabilities
- API client integration with orchestration service
- Workspace context capture and patch application
- Real-time progress display via SSE
- Artifact display and causal chain navigation

**Out of Scope**:
- Protocol changes (protocol is frozen for M3)
- Service-side changes (orchestration engine complete in M2)
- Non-VS Code editor support (M3 is VS Code only)
- Multi-workspace support (single workspace only)
- Collaborative editing (single user only)

### Technical Constraints

- Extension must work in both local and remote VS Code scenarios (SSH, WSL, Containers)
- Extension must respect VS Code resource constraints (memory, CPU)
- Webview content must be CSP-compliant
- All API calls must handle offline/disconnected state
- SSE connection must handle reconnection and backpressure

### Risk Mitigation

| Risk | Mitigation |
|------|-----------|
| VS Code API changes | Pin to specific VS Code version; test against target version |
| SSE connection instability | Implement reconnection logic with exponential backoff; handle disconnect gracefully |
| Large workspace context | Enforce size limits; prioritize active files; provide context preview |
| Patch application conflicts | Detect conflicts; provide preview; allow abort; optional backup |
| Extension performance | Lazy-load webviews; cache API responses; debounce auto-refresh |

---

## Document References

| Document | Path | Relationship |
|----------|------|--------------|
| Milestone 3 Dev Plan | `Docs/05-Development/Dev-Plans/dev-plan-ms003-vscode-ext.md` | Parent plan; phases derive from this document |
| Milestone 2 WBS | `Docs/05-Development/wbs-ms002.md` | Predecessor WBS; M3 numbering continues from Phase 11 |
| Architecture Invariants | `Docs/03-Architecture/01-architecture-invariants.md` | Constraints; INV references |
| System Architecture | `Docs/03-Architecture/02-system-architecture.md` | Component responsibilities and boundaries |
| API Boundaries | `Docs/03-Architecture/05-api-boundaries.md` | Boundary rules including extension-service boundary |
| Protocol Index | `Docs/04-Protocol/00-protocol-index.md` | Protocol governance |
| Schema Definitions | `Docs/04-Protocol/01-schema-definitions-v1.md` | Schema reference |
| API Contract | `Docs/04-Protocol/02-api-contract-spec-v1.md` | API specification |
| Business Requirements | `Docs/02-Requirements/business-requirements.md` | BC references |
| Functional Requirements | `Docs/02-Requirements/functional-requirements.md` | FR references |
| Technical Requirements | `Docs/02-Requirements/technical-requirements.md` | TR references |
| Non-Functional Requirements | `Docs/02-Requirements/technical-requirements.md` | NFR references |
| Security Requirements | `Docs/02-Requirements/security-requirements.md` | SR references |
| Implementation Status | `Docs/05-Development/implementation-status-ms003.md` | Status tracker |

---

*This WBS decomposes the Milestone 3 development plan into executable work packages. It does not assign resources, estimate detailed tasks, or track status. Completion is verified through evidence defined in each work package and confirmed at quality gates.*
