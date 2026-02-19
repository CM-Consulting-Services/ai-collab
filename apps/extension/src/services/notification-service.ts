import * as vscode from 'vscode';
import { truncateSessionId, formatUnknownError } from '../shared/session-ui.js';

export type SessionEvent =
  | { type: 'created'; sessionId: string }
  | { type: 'closed'; sessionId: string }
  | { type: 'orchestrationCompleted'; sessionId: string; flowId: string };

export interface NotificationAction {
  label: string;
  action: () => void;
}

/**
 * Injectable notification service for testability.
 */
export interface INotificationService {
  showSessionEvent(event: SessionEvent, actions?: NotificationAction[]): void;
}

/**
 * VS Code notification service implementation.
 */
export class NotificationService implements INotificationService {
  /**
   * Shows notification for session event.
   * Fire-and-forget: does not wait for user interaction.
   */
  showSessionEvent(event: SessionEvent, actions?: NotificationAction[]): void {
    const message = this.formatEventMessage(event);

    if (actions && actions.length > 0) {
      const labels = actions.map(a => a.label);
      vscode.window.showInformationMessage(message, ...labels).then((selected) => {
        const action = actions.find(a => a.label === selected);
        if (action) {
          action.action();
        }
      }, (err: unknown) => {
        // Log error but do not propagate
        console.error('Notification failed:', formatUnknownError(err));
      });
    } else {
      vscode.window.showInformationMessage(message);
    }
  }

  private formatEventMessage(event: SessionEvent): string {
    switch (event.type) {
      case 'created':
        return `Session created: ${truncateSessionId(event.sessionId)}`;
      case 'closed':
        return `Session closed: ${truncateSessionId(event.sessionId)}`;
      case 'orchestrationCompleted':
        return `Orchestration completed for session ${truncateSessionId(event.sessionId)}`;
    }
  }
}
