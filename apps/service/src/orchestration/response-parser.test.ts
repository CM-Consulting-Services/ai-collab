// apps/service/src/orchestration/response-parser.test.ts

import { describe, it, expect } from 'vitest';
import { parseModelResponse } from './response-parser.js';

describe('parseModelResponse', () => {
  // PARSE-T-1: Direct JSON object parsed successfully
  it('PARSE-T-1: parses direct JSON object', () => {
    const response = JSON.stringify({
      problemSummary: 'Test problem',
      hypotheses: [],
      proposedSolution: 'Test solution',
    });

    const result = parseModelResponse(response, 'plan');

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.artifactType).toBe('plan');
      expect(result.data.payload).toEqual({
        problemSummary: 'Test problem',
        hypotheses: [],
        proposedSolution: 'Test solution',
      });
    }
  });

  // PARSE-T-2: Labeled markdown fence (```json) parsed case-insensitively
  it('PARSE-T-2: parses lowercase ```json fence', () => {
    const response = `Here is the plan:
\`\`\`json
{
  "problemSummary": "Test problem",
  "hypotheses": [],
  "proposedSolution": "Test solution"
}
\`\`\`
`;

    const result = parseModelResponse(response, 'plan');

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.artifactType).toBe('plan');
      expect(result.data.payload.problemSummary).toBe('Test problem');
    }
  });

  it('PARSE-T-2: parses uppercase ```JSON fence', () => {
    const response = `Here is the plan:
\`\`\`JSON
{
  "problemSummary": "Test problem",
  "hypotheses": [],
  "proposedSolution": "Test solution"
}
\`\`\`
`;

    const result = parseModelResponse(response, 'plan');

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.artifactType).toBe('plan');
      expect(result.data.payload.problemSummary).toBe('Test problem');
    }
  });

  it('PARSE-T-2: parses mixed case ```Json fence', () => {
    const response = `Here is the plan:
\`\`\`Json
{
  "problemSummary": "Test problem",
  "hypotheses": [],
  "proposedSolution": "Test solution"
}
\`\`\`
`;

    const result = parseModelResponse(response, 'plan');

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.artifactType).toBe('plan');
      expect(result.data.payload.problemSummary).toBe('Test problem');
    }
  });

  // PARSE-T-3: Unlabeled markdown fence (```) parsed successfully
  it('PARSE-T-3: parses unlabeled markdown fence', () => {
    const response = `Here is the plan:
\`\`\`
{
  "problemSummary": "Test problem",
  "hypotheses": [],
  "proposedSolution": "Test solution"
}
\`\`\`
`;

    const result = parseModelResponse(response, 'plan');

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.artifactType).toBe('plan');
      expect(result.data.payload.problemSummary).toBe('Test problem');
    }
  });

  // PARSE-T-4: JSON embedded in text extracted successfully
  it('PARSE-T-4: extracts JSON from text', () => {
    const response = `I will create a plan for you.

The plan is: {"problemSummary": "Test problem", "hypotheses": [], "proposedSolution": "Test solution"}

Let me know if you need changes.`;

    const result = parseModelResponse(response, 'plan');

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.artifactType).toBe('plan');
      expect(result.data.payload.problemSummary).toBe('Test problem');
    }
  });

  it('PARSE-T-4: extracts nested JSON with braces in strings', () => {
    const response = `Here is the data: {"description": "Uses {braces} in text", "value": 42}`;

    const result = parseModelResponse(response, 'plan');

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.payload.description).toBe('Uses {braces} in text');
      expect(result.data.payload.value).toBe(42);
    }
  });

  // PARSE-T-5: Unparseable response returns error Result
  it('PARSE-T-5: returns error for invalid JSON', () => {
    const response = 'This is just plain text without any JSON';

    const result = parseModelResponse(response, 'plan');

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('not valid JSON');
    }
  });

  it('PARSE-T-5: returns error for malformed JSON', () => {
    const response = '{"incomplete": "json"';

    const result = parseModelResponse(response, 'plan');

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('not valid JSON');
    }
  });

  it('PARSE-T-5: returns error for array instead of object', () => {
    const response = '[1, 2, 3]';

    const result = parseModelResponse(response, 'plan');

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('not valid JSON');
    }
  });

  it('PARSE-T-5: returns error for primitive values', () => {
    const response = '"just a string"';

    const result = parseModelResponse(response, 'plan');

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('not valid JSON');
    }
  });
});
