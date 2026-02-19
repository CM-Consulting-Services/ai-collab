/**
 * Tests for verification-run-state-model.ts
 *
 * Asserts that:
 * 1. RunStateType is imported from @ai-collab/protocol (not re-declared here).
 * 2. Every RunState value maps to a deterministic RunStateDisplay.
 * 3. Terminal and non-terminal state flags are correct.
 * 4. Convenience accessors return the expected values.
 *
 * WBS 18.2.x
 */

import { describe, it, expect } from 'vitest';
import type { RunStateType } from '@ai-collab/protocol';
import {
  getRunStateDisplay,
  getRunStateBadgeClass,
  getRunStateLabel,
  isTerminalState,
} from '../../views/verification-run-state-model.js';

/**
 * All valid RunState values as defined in @ai-collab/protocol.
 * Law 1 compliance check: these values are from the protocol, not re-declared.
 */
const ALL_RUN_STATES: RunStateType[] = [
  'queued',
  'running',
  'success',
  'failure',
  'timeout',
  'cancelled',
];

/**
 * Non-terminal states (UI should poll / refresh for updates)
 */
const NON_TERMINAL_STATES: RunStateType[] = ['queued', 'running'];

/**
 * Terminal states (orchestrator will not advance further)
 */
const TERMINAL_STATES: RunStateType[] = ['success', 'failure', 'timeout', 'cancelled'];

describe('verification-run-state-model', () => {
  describe('Law 1 compliance: RunStateType imported from @ai-collab/protocol', () => {
    it('accepts all protocol-defined RunState values without TypeScript errors', () => {
      // If RunStateType were re-declared locally, the type-check at compile time
      // would catch the mismatch. The fact that this test compiles and uses
      // RunStateType from @ai-collab/protocol proves Law 1 compliance.
      for (const state of ALL_RUN_STATES) {
        const display = getRunStateDisplay(state);
        expect(display).toBeDefined();
      }
    });
  });

  describe('getRunStateDisplay', () => {
    it.each(ALL_RUN_STATES)('returns defined display properties for state "%s"', (state) => {
      const display = getRunStateDisplay(state);
      expect(display).toBeDefined();
      expect(typeof display.badgeClass).toBe('string');
      expect(display.badgeClass.length).toBeGreaterThan(0);
      expect(typeof display.label).toBe('string');
      expect(display.label.length).toBeGreaterThan(0);
      expect(typeof display.icon).toBe('string');
      expect(display.icon.length).toBeGreaterThan(0);
      expect(typeof display.isTerminal).toBe('boolean');
    });

    it('returns distinct badge classes for each state', () => {
      const classes = ALL_RUN_STATES.map(s => getRunStateDisplay(s).badgeClass);
      const uniqueClasses = new Set(classes);
      expect(uniqueClasses.size).toBe(ALL_RUN_STATES.length);
    });

    it('returns distinct label texts for each state', () => {
      const labels = ALL_RUN_STATES.map(s => getRunStateDisplay(s).label);
      const uniqueLabels = new Set(labels);
      expect(uniqueLabels.size).toBe(ALL_RUN_STATES.length);
    });

    describe('queued state display', () => {
      it('has expected badge class', () => {
        expect(getRunStateDisplay('queued').badgeClass).toBe('run-state-queued');
      });
      it('has expected label', () => {
        expect(getRunStateDisplay('queued').label).toBe('Queued');
      });
      it('is not terminal', () => {
        expect(getRunStateDisplay('queued').isTerminal).toBe(false);
      });
    });

    describe('running state display', () => {
      it('has expected badge class', () => {
        expect(getRunStateDisplay('running').badgeClass).toBe('run-state-running');
      });
      it('has expected label', () => {
        expect(getRunStateDisplay('running').label).toBe('Running');
      });
      it('is not terminal', () => {
        expect(getRunStateDisplay('running').isTerminal).toBe(false);
      });
    });

    describe('success state display', () => {
      it('has expected badge class', () => {
        expect(getRunStateDisplay('success').badgeClass).toBe('run-state-success');
      });
      it('has expected label', () => {
        expect(getRunStateDisplay('success').label).toBe('Success');
      });
      it('is terminal', () => {
        expect(getRunStateDisplay('success').isTerminal).toBe(true);
      });
    });

    describe('failure state display', () => {
      it('has expected badge class', () => {
        expect(getRunStateDisplay('failure').badgeClass).toBe('run-state-failure');
      });
      it('has expected label', () => {
        expect(getRunStateDisplay('failure').label).toBe('Failed');
      });
      it('is terminal', () => {
        expect(getRunStateDisplay('failure').isTerminal).toBe(true);
      });
    });

    describe('timeout state display', () => {
      it('has expected badge class', () => {
        expect(getRunStateDisplay('timeout').badgeClass).toBe('run-state-timeout');
      });
      it('has expected label', () => {
        expect(getRunStateDisplay('timeout').label).toBe('Timeout');
      });
      it('is terminal', () => {
        expect(getRunStateDisplay('timeout').isTerminal).toBe(true);
      });
    });

    describe('cancelled state display', () => {
      it('has expected badge class', () => {
        expect(getRunStateDisplay('cancelled').badgeClass).toBe('run-state-cancelled');
      });
      it('has expected label', () => {
        expect(getRunStateDisplay('cancelled').label).toBe('Cancelled');
      });
      it('is terminal', () => {
        expect(getRunStateDisplay('cancelled').isTerminal).toBe(true);
      });
    });
  });

  describe('getRunStateBadgeClass', () => {
    it.each(ALL_RUN_STATES)('returns badge class string for "%s"', (state) => {
      const cls = getRunStateBadgeClass(state);
      expect(typeof cls).toBe('string');
      expect(cls.length).toBeGreaterThan(0);
    });

    it('matches getRunStateDisplay.badgeClass', () => {
      for (const state of ALL_RUN_STATES) {
        expect(getRunStateBadgeClass(state)).toBe(getRunStateDisplay(state).badgeClass);
      }
    });
  });

  describe('getRunStateLabel', () => {
    it.each(ALL_RUN_STATES)('returns label string for "%s"', (state) => {
      const label = getRunStateLabel(state);
      expect(typeof label).toBe('string');
      expect(label.length).toBeGreaterThan(0);
    });

    it('matches getRunStateDisplay.label', () => {
      for (const state of ALL_RUN_STATES) {
        expect(getRunStateLabel(state)).toBe(getRunStateDisplay(state).label);
      }
    });
  });

  describe('isTerminalState', () => {
    it.each(NON_TERMINAL_STATES)('returns false for non-terminal state "%s"', (state) => {
      expect(isTerminalState(state)).toBe(false);
    });

    it.each(TERMINAL_STATES)('returns true for terminal state "%s"', (state) => {
      expect(isTerminalState(state)).toBe(true);
    });

    it('exactly 2 states are non-terminal', () => {
      const nonTerminal = ALL_RUN_STATES.filter(s => !isTerminalState(s));
      expect(nonTerminal).toHaveLength(2);
      expect(nonTerminal).toContain('queued');
      expect(nonTerminal).toContain('running');
    });

    it('exactly 4 states are terminal', () => {
      const terminal = ALL_RUN_STATES.filter(s => isTerminalState(s));
      expect(terminal).toHaveLength(4);
      expect(terminal).toContain('success');
      expect(terminal).toContain('failure');
      expect(terminal).toContain('timeout');
      expect(terminal).toContain('cancelled');
    });
  });
});
