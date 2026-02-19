import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { Artifact } from '@ai-collab/protocol';
import * as vscode from 'vscode';
import { artifactQuickOpen } from '../../commands/artifact-quick-open.js';

/**
 * Creates a minimal valid Artifact for testing.
 */
function makeArtifact(
  id: string,
  version: number,
  createdAt: string,
  type: Artifact['artifactType'] = 'plan'
): Artifact {
  return {
    artifactId: id,
    artifactType: type,
    sessionId: 'session-test',
    version,
    createdAt,
    model: { vendor: 'test', name: 'test-model', version: '1' },
    tags: [],
    // plan-specific fields
    hypothesis: { text: 'test hypothesis' },
    steps: []
  } as unknown as Artifact;
}

describe('artifactQuickOpen', () => {
  let openArtifact: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    openArtifact = vi.fn().mockResolvedValue(undefined);
  });

  describe('empty artifact list', () => {
    it('shows info message when no artifacts exist', async () => {
      vi.spyOn(vscode.window, 'showInformationMessage').mockResolvedValue(undefined);

      await artifactQuickOpen([], openArtifact);

      expect(vscode.window.showInformationMessage).toHaveBeenCalledWith(
        'No artifacts in current session.'
      );
      expect(openArtifact).not.toHaveBeenCalled();
    });

    it('does not open QuickPick when artifact list is empty', async () => {
      vi.spyOn(vscode.window, 'showInformationMessage').mockResolvedValue(undefined);
      const showQuickPickSpy = vi.spyOn(vscode.window, 'showQuickPick').mockResolvedValue(undefined);

      await artifactQuickOpen([], openArtifact);

      expect(showQuickPickSpy).not.toHaveBeenCalled();
    });
  });

  describe('QUICK-OPEN-SORT-1: Artifacts sorted newest first', () => {
    it('sorts artifacts by createdAt descending', async () => {
      const artifacts: Artifact[] = [
        makeArtifact('older-id', 1, '2026-01-01T10:00:00Z', 'plan'),
        makeArtifact('newer-id', 1, '2026-02-01T10:00:00Z', 'critique'),
        makeArtifact('middle-id', 1, '2026-01-15T10:00:00Z', 'decision')
      ];

      let capturedItems: vscode.QuickPickItem[] = [];
      vi.spyOn(vscode.window, 'showQuickPick').mockImplementation(async (items) => {
        capturedItems = items as vscode.QuickPickItem[];
        return undefined;
      });

      await artifactQuickOpen(artifacts, openArtifact);

      // Newest should be first
      expect(capturedItems[0].label).toContain('newer-id');
      expect(capturedItems[1].label).toContain('middle-id');
      expect(capturedItems[2].label).toContain('older-id');
    });

    it('handles 500+ artifacts sorted correctly', async () => {
      const artifacts: Artifact[] = [];
      // Create 500 artifacts with sequential timestamps
      for (let i = 0; i < 500; i++) {
        const dateStr = new Date(2026, 0, 1, 0, i, 0).toISOString();
        artifacts.push(makeArtifact(`artifact-${i.toString().padStart(3, '0')}`, 1, dateStr, 'plan'));
      }

      let capturedItems: vscode.QuickPickItem[] = [];
      vi.spyOn(vscode.window, 'showQuickPick').mockImplementation(async (items) => {
        capturedItems = items as vscode.QuickPickItem[];
        return undefined;
      });

      const start = Date.now();
      await artifactQuickOpen(artifacts, openArtifact);
      const elapsed = Date.now() - start;

      expect(elapsed).toBeLessThan(100);
      expect(capturedItems).toHaveLength(500);
      // Last artifact (index 499) should be newest and thus first in the list
      expect(capturedItems[0].label).toContain('artifact-499');
    });
  });

  describe('FUZZY-SEARCH-ID-1: artifactId is in the label text', () => {
    it('includes the full artifactId in the label for VS Code fuzzy matching', async () => {
      const artifactId = 'a1b2c3d4-e5f6-7890-abcd-ef1234567890';
      const artifacts: Artifact[] = [makeArtifact(artifactId, 1, '2026-01-01T10:00:00Z', 'plan')];

      let capturedItems: vscode.QuickPickItem[] = [];
      vi.spyOn(vscode.window, 'showQuickPick').mockImplementation(async (items) => {
        capturedItems = items as vscode.QuickPickItem[];
        return undefined;
      });

      await artifactQuickOpen(artifacts, openArtifact);

      expect(capturedItems).toHaveLength(1);
      // Full artifact ID must be in the label for fuzzy search to work
      expect(capturedItems[0].label).toContain(artifactId);
    });

    it('includes type-based codicon in label', async () => {
      const artifacts: Artifact[] = [
        makeArtifact('plan-id', 1, '2026-01-01T10:00:00Z', 'plan'),
        makeArtifact('patch-id', 1, '2026-01-01T09:00:00Z', 'patch')
      ];

      let capturedItems: vscode.QuickPickItem[] = [];
      vi.spyOn(vscode.window, 'showQuickPick').mockImplementation(async (items) => {
        capturedItems = items as vscode.QuickPickItem[];
        return undefined;
      });

      await artifactQuickOpen(artifacts, openArtifact);

      // plan icon should be list-ordered
      expect(capturedItems[0].label).toContain('$(list-ordered)');
      // patch icon should be diff
      expect(capturedItems[1].label).toContain('$(diff)');
    });
  });

  describe('QuickPick item count', () => {
    it('shows correct number of items', async () => {
      const artifacts: Artifact[] = [
        makeArtifact('id-1', 1, '2026-01-01T10:00:00Z', 'plan'),
        makeArtifact('id-2', 1, '2026-01-02T10:00:00Z', 'critique'),
        makeArtifact('id-3', 1, '2026-01-03T10:00:00Z', 'decision')
      ];

      let capturedItems: vscode.QuickPickItem[] = [];
      vi.spyOn(vscode.window, 'showQuickPick').mockImplementation(async (items) => {
        capturedItems = items as vscode.QuickPickItem[];
        return undefined;
      });

      await artifactQuickOpen(artifacts, openArtifact);

      expect(capturedItems).toHaveLength(3);
    });
  });

  describe('Selecting an item', () => {
    it('calls openArtifact with correct ID and version when item is selected', async () => {
      const artifacts: Artifact[] = [
        makeArtifact('target-artifact-id', 2, '2026-01-01T10:00:00Z', 'decision')
      ];

      vi.spyOn(vscode.window, 'showQuickPick').mockImplementation(async (items) => {
        // Simulate selecting the first item
        const arr = items as vscode.QuickPickItem[];
        return arr[0] as any;
      });

      await artifactQuickOpen(artifacts, openArtifact);

      expect(openArtifact).toHaveBeenCalledOnce();
      expect(openArtifact).toHaveBeenCalledWith('target-artifact-id', 2);
    });

    it('does not call openArtifact when user cancels QuickPick', async () => {
      const artifacts: Artifact[] = [
        makeArtifact('some-artifact-id', 1, '2026-01-01T10:00:00Z', 'plan')
      ];

      vi.spyOn(vscode.window, 'showQuickPick').mockResolvedValue(undefined);

      await artifactQuickOpen(artifacts, openArtifact);

      expect(openArtifact).not.toHaveBeenCalled();
    });
  });

  describe('Item description and detail', () => {
    it('description contains version number', async () => {
      const artifacts: Artifact[] = [
        makeArtifact('test-id', 3, '2026-01-01T10:00:00Z', 'critique')
      ];

      let capturedItems: vscode.QuickPickItem[] = [];
      vi.spyOn(vscode.window, 'showQuickPick').mockImplementation(async (items) => {
        capturedItems = items as vscode.QuickPickItem[];
        return undefined;
      });

      await artifactQuickOpen(artifacts, openArtifact);

      expect(capturedItems[0].description).toContain('v3');
    });

    it('detail contains artifact type', async () => {
      const artifacts: Artifact[] = [
        makeArtifact('test-id', 1, '2026-01-01T10:00:00Z', 'patch')
      ];

      let capturedItems: vscode.QuickPickItem[] = [];
      vi.spyOn(vscode.window, 'showQuickPick').mockImplementation(async (items) => {
        capturedItems = items as vscode.QuickPickItem[];
        return undefined;
      });

      await artifactQuickOpen(artifacts, openArtifact);

      expect(capturedItems[0].detail).toBe('patch');
    });
  });
});
