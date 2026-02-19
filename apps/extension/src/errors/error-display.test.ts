import { describe, it, expect, vi, beforeEach } from 'vitest';
import { displayError } from './error-display.js';
import type { ApiError } from '../api/errors.js';
import type { ErrorContext } from './types.js';
import * as vscode from 'vscode';

// Mock vscode module
vi.mock('vscode', () => ({
  window: {
    showInformationMessage: vi.fn(),
    showWarningMessage: vi.fn(),
    showErrorMessage: vi.fn(),
    createOutputChannel: vi.fn(() => ({
      appendLine: vi.fn(),
      show: vi.fn()
    }))
  }
}));

describe('error-display', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('displayError', () => {
    it('displays VALIDATION_ERROR with info severity', async () => {
      const error: ApiError = {
        errorCode: 'VALIDATION_ERROR',
        message: 'Invalid request',
        statusCode: 400
      };
      const context: ErrorContext = { operation: 'Create Session' };

      await displayError(error, context);

      expect(vscode.window.showInformationMessage).toHaveBeenCalledWith(
        expect.stringContaining('Create Session failed'),
        'Details'
      );
      expect(vscode.window.showWarningMessage).not.toHaveBeenCalled();
      expect(vscode.window.showErrorMessage).not.toHaveBeenCalled();
    });

    it('displays NOT_FOUND with warning severity', async () => {
      const error: ApiError = {
        errorCode: 'NOT_FOUND',
        message: 'Session not found',
        statusCode: 404
      };
      const context: ErrorContext = { operation: 'Get Session' };

      await displayError(error, context);

      expect(vscode.window.showWarningMessage).toHaveBeenCalledWith(
        expect.stringContaining('Get Session failed'),
        'Details'
      );
      expect(vscode.window.showInformationMessage).not.toHaveBeenCalled();
      expect(vscode.window.showErrorMessage).not.toHaveBeenCalled();
    });

    it('displays INTERNAL_ERROR with error severity', async () => {
      const error: ApiError = {
        errorCode: 'INTERNAL_ERROR',
        message: 'Server error',
        statusCode: 500
      };
      const context: ErrorContext = { operation: 'Create Session' };

      await displayError(error, context);

      expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
        expect.stringContaining('Create Session failed'),
        'Details'
      );
      expect(vscode.window.showInformationMessage).not.toHaveBeenCalled();
      expect(vscode.window.showWarningMessage).not.toHaveBeenCalled();
    });

    it('shows retry button for retryable errors with retry action', async () => {
      const error: ApiError = {
        errorCode: 'INTERNAL_ERROR',
        message: 'Server error',
        statusCode: 500
      };
      const retryAction = vi.fn();
      const context: ErrorContext = {
        operation: 'Create Session',
        retryAction
      };

      await displayError(error, context);

      expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
        expect.stringContaining('Create Session failed'),
        'Retry',
        'Details'
      );
    });

    it('does not show retry button for non-retryable errors', async () => {
      const error: ApiError = {
        errorCode: 'VALIDATION_ERROR',
        message: 'Invalid request',
        statusCode: 400
      };
      const retryAction = vi.fn();
      const context: ErrorContext = {
        operation: 'Create Session',
        retryAction
      };

      await displayError(error, context);

      expect(vscode.window.showInformationMessage).toHaveBeenCalledWith(
        expect.stringContaining('Create Session failed'),
        'Details'
      );
      expect(vscode.window.showInformationMessage).not.toHaveBeenCalledWith(
        expect.anything(),
        'Retry',
        expect.anything()
      );
    });

    it('does not show retry button when no retry action provided', async () => {
      const error: ApiError = {
        errorCode: 'INTERNAL_ERROR',
        message: 'Server error',
        statusCode: 500
      };
      const context: ErrorContext = { operation: 'Create Session' };

      await displayError(error, context);

      expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
        expect.stringContaining('Create Session failed'),
        'Details'
      );
      expect(vscode.window.showErrorMessage).not.toHaveBeenCalledWith(
        expect.anything(),
        'Retry',
        expect.anything()
      );
    });

    it('invokes retry action when user clicks Retry', async () => {
      const error: ApiError = {
        errorCode: 'INTERNAL_ERROR',
        message: 'Server error',
        statusCode: 500
      };
      const retryAction = vi.fn().mockResolvedValue(undefined);
      const context: ErrorContext = {
        operation: 'Create Session',
        retryAction
      };

      // Mock user clicking "Retry"
      vi.mocked(vscode.window.showErrorMessage).mockResolvedValue('Retry' as any);

      await displayError(error, context);

      expect(retryAction).toHaveBeenCalledTimes(1);
    });

    it('shows output channel when user clicks Details', async () => {
      const error: ApiError = {
        errorCode: 'INTERNAL_ERROR',
        message: 'Server error',
        statusCode: 500,
        details: { trace: 'stack trace' }
      };
      const context: ErrorContext = { operation: 'Create Session' };

      // Mock user clicking "Details"
      vi.mocked(vscode.window.showErrorMessage).mockResolvedValue('Details' as any);

      await displayError(error, context);

      expect(vscode.window.createOutputChannel).toHaveBeenCalled();
    });

    it('handles all error codes with correct severity', async () => {
      const testCases: Array<{ code: ApiError['errorCode'], expectedSeverity: 'info' | 'warning' | 'error' }> = [
        { code: 'VALIDATION_ERROR', expectedSeverity: 'info' },
        { code: 'NOT_FOUND', expectedSeverity: 'warning' },
        { code: 'CONFLICT', expectedSeverity: 'warning' },
        { code: 'SESSION_CLOSED', expectedSeverity: 'warning' },
        { code: 'PROVIDER_UNAVAILABLE', expectedSeverity: 'warning' },
        { code: 'INTERNAL_ERROR', expectedSeverity: 'error' },
        { code: 'ORCHESTRATION_TIMEOUT', expectedSeverity: 'error' }
      ];

      for (const { code, expectedSeverity } of testCases) {
        vi.clearAllMocks();

        const error: ApiError = {
          errorCode: code,
          message: 'Test error',
          statusCode: 500
        };
        const context: ErrorContext = { operation: 'Test' };

        await displayError(error, context);

        if (expectedSeverity === 'info') {
          expect(vscode.window.showInformationMessage).toHaveBeenCalled();
        } else if (expectedSeverity === 'warning') {
          expect(vscode.window.showWarningMessage).toHaveBeenCalled();
        } else {
          expect(vscode.window.showErrorMessage).toHaveBeenCalled();
        }
      }
    });
  });
});
