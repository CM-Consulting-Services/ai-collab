import { describe, test, expect } from 'vitest';
import { critiqueTemplate } from './critique-template.js';
import type { PromptContext } from '../types.js';

const mockContext: PromptContext = {
  session: { sessionId: 'session-001', state: 'open' },
  artifacts: [
    {
      artifactId: 'plan-001',
      artifactType: 'plan',
      version: 1,
      content: { problemSummary: 'Fix timeout', hypotheses: [{ id: 'h1', statement: 'test' }] },
    },
  ],
  workspace: {
    files: [
      { path: 'src/handler.ts', content: 'export function handle() {}', redacted: false, language: 'typescript' },
    ],
    problemDescription: 'Review the plan for fixing the timeout bug',
  },
};

const contextWithMultipleArtifacts: PromptContext = {
  session: { sessionId: 'session-002', state: 'open' },
  artifacts: [
    {
      artifactId: 'plan-001',
      artifactType: 'plan',
      version: 1,
      content: { problemSummary: 'Fix timeout' },
    },
    {
      artifactId: 'critique-001',
      artifactType: 'critique',
      version: 1,
      content: { summary: 'Some issues found' },
    },
    {
      artifactId: 'plan-002',
      artifactType: 'plan',
      version: 2,
      content: { problemSummary: 'Updated fix' },
    },
  ],
  workspace: {
    files: [],
    problemDescription: 'Review the updated plan',
  },
};

const contextAllCritiques: PromptContext = {
  session: { sessionId: 'session-003', state: 'open' },
  artifacts: [
    {
      artifactId: 'critique-001',
      artifactType: 'critique',
      version: 1,
      content: { summary: 'First critique' },
    },
    {
      artifactId: 'critique-002',
      artifactType: 'critique',
      version: 1,
      content: { summary: 'Second critique' },
    },
  ],
  workspace: {
    files: [],
    problemDescription: 'No non-critique artifacts available',
  },
};

const emptyContext: PromptContext = {
  session: { sessionId: 'session-004', state: 'open' },
  artifacts: [],
  workspace: {
    files: [],
    problemDescription: 'Nothing to critique',
  },
};

describe('critiqueTemplate', () => {
  test('conforms to PromptTemplate interface', () => {
    expect(critiqueTemplate.id).toBe('critique-v1');
    expect(critiqueTemplate.version).toBe('1.0.0');
    expect(critiqueTemplate.artifactType).toBe('critique');
    expect(typeof critiqueTemplate.system).toBe('string');
    expect(typeof critiqueTemplate.user).toBe('function');
    expect(critiqueTemplate.outputSchema).toBeDefined();
    expect(critiqueTemplate.outputSchema.name).toBe('CritiqueArtifact');
  });

  test('outputSchema contains only content fields (no server-set fields)', () => {
    const serverFields = ['artifactId', 'artifactType', 'sessionId', 'version', 'supersedesVersion', 'createdAt', 'model', 'target'];
    for (const sf of serverFields) {
      expect(critiqueTemplate.outputSchema.fields.find(f => f.path === sf)).toBeUndefined();
    }
  });

  test('outputSchema does not contain supersedesVersion constraints', () => {
    for (const c of critiqueTemplate.outputSchema.constraints) {
      expect(c).not.toMatch(/supersedesVersion/i);
    }
  });

  test('system prompt includes content schema field names', () => {
    expect(critiqueTemplate.system).toContain('summary');
    expect(critiqueTemplate.system).toContain('findings');
  });

  test('system prompt lists finding categories', () => {
    expect(critiqueTemplate.system).toContain('gap');
    expect(critiqueTemplate.system).toContain('risk');
    expect(critiqueTemplate.system).toContain('assumption');
    expect(critiqueTemplate.system).toContain('logic');
    expect(critiqueTemplate.system).toContain('scope');
    expect(critiqueTemplate.system).toContain('security');
    expect(critiqueTemplate.system).toContain('performance');
    expect(critiqueTemplate.system).toContain('other');
  });

  test('system prompt lists severity levels', () => {
    expect(critiqueTemplate.system).toContain('low');
    expect(critiqueTemplate.system).toContain('medium');
    expect(critiqueTemplate.system).toContain('high');
    expect(critiqueTemplate.system).toContain('critical');
  });

  test('system prompt documents default severity', () => {
    expect(critiqueTemplate.system).toMatch(/medium.*DEFAULT/i);
  });

  test('system prompt documents minimum cardinality for findings', () => {
    expect(critiqueTemplate.system).toMatch(/findings.*at least.*ONE/i);
  });

  test('system prompt has consistent section ordering', () => {
    const roleIdx = critiqueTemplate.system.indexOf('## ROLE');
    const formatIdx = critiqueTemplate.system.indexOf('## OUTPUT FORMAT');
    const rulesIdx = critiqueTemplate.system.indexOf('## MANDATORY RULES');
    const schemaIdx = critiqueTemplate.system.indexOf('## OUTPUT SCHEMA');
    const guidanceIdx = critiqueTemplate.system.indexOf('## FIELD GUIDANCE');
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

  test('user function renders target artifact', () => {
    const result = critiqueTemplate.user(mockContext);
    expect(result).toContain('TARGET ARTIFACT TO CRITIQUE');
    expect(result).toContain('plan-001');
    expect(result).toContain('Fix timeout');
  });

  test('user function selects most recent non-critique as target', () => {
    const result = critiqueTemplate.user(contextWithMultipleArtifacts);
    // Should select plan-002 (most recent non-critique), not critique-001
    expect(result).toContain('TARGET ARTIFACT TO CRITIQUE');
    expect(result).toContain('plan-002');
    expect(result).toContain('Updated fix');
  });

  test('user function falls back to last artifact when all are critiques', () => {
    const result = critiqueTemplate.user(contextAllCritiques);
    expect(result).toContain('TARGET ARTIFACT TO CRITIQUE');
    expect(result).toContain('critique-002');
  });

  test('user function handles empty artifacts', () => {
    const result = critiqueTemplate.user(emptyContext);
    expect(result).not.toContain('TARGET ARTIFACT');
  });

  test('user function renders workspace files with neutral delimiters', () => {
    const result = critiqueTemplate.user(mockContext);
    expect(result).toContain('BEGIN_FILE path=src/handler.ts');
    expect(result).toContain('END_FILE');
    expect(result).not.toContain('```');
  });

  test('user function renders session info', () => {
    const result = critiqueTemplate.user(mockContext);
    expect(result).toContain('session-001');
  });

  test('user function shows other artifacts for context', () => {
    const result = critiqueTemplate.user(contextWithMultipleArtifacts);
    expect(result).toContain('OTHER ARTIFACTS IN SESSION');
    expect(result).toContain('plan-001');
    expect(result).toContain('critique-001');
  });

  test('outputSchema has populated fields', () => {
    expect(critiqueTemplate.outputSchema.fields.length).toBeGreaterThan(0);
  });
});
