export type ModelVendor = 'openai' | 'anthropic';
export type ModelRole = 'planner' | 'critic' | 'synthesizer';

export type ArtifactKind = 'plan' | 'critique' | 'decision' | 'patch';

export type FileRef = {
  path: string;
  purpose?: string;
};

export type CommandRef = {
  label: string;
  command: string;
  expected?: string;
};
