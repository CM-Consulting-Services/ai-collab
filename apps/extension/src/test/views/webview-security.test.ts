import { describe, it, expect, vi } from 'vitest';
import { generateNonce, escapeHtml, generateCsp, getWebviewUri } from '../../views/webview-security';
import { buildChainHtml } from '../../components/evidence-context-panel.js';
import { renderEvidenceChainSection } from '../../views/verification-run-detail-view.js';
import * as vscode from 'vscode';

describe('webview-security', () => {
  describe('generateNonce', () => {
    it('should generate a base64 nonce', () => {
      const nonce = generateNonce();
      expect(nonce).toMatch(/^[A-Za-z0-9+/]+=*$/);
      expect(nonce.length).toBeGreaterThan(0);
    });

    it('should generate unique nonces', () => {
      const nonce1 = generateNonce();
      const nonce2 = generateNonce();
      expect(nonce1).not.toBe(nonce2);
    });
  });

  describe('escapeHtml', () => {
    it('should escape ampersands', () => {
      expect(escapeHtml('foo & bar')).toBe('foo &amp; bar');
    });

    it('should escape less than', () => {
      expect(escapeHtml('<script>')).toBe('&lt;script&gt;');
    });

    it('should escape greater than', () => {
      expect(escapeHtml('x > y')).toBe('x &gt; y');
    });

    it('should escape double quotes', () => {
      expect(escapeHtml('say "hello"')).toBe('say &quot;hello&quot;');
    });

    it('should escape single quotes', () => {
      expect(escapeHtml("it's")).toBe('it&#039;s');
    });

    it('should escape all entities together', () => {
      const input = '<div class="test" data-value=\'x & y\'>content</div>';
      const expected = '&lt;div class=&quot;test&quot; data-value=&#039;x &amp; y&#039;&gt;content&lt;/div&gt;';
      expect(escapeHtml(input)).toBe(expected);
    });

    it('should handle empty string', () => {
      expect(escapeHtml('')).toBe('');
    });

    it('should handle plain text', () => {
      expect(escapeHtml('plain text')).toBe('plain text');
    });
  });

  describe('generateCsp', () => {
    it('should generate CSP with nonce', () => {
      const csp = generateCsp('test-nonce', 'vscode-webview://');
      expect(csp).toContain("nonce-test-nonce");
      expect(csp).toContain("default-src 'none'");
    });

    it('should include style-src with cspSource and nonce', () => {
      const csp = generateCsp('nonce123', 'vscode-webview://abc');
      expect(csp).toContain('style-src vscode-webview://abc');
      expect(csp).toContain("'nonce-nonce123'");
    });

    it('should include script-src with cspSource (WBS 13.4.x updated)', () => {
      const csp = generateCsp('nonce456', 'vscode-webview://xyz');
      // WBS 13.4.x: script-src uses cspSource for external scripts, not nonce
      expect(csp).toContain("script-src vscode-webview://xyz");
      // Nonce is used for style blocks only
      expect(csp).toContain("style-src vscode-webview://xyz 'nonce-nonce456'");
    });
  });

  describe('getWebviewUri', () => {
    it('should convert local path to webview URI', () => {
      // Mock webview
      const mockWebview = {
        asWebviewUri: vi.fn((uri: any) => {
          return vscode.Uri.parse(`vscode-webview://${uri.path}`);
        })
      } as unknown as vscode.Webview;

      const extensionUri = vscode.Uri.file('/extension/root');
      const result = getWebviewUri(mockWebview, extensionUri, ['src', 'views', 'styles.css']);

      expect(mockWebview.asWebviewUri).toHaveBeenCalled();
      expect(result).toBeTruthy();
    });
  });

  /**
   * WBS 18.3.x: CSP/XSS enforcement for evidence context panel and run detail view.
   *
   * Command strings from RunResult.outputs are user-controlled content that passed
   * through model responses. They must be escaped before insertion into webview HTML.
   *
   * Rationale: evidence-context-panel.ts and verification-run-detail-view.ts both
   * render content that originates outside the extension boundary.
   */
  describe('XSS prevention for user-controlled content (WBS 18.3.x)', () => {
    it('escapeHtml neutralises <script> tags from command strings', () => {
      // Simulate a malicious command string from RunResult.outputs[].command
      const maliciousCommand = '<script>alert("xss")</script>';

      const escaped = escapeHtml(maliciousCommand);

      // Raw script tag must NOT appear in escaped output
      expect(escaped).not.toContain('<script>');
      expect(escaped).not.toContain('</script>');
      // Must be HTML-entity encoded
      expect(escaped).toBe('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
    });

    it('escapeHtml neutralises event-handler injection in command strings', () => {
      // Another common XSS vector: inline event handlers
      const maliciousCommand = '" onmouseover="alert(1)"';

      const escaped = escapeHtml(maliciousCommand);

      expect(escaped).not.toContain('" onmouseover=');
      expect(escaped).toContain('&quot; onmouseover=&quot;');
    });

    it('evidence-context-panel buildChainHtml escapes XSS in artifactId', () => {
      // Law 1 note: protocol-validated artifactIds are UUIDs — but evidence panel
      // must still apply escapeHtml as defence-in-depth at the view boundary.
      const chain = [
        { artifactId: '<script>alert("xss")</script>', version: 1 }
      ];

      const html = buildChainHtml(chain as any);

      expect(html).not.toContain('<script>alert("xss")</script>');
      expect(html).toContain('&lt;script&gt;');
    });

    it('renderEvidenceChainSection escapes XSS in artifactId', () => {
      // Verify renderEvidenceChainSection (in verification-run-detail-view.ts)
      // also applies escapeHtml for defence-in-depth.
      const chain = [
        { artifactId: '<script>inject()</script>', version: 1 }
      ];

      const html = renderEvidenceChainSection(chain as any);

      expect(html).not.toContain('<script>inject()</script>');
      expect(html).toContain('&lt;script&gt;');
    });
  });
});
