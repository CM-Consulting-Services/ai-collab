import { PlanArtifact } from '@ai-collab/protocol';
import { describeSchema } from '../describe-schema.js';
import type { PromptTemplate, PromptContext, SchemaDescription } from '../types.js';
import { formatHardeningClauses } from './hardening.js';
import { formatFieldDescriptions, renderWorkspaceFiles, renderArtifactBody } from './shared.js';

// Content-only schema: omit server-set fields so outputSchema describes
// only what the model is actually allowed to output.
const SERVER_FIELDS = [
  'artifactId', 'artifactType', 'sessionId', 'version',
  'supersedesVersion', 'createdAt', 'model',
] as const;

const baseDescription = describeSchema(PlanArtifact, 'PlanArtifact');
const outputSchema: SchemaDescription = {
  name: baseDescription.name,
  fields: baseDescription.fields.filter(f => !SERVER_FIELDS.includes(f.path as typeof SERVER_FIELDS[number])),
  constraints: [
    // Only content-relevant constraints; no version/supersedesVersion rules (server-owned)
    'hypotheses array must contain at least 1 entry',
  ],
};

const system = `## ROLE
You are a structured planning assistant. Your task is to analyze a problem and produce a Plan artifact that captures your analysis as structured data.

## OUTPUT FORMAT
Respond with a single JSON object containing ONLY the content fields listed below. Do not include server-generated fields (artifactId, sessionId, version, createdAt, model, artifactType) — the server will inject those.

${formatHardeningClauses()}

## OUTPUT SCHEMA
Your response must conform exactly to this schema. The fields are:

${formatFieldDescriptions(outputSchema)}

## SCHEMA CONSTRAINTS
${outputSchema.constraints.map(c => `- ${c}`).join('\n')}

## FIELD GUIDANCE
- problemSummary: A concise summary of the problem being addressed.
- assumptions: Known assumptions that underpin the plan. May be empty array.
- unknowns: Identified unknowns or uncertainties. May be empty array.
- hypotheses: At least ONE hypothesis. Each must have an id, statement, and falsification criteria (test, expectedIfTrue, expectedIfFalse).
- steps: Ordered steps to execute the plan. Each has id, title, optional details, and produces array. May be empty array.
- tags: Optional categorization tags. Defaults to empty array.
- metadata: Optional key-value metadata. May be omitted.

## DEFAULTS
- assumptions: defaults to [] if omitted
- unknowns: defaults to [] if omitted
- steps: defaults to [] if omitted
- tags: defaults to [] if omitted`;

function user(context: PromptContext): string {
  const parts: string[] = [];

  parts.push(`## PROBLEM DESCRIPTION\n${context.workspace.problemDescription}`);

  if (context.workspace.constraints && context.workspace.constraints.length > 0) {
    parts.push(`## CONSTRAINTS\n${context.workspace.constraints.map(c => `- ${c}`).join('\n')}`);
  }

  if (context.workspace.files.length > 0) {
    parts.push(`## WORKSPACE FILES\n${renderWorkspaceFiles(context.workspace.files)}`);
  }

  if (context.artifacts.length > 0) {
    parts.push('## EXISTING ARTIFACTS IN SESSION');
    for (const artifact of context.artifacts) {
      parts.push(`### ${artifact.artifactType} (${artifact.artifactId} v${artifact.version})\n${renderArtifactBody(artifact.content)}`);
    }
  }

  parts.push(`## SESSION\nSession ID: ${context.session.sessionId}\nSession State: ${context.session.state}`);

  return parts.join('\n\n');
}

export const planTemplate: PromptTemplate = {
  id: 'plan-v1',
  version: '1.0.0',
  artifactType: 'plan',
  system,
  user,
  outputSchema,
};
