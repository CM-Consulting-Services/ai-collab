import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as vscode from 'vscode';
import { ArtifactViewerBase } from './artifact-viewer-base.js';
import type { EvidenceContextData } from './artifact-viewer-base.js';
import type { ArtifactClient } from '../api/artifact-client.js';
import type { Artifact } from '@ai-collab/protocol';
import type { ApiResult } from '../api/errors.js';

describe('ArtifactViewerBase', () => {
  let viewer: ArtifactViewerBase;
  let mockArtifactClient: ArtifactClient;
  let mockPanel: vscode.WebviewPanel;
  let mockWebview: vscode.Webview;
  let extensionUri: vscode.Uri;
  let messageHandler: ((message: unknown) => void) | undefined;

  beforeEach(() => {
    // Create mock webview
    mockWebview = {
      html: '',
      cspSource: 'vscode-webview://test-source',
      onDidReceiveMessage: vi.fn((handler) => {
        messageHandler = handler;
        return { dispose: vi.fn() };
      }),
      asWebviewUri: vi.fn((uri) => uri),
      postMessage: vi.fn()
    } as unknown as vscode.Webview;

    // Create mock panel
    mockPanel = {
      webview: mockWebview,
      reveal: vi.fn(),
      dispose: vi.fn(),
      onDidDispose: vi.fn((handler) => {
        // Simulate disposal
        return { dispose: vi.fn() };
      })
    } as unknown as vscode.WebviewPanel;

    // Mock vscode.window.createWebviewPanel
    vi.spyOn(vscode.window, 'createWebviewPanel').mockReturnValue(mockPanel);

    // Mock vscode.window.showErrorMessage
    vi.spyOn(vscode.window, 'showErrorMessage').mockResolvedValue(undefined);

    // Create mock artifact client
    mockArtifactClient = {
      getArtifact: vi.fn(),
      getArtifactVersion: vi.fn(),
      listSessionArtifacts: vi.fn().mockResolvedValue({ ok: false, error: { errorCode: 'INTERNAL_ERROR', message: 'mock' } })
    } as unknown as ArtifactClient;

    // Create extension URI
    extensionUri = vscode.Uri.file('/test/extension');

    // Create viewer instance
    viewer = new ArtifactViewerBase(extensionUri, mockArtifactClient);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    messageHandler = undefined;
  });

  describe('lifecycle', () => {
    it('creates webview panel on first show', async () => {
      const artifact: Artifact = {
        artifactId: 'test-001',
        artifactType: 'plan',
        version: 1,
        sessionId: 'session-001',
        createdAt: '2024-01-01T00:00:00Z',
        problemSummary: 'Test problem',
        assumptions: [],
        unknowns: [],
        hypotheses: [],
        steps: []
      };

      const successResult: ApiResult<Artifact> = {
        ok: true,
        data: artifact
      };

      vi.mocked(mockArtifactClient.getArtifact).mockResolvedValue(successResult);

      await viewer.show('test-001');

      expect(vscode.window.createWebviewPanel).toHaveBeenCalledWith(
        'artifactViewer',
        'Artifact test-001',
        vscode.ViewColumn.One,
        {
          enableScripts: true,
          localResourceRoots: [extensionUri]
        }
      );

      expect(mockWebview.html).toContain('<!DOCTYPE html>');
      expect(mockWebview.html).toContain('test-001');
      expect(mockWebview.html).toContain('Test problem');
    });

    it('reveals existing panel on subsequent show', async () => {
      const artifact: Artifact = {
        artifactId: 'test-001',
        artifactType: 'plan',
        version: 1,
        sessionId: 'session-001',
        createdAt: '2024-01-01T00:00:00Z',
        problemSummary: 'Test problem',
        assumptions: [],
        unknowns: [],
        hypotheses: [],
        steps: []
      };

      const successResult: ApiResult<Artifact> = {
        ok: true,
        data: artifact
      };

      vi.mocked(mockArtifactClient.getArtifact).mockResolvedValue(successResult);

      // First show creates panel
      await viewer.show('test-001');
      expect(vscode.window.createWebviewPanel).toHaveBeenCalledTimes(1);

      // Second show reveals existing panel
      await viewer.show('test-002');
      expect(vscode.window.createWebviewPanel).toHaveBeenCalledTimes(1);
      expect(mockPanel.reveal).toHaveBeenCalledWith(vscode.ViewColumn.One);
    });

    it('cleans up panel on dispose', async () => {
      const artifact: Artifact = {
        artifactId: 'test-001',
        artifactType: 'plan',
        version: 1,
        sessionId: 'session-001',
        createdAt: '2024-01-01T00:00:00Z',
        problemSummary: 'Test',
        assumptions: [],
        unknowns: [],
        hypotheses: [],
        steps: []
      };

      const successResult: ApiResult<Artifact> = {
        ok: true,
        data: artifact
      };

      vi.mocked(mockArtifactClient.getArtifact).mockResolvedValue(successResult);

      await viewer.show('test-001');

      viewer.dispose();

      expect(mockPanel.dispose).toHaveBeenCalled();
    });

    it('handles panel disposal callback', async () => {
      const artifact: Artifact = {
        artifactId: 'test-001',
        artifactType: 'plan',
        version: 1,
        sessionId: 'session-001',
        createdAt: '2024-01-01T00:00:00Z',
        problemSummary: 'Test',
        assumptions: [],
        unknowns: [],
        hypotheses: [],
        steps: []
      };

      const successResult: ApiResult<Artifact> = {
        ok: true,
        data: artifact
      };

      vi.mocked(mockArtifactClient.getArtifact).mockResolvedValue(successResult);

      let onDisposeCallback: (() => void) | undefined;
      vi.mocked(mockPanel.onDidDispose).mockImplementation((handler) => {
        onDisposeCallback = handler;
        return { dispose: vi.fn() };
      });

      await viewer.show('test-001');

      // Simulate panel disposal
      onDisposeCallback?.();

      // Next show should create new panel
      await viewer.show('test-002');
      expect(vscode.window.createWebviewPanel).toHaveBeenCalledTimes(2);
    });
  });

  describe('error handling', () => {
    it('throws when artifact fetch fails', async () => {
      const errorResult: ApiResult<Artifact> = {
        ok: false,
        error: {
          message: 'Artifact not found',
          statusCode: 404
        }
      };

      vi.mocked(mockArtifactClient.getArtifact).mockResolvedValue(errorResult);

      await expect(viewer.show('nonexistent')).rejects.toThrow('Failed to fetch artifact: Artifact not found');
    });

    it('handles navigation failure with error message', async () => {
      const artifact: Artifact = {
        artifactId: 'test-001',
        artifactType: 'plan',
        version: 1,
        sessionId: 'session-001',
        createdAt: '2024-01-01T00:00:00Z',
        problemSummary: 'Test',
        assumptions: [],
        unknowns: [],
        hypotheses: [],
        steps: []
      };

      const successResult: ApiResult<Artifact> = {
        ok: true,
        data: artifact
      };

      // First call succeeds, second call (getArtifactVersion) fails
      vi.mocked(mockArtifactClient.getArtifact)
        .mockResolvedValueOnce(successResult);
      vi.mocked(mockArtifactClient.getArtifactVersion)
        .mockResolvedValueOnce({
          ok: false,
          error: { errorCode: 'NOT_FOUND', message: 'Network error', statusCode: 500 }
        });

      await viewer.show('test-001');

      // Simulate navigate message with failing artifact
      const navigateMessage = { kind: 'navigate', artifactId: 'test-002', version: 1 };
      messageHandler?.(navigateMessage);

      // Wait for async error handling
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(vscode.window.showErrorMessage).toHaveBeenCalledWith('Failed to navigate to artifact');
    });
  });

  describe('message validation (Type Boundary Gate)', () => {
    beforeEach(async () => {
      const artifact: Artifact = {
        artifactId: 'test-001',
        artifactType: 'plan',
        version: 1,
        sessionId: 'session-001',
        createdAt: '2024-01-01T00:00:00Z',
        problemSummary: 'Test',
        assumptions: [],
        unknowns: [],
        hypotheses: [],
        steps: []
      };

      const successResult: ApiResult<Artifact> = {
        ok: true,
        data: artifact
      };

      vi.mocked(mockArtifactClient.getArtifact).mockResolvedValue(successResult);

      await viewer.show('test-001');
    });

    it('accepts valid navigate message with version (14.1.3-nav-valid)', async () => {
      const artifact: Artifact = {
        artifactId: 'test-002',
        artifactType: 'plan',
        version: 2,
        sessionId: 'session-001',
        createdAt: '2024-01-01T00:00:00Z',
        problemSummary: 'Test',
        assumptions: [],
        unknowns: [],
        hypotheses: [],
        steps: []
      };
      vi.mocked(mockArtifactClient.getArtifactVersion).mockResolvedValue({ ok: true, data: artifact });

      const validMessage = { kind: 'navigate', artifactId: 'test-002', version: 2 };

      messageHandler?.(validMessage);

      await new Promise(resolve => setTimeout(resolve, 10));

      // show(artifactId, version) calls getArtifactVersion, not getArtifact
      expect(mockArtifactClient.getArtifactVersion).toHaveBeenCalledWith('test-002', 2);
      expect(mockArtifactClient.getArtifact).not.toHaveBeenCalledWith('test-002');
    });

    it('accepts valid refresh message', () => {
      const validMessage = { kind: 'refresh' };

      const consoleWarn = vi.spyOn(console, 'warn');

      messageHandler?.(validMessage);

      expect(consoleWarn).not.toHaveBeenCalled();
    });

    it('rejects message with missing kind field', () => {
      const invalidMessage = { artifactId: 'test-002' };

      const consoleWarn = vi.spyOn(console, 'warn');

      messageHandler?.(invalidMessage);

      expect(consoleWarn).toHaveBeenCalledWith('Invalid artifact webview message:', invalidMessage);
    });

    it('rejects message with missing required field (artifactId)', () => {
      const invalidMessage = { kind: 'navigate' }; // Missing artifactId and version

      const consoleWarn = vi.spyOn(console, 'warn');

      messageHandler?.(invalidMessage);

      expect(consoleWarn).toHaveBeenCalledWith('Invalid artifact webview message:', invalidMessage);
    });

    it('rejects navigate message missing version field (14.1.3-nav-no-version)', () => {
      const invalidMessage = { kind: 'navigate', artifactId: 'test-002' }; // Missing version

      const consoleWarn = vi.spyOn(console, 'warn');

      messageHandler?.(invalidMessage);

      expect(consoleWarn).toHaveBeenCalledWith('Invalid artifact webview message:', invalidMessage);
    });

    it('rejects message with extra fields (14.1.3-nav-extra-field)', () => {
      const invalidMessage = { kind: 'navigate', artifactId: 'test-002', version: 1, extra: 'field' };

      const consoleWarn = vi.spyOn(console, 'warn');

      messageHandler?.(invalidMessage);

      expect(consoleWarn).toHaveBeenCalledWith('Invalid artifact webview message:', invalidMessage);
    });

    it('rejects message with wrong type for field', () => {
      const invalidMessage = { kind: 'navigate', artifactId: 123 };

      const consoleWarn = vi.spyOn(console, 'warn');

      messageHandler?.(invalidMessage);

      expect(consoleWarn).toHaveBeenCalledWith('Invalid artifact webview message:', invalidMessage);
    });

    it('rejects null message', () => {
      const consoleWarn = vi.spyOn(console, 'warn');

      messageHandler?.(null);

      expect(consoleWarn).toHaveBeenCalledWith('Invalid artifact webview message:', null);
    });

    it('rejects non-object message', () => {
      const consoleWarn = vi.spyOn(console, 'warn');

      messageHandler?.('string message');

      expect(consoleWarn).toHaveBeenCalledWith('Invalid artifact webview message:', 'string message');
    });

    it('rejects message with unknown kind', () => {
      const invalidMessage = { kind: 'unknown' };

      const consoleWarn = vi.spyOn(console, 'warn');

      messageHandler?.(invalidMessage);

      expect(consoleWarn).toHaveBeenCalledWith('Invalid artifact webview message:', invalidMessage);
    });
  });

  describe('version-based retrieval (14.1.3)', () => {
    const sessionArtifact: Artifact = {
      artifactId: 'plan-v2',
      artifactType: 'plan',
      version: 2,
      sessionId: 'session-v2',
      createdAt: '2024-01-01T00:00:00Z',
      problemSummary: 'Version 2 plan',
      assumptions: [],
      unknowns: [],
      hypotheses: [],
      steps: []
    };

    it('show(artifactId, version) calls getArtifactVersion not getArtifact (14.1.3-inv6)', async () => {
      vi.mocked(mockArtifactClient.getArtifactVersion).mockResolvedValue({ ok: true, data: sessionArtifact });

      await viewer.show('plan-v2', 2);

      expect(mockArtifactClient.getArtifactVersion).toHaveBeenCalledWith('plan-v2', 2);
      expect(mockArtifactClient.getArtifact).not.toHaveBeenCalled();
    });

    it('show(artifactId) without version calls getArtifact not getArtifactVersion (14.1.3-no-version)', async () => {
      vi.mocked(mockArtifactClient.getArtifact).mockResolvedValue({ ok: true, data: sessionArtifact });

      await viewer.show('plan-v2');

      expect(mockArtifactClient.getArtifact).toHaveBeenCalledWith('plan-v2');
      expect(mockArtifactClient.getArtifactVersion).not.toHaveBeenCalled();
    });

    it('calls listSessionArtifacts with artifact.sessionId after fetch (14.1.3-list-session)', async () => {
      vi.mocked(mockArtifactClient.getArtifactVersion).mockResolvedValue({ ok: true, data: sessionArtifact });

      await viewer.show('plan-v2', 2);

      expect(mockArtifactClient.listSessionArtifacts).toHaveBeenCalledWith('session-v2');
    });

    it('knownRefs undefined when listSessionArtifacts fails (14.1.3-list-fail-degrade)', async () => {
      vi.mocked(mockArtifactClient.getArtifactVersion).mockResolvedValue({ ok: true, data: sessionArtifact });
      vi.mocked(mockArtifactClient.listSessionArtifacts).mockResolvedValue({
        ok: false,
        error: { errorCode: 'INTERNAL_ERROR', message: 'list failed' }
      });

      // Should not throw — graceful degradation
      await expect(viewer.show('plan-v2', 2)).resolves.toBeUndefined();

      // HTML is still rendered (unverified state)
      expect(mockWebview.html).toContain('<!DOCTYPE html>');
    });

    it('knownRefs built from session artifacts when list succeeds (14.1.3-knownrefs-built)', async () => {
      const sessionArtifacts: Artifact[] = [
        sessionArtifact,
        {
          artifactId: 'critique-001',
          artifactType: 'critique',
          version: 1,
          sessionId: 'session-v2',
          createdAt: '2024-01-01T00:00:00Z',
          target: { artifactId: 'plan-v2', version: 2 },
          summary: 'Test',
          findings: []
        }
      ];

      vi.mocked(mockArtifactClient.getArtifactVersion).mockResolvedValue({ ok: true, data: sessionArtifact });
      vi.mocked(mockArtifactClient.listSessionArtifacts).mockResolvedValue({ ok: true, data: sessionArtifacts });

      await viewer.show('plan-v2', 2);

      // HTML is rendered (knownRefs passed to renderer)
      expect(mockWebview.html).toContain('<!DOCTYPE html>');
    });
  });

  // ---------------------------------------------------------------------------
  // WBS 14.1.4: Version Navigation Controller Tests
  // ---------------------------------------------------------------------------

  describe('version state and refresh (14.1.4)', () => {
    const baseArtifact: Artifact = {
      artifactId: 'plan-state-001',
      artifactType: 'plan',
      version: 1,
      sessionId: 'session-state',
      createdAt: '2024-01-01T00:00:00Z',
      problemSummary: 'State test plan',
      assumptions: [],
      unknowns: [],
      hypotheses: [],
      steps: []
    };

    it('show(artifactId, 2) stores currentVersion=2 — refresh reloads same version (14.1.4-state-refresh)', async () => {
      const v2Artifact: Artifact = {
        ...baseArtifact,
        version: 2,
      };

      vi.mocked(mockArtifactClient.getArtifactVersion).mockResolvedValue({ ok: true, data: v2Artifact });
      vi.mocked(mockArtifactClient.listSessionArtifacts).mockResolvedValue({ ok: true, data: [v2Artifact] });

      await viewer.show('plan-state-001', 2);

      // Verify getArtifactVersion was called with version 2
      expect(mockArtifactClient.getArtifactVersion).toHaveBeenCalledWith('plan-state-001', 2);

      // Now simulate refresh message — should reload (currentArtifactId, currentVersion) = ('plan-state-001', 2)
      vi.mocked(mockArtifactClient.getArtifactVersion).mockClear();
      vi.mocked(mockArtifactClient.listSessionArtifacts).mockResolvedValue({ ok: true, data: [v2Artifact] });
      vi.mocked(mockArtifactClient.getArtifactVersion).mockResolvedValue({ ok: true, data: v2Artifact });

      const refreshMessage = { kind: 'refresh' };
      messageHandler?.(refreshMessage);

      await new Promise(resolve => setTimeout(resolve, 10));

      // Refresh must call getArtifactVersion with stored (artifactId, version) — not getArtifact
      expect(mockArtifactClient.getArtifactVersion).toHaveBeenCalledWith('plan-state-001', 2);
      expect(mockArtifactClient.getArtifact).not.toHaveBeenCalledWith('plan-state-001');
    });

    it('refresh does nothing when no artifact has been shown yet (14.1.4-refresh-noop)', () => {
      // No show() called — currentArtifactId and currentVersion are undefined
      const consoleWarnSpy = vi.spyOn(console, 'warn');

      const refreshMessage = { kind: 'refresh' };
      messageHandler?.(refreshMessage);

      // No error — just a silent no-op
      expect(mockArtifactClient.getArtifact).not.toHaveBeenCalled();
      expect(mockArtifactClient.getArtifactVersion).not.toHaveBeenCalled();
      // Guard prevents calling show when undefined — no warn about invalid message either
      expect(consoleWarnSpy).not.toHaveBeenCalledWith(expect.stringContaining('Invalid artifact webview message'));
    });

    it('versionOptions filtered by artifactId and sorted ascending (14.1.4-version-filter-sort)', async () => {
      const targetArtifact: Artifact = {
        ...baseArtifact,
        artifactId: 'plan-filter-001',
        version: 1,
        sessionId: 'session-filter',
      };

      // Session contains multiple artifacts — only plan-filter-001 versions 1 and 3 match
      const sessionArtifacts: Artifact[] = [
        { ...targetArtifact, version: 3 },  // Out of order
        {
          artifactId: 'other-artifact',
          artifactType: 'plan',
          version: 1,
          sessionId: 'session-filter',
          createdAt: '2024-01-01T00:00:00Z',
          problemSummary: 'Different artifact',
          assumptions: [],
          unknowns: [],
          hypotheses: [],
          steps: []
        },
        { ...targetArtifact, version: 1 },  // Should sort before v3
      ];

      vi.mocked(mockArtifactClient.getArtifact).mockResolvedValue({ ok: true, data: targetArtifact });
      vi.mocked(mockArtifactClient.listSessionArtifacts).mockResolvedValue({ ok: true, data: sessionArtifacts });

      await viewer.show('plan-filter-001');

      // HTML should contain version dropdown with v1 and v3 but NOT show other-artifact options
      expect(mockWebview.html).toContain('<option value="1"');
      expect(mockWebview.html).toContain('<option value="3"');
      // Both buttons present — v1 is current (lowest), prev disabled, next enabled
      expect(mockWebview.html).toContain('id="artifact-version-prev" disabled');
      expect(mockWebview.html).not.toContain('id="artifact-version-next" disabled');
    });

    it('versionOptions degrades to single entry when listSessionArtifacts fails (14.1.4-version-degrade)', async () => {
      vi.mocked(mockArtifactClient.getArtifact).mockResolvedValue({ ok: true, data: baseArtifact });
      vi.mocked(mockArtifactClient.listSessionArtifacts).mockResolvedValue({
        ok: false,
        error: { errorCode: 'INTERNAL_ERROR', message: 'Service unavailable' }
      });

      await viewer.show('plan-state-001');

      // Still renders artifact
      expect(mockWebview.html).toContain('<!DOCTYPE html>');
      // Single-option dropdown: both buttons disabled
      expect(mockWebview.html).toContain('id="artifact-version-prev" disabled');
      expect(mockWebview.html).toContain('id="artifact-version-next" disabled');
      // Unverified indicator shown
      expect(mockWebview.html).toContain('version list unavailable');
    });

    it('navigate message calls show(artifactId, version) with version from message (14.1.4-nav-with-version)', async () => {
      // Setup initial show
      vi.mocked(mockArtifactClient.getArtifact).mockResolvedValue({ ok: true, data: baseArtifact });
      await viewer.show('plan-state-001');

      // Now navigate to version 3
      const navArtifact: Artifact = { ...baseArtifact, version: 3 };
      vi.mocked(mockArtifactClient.getArtifactVersion).mockResolvedValue({ ok: true, data: navArtifact });
      vi.mocked(mockArtifactClient.listSessionArtifacts).mockResolvedValue({ ok: true, data: [navArtifact] });

      const navigateMessage = { kind: 'navigate', artifactId: 'plan-state-001', version: 3 };
      messageHandler?.(navigateMessage);

      await new Promise(resolve => setTimeout(resolve, 10));

      expect(mockArtifactClient.getArtifactVersion).toHaveBeenCalledWith('plan-state-001', 3);
    });
  });

  describe('artifact rendering', () => {
    it('renders plan artifact', async () => {
      const plan: Artifact = {
        artifactId: 'plan-001',
        artifactType: 'plan',
        version: 1,
        sessionId: 'session-001',
        createdAt: '2024-01-01T00:00:00Z',
        problemSummary: 'Test plan',
        assumptions: ['Assumption 1'],
        unknowns: ['Unknown 1'],
        hypotheses: [],
        steps: []
      };

      const successResult: ApiResult<Artifact> = {
        ok: true,
        data: plan
      };

      vi.mocked(mockArtifactClient.getArtifact).mockResolvedValue(successResult);

      await viewer.show('plan-001');

      expect(mockWebview.html).toContain('Test plan');
      expect(mockWebview.html).toContain('Assumption 1');
      expect(mockWebview.html).toContain('Unknown 1');
    });

    it('renders critique artifact', async () => {
      const critique: Artifact = {
        artifactId: 'critique-001',
        artifactType: 'critique',
        version: 1,
        sessionId: 'session-001',
        createdAt: '2024-01-01T00:00:00Z',
        target: { artifactId: 'plan-001', version: 1 },
        summary: 'Test critique',
        findings: []
      };

      const successResult: ApiResult<Artifact> = {
        ok: true,
        data: critique
      };

      vi.mocked(mockArtifactClient.getArtifact).mockResolvedValue(successResult);

      await viewer.show('critique-001');

      expect(mockWebview.html).toContain('Test critique');
      expect(mockWebview.html).toContain('plan-001');
    });

    it('renders decision artifact', async () => {
      const decision: Artifact = {
        artifactId: 'decision-001',
        artifactType: 'decision',
        version: 1,
        sessionId: 'session-001',
        createdAt: '2024-01-01T00:00:00Z',
        decision: 'Test decision',
        rationale: 'Test rationale',
        considered: [],
        closesSession: false
      };

      const successResult: ApiResult<Artifact> = {
        ok: true,
        data: decision
      };

      vi.mocked(mockArtifactClient.getArtifact).mockResolvedValue(successResult);

      await viewer.show('decision-001');

      expect(mockWebview.html).toContain('Test decision');
      expect(mockWebview.html).toContain('Test rationale');
    });

    it('renders patch artifact', async () => {
      const patch: Artifact = {
        artifactId: 'patch-001',
        artifactType: 'patch',
        version: 1,
        sessionId: 'session-001',
        createdAt: '2024-01-01T00:00:00Z',
        summary: 'Test patch',
        appliesTo: { artifactId: 'plan-001', version: 1 },
        targetFiles: []
      };

      const successResult: ApiResult<Artifact> = {
        ok: true,
        data: patch
      };

      vi.mocked(mockArtifactClient.getArtifact).mockResolvedValue(successResult);

      await viewer.show('patch-001');

      expect(mockWebview.html).toContain('Test patch');
      expect(mockWebview.html).toContain('plan-001');
    });
  });

  // ---------------------------------------------------------------------------
  // WBS 18.3.x: getEvidenceContext() integration hook
  // ---------------------------------------------------------------------------

  describe('getEvidenceContext() hook (WBS 18.3.x)', () => {
    it('base class default returns undefined', () => {
      // ArtifactViewerBase.getEvidenceContext() default — returns undefined
      // so all existing subclasses continue to work without override.
      const result = viewer.getEvidenceContext();
      expect(result).toBeUndefined();
    });

    it('subclass override is correctly called and returns supplied data', () => {
      // Verify subclasses can override getEvidenceContext() to supply evidence context.
      // This confirms backward-compatibility contract: override works, base does not break.
      const expectedContext: EvidenceContextData = {
        runId: 'run-abc-001',
        artifactRefs: [
          { artifactId: '00000000-0000-0000-0000-000000000001', version: 1 },
          { artifactId: '00000000-0000-0000-0000-000000000002', version: 2 },
        ],
      };

      class TestViewer extends ArtifactViewerBase {
        override getEvidenceContext(): EvidenceContextData | undefined {
          return expectedContext;
        }
      }

      const testViewer = new TestViewer(extensionUri, mockArtifactClient);
      const result = testViewer.getEvidenceContext();

      expect(result).toEqual(expectedContext);
      expect(result?.runId).toBe('run-abc-001');
      expect(result?.artifactRefs).toHaveLength(2);
    });

    it('base class getEvidenceContext() is non-throwing', () => {
      // Must not throw — returns undefined gracefully
      expect(() => viewer.getEvidenceContext()).not.toThrow();
    });

    it('subclass that does NOT override still returns undefined from base', () => {
      // Confirm backward compatibility — existing subclasses that do not override
      // still get undefined from the base implementation.
      class PlainSubclass extends ArtifactViewerBase {}

      const sub = new PlainSubclass(extensionUri, mockArtifactClient);
      expect(sub.getEvidenceContext()).toBeUndefined();
    });

    it('EvidenceContextData interface shape is correct', () => {
      // Type-level check via assignment — verifies the interface shape
      const context: EvidenceContextData = {
        runId: 'test-run-id',
        artifactRefs: [{ artifactId: 'artifact-001', version: 1 }],
      };

      expect(context.runId).toBe('test-run-id');
      expect(context.artifactRefs[0]?.artifactId).toBe('artifact-001');
      expect(context.artifactRefs[0]?.version).toBe(1);
    });
  });
});
