import * as vscode from 'vscode';
import { ConnectionState } from '../types.js';

/**
 * Singleton health status for offline mode gating.
 * UF-12.4-4: Single source of truth for online status.
 * This will be set by the health check service.
 */
let currentConnectionState: ConnectionState = ConnectionState.Disconnected;

/**
 * Updates the current connection state.
 * Called by health check service when status changes.
 * @param state - New connection state
 */
export function setConnectionState(state: ConnectionState): void {
  currentConnectionState = state;
}

/**
 * Gets the current connection state.
 * @returns Current connection state
 */
export function getConnectionState(): ConnectionState {
  return currentConnectionState;
}

/**
 * Checks if the service is online before executing an API-dependent command.
 * UF-12.4-4: Offline behavior consistency - single check point.
 *
 * @returns True if online, false if offline (also shows notification)
 */
export function requireOnline(): boolean {
  if (currentConnectionState !== ConnectionState.Connected) {
    vscode.window.showWarningMessage('Action unavailable in offline mode.');
    return false;
  }

  return true;
}
