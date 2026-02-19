import { PatchArtifact } from '@ai-collab/protocol';
import { describeSchema } from '../describe-schema.js';
import type { PromptTemplate, PromptContext, SchemaDescription } from '../types.js';
import { formatHardeningClauses } from './hardening.js';
import { formatFieldDescriptions, renderWorkspaceFiles, renderArtifactBody } from './shared.js';

// Content-only schema: omit server-set fields and reference fields
const SERVER_FIELDS = [
  'artifactId', 'artifactType', 'sessionId', 'version',
  'supersedesVersion', 'createdAt', 'model', 'appliesTo',
] as const;

const baseDescription = describeSchema(PatchArtifact, 'PatchArtifact');
const outputSchema: SchemaDescription = {
  name: baseDescription.name,
  fields: baseDescription.fields.filter(f => !SERVER_FIELDS.includes(f.path as typeof SERVER_FIELDS[number])),
  constraints: [
    'targetFiles array must contain at least 1 entry and at most 50 entries',
    'Each file may have at most 100 hunks',
    'Total content size across all hunks must not exceed 100KB (102400 bytes)',
  ],
};

const system = `## ROLE
You are a code patch generator. Your task is to produce a structured Patch artifact containing precise file modifications based on a decision artifact and workspace context.

## OUTPUT FORMAT
Respond with a single JSON object containing ONLY the content fields listed below. Do not include server-generated fields (artifactId, sessionId, version, createdAt, model, artifactType, appliesTo) — the server will inject those.

${formatHardeningClauses()}

## OUTPUT SCHEMA
Your response must conform exactly to this schema. The fields are:

${formatFieldDescriptions(outputSchema)}

## SCHEMA CONSTRAINTS
${outputSchema.constraints.map(c => `- ${c}`).join('\n')}

## HUNK FORMAT
Each hunk in a file represents a single contiguous change:
- oldRange: { start: <line number>, count: <number of lines in old content> }
- newRange: { start: <line number>, count: <number of lines in new content> }
- oldContent: The exact text being replaced. Must match the file content at the specified range exactly.
- newContent: The replacement text.

The patch applier will use oldContent for matching. Ensure oldContent is an exact copy from the provided workspace file content.

## FILE TARGETING RULES
- Only include files that need modification.
- Each file must have a valid path relative to the workspace root.
- Each file must have at least 1 hunk.
- The language field is optional but helpful for syntax awareness.

## PAYLOAD BOUNDS
- Maximum 50 files per patch
- Maximum 100 hunks per file
- Maximum 100KB total content size (sum of all oldContent and newContent across all hunks)

## FIELD GUIDANCE
- summary: A concise description of the changes.
- targetFiles: At least ONE file. Each file has path, optional language, and hunks array (at least 1 hunk per file).
- tags: Optional categorization tags. Defaults to empty array.
- metadata: Optional key-value metadata. May be omitted.

## DEFAULTS
- tags: defaults to [] if omitted`;

function user(context: PromptContext): string {
  const parts: string[] = [];

  parts.push(`## PROBLEM CONTEXT\n${context.workspace.problemDescription}`);

  // Find the decision artifact in the session context
  const decisionArtifact = context.artifacts.find(a => a.artifactType === 'decision');
  if (decisionArtifact) {
    parts.push(`## DECISION ARTIFACT (${decisionArtifact.artifactId} v${decisionArtifact.version})\n${renderArtifactBody(decisionArtifact.content)}`);
  }

  // Show all other artifacts for full context
  const otherArtifacts = context.artifacts.filter(a => a.artifactType !== 'decision');
  if (otherArtifacts.length > 0) {
    parts.push('## ADDITIONAL CONTEXT ARTIFACTS');
    for (const artifact of otherArtifacts) {
      parts.push(`### ${artifact.artifactType} (${artifact.artifactId} v${artifact.version})\n${renderArtifactBody(artifact.content)}`);
    }
  }

  if (context.workspace.files.length > 0) {
    parts.push(`## WORKSPACE FILES (current content to modify)\n${renderWorkspaceFiles(context.workspace.files)}`);
  }

  if (context.workspace.constraints && context.workspace.constraints.length > 0) {
    parts.push(`## CONSTRAINTS\n${context.workspace.constraints.map(c => `- ${c}`).join('\n')}`);
  }

  parts.push(`## SESSION\nSession ID: ${context.session.sessionId}\nSession State: ${context.session.state}`);

  return parts.join('\n\n');
}

export const patchTemplate: PromptTemplate = {
  id: 'patch-v1',
  version: '1.0.0',
  artifactType: 'patch',
  system,
  user,
  outputSchema,
};
