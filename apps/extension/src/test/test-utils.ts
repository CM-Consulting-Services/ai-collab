/**
 * Test utilities for VS Code extension unit tests.
 * Provides mock factories for VS Code APIs.
 */

import { vi } from 'vitest';  // FIX UF-11.4-1: EXPLICIT IMPORT
import type * as vscode from 'vscode';

/**
 * Create a mock VS Code extension context.
 *
 * @param overrides - Optional property overrides
 * @returns Partial extension context with commonly used properties
 */
export function createMockExtensionContext(
  overrides?: Partial<vscode.ExtensionContext>
): Partial<vscode.ExtensionContext> {
  const subscriptions: vscode.Disposable[] = [];

  return {
    subscriptions,
    extensionPath: '/mock/extension/path',
    extensionUri: { scheme: 'file', path: '/mock/extension/path' } as any,
    globalState: createMockMemento(),
    workspaceState: createMockMemento(),
    extensionMode: 3, // vscode.ExtensionMode.Development
    ...overrides
  };
}

/**
 * Create a mock VS Code workspace configuration.
 *
 * @param values - Configuration key-value pairs
 * @returns Mock configuration object
 */
export function createMockConfiguration(
  values: Record<string, any> = {}
): Partial<vscode.WorkspaceConfiguration> {
  return {
    get: <T>(key: string, defaultValue?: T): T | undefined => {
      return values[key] !== undefined ? values[key] : defaultValue;
    },
    has: (key: string): boolean => {
      return values[key] !== undefined;
    },
    inspect: () => undefined,
    update: vi.fn().mockResolvedValue(undefined)  // FIX UF-11.4-1: vi now imported
  };
}

/**
 * Create a mock VS Code output channel.
 * FIX UF-11.4-2: `shown` is a getter that reflects accurate mutable state.
 *
 * @returns Mock output channel with spy methods
 */
export function createMockOutputChannel(): vscode.OutputChannel & {
  messages: string[];
  readonly shown: boolean;
} {
  const messages: string[] = [];
  let isShown = false;  // FIX UF-11.4-2: MUTABLE STATE

  const channel = {
    name: 'AI Collaboration',
    append: (value: string) => { messages.push(value); },
    appendLine: (value: string) => { messages.push(value + '\n'); },
    clear: () => { messages.length = 0; },
    show: () => { isShown = true; },  // FIX UF-11.4-2: Mutates isShown
    hide: () => { isShown = false; },
    dispose: () => {},
    messages,
    get shown() { return isShown; }  // FIX UF-11.4-2: GETTER - ACCURATE
  };

  return channel as unknown as vscode.OutputChannel & {
    messages: string[];
    readonly shown: boolean
  };
}

/**
 * Create a mock VS Code memento (state storage).
 *
 * @returns Mock memento with in-memory storage
 */
export function createMockMemento(): vscode.Memento {
  const storage = new Map<string, any>();

  return {
    keys: () => Array.from(storage.keys()),
    get: <T>(key: string, defaultValue?: T): T | undefined => {
      return storage.has(key) ? storage.get(key) : defaultValue;
    },
    update: async (key: string, value: any): Promise<void> => {
      storage.set(key, value);
    }
  };
}
