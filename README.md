# AgentVoices

Voice notifications for Claude Code agents. Hear your AI agents announce task completions with different voices for different agent types.

## Why Voice Notifications?

When running multiple AI agents in parallel, it's hard to know when tasks complete without constantly watching terminals. AgentVoices solves this by:

- **Ambient awareness** - Know when tasks finish without watching the screen
- **Agent identification** - Different voices for researcher, engineer, architect, etc.
- **Reduced context switching** - Stay focused while agents work
- **Parallel tracking** - Multiple completions announced as they happen

## Quick Start

### Prerequisites

- macOS 11+
- [Bun](https://bun.sh) runtime
- [ElevenLabs](https://elevenlabs.io) account (free tier works)
- [Claude Code](https://claude.ai/code) installed

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/yourusername/AgentVoices.git
cd AgentVoices

# 2. Install Bun (if not already installed)
curl -fsSL https://bun.sh/install | bash

# 3. Add your ElevenLabs API key to ~/.env
echo "ELEVENLABS_API_KEY=your_key_here" >> ~/.env

# 4. Run the installer
./scripts/install.sh
```

The installer will:
- Install the voice server as a macOS service
- Copy hooks to `~/.claude/hooks/`
- Start the server automatically

### Test It

```bash
curl -X POST http://localhost:8888/notify \
  -H "Content-Type: application/json" \
  -d '{"message": "Hello from AgentVoices"}'
```

## How It Works

```
Agent completes → Outputs COMPLETED line
       ↓
Claude Code hook fires → Parses message, identifies agent type
       ↓
HTTP POST → Voice server receives notification
       ↓
ElevenLabs API → Generates speech audio
       ↓
macOS audio → Plays through speakers
```

## Configuration

### Configure Claude Code Hooks

Add to your `~/.claude/settings.json`:

```json
{
  "hooks": {
    "stop": [
      {
        "type": "command",
        "command": "bun run ~/.claude/hooks/stop-hook.ts"
      }
    ],
    "subagent_stop": [
      {
        "type": "command",
        "command": "bun run ~/.claude/hooks/subagent-stop-hook.ts"
      }
    ]
  }
}
```

### Add COMPLETED Lines to Agent Prompts

For voice notifications to work, agents must include a COMPLETED line in their responses:

```markdown
COMPLETED: Found 5 papers on AI reasoning techniques.
```

**Rules for COMPLETED lines:**
- Maximum 12 words (keeps voice output brief)
- Past tense (describes what was accomplished)
- Outcome-focused ("Found 3 issues" not "Searched for issues")

### Customize Voices

Edit `~/.claude/agent-voices/voices.json` to customize voice assignments:

```json
{
  "voices": {
    "researcher": {
      "voice_id": "AZnzlk1XvdvUeBnXmlld",
      "voice_name": "Domi",
      "description": "Analytical voice for research"
    },
    "engineer": {
      "voice_id": "EXAVITQu4vr4xnSDxMaL",
      "voice_name": "Bella",
      "description": "Steady voice for engineering"
    }
  }
}
```

Browse voices at [elevenlabs.io/voice-library](https://elevenlabs.io/voice-library) to find voice IDs.

## Agent Types

The default configuration includes voices for:

| Agent Type | Default Voice | Use Case |
|------------|---------------|----------|
| `main` | Rachel | Primary Claude Code responses |
| `researcher` | Domi | Research and analysis tasks |
| `engineer` | Bella | Code implementation |
| `architect` | Antoni | System design decisions |
| `designer` | Elli | Visual/UX work |
| `writer` | Josh | Content creation |
| `pentester` | Arnold | Security testing |

## Server Management

```bash
# Check status
./scripts/status.sh

# Start server
./scripts/start.sh

# Stop server
./scripts/stop.sh

# Restart server
./scripts/restart.sh

# Uninstall
./scripts/uninstall.sh
```

## API Reference

### POST /notify

Send a voice notification.

```bash
curl -X POST http://localhost:8888/notify \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Agent Name",
    "message": "Task completed successfully",
    "voice_enabled": true,
    "voice_id": "21m00Tcm4TlvDq8ikWAM"
  }'
```

**Parameters:**
- `message` (required): Text to speak
- `title` (optional): Notification title
- `voice_enabled` (optional): Enable/disable voice (default: true)
- `voice_id` (optional): ElevenLabs voice ID

### GET /health

Check server status.

```bash
curl http://localhost:8888/health
```

## Cost Management

ElevenLabs pricing (as of 2025):

| Tier | Characters/Month | Cost |
|------|------------------|------|
| Free | 10,000 | $0 |
| Starter | 30,000 | $5/mo |
| Creator | 100,000 | $22/mo |

**Tips to stay within free tier:**
- Keep COMPLETED messages under 12 words (~60 chars)
- 200 notifications/day = ~12,000 chars/day
- Disable voice for routine/bulk tasks

## Troubleshooting

### No sound

1. Check server is running: `./scripts/status.sh`
2. Check API key: `grep ELEVENLABS_API_KEY ~/.env`
3. Check logs: `tail -f ~/Library/Logs/agent-voices.log`
4. Check Mac volume isn't muted

### Server won't start

1. Port in use: `lsof -ti:8888 | xargs kill -9`
2. Check Bun installed: `which bun`
3. Reinstall: `./scripts/uninstall.sh && ./scripts/install.sh`

### 401 Unauthorized errors

Invalid or missing API key. Check `~/.env` has:
```
ELEVENLABS_API_KEY=your_actual_key_here
```

## Using with Custom Agent Systems

AgentVoices works with any Claude Code agent that outputs a COMPLETED line:

- **Built-in agents**: researcher, engineer, architect (Task tool)
- **BMAD agents**: Add voice_id mappings for your agents
- **Custom agents**: Just output `COMPLETED: your message here`

### Adding Custom Agent Types

1. Add to `voices.json`:
```json
{
  "my_custom_agent": {
    "voice_id": "your_voice_id",
    "voice_name": "Voice Name",
    "description": "Description"
  }
}
```

2. Update hook to detect your agent type (optional)

## Files

```
AgentVoices/
├── server.ts              # Voice notification server
├── voices.json            # Voice configuration
├── hooks/
│   ├── stop-hook.ts       # Main agent completion hook
│   └── subagent-stop-hook.ts  # Sub-agent completion hook
├── scripts/
│   ├── install.sh         # Installation script
│   ├── start.sh           # Start server
│   ├── stop.sh            # Stop server
│   ├── restart.sh         # Restart server
│   ├── status.sh          # Check status
│   └── uninstall.sh       # Remove installation
└── README.md
```

## License

MIT License - See LICENSE file for details.

## Credits

Inspired by [Daniel Miessler's PAI (Personal AI Infrastructure)](https://danielmiessler.com/blog/personal-ai-infrastructure).
