import { describe, test, expect } from 'vitest';
import { patchTemplate } from './patch-template.js';
import type { PromptContext } from '../types.js';

const mockContext: PromptContext = {
  session: { sessionId: 'session-001', state: 'open' },
  artifacts: [
    {
      artifactId: 'decision-001',
      artifactType: 'decision',
      version: 1,
      content: { decision: 'Refactor handler', rationale: 'Fix timeout by adding async support' },
    },
    {
      artifactId: 'plan-001',
      artifactType: 'plan',
      version: 1,
      content: { problemSummary: 'Fix timeout' },
    },
  ],
  workspace: {
    files: [
      { path: 'src/handler.ts', content: 'export function handle() {\n  // sync handler\n}', redacted: false, language: 'typescript' },
      { path: 'src/utils.ts', content: 'export const delay = (ms: number) => new Promise(r => setTimeout(r, ms));', redacted: false, language: 'typescript' },
    ],
    problemDescription: 'Generate patch to fix the timeout bug',
    constraints: ['Keep backwards compatibility'],
  },
};

const contextNoDecision: PromptContext = {
  session: { sessionId: 'session-002', state: 'open' },
  artifacts: [
    {
      artifactId: 'plan-001',
      artifactType: 'plan',
      version: 1,
      content: { problemSummary: 'Fix timeout' },
    },
  ],
  workspace: {
    files: [
      { path: 'src/main.ts', content: 'console.log("hello")', redacted: false },
    ],
    problemDescription: 'Generate patch without decision',
  },
};

const emptyContext: PromptContext = {
  session: { sessionId: 'session-003', state: 'open' },
  artifacts: [],
  workspace: {
    files: [],
    problemDescription: 'Nothing to patch',
  },
};

describe('patchTemplate', () => {
  test('conforms to PromptTemplate interface', () => {
    expect(patchTemplate.id).toBe('patch-v1');
    expect(patchTemplate.version).toBe('1.0.0');
    expect(patchTemplate.artifactType).toBe('patch');
    expect(typeof patchTemplate.system).toBe('string');
    expect(typeof patchTemplate.user).toBe('function');
    expect(patchTemplate.outputSchema).toBeDefined();
    expect(patchTemplate.outputSchema.name).toBe('PatchArtifact');
  });

  test('outputSchema contains only content fields (no server-set fields)', () => {
    const serverFields = ['artifactId', 'artifactType', 'sessionId', 'version', 'supersedesVersion', 'createdAt', 'model', 'appliesTo'];
    for (const sf of serverFields) {
      expect(patchTemplate.outputSchema.fields.find(f => f.path === sf)).toBeUndefined();
    }
  });

  test('outputSchema does not contain supersedesVersion constraints', () => {
    for (const c of patchTemplate.outputSchema.constraints) {
      expect(c).not.toMatch(/supersedesVersion/i);
    }
  });

  test('system prompt includes content schema field names', () => {
    expect(patchTemplate.system).toContain('summary');
    expect(patchTemplate.system).toContain('targetFiles');
  });

  test('system prompt documents hunk format', () => {
    expect(patchTemplate.system).toContain('oldRange');
    expect(patchTemplate.system).toContain('newRange');
    expect(patchTemplate.system).toContain('oldContent');
    expect(patchTemplate.system).toContain('newContent');
  });

  test('system prompt documents payload bounds', () => {
    expect(patchTemplate.system).toContain('50 files');
    expect(patchTemplate.system).toContain('100 hunks');
    expect(patchTemplate.system).toContain('100KB');
  });

  test('system prompt documents minimum cardinality for targetFiles', () => {
    expect(patchTemplate.system).toMatch(/targetFiles.*at least.*ONE/i);
  });

  test('system prompt has consistent section ordering', () => {
    const roleIdx = patchTemplate.system.indexOf('## ROLE');
    const formatIdx = patchTemplate.system.indexOf('## OUTPUT FORMAT');
    const rulesIdx = patchTemplate.system.indexOf('## MANDATORY RULES');
    const schemaIdx = patchTemplate.system.indexOf('## OUTPUT SCHEMA');
    const guidanceIdx = patchTemplate.system.indexOf('## FIELD GUIDANCE');
    expect(roleIdx).toBeGreaterThanOrEqual(0);
    expect(formatIdx).toBeGreaterThanOrEqual(0);
    expect(rulesIdx).toBeGreaterThanOrEqual(0);
    expect(schemaIdx).toBeGreaterThanOrEqual(0);
    expect(guidanceIdx).toBeGreaterThanOrEqual(0);
    expect(roleIdx).toBeLessThan(formatIdx);
    expect(formatIdx).toBeLessThan(rulesIdx);
    expect(rulesIdx).toBeLessThan(schemaIdx);
    expect(schemaIdx).toBeLessThan(guidanceIdx);
  });

  test('user function renders decision artifact', () => {
    const result = patchTemplate.user(mockContext);
    expect(result).toContain('DECISION ARTIFACT');
    expect(result).toContain('decision-001');
    expect(result).toContain('Refactor handler');
  });

  test('user function renders additional context artifacts', () => {
    const result = patchTemplate.user(mockContext);
    expect(result).toContain('ADDITIONAL CONTEXT ARTIFACTS');
    expect(result).toContain('plan-001');
  });

  test('user function renders workspace files with neutral delimiters', () => {
    const result = patchTemplate.user(mockContext);
    expect(result).toContain('BEGIN_FILE path=src/handler.ts');
    expect(result).toContain('BEGIN_FILE path=src/utils.ts');
    expect(result).toContain('END_FILE');
    expect(result).not.toContain('```');
  });

  test('user function renders constraints', () => {
    const result = patchTemplate.user(mockContext);
    expect(result).toContain('Keep backwards compatibility');
  });

  test('user function renders session info', () => {
    const result = patchTemplate.user(mockContext);
    expect(result).toContain('session-001');
  });

  test('user function handles no decision artifact', () => {
    const result = patchTemplate.user(contextNoDecision);
    expect(result).not.toContain('DECISION ARTIFACT');
    // Plan should show as additional context
    expect(result).toContain('ADDITIONAL CONTEXT ARTIFACTS');
    expect(result).toContain('plan-001');
  });

  test('user function handles empty context', () => {
    const result = patchTemplate.user(emptyContext);
    expect(result).not.toContain('DECISION ARTIFACT');
    expect(result).not.toContain('ADDITIONAL CONTEXT');
    expect(result).not.toContain('BEGIN_FILE');
  });

  test('outputSchema has populated fields', () => {
    expect(patchTemplate.outputSchema.fields.length).toBeGreaterThan(0);
  });
});
