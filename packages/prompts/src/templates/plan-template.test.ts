import { describe, test, expect } from 'vitest';
import { planTemplate } from './plan-template.js';
import type { PromptContext } from '../types.js';

const mockContext: PromptContext = {
  session: { sessionId: 'session-001', state: 'open' },
  artifacts: [],
  workspace: {
    files: [
      { path: 'src/main.ts', content: 'console.log("hello")', redacted: false, language: 'typescript' },
    ],
    problemDescription: 'Fix the timeout bug in the request handler',
    constraints: ['Must not break existing API'],
  },
};

const contextWithArtifacts: PromptContext = {
  session: { sessionId: 'session-002', state: 'open' },
  artifacts: [
    {
      artifactId: 'art-001',
      artifactType: 'plan',
      version: 1,
      content: { problemSummary: 'Fix timeout', hypotheses: [{ id: 'h1', statement: 'test' }] },
    },
  ],
  workspace: {
    files: [],
    problemDescription: 'Fix the timeout bug',
  },
};

describe('planTemplate', () => {
  test('conforms to PromptTemplate interface', () => {
    expect(planTemplate.id).toBe('plan-v1');
    expect(planTemplate.version).toBe('1.0.0');
    expect(planTemplate.artifactType).toBe('plan');
    expect(typeof planTemplate.system).toBe('string');
    expect(typeof planTemplate.user).toBe('function');
    expect(planTemplate.outputSchema).toBeDefined();
    expect(planTemplate.outputSchema.name).toBe('PlanArtifact');
  });

  test('outputSchema contains only content fields (no server-set fields)', () => {
    const serverFields = ['artifactId', 'artifactType', 'sessionId', 'version', 'supersedesVersion', 'createdAt', 'model'];
    for (const sf of serverFields) {
      expect(planTemplate.outputSchema.fields.find(f => f.path === sf)).toBeUndefined();
    }
  });

  test('outputSchema does not contain supersedesVersion constraints', () => {
    for (const c of planTemplate.outputSchema.constraints) {
      expect(c).not.toMatch(/supersedesVersion/i);
    }
  });

  test('system prompt includes content schema field names', () => {
    expect(planTemplate.system).toContain('problemSummary');
    expect(planTemplate.system).toContain('hypotheses');
    expect(planTemplate.system).toContain('assumptions');
    expect(planTemplate.system).toContain('unknowns');
    expect(planTemplate.system).toContain('steps');
  });

  test('system prompt documents minimum cardinality', () => {
    expect(planTemplate.system).toMatch(/hypothes[ei]s.*at least/i);
  });

  test('system prompt has consistent section ordering', () => {
    const roleIdx = planTemplate.system.indexOf('## ROLE');
    const formatIdx = planTemplate.system.indexOf('## OUTPUT FORMAT');
    const rulesIdx = planTemplate.system.indexOf('## MANDATORY RULES');
    const schemaIdx = planTemplate.system.indexOf('## OUTPUT SCHEMA');
    const guidanceIdx = planTemplate.system.indexOf('## FIELD GUIDANCE');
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

  test('user function renders workspace files with neutral delimiters', () => {
    const result = planTemplate.user(mockContext);
    expect(result).toContain('BEGIN_FILE path=src/main.ts');
    expect(result).toContain('END_FILE');
    expect(result).not.toContain('```');
  });

  test('user function renders problem description', () => {
    const result = planTemplate.user(mockContext);
    expect(result).toContain('Fix the timeout bug');
  });

  test('user function renders constraints', () => {
    const result = planTemplate.user(mockContext);
    expect(result).toContain('Must not break existing API');
  });

  test('user function renders session info', () => {
    const result = planTemplate.user(mockContext);
    expect(result).toContain('session-001');
  });

  test('user function renders existing artifacts', () => {
    const result = planTemplate.user(contextWithArtifacts);
    expect(result).toContain('art-001');
    expect(result).toContain('EXISTING ARTIFACTS IN SESSION');
  });

  test('user function handles empty artifacts', () => {
    const result = planTemplate.user(mockContext);
    expect(result).not.toContain('EXISTING ARTIFACTS');
  });

  test('outputSchema has populated fields', () => {
    expect(planTemplate.outputSchema.fields.length).toBeGreaterThan(0);
  });
});
