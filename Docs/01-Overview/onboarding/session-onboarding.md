---
name: session-onboarding
description: Onboard Claude at the start of a new session by reading project activity, development guidelines, and current status. Use when user says "onboard", "catch up", "what's the current status", "start of session", or when beginning work after a break. Provides comprehensive context without consuming excessive tokens.
---

# Session Onboarding

This skill provides Claude with essential project context at the start of a new session by reading three key documentation files in an optimized order.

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

## Instructions

**Target: <5K tokens for standard onboarding**

---

### Step 1: Extract Current Status (Targeted Read)

**File**: `Docs/01-Overview/project-status.md`

**Why First**: Most recent work and immediate next steps

**MANDATORY Read Strategy** (DO NOT read more):
```bash
# Read ONLY first 100 lines
Read Docs/01-Overview/project-status.md (offset: 0, limit: 100)
```

**What to Extract** (scan for these patterns):
- "Last Updated", "Current Phase", "Recent Achievement"
- Checkboxes: [x] completed, [ ] pending
- "Next Steps" section
- "Blockers" section

**Token Budget**: ~2K tokens (100 lines max)

---

### Step 2: Extract Recent Activity (Targeted Read)

**File**: `Docs/01-Overview/activity.md`

**Why Second**: Recent session history and patterns

**MANDATORY Read Strategy** (DO NOT read more):
```bash
# Read ONLY first 50 lines (recent sessions)
Read Docs/01-Overview/activity.md (offset: 0, limit: 50)
```

**What to Extract** (scan for these patterns):
- "## SESSION" headers: Last 1-2 session titles
- Status emoji (Complete, In Progress)
- "**Next**": Continuation points

**Token Budget**: ~1.5K tokens (50 lines max)

---

### Step 3: Query Development Guidelines (Grep ONLY)

**File**: `Docs/01-Overview/CLAUDE.md`

**Why Third**: Development standards and patterns (as-needed basis)

**MANDATORY Query Strategy** (DO NOT use Read tool):
```bash
# Use Grep with targeted keywords based on current work
Grep -i "keyword" Docs/01-Overview/CLAUDE.md (output_mode: "content", head_limit: 20)
```

**Query by Task Type** (choose ONE relevant query):

**If protocol/schema work mentioned in status:**
```bash
Grep -i "schema|protocol|validation|Zod" Docs/01-Overview/CLAUDE.md (output_mode: "content", head_limit: 20)
```

**If service implementation mentioned:**
```bash
Grep -i "service|fastify|endpoint|route" Docs/01-Overview/CLAUDE.md (output_mode: "content", head_limit: 20)
```

**If extension work mentioned:**
```bash
Grep -i "extension|vscode|context|patch" Docs/01-Overview/CLAUDE.md (output_mode: "content", head_limit: 20)
```

**If security-related work:**
```bash
Grep -i "security|allowlist|redact|key" Docs/01-Overview/CLAUDE.md (output_mode: "content", head_limit: 20)
```

**If NO specific task type evident:**
```bash
# Skip CLAUDE.md entirely for basic onboarding
# Only query if user asks specific questions
```

**Token Budget**: ~1K tokens (20 lines max via Grep)

---

### Step 4: Synthesize Minimal Summary

**DO NOT echo file contents back to user**

**CRITICAL**: Present extracted information concisely:
- Bullet points with key facts
- Metrics and status indicators
- Actionable next steps
- NO long paragraphs
- NO file content dumps
- NO verbose explanations

**Maximum Output**: 30-40 lines total

**Concise Response Template**:

```markdown
**Current**: [Phase name] - [Status]
**Last Session**: Session [N] - [1-line summary]
**TypeScript**: [N] errors / N/A (no code yet)

**Recent** (Last session):
- [Top achievement]
- [Second achievement]

**Next**:
1. [Option A]
2. [Option B]

**Blockers**: [None / List if any]

Ready! What would you like to work on?
```

