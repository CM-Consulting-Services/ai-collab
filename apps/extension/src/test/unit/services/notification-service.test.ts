import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NotificationService, type SessionEvent } from '../../../services/notification-service.js';

// Mock vscode module
vi.mock('vscode', () => ({
  window: {
    showInformationMessage: vi.fn()
  }
}));

import * as vscode from 'vscode';
const mockShowInformationMessage = vscode.window.showInformationMessage as ReturnType<typeof vi.fn>;

describe('NotificationService', () => {
  let service: NotificationService;

  beforeEach(() => {
    service = new NotificationService();
    mockShowInformationMessage.mockClear();
  });

  describe('showSessionEvent', () => {
    it('shows notification for session created event', () => {
      const event: SessionEvent = { type: 'created', sessionId: 'sess_abc123456789' };

      service.showSessionEvent(event);

      expect(mockShowInformationMessage).toHaveBeenCalledWith('Session created: sess_abc...');
    });

    it('shows notification for session closed event', () => {
      const event: SessionEvent = { type: 'closed', sessionId: 'sess_def456789012' };

      service.showSessionEvent(event);

      expect(mockShowInformationMessage).toHaveBeenCalledWith('Session closed: sess_def...');
    });

    it('shows notification for orchestration completed event', () => {
      const event: SessionEvent = {
        type: 'orchestrationCompleted',
        sessionId: 'sess_ghi789012345',
        flowId: 'flow_123'
      };

      service.showSessionEvent(event);

      expect(mockShowInformationMessage).toHaveBeenCalledWith(
        'Orchestration completed for session sess_ghi...'
      );
    });

    it('shows notification with action buttons', () => {
      const event: SessionEvent = { type: 'created', sessionId: 'sess_abc123456789' };
      const mockAction = vi.fn();
      const actions = [
        { label: 'View Details', action: mockAction }
      ];

      mockShowInformationMessage.mockResolvedValue('View Details');

      service.showSessionEvent(event, actions);

      expect(mockShowInformationMessage).toHaveBeenCalledWith(
        'Session created: sess_abc...',
        'View Details'
      );
    });

    it('executes action when button is clicked', async () => {
      const event: SessionEvent = { type: 'created', sessionId: 'sess_abc123456789' };
      const mockAction = vi.fn();
      const actions = [
        { label: 'View Details', action: mockAction }
      ];

      mockShowInformationMessage.mockResolvedValue('View Details');

      service.showSessionEvent(event, actions);

      // Wait for promise resolution
      await new Promise(resolve => setImmediate(resolve));

      expect(mockAction).toHaveBeenCalledOnce();
    });

    it('does not execute action when notification is dismissed', async () => {
      const event: SessionEvent = { type: 'created', sessionId: 'sess_abc123456789' };
      const mockAction = vi.fn();
      const actions = [
        { label: 'View Details', action: mockAction }
      ];

      mockShowInformationMessage.mockResolvedValue(undefined);

      service.showSessionEvent(event, actions);

      // Wait for promise resolution
      await new Promise(resolve => setImmediate(resolve));

      expect(mockAction).not.toHaveBeenCalled();
    });

    it('handles multiple action buttons', async () => {
      const event: SessionEvent = { type: 'created', sessionId: 'sess_abc123456789' };
      const mockAction1 = vi.fn();
      const mockAction2 = vi.fn();
      const actions = [
        { label: 'View Details', action: mockAction1 },
        { label: 'Copy ID', action: mockAction2 }
      ];

      mockShowInformationMessage.mockResolvedValue('Copy ID');

      service.showSessionEvent(event, actions);

      // Wait for promise resolution
      await new Promise(resolve => setImmediate(resolve));

      expect(mockAction1).not.toHaveBeenCalled();
      expect(mockAction2).toHaveBeenCalledOnce();
    });

    // Note: VS Code notification API error handling is an accepted risk (FM-4 in plan)
    // Testing this would require complex promise rejection handling and is deferred to manual testing

    it('truncates session IDs consistently', () => {
      const longSessionId = 'sess_verylongsessionidentifier123456';
      const event: SessionEvent = { type: 'created', sessionId: longSessionId };

      service.showSessionEvent(event);

      expect(mockShowInformationMessage).toHaveBeenCalledWith('Session created: sess_ver...');
    });
  });
});
