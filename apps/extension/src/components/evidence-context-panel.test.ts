/**
 * Tests for EvidenceContextPanel
 *
 * Covers:
 * - Factory method creates and shows panel
 * - Deterministic ordering: chain order preserved exactly
 * - Empty chain renders structured NOT_FOUND error (Law 4)
 * - XSS prevention: artifactId/version content is escaped
 * - data-* attribute usage for structured data
 * - Keyboard accessibility: tabindex="0" on list items (UF-18.3-3)
 * - Panel dispose lifecycle
 *
 * WBS 18.3.x
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as vscode from 'vscode';
import { EvidenceContextPanel, buildChainHtml, getPanelStyles } from './evidence-context-panel.js';
import type { ArtifactRefType } from '@ai-collab/protocol';

describe('EvidenceContextPanel', () => {
  let mockPanel: vscode.WebviewPanel;
  let mockWebview: vscode.Webview;
  let mockContext: vscode.ExtensionContext;

  beforeEach(() => {
    mockWebview = {
      html: '',
      cspSource: 'vscode-webview://test-source',
      onDidReceiveMessage: vi.fn(() => ({ dispose: vi.fn() })),
      asWebviewUri: vi.fn((uri) => uri),
      postMessage: vi.fn(),
    } as unknown as vscode.Webview;

    mockPanel = {
      webview: mockWebview,
      reveal: vi.fn(),
      dispose: vi.fn(),
      onDidDispose: vi.fn(() => ({ dispose: vi.fn() })),
    } as unknown as vscode.WebviewPanel;

    mockContext = {
      extensionUri: vscode.Uri.file('/test/extension'),
    } as unknown as vscode.ExtensionContext;

    vi.spyOn(vscode.window, 'createWebviewPanel').mockReturnValue(mockPanel);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('factory: EvidenceContextPanel.create()', () => {
    it('creates webview panel with correct view type', () => {
      const chain: ArtifactRefType[] = [
        { artifactId: '00000000-0000-0000-0000-000000000001', version: 1 },
      ];

      EvidenceContextPanel.create(mockContext, chain);

      expect(vscode.window.createWebviewPanel).toHaveBeenCalledWith(
        'evidenceContextPanel',
        'Evidence Context',
        vscode.ViewColumn.Three,
        expect.objectContaining({ enableScripts: false })
      );
    });

    it('returns an EvidenceContextPanel instance', () => {
      const chain: ArtifactRefType[] = [
        { artifactId: '00000000-0000-0000-0000-000000000001', version: 1 },
      ];

      const result = EvidenceContextPanel.create(mockContext, chain);

      expect(result).toBeInstanceOf(EvidenceContextPanel);
    });

    it('sets webview HTML on creation', () => {
      const chain: ArtifactRefType[] = [
        { artifactId: '00000000-0000-0000-0000-000000000001', version: 1 },
      ];

      EvidenceContextPanel.create(mockContext, chain);

      expect(mockWebview.html).toContain('<!DOCTYPE html>');
    });

    it('reveals existing panel instead of creating new one on second show()', () => {
      const chain: ArtifactRefType[] = [
        { artifactId: '00000000-0000-0000-0000-000000000001', version: 1 },
      ];

      const panel = EvidenceContextPanel.create(mockContext, chain);
      panel.show();

      // createWebviewPanel called only once; reveal called for the second show()
      expect(vscode.window.createWebviewPanel).toHaveBeenCalledTimes(1);
      expect(mockPanel.reveal).toHaveBeenCalledWith(vscode.ViewColumn.Three);
    });
  });

  describe('buildHtml(): deterministic ordering', () => {
    it('renders chain items in exact input order', () => {
      const chain: ArtifactRefType[] = [
        { artifactId: '00000000-0000-0000-0000-000000000001', version: 1 },
        { artifactId: '00000000-0000-0000-0000-000000000002', version: 2 },
        { artifactId: '00000000-0000-0000-0000-000000000003', version: 3 },
      ];

      const instance = EvidenceContextPanel.create(mockContext, chain);
      const html = instance.buildHtml(chain);

      const pos1 = html.indexOf('00000000-0000-0000-0000-000000000001');
      const pos2 = html.indexOf('00000000-0000-0000-0000-000000000002');
      const pos3 = html.indexOf('00000000-0000-0000-0000-000000000003');

      // Positions must appear in ascending order — stable ordering
      expect(pos1).toBeLessThan(pos2);
      expect(pos2).toBeLessThan(pos3);
    });

    it('renders all artifact IDs from chain', () => {
      const chain: ArtifactRefType[] = [
        { artifactId: '00000000-0000-0000-0000-000000000001', version: 1 },
        { artifactId: '00000000-0000-0000-0000-000000000002', version: 1 },
      ];

      const instance = EvidenceContextPanel.create(mockContext, chain);
      const html = instance.buildHtml(chain);

      expect(html).toContain('00000000-0000-0000-0000-000000000001');
      expect(html).toContain('00000000-0000-0000-0000-000000000002');
    });

    it('renders version numbers for each chain entry', () => {
      const chain: ArtifactRefType[] = [
        { artifactId: '00000000-0000-0000-0000-000000000001', version: 3 },
      ];

      const instance = EvidenceContextPanel.create(mockContext, chain);
      const html = instance.buildHtml(chain);

      expect(html).toContain('v3');
    });
  });

  describe('buildHtml(): Law 4 — empty chain error state', () => {
    it('renders NOT_FOUND error state when chain is empty', () => {
      const instance = EvidenceContextPanel.create(mockContext, []);
      const html = instance.buildHtml([]);

      expect(html).toContain('NOT_FOUND');
      expect(html).toContain('error-state');
    });

    it('renders user-friendly error message for empty chain', () => {
      const instance = EvidenceContextPanel.create(mockContext, []);
      const html = instance.buildHtml([]);

      // getUserMessage('NOT_FOUND', ...) includes "Resource not found"
      expect(html).toContain('Resource not found');
    });

    it('does not throw when chain is empty', () => {
      expect(() => {
        EvidenceContextPanel.create(mockContext, []);
      }).not.toThrow();
    });

    it('renders DOCTYPE even for error state', () => {
      const instance = EvidenceContextPanel.create(mockContext, []);
      const html = instance.buildHtml([]);

      expect(html).toContain('<!DOCTYPE html>');
    });

    it('uses role="alert" on error state for screen-reader accessibility', () => {
      const instance = EvidenceContextPanel.create(mockContext, []);
      const html = instance.buildHtml([]);

      expect(html).toContain('role="alert"');
    });
  });

  describe('CSP / XSS prevention', () => {
    it('escapes script tags in artifactId content', () => {
      // Simulate a malicious artifactId that contains XSS payload.
      // In real usage, artifactIds are UUIDs — but we verify escapeHtml is applied.
      const chain: ArtifactRefType[] = [
        // Use a non-UUID string to verify escaping (this bypasses UUID schema validation,
        // which is enforced at the protocol boundary, not at the view layer).
        { artifactId: '<script>alert("xss")</script>', version: 1 } as ArtifactRefType,
      ];

      const instance = EvidenceContextPanel.create(mockContext, chain);
      const html = instance.buildHtml(chain);

      // Raw script tag must NOT appear in output
      expect(html).not.toContain('<script>alert("xss")</script>');
      // Escaped entities must appear instead
      expect(html).toContain('&lt;script&gt;');
    });

    it('uses data-* attributes for structured artifact data', () => {
      const chain: ArtifactRefType[] = [
        { artifactId: '00000000-0000-0000-0000-000000000001', version: 2 },
      ];

      const instance = EvidenceContextPanel.create(mockContext, chain);
      const html = instance.buildHtml(chain);

      expect(html).toContain('data-artifact-id="00000000-0000-0000-0000-000000000001"');
      expect(html).toContain('data-version="2"');
    });

    it('escapes ampersands in artifactId', () => {
      const chain: ArtifactRefType[] = [
        { artifactId: 'id & injected', version: 1 } as ArtifactRefType,
      ];

      const instance = EvidenceContextPanel.create(mockContext, chain);
      const html = instance.buildHtml(chain);

      expect(html).not.toContain('id & injected');
      expect(html).toContain('id &amp; injected');
    });

    it('includes Content-Security-Policy meta tag', () => {
      const chain: ArtifactRefType[] = [
        { artifactId: '00000000-0000-0000-0000-000000000001', version: 1 },
      ];

      const instance = EvidenceContextPanel.create(mockContext, chain);
      const html = instance.buildHtml(chain);

      expect(html).toContain('Content-Security-Policy');
    });
  });

  describe('accessibility (UF-18.3-3)', () => {
    it('renders chain items with tabindex="0" for keyboard navigation', () => {
      const chain: ArtifactRefType[] = [
        { artifactId: '00000000-0000-0000-0000-000000000001', version: 1 },
        { artifactId: '00000000-0000-0000-0000-000000000002', version: 1 },
      ];

      const html = buildChainHtml(chain);

      // Each item must have tabindex="0"
      const tabindexMatches = html.match(/tabindex="0"/g) ?? [];
      expect(tabindexMatches).toHaveLength(2);
    });

    it('renders aria-label on each chain item', () => {
      const chain: ArtifactRefType[] = [
        { artifactId: '00000000-0000-0000-0000-000000000001', version: 1 },
      ];

      const html = buildChainHtml(chain);

      expect(html).toContain('aria-label=');
    });

    it('renders aria-labelledby for chain section heading', () => {
      const chain: ArtifactRefType[] = [
        { artifactId: '00000000-0000-0000-0000-000000000001', version: 1 },
      ];

      const instance = EvidenceContextPanel.create(mockContext, chain);
      const html = instance.buildHtml(chain);

      expect(html).toContain('aria-labelledby="chain-heading"');
    });

    it('panel title is "Evidence Context"', () => {
      const chain: ArtifactRefType[] = [
        { artifactId: '00000000-0000-0000-0000-000000000001', version: 1 },
      ];

      EvidenceContextPanel.create(mockContext, chain);

      expect(vscode.window.createWebviewPanel).toHaveBeenCalledWith(
        expect.any(String),
        'Evidence Context',
        expect.any(Number),
        expect.any(Object)
      );
    });
  });

  describe('dispose lifecycle', () => {
    it('disposes panel on dispose()', () => {
      const chain: ArtifactRefType[] = [
        { artifactId: '00000000-0000-0000-0000-000000000001', version: 1 },
      ];

      const instance = EvidenceContextPanel.create(mockContext, chain);
      instance.dispose();

      expect(mockPanel.dispose).toHaveBeenCalled();
    });

    it('does not throw on dispose() before show()', () => {
      // Create instance without calling create() — directly via new (via cast)
      // We test via dispose() after create + dispose + dispose (idempotent)
      const chain: ArtifactRefType[] = [
        { artifactId: '00000000-0000-0000-0000-000000000001', version: 1 },
      ];

      const instance = EvidenceContextPanel.create(mockContext, chain);
      instance.dispose();

      // Second dispose should not throw
      expect(() => instance.dispose()).not.toThrow();
    });
  });

  describe('buildChainHtml() unit', () => {
    it('returns empty string for empty chain', () => {
      expect(buildChainHtml([])).toBe('');
    });

    it('renders position numbers starting at 1', () => {
      const chain: ArtifactRefType[] = [
        { artifactId: '00000000-0000-0000-0000-000000000001', version: 1 },
        { artifactId: '00000000-0000-0000-0000-000000000002', version: 1 },
      ];

      const html = buildChainHtml(chain);

      // Position 1 and 2 should appear in chain-index spans
      expect(html).toContain('>1<');
      expect(html).toContain('>2<');
    });

    it('renders ordered list items as <li> elements', () => {
      const chain: ArtifactRefType[] = [
        { artifactId: '00000000-0000-0000-0000-000000000001', version: 1 },
      ];

      const html = buildChainHtml(chain);

      expect(html).toContain('<li');
      expect(html).toContain('</li>');
    });
  });

  describe('getPanelStyles()', () => {
    it('returns non-empty CSS string', () => {
      const styles = getPanelStyles();
      expect(typeof styles).toBe('string');
      expect(styles.length).toBeGreaterThan(0);
    });

    it('includes focus style for keyboard accessibility', () => {
      const styles = getPanelStyles();
      expect(styles).toContain(':focus');
    });

    it('includes chain-item class styles', () => {
      const styles = getPanelStyles();
      expect(styles).toContain('.chain-item');
    });
  });
});
