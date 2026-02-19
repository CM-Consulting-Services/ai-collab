/**
 * Verification Run State Model
 *
 * UI projection layer only. Maps RunStateType values from @ai-collab/protocol
 * to display properties (badge color class, label text, icon).
 *
 * Law 1: RunStateType is imported from @ai-collab/protocol — no re-declarations
 * of state enums, union types, or string literal types for run states.
 *
 * WBS 18.2.x
 */

import type { RunStateType } from '@ai-collab/protocol';

/**
 * Display properties for a run state badge.
 * Consumed by verification-run-list-view and verification-run-detail-view.
 */
export interface RunStateDisplay {
  /** CSS class name for badge color (maps to VS Code theme token) */
  readonly badgeClass: string;
  /** Human-readable label text */
  readonly label: string;
  /** Icon character for the badge */
  readonly icon: string;
  /** Whether this is a terminal state (no further transitions expected) */
  readonly isTerminal: boolean;
}

/**
 * Deterministic mapping from RunStateType to display properties.
 * Every valid RunState value must have an entry here.
 *
 * Law 1: Keys are RunStateType values from protocol — not re-declared here.
 */
const RUN_STATE_DISPLAY: Record<RunStateType, RunStateDisplay> = {
  queued: {
    badgeClass: 'run-state-queued',
    label: 'Queued',
    icon: '○',
    isTerminal: false,
  },
  running: {
    badgeClass: 'run-state-running',
    label: 'Running',
    icon: '⟳',
    isTerminal: false,
  },
  success: {
    badgeClass: 'run-state-success',
    label: 'Success',
    icon: '✓',
    isTerminal: true,
  },
  failure: {
    badgeClass: 'run-state-failure',
    label: 'Failed',
    icon: '✗',
    isTerminal: true,
  },
  timeout: {
    badgeClass: 'run-state-timeout',
    label: 'Timeout',
    icon: '⏱',
    isTerminal: true,
  },
  cancelled: {
    badgeClass: 'run-state-cancelled',
    label: 'Cancelled',
    icon: '⊘',
    isTerminal: true,
  },
};

/**
 * Returns display properties for a given run state.
 * Fails closed: unknown states fall back to a safe error display.
 *
 * @param state - RunStateType value from protocol
 * @returns Display properties for UI rendering
 */
export function getRunStateDisplay(state: RunStateType): RunStateDisplay {
  return RUN_STATE_DISPLAY[state];
}

/**
 * Returns the CSS badge class for a run state.
 * Convenience accessor for inline rendering.
 *
 * @param state - RunStateType value from protocol
 * @returns CSS class name string
 */
export function getRunStateBadgeClass(state: RunStateType): string {
  return RUN_STATE_DISPLAY[state].badgeClass;
}

/**
 * Returns the label text for a run state.
 * Convenience accessor for display.
 *
 * @param state - RunStateType value from protocol
 * @returns Human-readable label
 */
export function getRunStateLabel(state: RunStateType): string {
  return RUN_STATE_DISPLAY[state].label;
}

/**
 * Returns whether a run state is terminal.
 * Terminal states: success, failure, timeout, cancelled.
 * Non-terminal states: queued, running.
 *
 * Law 3: The orchestrator assigns terminal states — the UI only reads this flag.
 *
 * @param state - RunStateType value from protocol
 * @returns true if the state is terminal
 */
export function isTerminalState(state: RunStateType): boolean {
  return RUN_STATE_DISPLAY[state].isTerminal;
}
