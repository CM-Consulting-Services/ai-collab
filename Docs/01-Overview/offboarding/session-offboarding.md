---
name: session-offboarding
description: Complete session documentation by updating activity.md and project-status.md with session achievements, metrics, and next steps. Use when user says "offboard", "end session", "wrap up", "complete session documentation", or when finishing work for the day. Ensures continuity for next session.
---

# Session Offboarding

This skill automates end-of-session documentation by updating `activity.md` and `project-status.md` with a comprehensive session summary.

## When to Use This Skill

Activate this skill when the user:
- Says "offboard" or "end session"
- Says "wrap up" or "complete the session"
- Says "update documentation for session end"
- Asks "can you document what we completed?"
- Mentions "session offboarding"
- Says "I'm done for today"

**Pro-tip**: Use this skill at the end of EVERY session to maintain accurate project documentation.

## Instructions

### Step 1: Gather Session Information

**Collect what was accomplished:**

```bash
# Check what files were modified
git status

# Check TypeScript compilation status (monorepo)
npm run typecheck 2>&1 | grep -c "error TS" || echo "0"

# Alternative: check specific package
npm run typecheck -w @ai-collab/protocol 2>&1 | tail -5
```

**Ask user for clarification if needed:**
- "What session number is this?" (e.g., Session 12 Part 2)
- "What was the main focus today?" (if not obvious from git status)
- "Are there any blockers or issues to note?"

**Extract from current conversation:**
- Tasks completed (look for ✅ markers in responses)
- Files modified
- Metrics achieved (error counts, docs created, etc.)
- Problems solved
- Next steps identified

### Step 2: Read Current Documentation

**Read existing documentation to understand format:**

```bash
# Read activity.md header to see latest session
Read /Docs/01-Overview/activity.md (lines 1-50)

# Read project-status.md header
Read /Docs/01-Overview/project-status.md (lines 1-10)
```

**Identify:**
- Current session numbering pattern
- Documentation style and format
- Section structure

### Step 3: Create Session Summary

**Generate session summary with these sections:**

#### Quick Summary (2-3 sentences)
- What was accomplished
- Main achievement
- Key metrics

#### What Was Completed (Bulleted list)
- ✅ Each major task completed
- Include sub-bullets for details
- Use specific metrics (docs created, schemas defined, etc.)

#### Code/Doc Metrics (If applicable)
- Files created/modified
- Schema fields defined
- Requirements documented
- Architecture decisions made

#### Results
- TypeScript error count
- Files modified count
- Key improvements
- Documentation added

#### Next Session
- Recommended next steps
- Options for continuation
- Blockers to address

### Step 4: Update activity.md

**Insert new session entry at TOP of file** (chronological, newest first):

**⚠️ CRITICAL: Ultra-minimal format (3-5 lines max)**

```markdown
## SESSION [NUMBER] - [DATE] - [Title] ✅/⏳

[One sentence: what was accomplished + key metric]

**Next**: [Single next step]
```

**Example:**
```markdown
## SESSION 3 - January 17, 2026 - Architecture Invariants ✅

Created architecture-invariants.md with 16 invariants, reconciled naming inconsistencies across 4 docs.

**Next**: Begin protocol package implementation
```

**Rules:**
- Header: Session number, date, short title, status emoji
- Body: ONE sentence summarizing accomplishments + key metric
- Next: ONE line with immediate next step
- NO bullet lists, NO categories, NO detailed breakdowns
- Total: 3-5 lines maximum

---

### Step 5: Update project-status.md

**Update header section ONLY** (first ~10 lines):

```markdown
# Project Status - Active Development

**Last Updated**: [DATE] - Session [NUMBER] (Part [X]) - [STATUS]
**Current Phase**: [PHASE NAME AND STATUS]
**Recent Achievement**: ✅ [MOST RECENT ACCOMPLISHMENT]

**Quick Status**: Session [NUMBER] Part [X] [complete/in progress]. [1-2 sentence summary]. **TypeScript: [N] errors** ✅/⚠️. **Next: [NEXT TASK]**
```

**Key fields to update:**
- **Last Updated**: Current date and session number
- **Current Phase**: Update status (Complete ✅, In Progress ⏳, etc.)
- **Recent Achievement**: Most significant accomplishment this session
- **Quick Status**: Brief summary with TypeScript status and next steps

**Do NOT modify:**
- Sections below the header (keep historical sessions intact)
- Formatting of older content
- Session details from previous work

### Step 6: Verify and Report

**Verify updates:**
```bash
# Check activity.md has new entry at top
head -50 /Docs/01-Overview/activity.md

# Check project-status.md header updated
head -10 /Docs/01-Overview/project-status.md
```

**Report to user:**
```markdown
✅ Session [NUMBER] offboarded

- activity.md: Added 3-line entry
- project-status.md: Header updated

**Next session**: Say "onboard" to continue
```

## Key Principles

### 1. Accurate Documentation
- Record exactly what was accomplished
- Use specific metrics (not vague descriptions)
- Include both successes and blockers
- Timestamp everything

### 2. Preserve History
- Add to activity.md, don't replace
- Only update project-status.md header
- Keep formatting consistent
- Maintain chronological order (newest first)

### 3. Enable Continuity
- Document clear next steps
- Note any blockers or issues
- Provide options for continuation
- Make it easy for next session to start

