import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Mock } from 'vitest';

// ---------------------------------------------------------------------------
// Mock vscode before importing the module under test
// ---------------------------------------------------------------------------
vi.mock('vscode', () => {
  return {
    commands: {
      registerCommand: vi.fn((id: string, handler: (...args: unknown[]) => unknown) => {
        // Store the handler for test invocation
        registeredHandlers[id] = handler;
        return { dispose: vi.fn() };
      }),
    },
    window: {
      showInputBox: vi.fn(),
      showErrorMessage: vi.fn(),
    },
    Uri: {},
    ViewColumn: { One: 1 },
  };
}, { virtual: true });

const registeredHandlers: Record<string, (...args: unknown[]) => unknown> = {};

import * as vscode from 'vscode';
import { registerStartVerificationRunCommand } from './start-verification-run.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const SESSION_ID = 'aaaaaaaa-0000-0000-0000-000000000001';
const ARTIFACT_ID = '123e4567-e89b-12d3-a456-426614174000';
const ARTIFACT_VERSION = 2;

function makeSubmitView() {
  return { show: vi.fn().mockResolvedValue(undefined) };
}

function makeOutputChannel() {
  return { appendLine: vi.fn() };
}

function makeContext() {
  return { subscriptions: [] };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('registerStartVerificationRunCommand', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete registeredHandlers['ai-collab.startVerificationRun'];
  });

  it('registers the command with the correct ID', () => {
    const view = makeSubmitView();
    const output = makeOutputChannel();
    const context = makeContext();

    registerStartVerificationRunCommand(context as any, view as any, output as any);

    expect(vscode.commands.registerCommand).toHaveBeenCalledWith(
      'ai-collab.startVerificationRun',
      expect.any(Function)
    );
  });

  it('returns a disposable', () => {
    const view = makeSubmitView();
    const output = makeOutputChannel();
    const context = makeContext();

    const disposable = registerStartVerificationRunCommand(context as any, view as any, output as any);

    expect(disposable).toHaveProperty('dispose');
    expect(typeof disposable.dispose).toBe('function');
  });

  describe('command handler — invoked with explicit arguments', () => {
    it('calls submitView.show() with provided sessionId, artifactId, version', async () => {
      const view = makeSubmitView();
      const output = makeOutputChannel();
      const context = makeContext();

      registerStartVerificationRunCommand(context as any, view as any, output as any);

      const handler = registeredHandlers['ai-collab.startVerificationRun'];
      expect(handler).toBeDefined();

      await handler(SESSION_ID, ARTIFACT_ID, ARTIFACT_VERSION);

      expect(view.show).toHaveBeenCalledOnce();
      expect(view.show).toHaveBeenCalledWith(SESSION_ID, ARTIFACT_ID, ARTIFACT_VERSION);
    });

    it('logs invocation to output channel', async () => {
      const view = makeSubmitView();
      const output = makeOutputChannel();
      const context = makeContext();

      registerStartVerificationRunCommand(context as any, view as any, output as any);

      const handler = registeredHandlers['ai-collab.startVerificationRun'];
      await handler(SESSION_ID, ARTIFACT_ID, ARTIFACT_VERSION);

      expect(output.appendLine).toHaveBeenCalledWith(
        expect.stringContaining('startVerificationRun')
      );
    });
  });

  describe('command handler — invoked from command palette (no arguments)', () => {
    it('prompts for sessionId, artifactId, and version when none are provided', async () => {
      const view = makeSubmitView();
      const output = makeOutputChannel();
      const context = makeContext();
      const showInputBox = vscode.window.showInputBox as Mock;

      // Return values for each prompt in order
      showInputBox
        .mockResolvedValueOnce(SESSION_ID)    // session ID prompt
        .mockResolvedValueOnce(ARTIFACT_ID)   // artifact ID prompt
        .mockResolvedValueOnce('2');          // version prompt

      registerStartVerificationRunCommand(context as any, view as any, output as any);

      const handler = registeredHandlers['ai-collab.startVerificationRun'];
      await handler(); // no arguments

      expect(showInputBox).toHaveBeenCalledTimes(3);
      expect(view.show).toHaveBeenCalledWith(SESSION_ID, ARTIFACT_ID, 2);
    });

    it('returns early without calling show() when session ID prompt is cancelled', async () => {
      const view = makeSubmitView();
      const output = makeOutputChannel();
      const context = makeContext();
      const showInputBox = vscode.window.showInputBox as Mock;

      showInputBox.mockResolvedValueOnce(undefined); // User cancelled

      registerStartVerificationRunCommand(context as any, view as any, output as any);

      const handler = registeredHandlers['ai-collab.startVerificationRun'];
      await handler();

      expect(view.show).not.toHaveBeenCalled();
    });

    it('returns early without calling show() when artifact ID prompt is cancelled', async () => {
      const view = makeSubmitView();
      const output = makeOutputChannel();
      const context = makeContext();
      const showInputBox = vscode.window.showInputBox as Mock;

      showInputBox
        .mockResolvedValueOnce(SESSION_ID)
        .mockResolvedValueOnce(undefined); // User cancelled artifact ID

      registerStartVerificationRunCommand(context as any, view as any, output as any);

      const handler = registeredHandlers['ai-collab.startVerificationRun'];
      await handler();

      expect(view.show).not.toHaveBeenCalled();
    });

    it('returns early without calling show() when version prompt is cancelled', async () => {
      const view = makeSubmitView();
      const output = makeOutputChannel();
      const context = makeContext();
      const showInputBox = vscode.window.showInputBox as Mock;

      showInputBox
        .mockResolvedValueOnce(SESSION_ID)
        .mockResolvedValueOnce(ARTIFACT_ID)
        .mockResolvedValueOnce(undefined); // User cancelled version

      registerStartVerificationRunCommand(context as any, view as any, output as any);

      const handler = registeredHandlers['ai-collab.startVerificationRun'];
      await handler();

      expect(view.show).not.toHaveBeenCalled();
    });
  });

  describe('error handling', () => {
    it('shows error message and logs when submitView.show() throws', async () => {
      const view = makeSubmitView();
      const output = makeOutputChannel();
      const context = makeContext();
      const showErrorMessage = vscode.window.showErrorMessage as Mock;

      const boom = new Error('Panel creation failed');
      view.show.mockRejectedValueOnce(boom);

      registerStartVerificationRunCommand(context as any, view as any, output as any);

      const handler = registeredHandlers['ai-collab.startVerificationRun'];
      await handler(SESSION_ID, ARTIFACT_ID, ARTIFACT_VERSION);

      expect(showErrorMessage).toHaveBeenCalledWith(
        expect.stringContaining('Failed to open verification run panel')
      );
      expect(output.appendLine).toHaveBeenCalledWith(
        expect.stringContaining('Panel creation failed')
      );
    });
  });
});
