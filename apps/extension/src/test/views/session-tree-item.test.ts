import { describe, it, expect } from 'vitest';
import * as vscode from 'vscode';
import { SessionTreeItem } from '../../views/session-tree-item.js';
import type { SessionType } from '@ai-collab/protocol';

describe('SessionTreeItem', () => {
  const createMockSession = (overrides?: Partial<SessionType>): SessionType => ({
    sessionId: 'test-session-123',
    state: 'open',
    createdAt: '2026-02-11T10:00:00Z',
    closedAt: null,
    metadata: {},
    ...overrides
  });

  it('should create tree item with truncated session ID', () => {
    const session = createMockSession({
      sessionId: 'very-long-session-id-12345678'
    });

    const item = new SessionTreeItem(session, vscode.TreeItemCollapsibleState.None);

    expect(item.label).toBe('very-lon...');
    expect(item.id).toBe('very-long-session-id-12345678');
  });

  it('should set tooltip with session details', () => {
    const session = createMockSession({
      sessionId: 'test-123',
      state: 'open',
      createdAt: '2026-02-11T10:00:00Z'
    });

    const item = new SessionTreeItem(session, vscode.TreeItemCollapsibleState.None);

    expect(item.tooltip).toContain('Session: test-123');
    expect(item.tooltip).toContain('Created: 2026-02-11T10:00:00Z');
    expect(item.tooltip).toContain('State:');
  });

  it('should set description to relative timestamp (per UF-12.1-5: do not assert exact value)', () => {
    const session = createMockSession({
      createdAt: new Date(Date.now() - 1000 * 60 * 5).toISOString() // 5 minutes ago
    });

    const item = new SessionTreeItem(session, vscode.TreeItemCollapsibleState.None);

    // Per UF-12.1-5: description uses live clock, so we only verify it's defined
    expect(item.description).toBeDefined();
    expect(typeof item.description).toBe('string');
  });

  it('should use shared icon (from shared helper)', () => {
    const session = createMockSession({ state: 'open' });

    const item = new SessionTreeItem(session, vscode.TreeItemCollapsibleState.None);

    expect(item.iconPath).toBeInstanceOf(vscode.ThemeIcon);
  });

  it('should set contextValue to session', () => {
    const session = createMockSession();

    const item = new SessionTreeItem(session, vscode.TreeItemCollapsibleState.None);

    expect(item.contextValue).toBe('session');
  });

  it('should handle closed sessions', () => {
    const session = createMockSession({
      state: 'closed',
      closedAt: '2026-02-11T11:00:00Z'
    });

    const item = new SessionTreeItem(session, vscode.TreeItemCollapsibleState.None);

    expect(item.session.state).toBe('closed');
    expect(item.tooltip).toContain('closed');
  });
});
