import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { HealthCheckService } from './health-check-service.js';
import { ConnectionState } from '../types.js';
import type { HealthCheck, HealthStatus } from '../api/health-check.js';
import type { ApiResult } from '../api/errors.js';
import * as vscode from 'vscode';

// Mock vscode module
vi.mock('vscode', () => ({
  window: {
    showInformationMessage: vi.fn()
  },
  EventEmitter: class {
    private listeners: Array<(arg: any) => void> = [];
    event = (listener: (arg: any) => void) => {
      this.listeners.push(listener);
      return { dispose: () => {} };
    };
    fire(arg: any) {
      this.listeners.forEach(l => l(arg));
    }
    dispose() {
      this.listeners = [];
    }
  }
}));

describe('HealthCheckService', () => {
  let mockHealthCheck: HealthCheck;
  let service: HealthCheckService;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();

    mockHealthCheck = {
      check: vi.fn()
    } as any;
  });

  afterEach(() => {
    if (service) {
      service.dispose();
    }
    vi.useRealTimers();
  });

  describe('initialization', () => {
    it('starts with Disconnected status', () => {
      service = new HealthCheckService(mockHealthCheck, 10000);
      expect(service.getStatus()).toBe(ConnectionState.Disconnected);
    });
  });

  describe('start', () => {
    it('performs immediate health check on start', async () => {
      vi.mocked(mockHealthCheck.check).mockResolvedValue({
        ok: true,
        data: { healthy: true }
      });

      service = new HealthCheckService(mockHealthCheck, 10000);
      service.start();

      // Wait for initial check
      await vi.advanceTimersByTimeAsync(0);

      expect(mockHealthCheck.check).toHaveBeenCalled();
    });

    it('updates status to Connected when health check succeeds', async () => {
      vi.mocked(mockHealthCheck.check).mockResolvedValue({
        ok: true,
        data: { healthy: true }
      });

      service = new HealthCheckService(mockHealthCheck, 10000);
      service.start();

      // Wait for initial check
      await vi.advanceTimersByTimeAsync(0);

      expect(service.getStatus()).toBe(ConnectionState.Connected);
    });

    it('updates status to Disconnected when health check fails', async () => {
      vi.mocked(mockHealthCheck.check).mockResolvedValue({
        ok: false,
        error: {
          errorCode: 'INTERNAL_ERROR',
          message: 'Connection failed'
        }
      });

      service = new HealthCheckService(mockHealthCheck, 10000);
      service.start();

      // Wait for initial check
      await vi.advanceTimersByTimeAsync(0);

      expect(service.getStatus()).toBe(ConnectionState.Disconnected);
    });

    it('updates status to Disconnected when health check throws', async () => {
      vi.mocked(mockHealthCheck.check).mockRejectedValue(new Error('Network error'));

      service = new HealthCheckService(mockHealthCheck, 10000);
      service.start();

      // Wait for initial check
      await vi.advanceTimersByTimeAsync(0);

      expect(service.getStatus()).toBe(ConnectionState.Disconnected);
    });

    it('schedules periodic health checks', async () => {
      vi.mocked(mockHealthCheck.check).mockResolvedValue({
        ok: true,
        data: { healthy: true }
      });

      service = new HealthCheckService(mockHealthCheck, 5000);
      service.start();

      await vi.advanceTimersByTimeAsync(0);
      expect(mockHealthCheck.check).toHaveBeenCalledTimes(1);

      await vi.advanceTimersByTimeAsync(5000);
      expect(mockHealthCheck.check).toHaveBeenCalledTimes(2);

      await vi.advanceTimersByTimeAsync(5000);
      expect(mockHealthCheck.check).toHaveBeenCalledTimes(3);
    });

    it('does not start multiple intervals if called multiple times', async () => {
      vi.mocked(mockHealthCheck.check).mockResolvedValue({
        ok: true,
        data: { healthy: true }
      });

      service = new HealthCheckService(mockHealthCheck, 5000);
      service.start();
      service.start();
      service.start();

      await vi.advanceTimersByTimeAsync(0);
      await vi.advanceTimersByTimeAsync(5000);

      // Should only have 2 calls (initial + one interval), not 6
      expect(mockHealthCheck.check).toHaveBeenCalledTimes(2);
    });
  });

  describe('stop', () => {
    it('stops periodic health checks', async () => {
      vi.mocked(mockHealthCheck.check).mockResolvedValue({
        ok: true,
        data: { healthy: true }
      });

      service = new HealthCheckService(mockHealthCheck, 5000);
      service.start();

      await vi.advanceTimersByTimeAsync(0);
      expect(mockHealthCheck.check).toHaveBeenCalledTimes(1);

      service.stop();

      await vi.advanceTimersByTimeAsync(10000);

      // Should still be 1 (no more checks after stop)
      expect(mockHealthCheck.check).toHaveBeenCalledTimes(1);
    });
  });

  describe('status change events', () => {
    it('emits event when status changes from Disconnected to Connected', async () => {
      vi.mocked(mockHealthCheck.check).mockResolvedValue({
        ok: true,
        data: { healthy: true }
      });

      service = new HealthCheckService(mockHealthCheck, 10000);

      const listener = vi.fn();
      service.onStatusChange(listener);

      service.start();
      await vi.advanceTimersByTimeAsync(0);

      expect(listener).toHaveBeenCalledWith(ConnectionState.Connected);
    });

    it('emits event when status changes from Connected to Disconnected', async () => {
      // First check succeeds
      vi.mocked(mockHealthCheck.check).mockResolvedValueOnce({
        ok: true,
        data: { healthy: true }
      });

      service = new HealthCheckService(mockHealthCheck, 5000);

      const listener = vi.fn();
      service.onStatusChange(listener);

      service.start();
      await vi.advanceTimersByTimeAsync(0);

      expect(listener).toHaveBeenCalledWith(ConnectionState.Connected);

      // Second check fails
      vi.mocked(mockHealthCheck.check).mockResolvedValueOnce({
        ok: false,
        error: {
          errorCode: 'INTERNAL_ERROR',
          message: 'Connection lost'
        }
      });

      await vi.advanceTimersByTimeAsync(5000);

      expect(listener).toHaveBeenCalledWith(ConnectionState.Disconnected);
    });

    it('does not emit event when status remains the same', async () => {
      vi.mocked(mockHealthCheck.check).mockResolvedValue({
        ok: true,
        data: { healthy: true }
      });

      service = new HealthCheckService(mockHealthCheck, 5000);

      const listener = vi.fn();
      service.onStatusChange(listener);

      service.start();
      await vi.advanceTimersByTimeAsync(0);

      expect(listener).toHaveBeenCalledTimes(1);

      await vi.advanceTimersByTimeAsync(5000);

      // Still only 1 call (status didn't change)
      expect(listener).toHaveBeenCalledTimes(1);
    });
  });

  describe('reconnection notification', () => {
    it('shows notification on reconnection', async () => {
      // Start disconnected
      vi.mocked(mockHealthCheck.check).mockResolvedValueOnce({
        ok: false,
        error: {
          errorCode: 'INTERNAL_ERROR',
          message: 'Connection failed'
        }
      });

      service = new HealthCheckService(mockHealthCheck, 5000);
      service.start();
      await vi.advanceTimersByTimeAsync(0);

      expect(service.getStatus()).toBe(ConnectionState.Disconnected);

      // Reconnect
      vi.mocked(mockHealthCheck.check).mockResolvedValueOnce({
        ok: true,
        data: { healthy: true }
      });

      await vi.advanceTimersByTimeAsync(5000);

      expect(vscode.window.showInformationMessage).toHaveBeenCalledWith(
        'AI Collab service reconnected.'
      );
    });

    it('does not show notification when connecting for the first time', async () => {
      vi.mocked(mockHealthCheck.check).mockResolvedValue({
        ok: true,
        data: { healthy: true }
      });

      service = new HealthCheckService(mockHealthCheck, 10000);
      service.start();
      await vi.advanceTimersByTimeAsync(0);

      // Should not show notification on initial connection
      expect(vscode.window.showInformationMessage).not.toHaveBeenCalled();
    });

    it('does not show notification when disconnecting', async () => {
      // Start connected
      vi.mocked(mockHealthCheck.check).mockResolvedValueOnce({
        ok: true,
        data: { healthy: true }
      });

      service = new HealthCheckService(mockHealthCheck, 5000);
      service.start();
      await vi.advanceTimersByTimeAsync(0);

      // Disconnect
      vi.mocked(mockHealthCheck.check).mockResolvedValueOnce({
        ok: false,
        error: {
          errorCode: 'INTERNAL_ERROR',
          message: 'Connection lost'
        }
      });

      await vi.advanceTimersByTimeAsync(5000);

      // Should not show notification on disconnection
      expect(vscode.window.showInformationMessage).not.toHaveBeenCalled();
    });
  });
});
