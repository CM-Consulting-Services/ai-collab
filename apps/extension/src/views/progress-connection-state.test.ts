/**
 * Tests for Progress Connection State Manager
 *
 * WBS 13.2.2 - Part 1
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { ProgressConnectionState } from './progress-connection-state';

describe('ProgressConnectionState', () => {
  let connectionState: ProgressConnectionState;

  beforeEach(() => {
    connectionState = new ProgressConnectionState();
  });

  describe('PROG-13.2-DISC-1: Disconnected terminal state', () => {
    it('transitions from initializing to disconnected', () => {
      expect(connectionState.getState()).toBe('initializing');

      connectionState.transitionTo('disconnected');
      expect(connectionState.getState()).toBe('disconnected');
      expect(connectionState.isTerminal()).toBe(true);
    });

    it('prevents transition from disconnected to any other state', () => {
      connectionState.transitionTo('disconnected');

      expect(() => {
        connectionState.transitionTo('connected');
      }).toThrow('Invalid connection state transition: disconnected -> connected');

      expect(() => {
        connectionState.transitionTo('initializing');
      }).toThrow('Invalid connection state transition: disconnected -> initializing');
    });

    it('marks disconnected as terminal', () => {
      expect(connectionState.isTerminal()).toBe(false);

      connectionState.transitionTo('disconnected');
      expect(connectionState.isTerminal()).toBe(true);
    });
  });

  describe('Valid transitions', () => {
    it('allows initializing -> connected', () => {
      connectionState.transitionTo('connected');
      expect(connectionState.getState()).toBe('connected');
    });

    it('allows initializing -> disconnected', () => {
      connectionState.transitionTo('disconnected');
      expect(connectionState.getState()).toBe('disconnected');
    });

    it('allows connected -> disconnected', () => {
      connectionState.transitionTo('connected');
      connectionState.transitionTo('disconnected');
      expect(connectionState.getState()).toBe('disconnected');
    });

    it('allows no-op transitions (same state)', () => {
      connectionState.transitionTo('initializing');
      expect(connectionState.getState()).toBe('initializing');

      connectionState.transitionTo('connected');
      connectionState.transitionTo('connected');
      expect(connectionState.getState()).toBe('connected');
    });
  });

  describe('Invalid transitions', () => {
    it('prevents connected -> initializing', () => {
      connectionState.transitionTo('connected');

      expect(() => {
        connectionState.transitionTo('initializing');
      }).toThrow('Invalid connection state transition: connected -> initializing');
    });

    it('prevents disconnected -> connected', () => {
      connectionState.transitionTo('disconnected');

      expect(() => {
        connectionState.transitionTo('connected');
      }).toThrow('Invalid connection state transition: disconnected -> connected');
    });

    it('prevents disconnected -> initializing', () => {
      connectionState.transitionTo('disconnected');

      expect(() => {
        connectionState.transitionTo('initializing');
      }).toThrow('Invalid connection state transition: disconnected -> initializing');
    });
  });

  describe('Reset functionality', () => {
    it('resets to initializing state (for retry)', () => {
      connectionState.transitionTo('connected');
      connectionState.transitionTo('disconnected');
      expect(connectionState.isTerminal()).toBe(true);

      // Reset for retry with new stream
      connectionState.reset();
      expect(connectionState.getState()).toBe('initializing');
      expect(connectionState.isTerminal()).toBe(false);
    });

    it('allows normal flow after reset', () => {
      connectionState.transitionTo('disconnected');
      connectionState.reset();

      connectionState.transitionTo('connected');
      expect(connectionState.getState()).toBe('connected');

      connectionState.transitionTo('disconnected');
      expect(connectionState.getState()).toBe('disconnected');
    });
  });

  describe('Initial state', () => {
    it('defaults to initializing', () => {
      const state = new ProgressConnectionState();
      expect(state.getState()).toBe('initializing');
    });

    it('accepts custom initial state', () => {
      const state = new ProgressConnectionState('connected');
      expect(state.getState()).toBe('connected');
    });
  });

  describe('State queries', () => {
    it('correctly identifies terminal state', () => {
      expect(connectionState.isTerminal()).toBe(false);

      connectionState.transitionTo('connected');
      expect(connectionState.isTerminal()).toBe(false);

      connectionState.transitionTo('disconnected');
      expect(connectionState.isTerminal()).toBe(true);
    });

    it('provides current state', () => {
      expect(connectionState.getState()).toBe('initializing');

      connectionState.transitionTo('connected');
      expect(connectionState.getState()).toBe('connected');

      connectionState.transitionTo('disconnected');
      expect(connectionState.getState()).toBe('disconnected');
    });
  });
});
