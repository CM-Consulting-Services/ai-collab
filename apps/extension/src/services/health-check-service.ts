import * as vscode from 'vscode';
import { ConnectionState } from '../types.js';
import type { HealthCheck } from '../api/health-check.js';

/**
 * Health check service for monitoring orchestration service connectivity.
 * UF-12.4-4: Single source of truth for online status.
 */
export class HealthCheckService {
  private currentStatus: ConnectionState = ConnectionState.Disconnected;
  private previousStatus: ConnectionState = ConnectionState.Disconnected;
  private checkInterval: NodeJS.Timeout | undefined;
  private readonly statusChangeEmitter = new vscode.EventEmitter<ConnectionState>();
  private lastReconnectionNotification: number = 0;
  private readonly RECONNECTION_COOLDOWN_MS = 5000; // Prevent notification spam
  private hasCompletedFirstCheck = false; // Track if we've completed the initial check

  /** Event fired when connection status changes */
  readonly onStatusChange = this.statusChangeEmitter.event;

  constructor(
    private readonly healthCheck: HealthCheck,
    private readonly intervalMs: number = 10000 // Check every 10 seconds
  ) {}

  /**
   * Starts periodic health checks.
   */
  start(): void {
    if (this.checkInterval) {
      return; // Already started
    }

    // Perform initial check immediately
    this.performCheck();

    // Schedule periodic checks
    this.checkInterval = setInterval(() => {
      this.performCheck();
    }, this.intervalMs);
  }

  /**
   * Stops periodic health checks.
   */
  stop(): void {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = undefined;
    }
  }

  /**
   * Gets current connection status.
   * @returns Current connection status
   */
  getStatus(): ConnectionState {
    return this.currentStatus;
  }

  /**
   * Performs a health check and updates status.
   */
  private async performCheck(): Promise<void> {
    this.previousStatus = this.currentStatus;
    this.currentStatus = ConnectionState.Connecting;

    try {
      const result = await this.healthCheck.check();

      if (result.ok && result.data.healthy) {
        this.currentStatus = ConnectionState.Connected;
      } else {
        this.currentStatus = ConnectionState.Disconnected;
      }
    } catch (error) {
      this.currentStatus = ConnectionState.Disconnected;
    }

    // Detect status transitions
    if (this.currentStatus !== this.previousStatus) {
      this.handleStatusChange();
    }

    this.hasCompletedFirstCheck = true;
  }

  /**
   * Handles connection status changes.
   * UF-12.4-4: Consistent offline behavior across extension.
   */
  private handleStatusChange(): void {
    // Emit status change event
    this.statusChangeEmitter.fire(this.currentStatus);

    // Show reconnection notification (once per transition, with cooldown)
    // Only show if this is not the first check (avoid notification on initial connect)
    if (
      this.hasCompletedFirstCheck &&
      this.previousStatus === ConnectionState.Disconnected &&
      this.currentStatus === ConnectionState.Connected
    ) {
      const now = Date.now();
      if (now - this.lastReconnectionNotification > this.RECONNECTION_COOLDOWN_MS) {
        vscode.window.showInformationMessage('AI Collab service reconnected.');
        this.lastReconnectionNotification = now;
      }
    }
  }

  /**
   * Disposes resources.
   */
  dispose(): void {
    this.stop();
    this.statusChangeEmitter.dispose();
  }
}
