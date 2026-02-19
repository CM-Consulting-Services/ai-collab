/**
 * Tests for createDecisionUpdateFromRun command.
 *
 * Law 2: Run context from VS Code UI must be validated with
 *         DecisionUpdateInputSchema.safeParse before forwarding. No casting.
 * Law 3: Extension remains display-only — service makes all decisions.
 * Law 4: Explicit update chain shown and tested.
 *
 * WBS 19.3.x
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as vscode from 'vscode';
import type { ApiResult } from '../../api/errors.js';
import type { Artifact } from '@ai-collab/protocol';
import type { ArtifactClient } from '../../api/artifact-client.js';
import type { CreateDecisionUpdateDeps, RunDecisionUpdateContext } from '../../commands/create-decision-update-from-run.js';
import { executeCreateDecisionUpdateFromRun } from '../../commands/create-decision-update-from-run.js';

// ─── Fixtures ────────────────────────────────────────────────────────────────

const DECISION_ARTIFACT_ID = '550e8400-e29b-41d4-a716-446655440010';
const RUN_ID = 'aaaaaaaa-1111-4000-a000-000000000001';
const SERVICE_BASE_URL = 'http://localhost:3000';

function makeDecisionArtifact(version: number = 1): Artifact {
  return {
    artifactType: 'decision',
    artifactId: DECISION_ARTIFACT_ID,
    sessionId: '550e8400-e29b-41d4-a716-000000000001',
    version,
    supersedesVersion: version > 1 ? version - 1 : undefined,
    createdAt: '2026-02-19T09:00:00.000Z',
    model: { vendor: 'anthropic', name: 'claude-3', version: '2024-01' },
    decision: 'Use microservices',
    rationale: 'Better scalability',
    considered: [{ artifactId: '550e8400-e29b-41d4-a716-446655440099', version: 1 }],
    closesSession: false,
    tags: [],
  };
}

function makeRunContext(overrides?: Partial<RunDecisionUpdateContext>): RunDecisionUpdateContext {
  return {
    runId: RUN_ID,
    decisionArtifactId: DECISION_ARTIFACT_ID,
    ...overrides,
  };
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function makeOutputChannel(): vscode.OutputChannel {
  return {
    appendLine: vi.fn(),
    append: vi.fn(),
    show: vi.fn(),
    hide: vi.fn(),
    dispose: vi.fn(),
    clear: vi.fn(),
    replace: vi.fn(),
    name: 'Test',
  } as unknown as vscode.OutputChannel;
}

function makeArtifactClient(result: ApiResult<Artifact>): ArtifactClient {
  return {
    getArtifact: vi.fn().mockResolvedValue(result),
    getArtifactVersion: vi.fn(),
    listSessionArtifacts: vi.fn(),
    listArtifacts: vi.fn(),
  } as unknown as ArtifactClient;
}

function makeDeps(
  artifactClient: ArtifactClient,
  outputChannel?: vscode.OutputChannel
): CreateDecisionUpdateDeps {
  return {
    artifactClient,
    serviceBaseUrl: SERVICE_BASE_URL,
    outputChannel: outputChannel ?? makeOutputChannel(),
  };
}

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('executeCreateDecisionUpdateFromRun', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(vscode.window, 'showInformationMessage').mockResolvedValue(undefined);
    vi.spyOn(vscode.window, 'showErrorMessage').mockResolvedValue(undefined);
    vi.mocked(vscode.commands.executeCommand).mockResolvedValue(undefined);
  });

  // ─── TC-1: Valid run context → correct payload constructed and service called ──

  it('TC-1: valid run context fetches artifact and calls PATCH with correct payload', async () => {
    const artifact = makeDecisionArtifact(1);
    const artifactClient = makeArtifactClient({ ok: true, data: artifact });

    // Intercept global fetch to capture the PATCH call
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        ok: true,
        data: makeDecisionArtifact(2),
      }),
    });
    vi.stubGlobal('fetch', mockFetch);

    const deps = makeDeps(artifactClient);
    await executeCreateDecisionUpdateFromRun(makeRunContext(), deps);

    // Verify artifact was fetched
    expect(artifactClient.getArtifact).toHaveBeenCalledWith(DECISION_ARTIFACT_ID);

    // Verify PATCH call was made with correct payload
    expect(mockFetch).toHaveBeenCalledWith(
      `${SERVICE_BASE_URL}/artifacts/decision`,
      expect.objectContaining({
        method: 'PATCH',
        headers: expect.objectContaining({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          targetArtifactId: DECISION_ARTIFACT_ID,
          targetVersion: 2, // version + 1
          evidenceRunId: RUN_ID,
        }),
      })
    );

    // Success notification shown
    expect(vscode.window.showInformationMessage).toHaveBeenCalledWith(
      expect.stringContaining('version 2')
    );
  });

  // ─── TC-2: Missing decisionArtifactId → validation error, no service call ───

  it('TC-2: missing decisionArtifactId surfaces validation error and does not call service', async () => {
    const artifactClient = makeArtifactClient({ ok: true, data: makeDecisionArtifact(1) });
    const mockFetch = vi.fn();
    vi.stubGlobal('fetch', mockFetch);

    const deps = makeDeps(artifactClient);
    await executeCreateDecisionUpdateFromRun(
      makeRunContext({ decisionArtifactId: '' }),
      deps
    );

    expect(artifactClient.getArtifact).not.toHaveBeenCalled();
    expect(mockFetch).not.toHaveBeenCalled();
    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
      expect.stringContaining('decisionArtifactId and runId are required')
    );
  });

  // ─── TC-3: Missing runId → validation error, no service call ─────────────

  it('TC-3: missing runId surfaces validation error and does not call service', async () => {
    const artifactClient = makeArtifactClient({ ok: true, data: makeDecisionArtifact(1) });
    const mockFetch = vi.fn();
    vi.stubGlobal('fetch', mockFetch);

    const deps = makeDeps(artifactClient);
    await executeCreateDecisionUpdateFromRun(
      makeRunContext({ runId: '' }),
      deps
    );

    expect(artifactClient.getArtifact).not.toHaveBeenCalled();
    expect(mockFetch).not.toHaveBeenCalled();
    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
      expect.stringContaining('decisionArtifactId and runId are required')
    );
  });

  // ─── TC-4: ArtifactClient returns invalid data → safeParse fails, error surfaced ─

  it('TC-4: ArtifactClient returns invalid data → safeParse fails and error is surfaced', async () => {
    // Artifact with wrong artifactType — will fail DecisionArtifact.safeParse
    const invalidArtifact = {
      ...makeDecisionArtifact(1),
      artifactType: 'plan', // wrong type for DecisionArtifact schema
    } as unknown as Artifact;

    const artifactClient = makeArtifactClient({ ok: true, data: invalidArtifact });
    const mockFetch = vi.fn();
    vi.stubGlobal('fetch', mockFetch);

    const deps = makeDeps(artifactClient);
    await executeCreateDecisionUpdateFromRun(makeRunContext(), deps);

    // PATCH call must NOT be made when safeParse fails
    expect(mockFetch).not.toHaveBeenCalled();
    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
      expect.stringContaining('unexpected shape')
    );
  });

  // ─── TC-5: targetVersion correctly sourced from fetched artifact's version field ─

  it('TC-5: targetVersion is exactly fetchedArtifact.version + 1', async () => {
    const artifact = makeDecisionArtifact(3); // version = 3
    const artifactClient = makeArtifactClient({ ok: true, data: artifact });

    const capturedPayloads: unknown[] = [];
    const mockFetch = vi.fn().mockImplementation((_url: string, init: RequestInit) => {
      capturedPayloads.push(JSON.parse(init.body as string));
      return Promise.resolve({
        ok: true,
        json: async () => ({
          ok: true,
          data: makeDecisionArtifact(4),
        }),
      });
    });
    vi.stubGlobal('fetch', mockFetch);

    const deps = makeDeps(artifactClient);
    await executeCreateDecisionUpdateFromRun(makeRunContext(), deps);

    expect(capturedPayloads).toHaveLength(1);
    expect((capturedPayloads[0] as Record<string, unknown>)['targetVersion']).toBe(4); // 3 + 1
  });

  // ─── TC-6: Service returns error → error message shown to user ────────────

  it('TC-6: service returns error → error message shown with structured error detail', async () => {
    const artifact = makeDecisionArtifact(1);
    const artifactClient = makeArtifactClient({ ok: true, data: artifact });

    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 409,
      json: async () => ({
        ok: false,
        error: {
          errorCode: 'VERSION_CONFLICT',
          message: 'Target version 2 already exists for this artifact',
        },
      }),
    });
    vi.stubGlobal('fetch', mockFetch);

    const deps = makeDeps(artifactClient);
    await executeCreateDecisionUpdateFromRun(makeRunContext(), deps);

    expect(vscode.window.showInformationMessage).not.toHaveBeenCalled();
    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
      expect.stringContaining('VERSION_CONFLICT')
    );
    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
      expect.stringContaining('Target version 2 already exists')
    );
  });

  // ─── TC-7: Service returns success → info message shown and refresh triggered ─

  it('TC-7: service returns success → info message shown and view refresh triggered', async () => {
    const artifact = makeDecisionArtifact(1);
    const artifactClient = makeArtifactClient({ ok: true, data: artifact });

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        ok: true,
        data: makeDecisionArtifact(2),
      }),
    });
    vi.stubGlobal('fetch', mockFetch);

    const deps = makeDeps(artifactClient);
    await executeCreateDecisionUpdateFromRun(makeRunContext(), deps);

    // Success message must be shown
    expect(vscode.window.showInformationMessage).toHaveBeenCalledWith(
      expect.stringContaining('Decision updated to version 2')
    );

    // Refresh command must be executed with the decision artifact ID
    expect(vscode.commands.executeCommand).toHaveBeenCalledWith(
      'ai-collab.refreshArtifact',
      DECISION_ARTIFACT_ID
    );
  });

  // ─── TC-8: ArtifactClient returns error → error surfaced, no PATCH call ───

  it('TC-8: ArtifactClient.getArtifact returns error → error surfaced without calling PATCH', async () => {
    const artifactClient = makeArtifactClient({
      ok: false,
      error: {
        errorCode: 'NOT_FOUND',
        message: `Artifact ${DECISION_ARTIFACT_ID} not found`,
      },
    });
    const mockFetch = vi.fn();
    vi.stubGlobal('fetch', mockFetch);

    const deps = makeDeps(artifactClient);
    await executeCreateDecisionUpdateFromRun(makeRunContext(), deps);

    expect(mockFetch).not.toHaveBeenCalled();
    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
      expect.stringContaining('could not retrieve decision artifact')
    );
  });

  // ─── TC-9: DecisionUpdateInputSchema rejects invalid evidenceRunId ─────────

  it('TC-9: non-UUID runId causes DecisionUpdateInputSchema.safeParse to fail', async () => {
    const artifact = makeDecisionArtifact(1);
    const artifactClient = makeArtifactClient({ ok: true, data: artifact });
    const mockFetch = vi.fn();
    vi.stubGlobal('fetch', mockFetch);

    const deps = makeDeps(artifactClient);
    // runId that is non-empty but not a valid UUID
    await executeCreateDecisionUpdateFromRun(
      makeRunContext({ runId: 'not-a-valid-uuid' }),
      deps
    );

    // PATCH must not be called when schema validation fails
    expect(mockFetch).not.toHaveBeenCalled();
    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
      expect.stringContaining('invalid payload')
    );
  });

  // ─── TC-10: Null/undefined run context is handled gracefully ─────────────

  it('TC-10: null run context surfaces validation error', async () => {
    const artifactClient = makeArtifactClient({ ok: true, data: makeDecisionArtifact(1) });
    const mockFetch = vi.fn();
    vi.stubGlobal('fetch', mockFetch);

    const deps = makeDeps(artifactClient);
    await executeCreateDecisionUpdateFromRun(
      null as unknown as RunDecisionUpdateContext,
      deps
    );

    expect(mockFetch).not.toHaveBeenCalled();
    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
      expect.stringContaining('decisionArtifactId and runId are required')
    );
  });
});