**Token Budget for Output**: ~0.5K tokens (concise summary)

## Token Budget Breakdown

**MANDATORY: Stay under 5K tokens total**

| Step | Tool | Lines/Limit | Tokens | Cumulative |
|------|------|-------------|--------|------------|
| Step 1 | Read project-status.md | 100 lines | ~2K | 2K |
| Step 2 | Read activity.md | 50 lines | ~1.5K | 3.5K |
| Step 3 | Grep CLAUDE.md | 20 lines | ~1K | 4.5K |
| Step 4 | Output summary | 30-40 lines | ~0.5K | **5K** |

**If you exceed 5K tokens, you're doing it wrong!**

### What NOT to Do

**NEVER do this**:
```bash
# Reading entire files
Read Docs/01-Overview/CLAUDE.md  # 300+ lines = too many tokens!

# Reading too many lines
Read Docs/01-Overview/activity.md (limit: 500)  # Way too much!

# Using Read on CLAUDE.md at all
Read Docs/01-Overview/CLAUDE.md (limit: 100)  # Use Grep instead!
```

**ALWAYS do this**:
```bash
# Targeted, limited reads
Read Docs/01-Overview/project-status.md (limit: 100)

# Short recent history
Read Docs/01-Overview/activity.md (limit: 50)

# Grep queries only for CLAUDE.md
Grep -i "schema" Docs/01-Overview/CLAUDE.md (head_limit: 20)
```

### When to Read More

**Read more from project-status.md** if:
- User asks about older sessions
- Need to see completed work history
- Looking for specific past achievements

**Read more from activity.md** if:
- Need detailed session notes from 4+ sessions ago
- Researching how a decision was made
- Understanding evolution of a feature

**Read more from CLAUDE.md** if:
- Starting a new type of task (read relevant section)
- User explicitly asks about standards
- Need detailed guidance on specific pattern

### Progressive Loading Pattern

Use this pattern when user needs deeper context:

```
Phase 1: Initial onboarding (this skill)

Phase 2: Task-specific deep dive
  - If schema work: Read architecture-invariants.md
  - If new feature: Read functional-requirements.md
  - If artifact work: Read artifact-lifecycle-requirements.md

Phase 3: Code exploration (only if needed)
  - Use Grep to find specific files
  - Read only relevant code sections
```

## Common Onboarding Scenarios

### Scenario 1: Resuming After Break

**User**: "Catch up on where we left off"

**Skill Actions**:
1. Read project-status.md (first 100 lines)
2. Read activity.md (first 50 lines)
3. Report:
   - Last session date and summary
   - What was completed
   - What's next
   - Any blockers

### Scenario 2: Starting Fresh Session

**User**: "What should we work on?"

**Skill Actions**:
1. Read project-status.md (first 100 lines)
2. Identify "Next Steps" section
3. Report current priorities
4. Ask which task to tackle

### Scenario 3: Deep Context Needed

**User**: "Onboard me fully, I need deep context"

**Skill Actions**:
1. Read project-status.md (first 200 lines - extended)
2. Read activity.md (first 100 lines - extended)
3. Grep CLAUDE.md for current task type
4. Read relevant architecture docs
5. Provide comprehensive summary

### Scenario 4: Quick Check-in

**User**: "What did we complete last session?"

**Skill Actions**:
1. Read activity.md (first 50 lines only)
2. Extract most recent session summary
3. Report achievements only (concise)

## Key Principles

### 1. Read Strategically, Not Completely
- Start with recent/current information
- Use Grep for large files
- Only read what's needed for current task

### 2. Synthesize, Don't Echo
- Don't dump file contents to user
- Extract key points
- Provide actionable summary

### 3. Context-Aware Depth
- Quick onboarding for simple tasks
- Deep onboarding for complex work
- Progressive loading as needed

### 4. Maintain Continuity
- Connect current work to past decisions
- Reference patterns established in previous sessions
- Preserve architectural context

