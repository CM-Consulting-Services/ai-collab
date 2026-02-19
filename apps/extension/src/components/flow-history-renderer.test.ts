/**
 * WBS 13.4.x: Flow history renderer tests
 */

import { describe, it, expect } from 'vitest';
import { renderFlowHistorySection, getFlowHistoryCss } from './flow-history-renderer';
import type { OrchestrationFlowSummaryType } from '@ai-collab/protocol';

describe('Flow History Renderer', () => {
  describe('renderFlowHistorySection', () => {
    it('should render empty state when no flows (13.4.x-history-empty)', () => {
      const html = renderFlowHistorySection([]);

      expect(html).toContain('Flow History');
      expect(html).toContain('No orchestration flows yet');
      expect(html).not.toContain('flow-item');
    });

    it('should render single flow (13.4.x-history-single)', () => {
      const flows: OrchestrationFlowSummaryType[] = [
        {
          flowId: 'flow-123',
          sessionId: 'session-123',
          status: 'completed',
          startTime: '2024-01-15T10:00:00Z',
          endTime: '2024-01-15T10:05:00Z',
          problemDescription: 'Test problem',
          artifactCount: 2
        }
      ];

      const html = renderFlowHistorySection(flows);

      expect(html).toContain('Flow History');
      expect(html).toContain('flow-item');
      expect(html).toContain('Test problem');
      expect(html).toContain('2 artifacts');
      expect(html).toContain('data-flow-id="flow-123"');
    });

    it('should render multiple flows (13.4.x-history-multiple)', () => {
      const flows: OrchestrationFlowSummaryType[] = [
        {
          flowId: 'flow-1',
          sessionId: 'session-123',
          status: 'completed',
          startTime: '2024-01-15T10:00:00Z',
          endTime: '2024-01-15T10:05:00Z',
          problemDescription: 'First flow',
          artifactCount: 1
        },
        {
          flowId: 'flow-2',
          sessionId: 'session-123',
          status: 'failed',
          startTime: '2024-01-15T10:10:00Z',
          endTime: '2024-01-15T10:12:00Z',
          problemDescription: 'Second flow',
          errorMessage: 'Something went wrong'
        }
      ];

      const html = renderFlowHistorySection(flows);

      expect(html).toContain('First flow');
      expect(html).toContain('Second flow');
      expect(html).toContain('1 artifact');
      expect(html).toContain('Something went wrong');
      expect(html).toContain('data-flow-id="flow-1"');
      expect(html).toContain('data-flow-id="flow-2"');
    });

    it('should disable re-run button for running flows (13.4.x-history-running-disabled)', () => {
      const flows: OrchestrationFlowSummaryType[] = [
        {
          flowId: 'flow-running',
          sessionId: 'session-123',
          status: 'running',
          startTime: '2024-01-15T10:00:00Z',
          problemDescription: 'Running flow'
        }
      ];

      const html = renderFlowHistorySection(flows);

      expect(html).toContain('disabled');
      expect(html).toContain('data-action="rerun"');
    });

    it('should enable re-run button for completed flows (13.4.x-history-completed-enabled)', () => {
      const flows: OrchestrationFlowSummaryType[] = [
        {
          flowId: 'flow-done',
          sessionId: 'session-123',
          status: 'completed',
          startTime: '2024-01-15T10:00:00Z',
          endTime: '2024-01-15T10:05:00Z',
          problemDescription: 'Completed flow'
        }
      ];

      const html = renderFlowHistorySection(flows);

      expect(html).not.toContain('disabled');
      expect(html).toContain('data-action="rerun"');
      expect(html).toContain('data-flow-id="flow-done"');
    });

    it('should handle missing optional fields (13.4.x-history-optional-fields)', () => {
      const flows: OrchestrationFlowSummaryType[] = [
        {
          flowId: 'flow-minimal',
          sessionId: 'session-123',
          status: 'completed',
          startTime: '2024-01-15T10:00:00Z'
          // No endTime, problemDescription, artifactCount, errorMessage
        }
      ];

      const html = renderFlowHistorySection(flows);

      expect(html).toContain('flow-item');
      expect(html).toContain('No description');
      expect(html).toContain('0 artifacts');
      expect(html).not.toContain('flow-error');
    });

    it('should escape HTML in user content (13.4.x-history-xss)', () => {
      const flows: OrchestrationFlowSummaryType[] = [
        {
          flowId: 'flow-xss',
          sessionId: 'session-123',
          status: 'completed',
          startTime: '2024-01-15T10:00:00Z',
          problemDescription: '<script>alert("xss")</script>',
          errorMessage: '<img src=x onerror=alert(1)>'
        }
      ];

      const html = renderFlowHistorySection(flows);

      expect(html).not.toContain('<script>');
      expect(html).not.toContain('<img src=x');
      expect(html).toContain('&lt;script&gt;');
      expect(html).toContain('&lt;img');
    });

    it('should not use inline styles (13.4.x-history-no-inline-styles)', () => {
      const flows: OrchestrationFlowSummaryType[] = [
        {
          flowId: 'flow-1',
          sessionId: 'session-123',
          status: 'completed',
          startTime: '2024-01-15T10:00:00Z',
          problemDescription: 'Test'
        }
      ];

      const html = renderFlowHistorySection(flows);

      // Should use CSS classes, not inline styles
      expect(html).not.toContain('style=');
    });

    it('should render artifact count with correct pluralization (13.4.x-history-pluralization)', () => {
      const flows: OrchestrationFlowSummaryType[] = [
        {
          flowId: 'flow-single',
          sessionId: 'session-123',
          status: 'completed',
          startTime: '2024-01-15T10:00:00Z',
          artifactCount: 1
        },
        {
          flowId: 'flow-multiple',
          sessionId: 'session-123',
          status: 'completed',
          startTime: '2024-01-15T10:05:00Z',
          artifactCount: 3
        }
      ];

      const html = renderFlowHistorySection(flows);

      expect(html).toContain('1 artifact'); // Singular
      expect(html).toContain('3 artifacts'); // Plural
    });
  });

  describe('getFlowHistoryCss', () => {
    it('should return CSS rules (13.4.x-history-css)', () => {
      const css = getFlowHistoryCss();

      expect(css).toContain('.flow-history-container');
      expect(css).toContain('.flow-item');
      expect(css).toContain('.flow-action-button');
    });

    it('should use VS Code CSS variables (13.4.x-history-css-vars)', () => {
      const css = getFlowHistoryCss();

      expect(css).toContain('var(--vscode-');
    });
  });
});
