/**
 * WBS 13.4.x: Flow status badge tests
 */

import { describe, it, expect } from 'vitest';
import { renderStatusBadge, getStatusBadgeCss } from './flow-status-badge';
import type { FlowStatusType } from '@ai-collab/protocol';

describe('Flow Status Badge', () => {
  describe('renderStatusBadge', () => {
    it('should render completed status badge (13.4.x-badge-completed)', () => {
      const html = renderStatusBadge('completed' as FlowStatusType);

      expect(html).toContain('status-badge');
      expect(html).toContain('status-completed');
      expect(html).toContain('completed');
      expect(html).not.toContain('style='); // No inline styles
    });

    it('should render failed status badge (13.4.x-badge-failed)', () => {
      const html = renderStatusBadge('failed' as FlowStatusType);

      expect(html).toContain('status-badge');
      expect(html).toContain('status-failed');
      expect(html).toContain('failed');
      expect(html).not.toContain('style=');
    });

    it('should render partial status badge (13.4.x-badge-partial)', () => {
      const html = renderStatusBadge('partial' as FlowStatusType);

      expect(html).toContain('status-badge');
      expect(html).toContain('status-partial');
      expect(html).toContain('partial');
      expect(html).not.toContain('style=');
    });

    it('should render running status badge (13.4.x-badge-running)', () => {
      const html = renderStatusBadge('running' as FlowStatusType);

      expect(html).toContain('status-badge');
      expect(html).toContain('status-running');
      expect(html).toContain('running');
      expect(html).not.toContain('style=');
    });

    it('should render cancelled status badge (13.4.x-badge-cancelled)', () => {
      const html = renderStatusBadge('cancelled' as FlowStatusType);

      expect(html).toContain('status-badge');
      expect(html).toContain('status-cancelled');
      expect(html).toContain('cancelled');
      expect(html).not.toContain('style=');
    });

    it('should escape HTML in status text (13.4.x-badge-xss)', () => {
      // This test is hypothetical - in practice status comes from enum
      // But we verify escapeHtml is used
      const html = renderStatusBadge('<script>alert("xss")</script>' as any);

      expect(html).not.toContain('<script>');
      expect(html).toContain('&lt;script&gt;');
    });
  });

  describe('getStatusBadgeCss', () => {
    it('should return CSS rules for all statuses (13.4.x-badge-css)', () => {
      const css = getStatusBadgeCss();

      expect(css).toContain('.status-badge');
      expect(css).toContain('.status-completed');
      expect(css).toContain('.status-failed');
      expect(css).toContain('.status-partial');
      expect(css).toContain('.status-running');
      expect(css).toContain('.status-cancelled');
    });

    it('should use VS Code CSS variables (13.4.x-badge-css-vars)', () => {
      const css = getStatusBadgeCss();

      expect(css).toContain('var(--vscode-charts-green)');
      expect(css).toContain('var(--vscode-charts-red)');
      expect(css).toContain('var(--vscode-charts-yellow)');
      expect(css).toContain('var(--vscode-charts-blue)');
      expect(css).toContain('var(--vscode-descriptionForeground)');
    });

    it('should not contain inline style attributes (13.4.x-badge-no-inline)', () => {
      const css = getStatusBadgeCss();

      // CSS should be in style block, not inline
      expect(css).not.toContain('style=');
    });
  });
});
