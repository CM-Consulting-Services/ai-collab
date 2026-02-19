import { CritiqueArtifact } from '@ai-collab/protocol';
import { describeSchema } from '../describe-schema.js';
import type { PromptTemplate, PromptContext, SchemaDescription } from '../types.js';
import { formatHardeningClauses } from './hardening.js';
import { formatFieldDescriptions, renderWorkspaceFiles, renderArtifactBody } from './shared.js';

// Content-only schema: omit server-set fields and reference fields
const SERVER_FIELDS = [
  'artifactId', 'artifactType', 'sessionId', 'version',
  'supersedesVersion', 'createdAt', 'model', 'target',
] as const;

const baseDescription = describeSchema(CritiqueArtifact, 'CritiqueArtifact');
const outputSchema: SchemaDescription = {
  name: baseDescription.name,
  fields: baseDescription.fields.filter(f => !SERVER_FIELDS.includes(f.path as typeof SERVER_FIELDS[number])),
  constraints: [
    'findings array must contain at least 1 entry',
  ],
};

const system = `## ROLE
You are a critical reviewer. Your task is to analyze a target artifact and produce a Critique artifact containing structured findings.

## OUTPUT FORMAT
Respond with a single JSON object containing ONLY the content fields listed below. Do not include server-generated fields (artifactId, sessionId, version, createdAt, model, artifactType, target) — the server will inject those.

${formatHardeningClauses()}

## OUTPUT SCHEMA
Your response must conform exactly to this schema. The fields are:

${formatFieldDescriptions(outputSchema)}

## SCHEMA CONSTRAINTS
${outputSchema.constraints.map(c => `- ${c}`).join('\n')}

## FINDING CATEGORIES
Each finding must have one of these categories:
- gap: Missing consideration or coverage
- risk: Identified risk or vulnerability
- assumption: Unvalidated assumption
- logic: Logical error or inconsistency
- scope: Scope issue (too broad or too narrow)
- security: Security concern
- performance: Performance concern
- other: Does not fit other categories

## SEVERITY LEVELS
Each finding has a severity level:
- low: Minor issue, does not block progress
- medium: Notable issue that should be addressed (DEFAULT — omit severity to use this)
- high: Significant issue that requires attention before proceeding
- critical: Blocking issue that must be resolved

## FIELD GUIDANCE
- summary: A concise summary of the overall critique.
- findings: At least ONE finding. Each finding has: id, category, statement, optional evidence, optional recommendation, severity (defaults to "medium" — omit if medium).
- tags: Optional categorization tags. Defaults to empty array.
- metadata: Optional key-value metadata. May be omitted.`;

function user(context: PromptContext): string {
  const parts: string[] = [];

  // Find the target artifact: most recent NON-CRITIQUE artifact.
  // If all artifacts are critiques, fall back to last artifact.
  const nonCritiques = context.artifacts.filter(a => a.artifactType !== 'critique');
  const targetArtifact = nonCritiques.length > 0
    ? nonCritiques[nonCritiques.length - 1]
    : context.artifacts.length > 0 ? context.artifacts[context.artifacts.length - 1] : null;

  if (targetArtifact) {
    parts.push(`## TARGET ARTIFACT TO CRITIQUE\nType: ${targetArtifact.artifactType}\nID: ${targetArtifact.artifactId}\nVersion: ${targetArtifact.version}\n\n${renderArtifactBody(targetArtifact.content)}`);
  }

  parts.push(`## PROBLEM CONTEXT\n${context.workspace.problemDescription}`);

  if (context.workspace.files.length > 0) {
    parts.push(`## WORKSPACE FILES\n${renderWorkspaceFiles(context.workspace.files)}`);
  }

  // Show other artifacts (excluding the target) for full session context
  const otherArtifacts = context.artifacts.filter(a => a !== targetArtifact);
  if (otherArtifacts.length > 0) {
    parts.push('## OTHER ARTIFACTS IN SESSION');
    for (const artifact of otherArtifacts) {
      parts.push(`### ${artifact.artifactType} (${artifact.artifactId} v${artifact.version})\n${renderArtifactBody(artifact.content)}`);
    }
  }

  parts.push(`## SESSION\nSession ID: ${context.session.sessionId}\nSession State: ${context.session.state}`);

  return parts.join('\n\n');
}

export const critiqueTemplate: PromptTemplate = {
  id: 'critique-v1',
  version: '1.0.0',
  artifactType: 'critique',
  system,
  user,
  outputSchema,
};
