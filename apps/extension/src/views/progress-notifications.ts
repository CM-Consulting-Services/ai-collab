/**
 * Progress Notifications
 *
 * VS Code notification logic for orchestration milestones.
 * Links notifications to progress view actions.
 *
 * WBS 13.2.4 - Phase 5
 */

import * as vscode from 'vscode';
import { truncateId } from '../utils/string-utils';
import type { FlowState, BucketName } from './progress-event-handler';

/**
 * Orchestration milestone events that trigger notifications
 */
export type OrchestrationMilestone =
  | { type: 'started'; flowId: string; sessionId: string }
  | { type: 'completed'; flowId: string; sessionId: string; artifactCount: number }
  | { type: 'failed'; flowId: string; sessionId: string; errorMessage?: string }
  | { type: 'partial'; flowId: string; sessionId: string; artifactCount: number };

/**
 * Action callback for notification buttons
 */
export interface ProgressNotificationAction {
  label: string;
  action: () => void | Promise<void>;
}

/**
 * Injectable interface for testability
 */
export interface IProgressNotificationService {
  showMilestone(milestone: OrchestrationMilestone, actions?: ProgressNotificationAction[]): void;
}

/**
 * VS Code implementation of progress notification service
 */
export class ProgressNotificationService implements IProgressNotificationService {
  /**
   * Shows notification for orchestration milestone.
   * Fire-and-forget: does not wait for user interaction.
   *
   * @param milestone - The milestone event to notify about
   * @param actions - Optional action buttons for the notification
   */
  showMilestone(milestone: OrchestrationMilestone, actions?: ProgressNotificationAction[]): void {
    const message = this.formatMilestoneMessage(milestone);
    const notificationType = this.getMilestoneNotificationType(milestone);

    if (actions && actions.length > 0) {
      const labels = actions.map(a => a.label);
      const showNotification = this.getNotificationMethod(notificationType);

      showNotification(message, ...labels).then(
        (selected) => {
          const action = actions.find(a => a.label === selected);
          if (action) {
            // Handle both sync and async actions
            Promise.resolve(action.action()).catch((err: unknown) => {
              console.error('Notification action failed:', err);
            });
          }
        },
        (err: unknown) => {
          // Log error but do not propagate (fire-and-forget)
          console.error('Notification failed:', err);
        }
      );
    } else {
      const showNotification = this.getNotificationMethod(notificationType);
      showNotification(message);
    }
  }

  /**
   * Formats milestone event into user-facing message
   */
  private formatMilestoneMessage(milestone: OrchestrationMilestone): string {
    const flowIdShort = truncateId(milestone.flowId, 8);
    const sessionIdShort = truncateId(milestone.sessionId, 8);

    switch (milestone.type) {
      case 'started':
        return `Orchestration started (flow: ${flowIdShort})`;

      case 'completed':
        if (milestone.artifactCount === 0) {
          return `Orchestration completed (flow: ${flowIdShort}, no artifacts observed)`;
        } else if (milestone.artifactCount === 1) {
          return `Orchestration completed (flow: ${flowIdShort}, 1 artifact)`;
        } else {
          return `Orchestration completed (flow: ${flowIdShort}, ${milestone.artifactCount} artifacts)`;
        }

      case 'failed':
        if (milestone.errorMessage) {
          return `Orchestration failed (flow: ${flowIdShort}): ${milestone.errorMessage}`;
        } else {
          return `Orchestration failed (flow: ${flowIdShort})`;
        }

      case 'partial':
        if (milestone.artifactCount === 1) {
          return `Orchestration partially completed (flow: ${flowIdShort}, 1 artifact)`;
        } else {
          return `Orchestration partially completed (flow: ${flowIdShort}, ${milestone.artifactCount} artifacts)`;
        }
    }
  }

  /**
   * Determines notification type (info, warning, error) based on milestone
   */
  private getMilestoneNotificationType(milestone: OrchestrationMilestone): 'info' | 'warning' | 'error' {
    switch (milestone.type) {
      case 'started':
        return 'info';
      case 'completed':
        return 'info';
      case 'partial':
        return 'warning';
      case 'failed':
        return 'error';
    }
  }

  /**
   * Gets the VS Code notification method for the given type
   */
  private getNotificationMethod(
    type: 'info' | 'warning' | 'error'
  ): typeof vscode.window.showInformationMessage {
    switch (type) {
      case 'info':
        return vscode.window.showInformationMessage.bind(vscode.window);
      case 'warning':
        return vscode.window.showWarningMessage.bind(vscode.window);
      case 'error':
        return vscode.window.showErrorMessage.bind(vscode.window);
    }
  }
}

/**
 * Helper to create milestone events from flow state transitions
 */
export class MilestoneDetector {
  private flowStates: Map<string, FlowState> = new Map();

  /**
   * Detects milestone events based on flow state transitions.
   * Returns milestone event if a transition occurred, undefined otherwise.
   *
   * @param flowId - The flow ID
   * @param newState - The new flow state
   * @param sessionId - The session ID
   * @param artifactCount - Count of artifacts observed (for completed/partial/failed)
   * @param errorMessage - Error message (for failed state)
   * @returns Milestone event if transition detected, undefined otherwise
   */
  detectTransition(
    flowId: string,
    newState: FlowState,
    sessionId: string,
    artifactCount: number = 0,
    errorMessage?: string
  ): OrchestrationMilestone | undefined {
    const previousState = this.flowStates.get(flowId);
    this.flowStates.set(flowId, newState);

    // Detect milestone based on state transition
    if (newState === 'running' && previousState === 'initializing') {
      return { type: 'started', flowId, sessionId };
    }

    if (newState === 'completed' && previousState === 'running') {
      return { type: 'completed', flowId, sessionId, artifactCount };
    }

    if (newState === 'partial' && previousState === 'running') {
      return { type: 'partial', flowId, sessionId, artifactCount };
    }

    if (newState === 'failed' && (previousState === 'running' || previousState === 'initializing')) {
      return { type: 'failed', flowId, sessionId, errorMessage };
    }

    // No milestone for other transitions
    return undefined;
  }

  /**
   * Clears state for a flow (called on cleanup)
   */
  clearFlow(flowId: string): void {
    this.flowStates.delete(flowId);
  }
}

/**
 * Creates a "View Progress" action that reveals the progress view
 */
export function createViewProgressAction(
  revealCallback: () => void | Promise<void>
): ProgressNotificationAction {
  return {
    label: 'View Progress',
    action: revealCallback,
  };
}

/**
 * Creates a "View Details" action (generic, can be used for errors or artifacts)
 */
export function createViewDetailsAction(
  revealCallback: () => void | Promise<void>
): ProgressNotificationAction {
  return {
    label: 'View Details',
    action: revealCallback,
  };
}

/**
 * Creates a "Retry" action
 */
export function createRetryAction(
  retryCallback: () => void | Promise<void>
): ProgressNotificationAction {
  return {
    label: 'Retry',
    action: retryCallback,
  };
}
