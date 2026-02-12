# AI Collaboration Extension

Local-first VS Code extension for orchestrating multi-model planning, critique, decision-making, and code patching workflows.

## Features

- **Session Management**: Create and manage AI collaboration sessions
- **Orchestration**: Start multi-step AI workflows with progress tracking
- **Artifact Viewing**: Browse generated plans, critiques, decisions, and patches
- **Patch Application**: Apply AI-generated code changes with review

## Requirements

- VS Code 1.85.0 or higher
- Node.js >= 18.0.0
- AI Collaboration Service running locally (default: http://localhost:3000)

## Development

### Prerequisites

- Node.js >= 18.0.0
- VS Code >= 1.85.0

### Setup

```bash
npm install
npm run build
```

### Testing

**Unit tests**:
```bash
npm run test
```

**Integration tests**:
```bash
npm run test:integration
```

**Test coverage**:
```bash
npm run test -- --coverage
```

### Development Workflow

1. **Run extension in development mode**:
   - Press F5 in VS Code (or use "Run Extension" launch configuration)
   - A new VS Code window opens with the extension loaded
   - Test workspace is opened automatically

2. **Make changes**:
   - Edit source files in `src/`
   - TypeScript compiles on save (if watch mode enabled)

3. **Reload extension**:
   - In the extension development host window, press Ctrl+R (Cmd+R on Mac)
   - Or use the "Developer: Reload Window" command

### Project Structure

```
apps/extension/
├── src/
│   ├── extension.ts          # Extension entry point (WBS 11.1.2)
│   ├── commands/              # Command handlers (WBS 11.1.3)
│   ├── api/                   # API clients (WBS 11.2.x)
│   ├── config/                # Configuration manager (WBS 11.3.x)
│   ├── ui/                    # UI components (WBS 12-15)
│   └── test/
│       ├── test-utils.ts      # Mock factories
│       ├── fixtures.ts        # API fixtures
│       └── integration/       # Integration tests
├── dist/                      # Compiled output
├── package.json               # Extension manifest
├── tsconfig.json              # TypeScript config
└── vitest.config.ts           # Test config
```

### Dependencies

- `@ai-collab/protocol`: Protocol schemas and types
- `axios`: HTTP client for API communication
- `@types/vscode`: VS Code API type definitions

### Testing Infrastructure

Test utilities (WBS 11.4.1):
- Mock factories for VS Code APIs
- Fixture helpers for protocol types

Integration test setup (WBS 11.4.2):
- Local test service lifecycle management
- Test workspace with sample files
- URL polling for service readiness (no log text matching)
- Buffered logs (emitted only on failure)

## Release Notes

### 0.1.0

Initial scaffold release with command registration and testing infrastructure.
