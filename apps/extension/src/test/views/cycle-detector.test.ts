import { describe, it, expect } from 'vitest';
import { CycleDetector } from '../../views/chain-navigation/cycle-detector.js';

describe('CycleDetector', () => {
  it('detects no cycle for new ref', () => {
    // Test ID: CHAIN-CYCLE-DETECT-1
    const detector = new CycleDetector();
    const ref = { artifactId: 'test-id', version: 1 };

    expect(detector.hasCycle(ref)).toBe(false);
  });

  it('detects cycle for visited ref', () => {
    // Test ID: CHAIN-CYCLE-DETECT-1
    const detector = new CycleDetector();
    const ref = { artifactId: 'test-id', version: 1 };

    detector.visit(ref);
    expect(detector.hasCycle(ref)).toBe(true);
  });

  it('distinguishes refs by version', () => {
    // Test ID: CHAIN-CYCLE-DETECT-1
    const detector = new CycleDetector();
    const ref1 = { artifactId: 'test-id', version: 1 };
    const ref2 = { artifactId: 'test-id', version: 2 };

    detector.visit(ref1);
    expect(detector.hasCycle(ref1)).toBe(true);
    expect(detector.hasCycle(ref2)).toBe(false);
  });

  it('distinguishes refs by artifactId', () => {
    // Test ID: CHAIN-CYCLE-DETECT-1
    const detector = new CycleDetector();
    const ref1 = { artifactId: 'test-id-1', version: 1 };
    const ref2 = { artifactId: 'test-id-2', version: 1 };

    detector.visit(ref1);
    expect(detector.hasCycle(ref1)).toBe(true);
    expect(detector.hasCycle(ref2)).toBe(false);
  });

  it('resets visited set', () => {
    // Test ID: CHAIN-CYCLE-DETECT-1
    const detector = new CycleDetector();
    const ref = { artifactId: 'test-id', version: 1 };

    detector.visit(ref);
    expect(detector.hasCycle(ref)).toBe(true);

    detector.reset();
    expect(detector.hasCycle(ref)).toBe(false);
  });

  it('tracks multiple visited refs independently', () => {
    // Test ID: CHAIN-CYCLE-DETECT-1
    const detector = new CycleDetector();
    const ref1 = { artifactId: 'artifact-a', version: 1 };
    const ref2 = { artifactId: 'artifact-b', version: 3 };
    const ref3 = { artifactId: 'artifact-c', version: 2 };

    detector.visit(ref1);
    detector.visit(ref2);

    expect(detector.hasCycle(ref1)).toBe(true);
    expect(detector.hasCycle(ref2)).toBe(true);
    expect(detector.hasCycle(ref3)).toBe(false);
  });

  it('hasCycle is non-mutating (calling hasCycle does not mark as visited)', () => {
    // Test ID: CHAIN-CYCLE-DETECT-1
    const detector = new CycleDetector();
    const ref = { artifactId: 'test-id', version: 1 };

    // Check twice — should remain false both times (no side effect from hasCycle)
    expect(detector.hasCycle(ref)).toBe(false);
    expect(detector.hasCycle(ref)).toBe(false);
  });
});
