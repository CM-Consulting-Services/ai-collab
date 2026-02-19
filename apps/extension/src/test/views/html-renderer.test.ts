import { describe, it, expect, vi } from 'vitest';
import { renderCompletionHtml, renderPartialHtml } from '../../views/html-renderer.js';
import type { OrchestrationResponse } from '@ai-collab/protocol';

// Mock webview
const createMockWebview = () => ({
  cspSource: 'vscode-resource://test',
  asWebviewUri: vi.fn((uri) => uri),
});

describe('HTML Renderer', () => {
  describe('renderCompletionHtml', () => {
    it('renders completion HTML with CSP meta tag', () => {
      const mockWebview = createMockWebview() as any;
      const mockResponse: OrchestrationResponse = {
        flowId: 'flow-123',
        sessionId: 'session-456',
        status: 'completed',
        artifacts: [
          { artifactId: 'art-1', artifactType: 'plan', version: 1 }
        ],
        usage: {
          totalInputTokens: 1000,
          totalOutputTokens: 500,
          totalLatencyMs: 5000
        }
      };

      const html = renderCompletionHtml(mockWebview, mockResponse, 'test-nonce');

      expect(html).toContain('Content-Security-Policy');
      expect(html).toContain("script-src 'nonce-test-nonce'");
      expect(html).toContain('Orchestration Complete');
    });

    it('escapes protocol-derived strings', () => {
      const mockWebview = createMockWebview() as any;
      const mockResponse: OrchestrationResponse = {
        flowId: '<script>alert("xss")</script>',
        sessionId: 'session-456',
        status: 'completed',
        artifacts: [
          {
            artifactId: '<img src=x onerror=alert(1)>',
            artifactType: 'plan',
            version: 1
          }
        ],
        usage: {
          totalInputTokens: 1000,
          totalOutputTokens: 500,
          totalLatencyMs: 5000
        }
      };

      const html = renderCompletionHtml(mockWebview, mockResponse, 'test-nonce');

      // Verify XSS attempts are escaped
      expect(html).not.toContain('<script>alert("xss")</script>');
      expect(html).toContain('&lt;script&gt;');
      expect(html).not.toContain('<img src=x onerror=alert(1)>');
      expect(html).toContain('&lt;img');
    });

    it('handles missing usage with null guard', () => {
      const mockWebview = createMockWebview() as any;
      const mockResponse: OrchestrationResponse = {
        flowId: 'flow-123',
        sessionId: 'session-456',
        status: 'completed',
        artifacts: [
          { artifactId: 'art-1', artifactType: 'plan', version: 1 }
        ],
        usage: undefined as any
      };

      const html = renderCompletionHtml(mockWebview, mockResponse, 'test-nonce');

      // Should not crash and should show default values
      expect(html).toContain('Total Tokens');
      expect(html).toContain('0');
    });

    it('sorts artifacts in correct order', () => {
      const mockWebview = createMockWebview() as any;
      const mockResponse: OrchestrationResponse = {
        flowId: 'flow-123',
        sessionId: 'session-456',
        status: 'completed',
        artifacts: [
          { artifactId: 'art-4', artifactType: 'patch', version: 1 },
          { artifactId: 'art-1', artifactType: 'plan', version: 1 },
          { artifactId: 'art-3', artifactType: 'decision', version: 1 },
          { artifactId: 'art-2', artifactType: 'critique', version: 1 },
        ],
        usage: {
          totalInputTokens: 1000,
          totalOutputTokens: 500,
          totalLatencyMs: 5000
        }
      };

      const html = renderCompletionHtml(mockWebview, mockResponse, 'test-nonce');

      // Find positions of artifact types in HTML
      const planPos = html.indexOf('plan');
      const critiquePos = html.indexOf('critique');
      const decisionPos = html.indexOf('decision');
      const patchPos = html.indexOf('patch');

      // Verify they appear in correct order
      expect(planPos).toBeLessThan(critiquePos);
      expect(critiquePos).toBeLessThan(decisionPos);
      expect(decisionPos).toBeLessThan(patchPos);
    });
  });

  describe('renderPartialHtml', () => {
    it('renders partial failure HTML with error guidance', () => {
      const mockWebview = createMockWebview() as any;
      const mockResponse: OrchestrationResponse = {
        flowId: 'flow-123',
        sessionId: 'session-456',
        status: 'partial',
        artifacts: [
          { artifactId: 'art-1', artifactType: 'plan', version: 1 }
        ],
        errors: [
          {
            stepId: 'step-2',
            artifactType: 'critique',
            errorCode: 'PROVIDER_UNAVAILABLE',
            message: 'Provider is down'
          }
        ],
        usage: {
          totalInputTokens: 1000,
          totalOutputTokens: 500,
          totalLatencyMs: 5000
        }
      };

      const html = renderPartialHtml(mockWebview, mockResponse, 'test-nonce');

      expect(html).toContain('Partial Completion');
      expect(html).toContain('PROVIDER_UNAVAILABLE');
      expect(html).toContain('Check provider credentials');
    });

    it('escapes error messages and details', () => {
      const mockWebview = createMockWebview() as any;
      const mockResponse: OrchestrationResponse = {
        flowId: 'flow-123',
        sessionId: 'session-456',
        status: 'failed',
        artifacts: [],
        errors: [
          {
            stepId: 'step-1',
            artifactType: 'plan',
            errorCode: 'INTERNAL_ERROR',
            message: '<script>alert("xss")</script>',
            details: { error: '<img src=x>' }
          }
        ],
        usage: {
          totalInputTokens: 1000,
          totalOutputTokens: 500,
          totalLatencyMs: 5000
        }
      };

      const html = renderPartialHtml(mockWebview, mockResponse, 'test-nonce');

      // Verify XSS attempts are escaped
      expect(html).not.toContain('<script>alert("xss")</script>');
      expect(html).toContain('&lt;script&gt;');
      expect(html).not.toContain('<img src=x>');
    });

    it('handles failed status with zero artifacts', () => {
      const mockWebview = createMockWebview() as any;
      const mockResponse: OrchestrationResponse = {
        flowId: 'flow-123',
        sessionId: 'session-456',
        status: 'failed',
        artifacts: [],
        errors: [
          {
            stepId: 'step-1',
            artifactType: 'plan',
            errorCode: 'ORCHESTRATION_TIMEOUT',
            message: 'Flow timed out'
          }
        ],
        usage: {
          totalInputTokens: 1000,
          totalOutputTokens: 500,
          totalLatencyMs: 5000
        }
      };

      const html = renderPartialHtml(mockWebview, mockResponse, 'test-nonce');

      expect(html).toContain('Orchestration Failed');
      // When zero artifacts, the artifacts section is not rendered at all
      expect(html).toContain('Errors (1)');
    });

    it('handles missing errors array with null guard', () => {
      const mockWebview = createMockWebview() as any;
      const mockResponse: OrchestrationResponse = {
        flowId: 'flow-123',
        sessionId: 'session-456',
        status: 'partial',
        artifacts: [
          { artifactId: 'art-1', artifactType: 'plan', version: 1 }
        ],
        errors: undefined as any,
        usage: {
          totalInputTokens: 1000,
          totalOutputTokens: 500,
          totalLatencyMs: 5000
        }
      };

      const html = renderPartialHtml(mockWebview, mockResponse, 'test-nonce');

      // Should not crash and should show zero errors
      expect(html).toContain('Errors (0)');
    });
  });
});
