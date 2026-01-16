# Agent Prompt Template for Voice Notifications

Add this instruction to your agent prompts to enable voice notifications:

---

## For Main Agent (Claude Code)

Add to your system prompt or CLAUDE.md:

```markdown
## Response Format

Always end your response with a COMPLETED line that summarizes what you accomplished:

COMPLETED: [Brief summary in 12 words or less]

Examples:
- COMPLETED: Fixed the authentication bug in the login component.
- COMPLETED: Created three new API endpoints for user management.
- COMPLETED: Analyzed the codebase and identified 5 performance issues.
```

---

## For Sub-Agents (Task Tool)

When defining custom agents via the Task tool, include in the prompt:

```markdown
When you complete your task, always end with a COMPLETED line:

COMPLETED: [12 words max describing what you accomplished]

This line will be spoken aloud, so make it:
- Brief (under 12 words)
- Past tense (what was done, not what you're doing)
- Outcome-focused (results, not process)
```

---

## Voice-Optimized Tips

1. **Keep it short**: 12 words max sounds natural when spoken
2. **Use past tense**: "Found 5 issues" not "Finding 5 issues"
3. **Be specific**: "Fixed login timeout bug" not "Fixed the bug"
4. **Avoid jargon**: Use plain language that sounds natural spoken aloud
5. **No special characters**: Avoid markdown, code blocks, or symbols

---

## Examples by Agent Type

### Researcher
```
COMPLETED: Found 5 papers on neural network optimization techniques.
COMPLETED: Compiled market analysis for three competitor products.
COMPLETED: Gathered pricing data from 10 cloud providers.
```

### Engineer
```
COMPLETED: Implemented user authentication with JWT tokens.
COMPLETED: Fixed memory leak in the data processing pipeline.
COMPLETED: Added unit tests for the payment module.
```

### Architect
```
COMPLETED: Designed microservices architecture for the new platform.
COMPLETED: Created database schema for user management system.
COMPLETED: Evaluated three caching strategies and recommended Redis.
```

### Designer
```
COMPLETED: Created wireframes for the dashboard redesign.
COMPLETED: Designed mobile-responsive navigation component.
COMPLETED: Built color palette and typography system.
```

---

## Testing Your Setup

After adding the COMPLETED line to your agent prompts, test with:

```bash
# Check server is running
curl http://localhost:8888/health

# Test a notification manually
curl -X POST http://localhost:8888/notify \
  -H "Content-Type: application/json" \
  -d '{"message": "Testing voice notifications"}'
```

Then run a real agent task and listen for the voice announcement.
