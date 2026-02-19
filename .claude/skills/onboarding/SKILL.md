---
name: session-onboarding
description: Onboard Claude at the start of a new session by reading project activity, development guidelines, and current status. Use when user says "onboard", "catch up", "what's the current status", "start of session", or when beginning work after a break. Provides comprehensive context without consuming excessive tokens.
---

# Session Onboarding

This skill provides Claude with essential project context at the start of a new session by reading key documentation files in an optimized order.

## When to Use This Skill

Activate this skill when the user:
- Says "onboard" or "onboard yourself"
- Asks "what's the current status?"
- Says "catch up on the project"
- Mentions "start of session" or "new session"
- Asks "what did we complete last session?"
- Says "what should we work on next?"
- Returns after a break and needs context

**Pro-tip**: Also use this skill proactively at the very start of a conversation if the user jumps straight into a task without providing context.

## Token Efficiency Rules

**Target: <5K tokens for standard onboarding**

| Rule | Do | Don't |
|------|-----|-------|
| File reads | Use `limit` parameter | Read entire files |
| Large files | Use Grep with `head_limit` | Use Read tool |
| Output | Bullet points, concise | Long paragraphs, file dumps |

---

## Instructions

### Step 1: Extract Current Status

**File**: `Docs/01-Overview/project-status.md`

**Read Strategy**:
```
Read Docs/01-Overview/project-status.md (limit: 100)
```

**Extract**:
- Current phase/sprint
- Recent accomplishments (✅ markers)
- Active tasks (⏳ markers)
- Blockers (❌ markers)
- "Next" section

**Token Budget**: ~2K tokens (100 lines max)

---

### Step 2: Extract Recent Activity

**File**: `Docs/01-Overview/activity.md`

**Read Strategy**:
```
Read Docs/01-Overview/activity.md (limit: 50)
```

**Extract**:
- Last 1-2 session summaries
- Key achievements
- Continuation points

**Token Budget**: ~1.5K tokens (50 lines max)

---

### Step 3: Query Development Guidelines

**File**: `Docs/01-Overview/CLAUDE.md`

**Strategy**: Use Grep only, never Read.

**Query by Task Type** (choose ONE relevant query):

**If protocol/schema work mentioned:**
```
Grep -i "schema|zod|artifact|validation" Docs/01-Overview/CLAUDE.md (output_mode: "content", head_limit: 20)
```

**If service implementation mentioned:**
```
Grep -i "fastify|endpoint|route|service" Docs/01-Overview/CLAUDE.md (output_mode: "content", head_limit: 20)
```

**If extension work mentioned:**
```
Grep -i "extension|vscode|context|diff" Docs/01-Overview/CLAUDE.md (output_mode: "content", head_limit: 20)
```

**If orchestration/AI work mentioned:**
```
Grep -i "orchestrat|dual.model|critique|plan" Docs/01-Overview/CLAUDE.md (output_mode: "content", head_limit: 20)
```

**If NO specific task type evident**: Skip CLAUDE.md entirely.

**Token Budget**: ~1K tokens (20 lines max via Grep)

---

### Step 4: Synthesize Summary

Present extracted information concisely. Do not echo file contents back to user.

**Response Template**:

```markdown
## Onboarding Complete

**Current**: [Phase name] - [Status]
**Last Session**: Session [N] - [1-line summary]
**Protocol**: [stable/in-progress]

**Recent**:
- [Top achievement]
- [Second achievement]

**Next**:
1. [Priority option A]
2. [Priority option B]

**Blockers**: [None / List if any]

Ready! What would you like to work on?
```

**Token Budget**: ~0.5K tokens (30-40 lines max output)

---

## Token Budget Summary

| Step | Tool | Limit | Tokens |
|------|------|-------|--------|
| 1. project-status.md | Read | 100 lines | ~2K |
| 2. activity.md | Read | 50 lines | ~1.5K |
| 3. CLAUDE.md | Grep | 20 lines | ~1K |
| 4. Output | - | 40 lines | ~0.5K |
| **Total** | | | **~5K** |

---

## Common Scenarios

### Scenario 1: Resuming After Break

**User**: "Catch up on where we left off"

**Actions**:
1. Read project-status.md (limit: 100)
2. Read activity.md (limit: 50)
3. Report last session summary, what's next, any blockers

### Scenario 2: Starting Fresh Session

**User**: "What should we work on?"

**Actions**:
1. Read project-status.md (limit: 100)
2. Identify "Next" or "TODO" sections
3. Present prioritized options

### Scenario 3: Deep Context Needed

**User**: "Onboard me fully, I need deep context"

**Actions**:
1. Read project-status.md (limit: 200 - extended)
2. Read activity.md (limit: 100 - extended)
3. Grep CLAUDE.md for current task type
4. Provide comprehensive summary

### Scenario 4: Quick Check-in

**User**: "What did we complete last session?"

**Actions**:
1. Read activity.md (limit: 50)
2. Extract most recent session summary only

---

## When to Read More

**Expand project-status.md** if:
- User asks about older sessions
- Need completed work history

**Expand activity.md** if:
- Need detailed notes from 4+ sessions ago
- Researching how a decision was made

**Read CLAUDE.md sections** if:
- Starting a new type of task
- User explicitly asks about standards

---

## Progressive Loading Pattern

```
Phase 1: Initial onboarding (this skill)
  ↓
Phase 2: Task-specific deep dive
  - If protocol work: Read schema files
  - If service work: Read API contract spec
  - If extension work: Read architecture docs
  ↓
Phase 3: Code exploration (only if needed)
  - Use Grep to find specific files
  - Read only relevant code sections
```

---

## Error Handling

### If Files Don't Exist
- Gracefully handle missing files
- Report which files are available
- Proceed with partial onboarding

### If Files Are Empty
- Report file is empty
- Suggest user populate it
- Continue with other files

### If Context Is Insufficient
- Ask user for specific information needed
- Offer to read additional sections

---

## File Maintenance

**project-status.md**:
- Updated at end of each session
- Contains current phase
- Lists active and next tasks

**activity.md**:
- Updated when major milestones complete
- Session summaries added to top (newest first)

**CLAUDE.md**:
- Updated when standards change
- Long-term guidance document

---

## Success Criteria

The skill has successfully onboarded when:
- Current phase identified
- Last 1-2 sessions' work understood
- Next priorities clear
- Any blockers noted
- Context loaded in <5K tokens
- Ready to continue work immediately

---

## Example Output

**User**: "Onboard"

**Response**:
```
## Onboarding Complete

**Current**: Service Implementation - In Progress
**Last Session**: Session 4 - Completed protocol schemas
**Protocol**: Stable (v1 finalized)

**Recent**:
- Protocol package complete with Plan, Critique, Decision, Session schemas
- TypeScript compilation passing
- API contract spec v1 documented

**Next**:
1. Implement service endpoints per API contract
2. Add session storage (file-based)
3. Build VS Code extension scaffold

**Blockers**: None

Ready! What would you like to work on?
```

---

**Purpose**: Efficient session continuity and context loading for ai-collab
**Status**: Active