## File Update Expectations

These files are maintained by:

**project-status.md**:
- Updated at end of each session (via session-offboarding)
- Contains current phase/milestone
- Lists active and next tasks

**activity.md**:
- Updated when sessions complete (via session-offboarding)
- Session summaries added to top
- Chronological log (newest first)

**CLAUDE.md**:
- Updated when standards change
- Long-term guidance document
- Reference material (rarely changes)

## Success Criteria

The skill has successfully onboarded when:
- Current phase/milestone identified
- Last 1-2 sessions' work understood
- Next priorities clear
- Any blockers noted
- Relevant standards/patterns reviewed (if applicable)
- Ready to continue work immediately
- **Context loaded in <5K tokens**

## Self-Check Before Responding

Before providing the onboarding summary, verify:

**Token Usage Check**:
- [ ] Read project-status.md with limit: 100
- [ ] Read activity.md with limit: 50
- [ ] Used Grep (not Read) for CLAUDE.md
- [ ] Grep had head_limit: 20 or less
- [ ] Output summary is 30-40 lines max
- [ ] **Total tokens < 5K**

**If ANY check fails, you violated the skill instructions!**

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
- Request clarification on current task

## Integration with Other Skills

**Works well with**:
- `session-offboarding`: Perfect complement - offboarding ends session, onboarding starts next session

**Sequence Example**:
1. Previous session: User said "offboard" -> session-offboarding updated docs
2. New session: User says "onboard" -> this skill reads docs
3. Seamless continuity across sessions

## ai-collab Specific Paths

| Document | Path |
|----------|------|
| Project Status | `Docs/01-Overview/project-status.md` |
| Activity Log | `Docs/01-Overview/activity.md` |
| CLAUDE.md | `Docs/01-Overview/CLAUDE.md` |
| Architecture | `Docs/03-Architecture/architecture.md` |
| Invariants | `Docs/03-Architecture/architecture-invariants.md` |
| Functional Reqs | `Docs/02-Requirements/functional-requirements.md` |
| Artifact Lifecycle | `Docs/02-Requirements/artifact-lifecycle-requirements.md` |

## Example Interactions

### Example 1: Simple Onboarding

**User**: "Onboard"

**Skill Response**:
```
**Current**: Documentation & Design - Complete
**Last Session**: Session 1 - Documentation Foundation
**TypeScript**: N/A (no code yet)

**Recent** (Session 1):
- Created architecture.md, functional-requirements.md, invariants
- 6 docs total, 10 FRs, 5 ALRs, 16 invariants defined

**Next**:
1. Create packages/protocol/ with npm workspace setup
2. Implement Zod schemas (BaseArtifact, Plan, Critique, Decision, Patch)
3. Add Session schema and repository interfaces

**Blockers**: None

Ready! What would you like to work on?
```

### Example 2: With Context Question

**User**: "What's the current status?"

**Skill Response**:
[Reads files and provides tailored summary focused on status]

### Example 3: Proactive Onboarding

**User**: "Let's implement the Plan schema"

**Claude Internal**: *User jumped straight to task, needs onboarding first*

**Skill Activates Automatically**:
[Reads project status to understand Plan schema context, then proceeds with task]

---

## Implementation Notes

### Read Order Rationale

1. **project-status.md first**: Most current, most relevant
2. **activity.md second**: Recent context and patterns
3. **CLAUDE.md third**: Reference material (search-based)

This order ensures:
- Quick understanding of immediate work
- Historical context for decisions
- Just-in-time standards lookup

### Performance Metrics

Success indicators:
- Onboarding completes quickly
- User can immediately continue work
- No repeated questions about context
- Relevant standards referenced when needed

---

**Created**: January 17, 2026
**Purpose**: Efficient session continuity and context loading
**Pairs With**: session-offboarding skill
**Status**: Active and ready to use
