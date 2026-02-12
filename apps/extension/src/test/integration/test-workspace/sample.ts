/**
 * Sample file in test workspace.
 * Used by integration tests to verify context capture.
 */

export function sampleFunction(): string {
  return 'Hello from test workspace';
}

export class SampleClass {
  constructor(public value: number) {}

  getValue(): number {
    return this.value;
  }
}
