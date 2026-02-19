import { describe, it, expect, vi, beforeEach } from 'vitest';
import { requireOnline, setConnectionState, getConnectionState } from './require-online.js';
import { ConnectionState } from '../types.js';
import * as vscode from 'vscode';

// Mock vscode module
vi.mock('vscode', () => ({
  window: {
    showWarningMessage: vi.fn()
  }
}));

describe('require-online', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset to disconnected state
    setConnectionState(ConnectionState.Disconnected);
  });

  describe('setConnectionState', () => {
    it('updates the connection state', () => {
      setConnectionState(ConnectionState.Connected);
      expect(getConnectionState()).toBe(ConnectionState.Connected);
    });

    it('allows transition to Connecting', () => {
      setConnectionState(ConnectionState.Connecting);
      expect(getConnectionState()).toBe(ConnectionState.Connecting);
    });

    it('allows transition to Disconnected', () => {
      setConnectionState(ConnectionState.Connected);
      setConnectionState(ConnectionState.Disconnected);
      expect(getConnectionState()).toBe(ConnectionState.Disconnected);
    });
  });

  describe('requireOnline', () => {
    it('returns true when Connected', () => {
      setConnectionState(ConnectionState.Connected);
      const result = requireOnline();
      expect(result).toBe(true);
      expect(vscode.window.showWarningMessage).not.toHaveBeenCalled();
    });

    it('returns false when Disconnected', () => {
      setConnectionState(ConnectionState.Disconnected);
      const result = requireOnline();
      expect(result).toBe(false);
      expect(vscode.window.showWarningMessage).toHaveBeenCalledWith(
        'Action unavailable in offline mode.'
      );
    });

    it('returns false when Connecting', () => {
      setConnectionState(ConnectionState.Connecting);
      const result = requireOnline();
      expect(result).toBe(false);
      expect(vscode.window.showWarningMessage).toHaveBeenCalledWith(
        'Action unavailable in offline mode.'
      );
    });

    it('shows warning message only once per call when offline', () => {
      setConnectionState(ConnectionState.Disconnected);
      requireOnline();
      expect(vscode.window.showWarningMessage).toHaveBeenCalledTimes(1);
    });

    it('shows warning message on each call when offline', () => {
      setConnectionState(ConnectionState.Disconnected);
      requireOnline();
      requireOnline();
      expect(vscode.window.showWarningMessage).toHaveBeenCalledTimes(2);
    });
  });
});
