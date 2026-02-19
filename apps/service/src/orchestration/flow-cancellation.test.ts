// Flow cancellation tests for WBS 9.4.4

import { describe, it, expect } from 'vitest';
import { CancellationSignal } from './flow-cancellation.js';

describe('flow-cancellation', () => {
  describe('CancellationSignal', () => {
    it('FE-CANCEL-SIGNAL-1: starts not cancelled', () => {
      const signal = new CancellationSignal();

      expect(signal.isCancelled()).toBe(false);
    });

    it('FE-CANCEL-SIGNAL-2: becomes cancelled after cancel()', () => {
      const signal = new CancellationSignal();

      signal.cancel();

      expect(signal.isCancelled()).toBe(true);
    });

    it('cancel is idempotent', () => {
      const signal = new CancellationSignal();

      signal.cancel();
      signal.cancel();
      signal.cancel();

      expect(signal.isCancelled()).toBe(true);
    });

    it('independent signals do not interfere', () => {
      const signal1 = new CancellationSignal();
      const signal2 = new CancellationSignal();

      signal1.cancel();

      expect(signal1.isCancelled()).toBe(true);
      expect(signal2.isCancelled()).toBe(false);
    });
  });
});
