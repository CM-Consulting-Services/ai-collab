# Claude Code AI Assistant Guidance

**Purpose**: Essential guidance for Claude Code when working on ai-collab
**Last Updated**: January 2026

---

## 1. Critical Rules

### Protocol & Validation
- All artifacts defined by Zod schemas in `@ai-collab/protocol`—never bypass validation
- Never cast model output to a type—always use `safeParse`
- Orchestrator is authoritative; models are advisory
- Treat all model responses as claims requiring validation before use

### Security
- Never execute commands outside the configured allowlist
- Always redact secrets, credentials, and high-entropy strings before sending context to models
- Keys live in VS Code SecretStorage only—never written to session logs or files

### Development Practice
- TypeScript success ≠ runtime success—always test the real flow
- Prefer small, focused changes; if scope grows, stop and discuss
- Explain tradeoffs in business terms, not just "best practice"
- Follow existing patterns in the package you're editing; don't invent new styles silently
- Use functional or versioned names; never use `Legacy`/`New`/`Temp` in identifiers

### Before Coding
- Review `/Docs/03-Architecture/architecture-invariants.md` for non-negotiable constraints
- Review `/Docs/03-Architecture/architecture.md` to understand system design
- Review `/Docs/02-Requirements/functional-requirements.md` to align with requirements
- Search before broad changes; for small fixes in a known file, go directly there

---

## 2. Monorepo Structure

```
ai-collab/
├── packages/
│   ├── protocol/          # @ai-collab/protocol - Zod schemas & TypeScript types
│   ├── service/           # @ai-collab/service - Fastify local server, orchestration
│   └── extension/         # VS Code extension - UI, context capture, patch preview
├── prompts/               # Versioned prompt templates (planner, critic, synthesizer)
├── Docs/                  # Project documentation
└── .ai-review/            # Local session storage (gitignored)
```

---

## 3. Package Responsibilities

| Package | Does | Does Not |
|---------|------|----------|
| **protocol** | Define schemas, export types, validate artifacts | Call APIs, store data, render UI |
| **service** | Orchestrate models, validate outputs, run allowlisted commands, store sessions | Generate truth, trust unvalidated JSON, execute arbitrary commands |
| **extension** | Capture context, display artifacts, preview diffs, apply patches | Generate plans, make decisions, call models directly |

**Key principle**: Extension displays, service orchestrates, protocol validates. See `/Docs/03-Architecture/architecture.md` for full component diagram and data flow.

---

## 4. Protocol-First Development

### Artifact Types

All artifacts share base fields: `artifactId`, `artifactType`, `sessionId`, `version`, `supersedesVersion`, `createdAt`

| Type | Purpose | Type-Specific Fields |
|------|---------|----------------------|
| **Plan** | Structured reasoning from a model | `problemSummary`, `assumptions`, `unknowns`, `hypotheses`, `steps`, `verificationPlan`, `risks` |
| **Critique** | Challenge another artifact | `targetArtifactId`, `targetVersion`, `disagreements`, `challengedAssumptions`, `missingVerification`, `edgeCases` |
| **Decision** | Resolution from plans + critiques | `consideredArtifacts`, `chosenHypotheses`, `requiredChecks`, `patchAllowed`, `nextSteps`, `closesSession` |
| **Patch** | Unified diff for changes | `decisionArtifactId`, `decisionVersion`, `summary`, `files`, `unifiedDiff`, `risks`, `verificationCommands` |

Full schema details in `/Docs/03-Architecture/architecture.md#core-data-model`.

### Validation Pattern

```typescript
// ✅ CORRECT - Always validate before using
const parseResult = PlanSchema.safeParse(modelResponse);
if (!parseResult.success) {
  return { error: 'VALIDATION_FAILED', details: parseResult.error };
}
const plan: Plan = parseResult.data;

// ❌ WRONG - Never trust raw model output
const plan = modelResponse as Plan;
```

**Red Flags (Stop Immediately)**:
- Casting model output without validation
- Skipping schema validation "for speed"
- Adding fields to artifacts without updating the schema first
- Service returning unvalidated JSON to extension

---

## 5. Common Workflows

### Adding a Field to an Artifact Schema

1. Update the Zod schema in `packages/protocol/src/schemas/`
2. Export the updated type from `packages/protocol/src/index.ts`
3. Run `npm run build -w @ai-collab/protocol`
4. Update any service code that constructs or consumes the artifact
5. Update prompt templates in `/prompts/` if the field affects model output
6. Add tests for the new field validation

### Adding a New API Endpoint

1. Define request/response schemas in protocol (if new types needed)
2. Add route in `packages/service/src/routes/`
3. Follow existing handler pattern: validate input → orchestrate → validate output → respond
4. Update API reference in `/Docs/03-Architecture/architecture.md#interfaces`

### Testing Schema Validation

```typescript
import { PlanSchema } from '@ai-collab/protocol';

test('rejects plan missing hypotheses', () => {
  const invalid = { problemSummary: 'test', assumptions: [] };
  const result = PlanSchema.safeParse(invalid);
  expect(result.success).toBe(false);
});
```

### Mocking Model Responses in Tests

