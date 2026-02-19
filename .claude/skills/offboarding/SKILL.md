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

# Check TypeScript compilation status
npm run typecheck 2>&1 | grep -c "error" || echo "0"

# Check across workspaces
npm run typecheck --workspaces --if-present
```

**Ask user for clarification if needed:**
- "What session number is this?"
- "What was the main focus today?" (if not obvious from git status)
- "Are there any blockers or issues to note?"

**Extract from current conversation:**
- Tasks completed (look for ✅ markers in responses)
- Files modified
- Metrics achieved (schemas added, endpoints implemented, etc.)
- Problems solved
- Next steps identified

### Step 2: Read Current Documentation

**Read existing documentation to understand format:**

```bash
# Read activity.md header to see latest session
Read Docs/01-Overview/activity.md (lines 1-50)

# Read project-status.md header
Read Docs/01-Overview/project-status.md (lines 1-10)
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
- Use specific metrics (schemas added, endpoints implemented, etc.)

#### Code Metrics (If applicable)
- Files changed
- Schemas added/modified
- Endpoints implemented
- Test coverage changes

#### Results
- TypeScript error count
- Files modified count
- Key improvements

#### Next Session
- Recommended next steps
- Options for continuation
- Blockers to address

### Step 4: Update activity.md

**Insert new session entry at TOP of file** (chronological, newest first):

**Format: Ultra-minimal (3-5 lines max)**

```markdown
## SESSION [NUMBER] - [DATE] - [Title] ✅/⏳

[One sentence: what was accomplished + key metric]

**Next**: [Single next step]
```

**Example:**
```markdown
## SESSION 5 - January 18, 2026 - Service Endpoints Implementation ✅

Implemented 4 REST endpoints with Zod validation, file-based session storage. 0 TS errors.

**Next**: Add critique endpoint, integrate with AI model orchestration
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

**Last Updated**: [DATE] - Session [NUMBER] - [STATUS]
**Current Phase**: [PHASE NAME AND STATUS]
**Recent Achievement**: ✅ [MOST RECENT ACCOMPLISHMENT]

**Quick Status**: Session [NUMBER] [complete/in progress]. [1-2 sentence summary]. **TypeScript: [N] errors** ✅/⚠️. **Next: [NEXT TASK]**
```

**Key fields to update:**
- **Last Updated**: Current date and session number
- **Current Phase**: Update status (Complete ✅, In Progress ⏳, etc.)
- **Recent Achievement**: Most significant accomplishment this session
- **Quick Status**: Brief summary with TypeScript status and next steps

**Do NOT modify:**
- Sections below the header (keep historical sessions intact)
- Formatting of older content

### Step 6: Verify and Report

**Verify updates:**
```bash
# Check activity.md has new entry at top
head -50 Docs/01-Overview/activity.md

# Check project-status.md header updated
head -10 Docs/01-Overview/project-status.md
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

## Format Standards

**Dates**: Use "Month DD, YYYY" format
- ✅ "January 18, 2026"
- ❌ "01/18/2026" or "2026-01-18"

**Session Numbers**: Use "SESSION NNN" format
- ✅ "SESSION 5"
- ❌ "Session #5" or "Session-5"

**Checkmarks**: Use ✅ for completed, ⏳ for in progress, ❌ for blocked
- ✅ Completed task
- ⏳ In progress task
- ❌ Blocked task

**Metrics**: Use specific counts or "Before → After" format
- ✅ "4 endpoints implemented"
- ✅ "TypeScript Errors: 12 → 0"
- ❌ "Fixed some errors"

## Example Session Summaries

### Scenario 1: Protocol Schema Work

```markdown
## SESSION 3 - January 15, 2026 - Protocol Schemas Complete ✅

Implemented Plan, Critique, Decision, Session schemas with Zod validation. All types exported. 0 TS errors.

**Next**: Begin service endpoint implementation
```

### Scenario 2: Service Implementation

```markdown
## SESSION 5 - January 18, 2026 - Session Endpoints ✅

Implemented POST/GET /sessions endpoints with file-based storage in .ai-review/. Schema validation working.

**Next**: Add artifact creation endpoints (plans, critiques, decisions)
```

### Scenario 3: Extension Development

```markdown
## SESSION 8 - January 22, 2026 - VS Code Extension Scaffold ✅

Created extension scaffold with context capture, webview panel for artifact display. Integrated with service API.

**Next**: Add diff preview and patch application UI
```

### Scenario 4: Session with Blockers

```markdown
## SESSION 6 - January 19, 2026 - AI Model Integration ⏳

Created orchestration layer skeleton. BLOCKED: Need API keys for OpenAI and Anthropic configured.

**Next**: Resolve API key configuration, then complete model integration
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

✅ Created Docs/01-Overview/activity.md
✅ Added Session [NUMBER] entry
```

### If project-status.md Doesn't Exist
```markdown
⚠️ project-status.md not found

Creating new project-status.md file...

✅ Created Docs/01-Overview/project-status.md
✅ Added status header
```

### If Session Number Unknown
```markdown
⚠️ Unable to determine session number

Please provide:
- Session number (e.g., 5)
- Or I can use "SESSION [DATE]" format
```

## Success Criteria

The skill has successfully completed offboarding when:
- ✅ activity.md updated with new session entry at top
- ✅ project-status.md header updated with current status
- ✅ All accomplishments documented
- ✅ Metrics recorded (schemas, endpoints, files changed, etc.)
- ✅ Next steps clearly identified
- ✅ Blockers noted (if any)
- ✅ User receives confirmation report
- ✅ Documentation ready for next session onboarding

## Quick Command Reference

### Verify Git Status
```bash
git status --short
```

### Check TypeScript Errors
```bash
npm run typecheck --workspaces --if-present 2>&1 | grep -c "error" || echo "0"
```

### Count Files Modified
```bash
git status --short | wc -l
```

### Preview activity.md Header
```bash
head -50 Docs/01-Overview/activity.md
```

### Preview project-status.md Header
```bash
head -10 Docs/01-Overview/project-status.md
```

---

**Purpose**: Automate session documentation for continuity
**Pairs With**: session-onboarding skill
**Status**: Active
