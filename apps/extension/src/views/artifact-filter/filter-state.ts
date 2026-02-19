import type { ArtifactTypeValue } from '@ai-collab/protocol';
import * as vscode from 'vscode';

const FILTER_STATE_KEY = 'ai-collab.artifactFilter';
const ALL_TYPES: ArtifactTypeValue[] = ['plan', 'critique', 'decision', 'patch'];

export class FilterState {
  constructor(private context: vscode.ExtensionContext) {}

  async save(types: Set<ArtifactTypeValue>): Promise<void> {
    await this.context.workspaceState.update(FILTER_STATE_KEY, Array.from(types));
  }

  async load(): Promise<Set<ArtifactTypeValue>> {
    const saved = this.context.workspaceState.get<ArtifactTypeValue[]>(FILTER_STATE_KEY);
    if (saved !== undefined) {
      return new Set(saved);
    }
    return new Set(ALL_TYPES);
  }

  async reset(): Promise<void> {
    await this.save(new Set(ALL_TYPES));
  }
}