```typescript
const mockModelAdapter = {
  generatePlan: async () => ({
    problemSummary: 'Test problem',
    assumptions: ['Assumption 1'],
    hypotheses: [{ claim: 'Test', falsification: 'If X fails' }],
    // ... other required fields
  }),
};
```

---

## 6. Security Model

### Command Execution

Only allowlisted commands may run. Models can propose commands, but execution is gated by `.ai-review/config.json`:

```json
{
  "allowlist": ["lint", "typecheck", "test", "build"]
}
```

Constraints: repo root only, timeout enforced, stdout/stderr captured, no network by default.

### Context Redaction

Before sending to models, always redact:
- `.env` files and secret files
- High-entropy strings (likely tokens)
- Credential patterns and private keys
- Paths configured in `.ai-review/config.json`

### Key Management

- Keys stored in VS Code SecretStorage
- Service reads from env or receives short-lived tokens
- Keys never written to session logs

Full security model in `/Docs/03-Architecture/architecture.md#security-model`.

---

## 7. Code Quality Gates & Commands

### Monorepo Commands

```bash
# From repo root
npm run build          # Build all packages
npm run typecheck      # TypeScript check all packages
npm run test           # Run all tests
npm run lint           # Lint all packages

# Single package
npm run build -w @ai-collab/protocol
npm run typecheck -w @ai-collab/service
```

### Runtime Verification

```bash
# 1. TypeScript
npm run typecheck

# 2. Start service
npm run dev -w @ai-collab/service

# 3. Test extension
# Press F5 in VS Code with extension package open

# 4. Test the actual flow
# Create session → generate artifacts → verify storage
```

### Development Environment

**Location**: `/home/casey/projects/ai-collab` (WSL native filesystem)

Always develop in WSL. Avoid Windows paths (`/mnt/c/...`). If cloning fresh, clone inside WSL and run `npm install` from WSL.

---

## 8. Troubleshooting

| Symptom | Likely Cause | Fix |
|---------|--------------|-----|
| `Cannot find module '@ai-collab/protocol'` | Protocol not built | `npm run build -w @ai-collab/protocol` |
| Schema validation passes but runtime fails | Zod schema doesn't match actual model output | Check model response structure; update schema or prompt |
| Service starts but extension can't connect | Wrong port or service not running | Verify `npm run dev -w @ai-collab/service` is active on expected port |
| Line ending errors / strange diffs | Windows vs WSL mismatch | Reclone inside WSL; run `git config core.autocrlf input` |
| Model returns partial/malformed JSON | Response truncated or prompt too long | Check token limits; reduce context size |
| Type errors after schema change | Dependent packages not rebuilt | `npm run build` from repo root to rebuild all |

---

## 9. When to Ask for Clarification

### Ask before proceeding when:
- The change touches security boundaries (allowlist, redaction, key handling)
- You're unsure which of two valid patterns to follow
- The change requires adding a new dependency
- The scope feels larger than "small, focused change"
- Modifying prompt templates that affect model behavior

### Proceed without asking when:
- The pattern is clearly established in existing code
- It's a bug fix with obvious cause and solution
- You're following explicit instructions from this doc or architecture.md
- Adding tests for existing functionality

---

## 10. Context Budget for Claude (AI Token Management)

When exploring the codebase, minimize unnecessary file reads:

1. **Search first**: `Grep: "sessionId"` before reading files
2. **Glob for structure**: `Glob: "**/*Schema.ts"` to find files
3. **Read selectively**: Request specific line ranges, not whole files
4. **Use Task tool**: For broad exploration across multiple packages

**Why this matters**: Large context windows slow responses and increase costs.

---

## 11. Model Configuration

Models are configured via environment variables read by the service:

| Variable | Purpose |
|----------|---------|
| `OPENAI_API_KEY` | OpenAI API access (Model A) |
| `ANTHROPIC_API_KEY` | Anthropic API access (Model B) |

Model adapters live in `packages/service/src/adapters/`. To add a new provider:
1. Create adapter implementing the shared interface
2. Add configuration to service startup
3. Update `.env.example` with required variables

---

## 12. Quick Reference Links

**Architecture & Design:**
- Architecture Invariants: `/Docs/03-Architecture/architecture-invariants.md`
- System Architecture: `/Docs/03-Architecture/architecture.md`
- Artifact Lifecycle: `/Docs/02-Requirements/artifact-lifecycle-requirements.md`
- Functional Requirements: `/Docs/02-Requirements/functional-requirements.md`

**Code Locations:**
- Schemas: `packages/protocol/src/schemas/`
- Service routes: `packages/service/src/routes/`
- Model adapters: `packages/service/src/adapters/`
- Extension: `packages/extension/src/`

**Configuration:**
- Allowlist & redaction: `.ai-review/config.json`
- Session storage: `.ai-review/sessions/<sessionId>/`

---

## Commit Message Standards

Follow conventional commits:
- `feat:` - New feature
- `fix:` - Bug fix
- `refactor:` - Code restructuring
- `docs:` - Documentation
- `test:` - Tests
- `chore:` - Maintenance

Example: `feat(protocol): add confidence field to Critique schema`

---

**Core Principle**: Models propose, the orchestrator validates, the protocol enforces. Never skip validation.
