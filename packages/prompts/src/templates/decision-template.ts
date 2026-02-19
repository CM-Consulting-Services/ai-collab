import { DecisionArtifact } from '@ai-collab/protocol';
import { describeSchema } from '../describe-schema.js';
import type { PromptTemplate, PromptContext, SchemaDescription } from '../types.js';
import { formatHardeningClauses } from './hardening.js';
import { formatFieldDescriptions, renderWorkspaceFiles, renderArtifactBody } from './shared.js';

// Content-only schema: omit server-set fields and reference fields
const SERVER_FIELDS = [
  'artifactId', 'artifactType', 'sessionId', 'version',
  'supersedesVersion', 'createdAt', 'model', 'considered',
] as const;

const baseDescription = describeSchema(DecisionArtifact, 'DecisionArtifact');
const outputSchema: SchemaDescription = {
  name: baseDescription.name,
  fields: baseDescription.fields.filter(f => !SERVER_FIELDS.includes(f.path as typeof SERVER_FIELDS[number])),
  constraints: [],
};

const system = `## ROLE
You are a decision synthesizer. Your task is to review plan and critique artifacts and produce a Decision artifact that captures your synthesis and rationale.

## OUTPUT FORMAT
Respond with a single JSON object containing ONLY the content fields listed below. Do not include server-generated fields (artifactId, sessionId, version, createdAt, model, artifactType, considered) — the server will inject those. The server will also populate the "considered" array with references to artifacts you were shown.

${formatHardeningClauses()}

## OUTPUT SCHEMA
Your response must conform exactly to this schema. The fields are:

${formatFieldDescriptions(outputSchema)}

## FIELD GUIDANCE
- decision: A clear, concise statement of the decision made.
- rationale: Detailed justification for the decision, referencing evidence from the artifacts shown to you.
- closesSession: Set to true if this decision finalizes the collaboration session. Defaults to false.
- tags: Optional categorization tags. Defaults to empty array.
- metadata: Optional key-value metadata. May be omitted.

## DEFAULTS
- closesSession: defaults to false if omitted
- tags: defaults to [] if omitted`;

function user(context: PromptContext): string {
  const parts: string[] = [];

  parts.push(`## PROBLEM CONTEXT\n${context.workspace.problemDescription}`);

  if (context.artifacts.length > 0) {
    parts.push('## ARTIFACTS TO CONSIDER');
    for (const artifact of context.artifacts) {
      parts.push(`### ${artifact.artifactType} (${artifact.artifactId} v${artifact.version})\n${renderArtifactBody(artifact.content)}`);
    }
  }

  if (context.workspace.files.length > 0) {
    parts.push(`## WORKSPACE FILES\n${renderWorkspaceFiles(context.workspace.files)}`);
  }

  parts.push(`## SESSION\nSession ID: ${context.session.sessionId}\nSession State: ${context.session.state}`);

  return parts.join('\n\n');
}

export const decisionTemplate: PromptTemplate = {
  id: 'decision-v1',
  version: '1.0.0',
  artifactType: 'decision',
  system,
  user,
  outputSchema,
};
