import * as vscode from 'vscode';

/**
 * Stream handle abstraction for SSE streams.
 * Returned by orchestration client; used to close streams.
 */
export interface StreamHandle {
  close(): void;
}

/**
 * Orchestration flow cancellation handler.
 *
 * Handles user-initiated cancellation with confirmation dialog.
 * Cancellation is performed by closing the StreamHandle,
 * which triggers the disconnect policy (onDisconnect='cancel').
 */
export class CancellationHandler {
  constructor(
    private readonly outputChannel: vscode.OutputChannel
  ) {}

  /**
   * Request cancellation of an orchestration flow.
   *
   * Shows confirmation dialog, then closes stream handle if confirmed.
   *
   * @param flowId - Flow ID to cancel
   * @param stream - Stream handle for SSE stream
   * @returns true if cancellation confirmed, false if user cancelled
   */
  async requestCancellation(
    flowId: string,
    stream: StreamHandle
  ): Promise<boolean> {
    this.outputChannel.appendLine(`[CancellationHandler] Cancellation requested for flow: ${flowId}`);

    // Show confirmation dialog
    const confirmed = await vscode.window.showWarningMessage(
      'Cancel orchestration flow?',
      {
        modal: true,
        detail: 'The current step will complete, then the flow will stop. Completed artifacts will be preserved.'
      },
      'Cancel Flow'
    );

    if (confirmed !== 'Cancel Flow') {
      this.outputChannel.appendLine(`[CancellationHandler] Cancellation aborted by user`);
      return false;
    }

    // Close stream handle (triggers disconnect policy)
    this.outputChannel.appendLine(`[CancellationHandler] Closing stream for flow: ${flowId}`);
    stream.close();

    return true;
  }

  /**
   * Get cancellation state message.
   *
   * UF-13.3-11: State derived from protocol only.
   * - 'pending': Stream closed, awaiting protocol response
   * - 'confirmed': Protocol response.status === 'cancelled'
   * - 'rejected': Protocol response.status !== 'cancelled' (flow completed differently)
   *
   * @param phase - Current cancellation phase
   * @returns Status message
   */
  getCancellationMessage(phase: 'pending' | 'confirmed' | 'rejected'): string {
    switch (phase) {
      case 'pending':
        return 'Cancellation Requested. Waiting for confirmation...';
      case 'confirmed':
        return 'Flow cancelled. Completed artifacts are available below.';
      case 'rejected':
        return 'Cancellation was not confirmed by the server. The flow completed with a different status.';
    }
  }
}
