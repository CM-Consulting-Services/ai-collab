/**
 * Shared session UI helpers.
 * Single source of truth for session presentation logic.
 */

export interface SessionStatePresentation {
  label: string;
  icon: string;
  tooltip: string;
}

/**
 * Truncates session ID for display.
 * Used by all UI components.
 */
export function truncateSessionId(sessionId: string): string {
  // sess_abc123... → sess_abc...
  return sessionId.slice(0, 8) + '...';
}

/**
 * Maps protocol state enum to UI presentation.
 * Single source of truth for state display.
 */
export function getSessionStatePresentation(state: string): SessionStatePresentation {
  switch (state) {
    case 'open':
      return {
        label: 'Active',
        icon: 'circle-filled',
        tooltip: 'Session is active'
      };
    case 'closed':
      return {
        label: 'Closed',
        icon: 'circle-outline',
        tooltip: 'Session is closed'
      };
    default:
      return {
        label: 'Unknown',
        icon: 'question',
        tooltip: `Unknown state: ${state}`
      };
  }
}

/**
 * Returns true if action can be executed given session state and connection status.
 * Shared by context menu registration and command handlers.
 */
export function isSessionActionAvailable(
  action: 'viewDetails' | 'closeSession' | 'copyId',
  session: { state: string },
  isOnline: boolean
): boolean {
  // "Copy ID" always available (local operation)
  if (action === 'copyId') return true;

  // API-dependent actions require connection
  if (!isOnline) return false;

  // "Close Session" only available for open sessions
  if (action === 'closeSession') return session.state === 'open';

  // Other actions available when online
  return true;
}

/**
 * Safely formats unknown error to string.
 * Handles non-Error types for strict TypeScript.
 */
export function formatUnknownError(err: unknown): string {
  if (err instanceof Error) {
    return err.message;
  }
  if (typeof err === 'string') {
    return err;
  }
  return 'An unknown error occurred';
}