### 4. Be Ultra-Concise
- Activity.md entries: 3-5 lines MAXIMUM
- One sentence summary only
- One key metric inline
- One next step
- NO bullet lists in activity.md

## Information to Capture

### In activity.md (minimal)
- Session number, date, title
- One sentence: main achievement + key metric
- One line: next step

### In project-status.md (more detail allowed)
- Full status updates
- Multiple next steps if needed
- Blockers section

### Format Standards

**Dates**: Use "Month DD, YYYY" format
- ✅ "January 17, 2026"
- ❌ "01/17/2026" or "2026-01-17"

**Session Numbers**: Use "SESSION NNN (Part X)" format
- ✅ "SESSION 12 (Part 2)"
- ❌ "Session 12-2" or "Session #12.2"

**Checkmarks**: Use ✅ for completed, ⏳ for in progress, ❌ for blocked
- ✅ Completed task
- ⏳ In progress task
- ❌ Blocked task

**Metrics**: Use "Before → After" format or counts
- ✅ "TypeScript Errors: 12 → 0"
- ✅ "Created 5 docs, 16 invariants defined"
- ❌ "Fixed TypeScript errors"

## Example Session Summary Template

```markdown
## SESSION [NNN] - [Month DD, YYYY] - [Title] ✅

[One sentence summary with key achievement and metric.]

**Next**: [Immediate next step]
```

## Common Scenarios

### Scenario 1: Documentation Session

```markdown
## SESSION 3 - January 17, 2026 - Architecture Documentation ✅

Created architecture-invariants.md with 16 invariants, updated architecture.md with versioning model. 5 docs total.

**Next**: Begin @ai-collab/protocol package implementation
```

### Scenario 2: Schema Implementation Session

```markdown
## SESSION 4 - January 18, 2026 - Protocol Schemas ✅

Implemented BaseArtifactSchema and PlanSchema with Zod, added 12 test cases. 0 TS errors.

**Next**: Implement CritiqueSchema and DecisionSchema
```

### Scenario 3: Service Implementation Session

```markdown
## SESSION 5 - January 19, 2026 - Session API Endpoints ✅

Created /sessions endpoints with repository pattern, validation middleware. 8 routes, 15 tests passing.

**Next**: Implement artifact endpoints
```

### Scenario 4: Session with Blockers

```markdown
## SESSION 6 - January 20, 2026 - Model Adapter Integration ⏳

Created OpenAI adapter skeleton and interface. BLOCKED: Need API key configuration strategy.

**Next**: Resolve key management approach, then complete adapter
```

## Integration with Other Skills

### Works Well With

**session-onboarding**: Perfect complement
- Offboarding ends session → Onboarding starts next session
- Seamless continuity across sessions

### Workflow Pattern

```
Session Start:
1. User: "Onboard"
   → session-onboarding activates
   → Claude gets context

Work Phase:
2. User works with Claude on tasks
   → Implementation, documentation, etc.

Session End:
3. User: "Offboard"
   → session-offboarding activates
   → Documentation updated
   → Ready for next session
```

## Error Handling

### If activity.md Doesn't Exist
```markdown
⚠️ activity.md not found

Creating new activity.md file...

✅ Created /Docs/01-Overview/activity.md
✅ Added Session [NUMBER] entry
```

### If project-status.md Doesn't Exist
```markdown
⚠️ project-status.md not found

Creating new project-status.md file...

✅ Created /Docs/01-Overview/project-status.md
✅ Added status header
```

### If Session Number Unknown
```markdown
⚠️ Unable to determine session number

Please provide:
- Session number (e.g., 12)
- Part number (e.g., 2)
- Or I can use "SESSION [DATE]" format
```

## Success Criteria

The skill has successfully completed offboarding when:
- ✅ activity.md updated with new session entry at top
- ✅ project-status.md header updated with current status
- ✅ All accomplishments documented
- ✅ Metrics recorded (TypeScript errors, files changed, etc.)
- ✅ Next steps clearly identified
- ✅ Blockers noted (if any)
- ✅ User receives confirmation report
- ✅ Documentation ready for next session onboarding

## Quick Command Reference

### Verify Git Status
```bash
git status --short
```

### Check TypeScript Errors (Monorepo)
```bash
npm run typecheck 2>&1 | grep -c "error TS" || echo "0"
```

### Check Single Package
```bash
npm run typecheck -w @ai-collab/protocol
```

### Count Files Modified
```bash
git status --short | wc -l
```

### Preview activity.md Header
```bash
head -50 /Docs/01-Overview/activity.md
```

### Preview project-status.md Header
```bash
head -10 /Docs/01-Overview/project-status.md
```

## ai-collab Specific Paths

| Document | Path |
|----------|------|
| Activity Log | `/Docs/01-Overview/activity.md` |
| Project Status | `/Docs/01-Overview/project-status.md` |
| Architecture | `/Docs/03-Architecture/architecture.md` |
| Invariants | `/Docs/03-Architecture/architecture-invariants.md` |
| Requirements | `/Docs/02-Requirements/functional-requirements.md` |
| CLAUDE.md | `/Docs/01-Overview/CLAUDE.md` |

---

**Created**: January 17, 2026
**Purpose**: Automate session documentation for continuity
**Pairs With**: session-onboarding skill
**Status**: Active and ready to use
