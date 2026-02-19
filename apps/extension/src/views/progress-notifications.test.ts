/**
 * Tests for Progress Notifications
 *
 * WBS 13.2.4 - Phase 5
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as vscode from 'vscode';
import {
  ProgressNotificationService,
  MilestoneDetector,
  createViewProgressAction,
  createViewDetailsAction,
  createRetryAction,
  type OrchestrationMilestone,
  type ProgressNotificationAction,
} from './progress-notifications';

// Mock vscode.window notification methods
vi.mock('vscode', () => ({
  window: {
    showInformationMessage: vi.fn().mockResolvedValue(undefined),
    showWarningMessage: vi.fn().mockResolvedValue(undefined),
    showErrorMessage: vi.fn().mockResolvedValue(undefined),
  },
}));

describe('ProgressNotificationService', () => {
  let service: ProgressNotificationService;

  beforeEach(() => {
    service = new ProgressNotificationService();
    vi.clearAllMocks();
  });

  describe('PROG-13.2-NOTIF-1: Notifications appear', () => {
    it('shows information notification for started milestone', () => {
      const milestone: OrchestrationMilestone = {
        type: 'started',
        flowId: 'flow-123',
        sessionId: 'sess-456',
      };

      service.showMilestone(milestone);

      expect(vscode.window.showInformationMessage).toHaveBeenCalledWith(
        expect.stringContaining('Orchestration started')
      );
      expect(vscode.window.showInformationMessage).toHaveBeenCalledWith(
        expect.stringContaining('flow-123')
      );
    });

    it('shows information notification for completed milestone with artifact count', () => {
      const milestone: OrchestrationMilestone = {
        type: 'completed',
        flowId: 'flow-789',
        sessionId: 'sess-abc',
        artifactCount: 3,
      };

      service.showMilestone(milestone);

      expect(vscode.window.showInformationMessage).toHaveBeenCalledWith(
        expect.stringContaining('Orchestration completed')
      );
      expect(vscode.window.showInformationMessage).toHaveBeenCalledWith(
        expect.stringContaining('3 artifacts')
      );
    });

    it('shows information notification for completed milestone with no artifacts', () => {
      const milestone: OrchestrationMilestone = {
        type: 'completed',
        flowId: 'flow-999',
        sessionId: 'sess-xyz',
        artifactCount: 0,
      };

      service.showMilestone(milestone);

      expect(vscode.window.showInformationMessage).toHaveBeenCalledWith(
        expect.stringContaining('no artifacts observed')
      );
    });

    it('shows information notification for completed milestone with single artifact', () => {
      const milestone: OrchestrationMilestone = {
        type: 'completed',
        flowId: 'flow-111',
        sessionId: 'sess-222',
        artifactCount: 1,
      };

      service.showMilestone(milestone);

      expect(vscode.window.showInformationMessage).toHaveBeenCalledWith(
        expect.stringContaining('1 artifact')
      );
    });

    it('shows warning notification for partial milestone', () => {
      const milestone: OrchestrationMilestone = {
        type: 'partial',
        flowId: 'flow-partial',
        sessionId: 'sess-partial',
        artifactCount: 2,
      };

      service.showMilestone(milestone);

      expect(vscode.window.showWarningMessage).toHaveBeenCalledWith(
        expect.stringContaining('Orchestration partially completed')
      );
      expect(vscode.window.showWarningMessage).toHaveBeenCalledWith(
        expect.stringContaining('2 artifacts')
      );
    });

    it('shows error notification for failed milestone', () => {
      const milestone: OrchestrationMilestone = {
        type: 'failed',
        flowId: 'flow-fail',
        sessionId: 'sess-fail',
        errorMessage: 'Provider unavailable',
      };

      service.showMilestone(milestone);

      expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
        expect.stringContaining('Orchestration failed')
      );
      expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
        expect.stringContaining('Provider unavailable')
      );
    });

    it('shows error notification for failed milestone without error message', () => {
      const milestone: OrchestrationMilestone = {
        type: 'failed',
        flowId: 'flow-fail-2',
        sessionId: 'sess-fail-2',
      };

      service.showMilestone(milestone);

      expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
        expect.stringContaining('Orchestration failed')
      );
    });
  });

  describe('PROG-13.2-NOTIF-2: Notification actions navigate', () => {
    it('passes action labels to notification', () => {
      const milestone: OrchestrationMilestone = {
        type: 'completed',
        flowId: 'flow-actions',
        sessionId: 'sess-actions',
        artifactCount: 1,
      };

      const actions: ProgressNotificationAction[] = [
        { label: 'View Progress', action: vi.fn() },
        { label: 'Dismiss', action: vi.fn() },
      ];

      service.showMilestone(milestone, actions);

      expect(vscode.window.showInformationMessage).toHaveBeenCalledWith(
        expect.any(String),
        'View Progress',
        'Dismiss'
      );
    });

    it('executes action callback when user selects action', async () => {
      const milestone: OrchestrationMilestone = {
        type: 'completed',
        flowId: 'flow-exec',
        sessionId: 'sess-exec',
        artifactCount: 1,
      };

      const actionCallback = vi.fn();
      const actions: ProgressNotificationAction[] = [
        { label: 'View Progress', action: actionCallback },
      ];

      // Mock user selecting "View Progress"
      vi.mocked(vscode.window.showInformationMessage).mockResolvedValue('View Progress' as any);

      service.showMilestone(milestone, actions);

      // Wait for promise resolution
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(actionCallback).toHaveBeenCalled();
    });

    it('handles async action callback', async () => {
      const milestone: OrchestrationMilestone = {
        type: 'completed',
        flowId: 'flow-async',
        sessionId: 'sess-async',
        artifactCount: 1,
      };

      const asyncCallback = vi.fn().mockResolvedValue(undefined);
      const actions: ProgressNotificationAction[] = [
        { label: 'View Details', action: asyncCallback },
      ];

      vi.mocked(vscode.window.showInformationMessage).mockResolvedValue('View Details' as any);

      service.showMilestone(milestone, actions);

      await new Promise(resolve => setTimeout(resolve, 0));

      expect(asyncCallback).toHaveBeenCalled();
    });

    it('does not throw if user dismisses notification', async () => {
      const milestone: OrchestrationMilestone = {
        type: 'started',
        flowId: 'flow-dismiss',
        sessionId: 'sess-dismiss',
      };

      const actionCallback = vi.fn();
      const actions: ProgressNotificationAction[] = [
        { label: 'View Progress', action: actionCallback },
      ];

      // Mock user dismissing notification (returns undefined)
      vi.mocked(vscode.window.showInformationMessage).mockResolvedValue(undefined as any);

      expect(() => {
        service.showMilestone(milestone, actions);
      }).not.toThrow();

      await new Promise(resolve => setTimeout(resolve, 0));

      expect(actionCallback).not.toHaveBeenCalled();
    });

    it('logs error if notification fails but does not throw', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      const milestone: OrchestrationMilestone = {
        type: 'started',
        flowId: 'flow-error',
        sessionId: 'sess-error',
      };

      const actions: ProgressNotificationAction[] = [
        { label: 'Action', action: vi.fn() },
      ];

      vi.mocked(vscode.window.showInformationMessage).mockRejectedValue(new Error('Notification error'));

      expect(() => {
        service.showMilestone(milestone, actions);
      }).not.toThrow();

      await new Promise(resolve => setTimeout(resolve, 0));

      expect(consoleErrorSpy).toHaveBeenCalled();

      consoleErrorSpy.mockRestore();
    });
  });
});

describe('MilestoneDetector', () => {
  let detector: MilestoneDetector;

  beforeEach(() => {
    detector = new MilestoneDetector();
  });

  describe('PROG-13.2-MILESTONE-1: Detects state transitions', () => {
    it('detects started milestone on initializing -> running transition', () => {
      const milestone1 = detector.detectTransition('flow-1', 'initializing', 'sess-1');
      expect(milestone1).toBeUndefined();

      const milestone2 = detector.detectTransition('flow-1', 'running', 'sess-1');
      expect(milestone2).toEqual({
        type: 'started',
        flowId: 'flow-1',
        sessionId: 'sess-1',
      });
    });

    it('detects completed milestone on running -> completed transition', () => {
      detector.detectTransition('flow-2', 'initializing', 'sess-2');
      detector.detectTransition('flow-2', 'running', 'sess-2');

      const milestone = detector.detectTransition('flow-2', 'completed', 'sess-2', 3);
      expect(milestone).toEqual({
        type: 'completed',
        flowId: 'flow-2',
        sessionId: 'sess-2',
        artifactCount: 3,
      });
    });

    it('detects partial milestone on running -> partial transition', () => {
      detector.detectTransition('flow-3', 'initializing', 'sess-3');
      detector.detectTransition('flow-3', 'running', 'sess-3');

      const milestone = detector.detectTransition('flow-3', 'partial', 'sess-3', 1);
      expect(milestone).toEqual({
        type: 'partial',
        flowId: 'flow-3',
        sessionId: 'sess-3',
        artifactCount: 1,
      });
    });

    it('detects failed milestone on running -> failed transition', () => {
      detector.detectTransition('flow-4', 'initializing', 'sess-4');
      detector.detectTransition('flow-4', 'running', 'sess-4');

      const milestone = detector.detectTransition('flow-4', 'failed', 'sess-4', 0, 'Provider error');
      expect(milestone).toEqual({
        type: 'failed',
        flowId: 'flow-4',
        sessionId: 'sess-4',
        errorMessage: 'Provider error',
      });
    });

    it('detects failed milestone on initializing -> failed transition', () => {
      detector.detectTransition('flow-5', 'initializing', 'sess-5');

      const milestone = detector.detectTransition('flow-5', 'failed', 'sess-5', 0, 'Connection failed');
      expect(milestone).toEqual({
        type: 'failed',
        flowId: 'flow-5',
        sessionId: 'sess-5',
        errorMessage: 'Connection failed',
      });
    });

    it('does not detect milestone for non-terminal transitions', () => {
      detector.detectTransition('flow-6', 'initializing', 'sess-6');
      const milestone = detector.detectTransition('flow-6', 'initializing', 'sess-6');
      expect(milestone).toBeUndefined();
    });

    it('handles multiple flows independently', () => {
      detector.detectTransition('flow-a', 'initializing', 'sess-a');
      detector.detectTransition('flow-b', 'initializing', 'sess-b');

      const milestoneA = detector.detectTransition('flow-a', 'running', 'sess-a');
      expect(milestoneA).toEqual({
        type: 'started',
        flowId: 'flow-a',
        sessionId: 'sess-a',
      });

      const milestoneB = detector.detectTransition('flow-b', 'running', 'sess-b');
      expect(milestoneB).toEqual({
        type: 'started',
        flowId: 'flow-b',
        sessionId: 'sess-b',
      });
    });
  });

  describe('PROG-13.2-MILESTONE-2: Clears flow state', () => {
    it('clears flow state on clearFlow', () => {
      detector.detectTransition('flow-clear', 'initializing', 'sess-clear');
      detector.detectTransition('flow-clear', 'running', 'sess-clear');

      detector.clearFlow('flow-clear');

      // After clear, next running transition should trigger started again
      const milestone = detector.detectTransition('flow-clear', 'running', 'sess-clear');
      expect(milestone).toBeUndefined(); // No previous state, so no transition from initializing
    });
  });
});

describe('Action helpers', () => {
  describe('createViewProgressAction', () => {
    it('creates action with View Progress label', () => {
      const callback = vi.fn();
      const action = createViewProgressAction(callback);

      expect(action.label).toBe('View Progress');
      expect(action.action).toBe(callback);
    });
  });

  describe('createViewDetailsAction', () => {
    it('creates action with View Details label', () => {
      const callback = vi.fn();
      const action = createViewDetailsAction(callback);

      expect(action.label).toBe('View Details');
      expect(action.action).toBe(callback);
    });
  });

  describe('createRetryAction', () => {
    it('creates action with Retry label', () => {
      const callback = vi.fn();
      const action = createRetryAction(callback);

      expect(action.label).toBe('Retry');
      expect(action.action).toBe(callback);
    });
  });
});
