#!/bin/bash

# AgentVoices Installation Script
# Installs the voice notification server for Claude Code agents

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Configuration
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
SERVICE_NAME="com.agentvoices.server"
PLIST_PATH="$HOME/Library/LaunchAgents/${SERVICE_NAME}.plist"
LOG_PATH="$HOME/Library/Logs/agent-voices.log"
ENV_FILE="$HOME/.env"
INSTALL_DIR="$HOME/.claude/agent-voices"

echo -e "${BLUE}"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "     AgentVoices Installation"
echo "     Voice notifications for Claude Code agents"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo -e "${NC}"
echo

# Check for Bun
echo -e "${YELLOW}Checking prerequisites...${NC}"
if ! command -v bun &> /dev/null; then
    echo -e "${RED}Bun is not installed${NC}"
    echo "  Please install Bun first:"
    echo "  curl -fsSL https://bun.sh/install | bash"
    exit 1
fi
echo -e "${GREEN}✓ Bun is installed${NC}"

# Check for existing installation
if launchctl list | grep -q "$SERVICE_NAME" 2>/dev/null; then
    echo -e "${YELLOW}AgentVoices is already installed${NC}"
    read -p "Do you want to reinstall? (y/n): " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        echo -e "${YELLOW}Stopping existing service...${NC}"
        launchctl unload "$PLIST_PATH" 2>/dev/null || true
        echo -e "${GREEN}✓ Existing service stopped${NC}"
    else
        echo "Installation cancelled"
        exit 0
    fi
fi

# Copy files to installation directory
echo -e "${YELLOW}Installing files...${NC}"
mkdir -p "$INSTALL_DIR"
cp "$PROJECT_DIR/server.ts" "$INSTALL_DIR/"
cp "$PROJECT_DIR/voices.json" "$INSTALL_DIR/"
echo -e "${GREEN}✓ Files installed to $INSTALL_DIR${NC}"

# Check for ElevenLabs configuration
echo -e "${YELLOW}Checking ElevenLabs configuration...${NC}"
ELEVENLABS_CONFIGURED=false
if [ -f "$ENV_FILE" ] && grep -q "ELEVENLABS_API_KEY=" "$ENV_FILE"; then
    API_KEY=$(grep "ELEVENLABS_API_KEY=" "$ENV_FILE" | cut -d'=' -f2)
    if [ "$API_KEY" != "your_api_key_here" ] && [ -n "$API_KEY" ]; then
        echo -e "${GREEN}✓ ElevenLabs API key configured${NC}"
        ELEVENLABS_CONFIGURED=true
    fi
fi

if [ "$ELEVENLABS_CONFIGURED" = false ]; then
    echo -e "${YELLOW}ElevenLabs API key not configured${NC}"
    echo
    echo "To enable AI voices, add your ElevenLabs API key to ~/.env:"
    echo "  echo 'ELEVENLABS_API_KEY=your_api_key' >> ~/.env"
    echo
    echo "Get a free key at: https://elevenlabs.io"
    echo "(Free tier: 10,000 characters/month)"
    echo
fi

# Create LaunchAgent plist
echo -e "${YELLOW}Creating LaunchAgent configuration...${NC}"
mkdir -p "$HOME/Library/LaunchAgents"

cat > "$PLIST_PATH" << EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>${SERVICE_NAME}</string>

    <key>ProgramArguments</key>
    <array>
        <string>$(which bun)</string>
        <string>run</string>
        <string>${INSTALL_DIR}/server.ts</string>
    </array>

    <key>WorkingDirectory</key>
    <string>${INSTALL_DIR}</string>

    <key>RunAtLoad</key>
    <true/>

    <key>KeepAlive</key>
    <dict>
        <key>SuccessfulExit</key>
        <false/>
    </dict>

    <key>StandardOutPath</key>
    <string>${LOG_PATH}</string>

    <key>StandardErrorPath</key>
    <string>${LOG_PATH}</string>

    <key>EnvironmentVariables</key>
    <dict>
        <key>HOME</key>
        <string>${HOME}</string>
        <key>PATH</key>
        <string>/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:${HOME}/.bun/bin</string>
    </dict>
</dict>
</plist>
EOF

echo -e "${GREEN}✓ LaunchAgent configuration created${NC}"

# Load the LaunchAgent
echo -e "${YELLOW}Starting voice server service...${NC}"
launchctl load "$PLIST_PATH" 2>/dev/null || {
    echo -e "${RED}Failed to load LaunchAgent${NC}"
    echo "  Try manually: launchctl load $PLIST_PATH"
    exit 1
}

# Wait for server to start
sleep 2

# Test the server
echo -e "${YELLOW}Testing voice server...${NC}"
if curl -s -f -X GET http://localhost:8888/health > /dev/null 2>&1; then
    echo -e "${GREEN}✓ Voice server is running${NC}"

    if [ "$ELEVENLABS_CONFIGURED" = true ]; then
        echo -e "${YELLOW}Sending test notification...${NC}"
        curl -s -X POST http://localhost:8888/notify \
            -H "Content-Type: application/json" \
            -d '{"message": "Agent Voices installed successfully"}' > /dev/null
        echo -e "${GREEN}✓ Test notification sent${NC}"
    fi
else
    echo -e "${RED}Voice server is not responding${NC}"
    echo "  Check logs: tail -f $LOG_PATH"
    exit 1
fi

# Install hooks
echo
echo -e "${YELLOW}Installing Claude Code hooks...${NC}"
HOOKS_DIR="$HOME/.claude/hooks"
mkdir -p "$HOOKS_DIR"

cp "$PROJECT_DIR/hooks/stop-hook.ts" "$HOOKS_DIR/" 2>/dev/null || true
cp "$PROJECT_DIR/hooks/subagent-stop-hook.ts" "$HOOKS_DIR/" 2>/dev/null || true
chmod +x "$HOOKS_DIR/stop-hook.ts" 2>/dev/null || true
chmod +x "$HOOKS_DIR/subagent-stop-hook.ts" 2>/dev/null || true
echo -e "${GREEN}✓ Hooks installed to $HOOKS_DIR${NC}"

# Show summary
echo
echo -e "${GREEN}"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "     ✓ Installation Complete!"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo -e "${NC}"
echo
echo -e "${BLUE}Service Information:${NC}"
echo "  • Service: $SERVICE_NAME"
echo "  • Status: Running"
echo "  • Port: 8888"
echo "  • Logs: $LOG_PATH"
echo "  • Voice Config: $INSTALL_DIR/voices.json"

if [ "$ELEVENLABS_CONFIGURED" = true ]; then
    echo "  • Voice: ElevenLabs AI"
else
    echo "  • Voice: Not configured (add ELEVENLABS_API_KEY to ~/.env)"
fi

echo
echo -e "${BLUE}Next Steps:${NC}"
echo "  1. Configure Claude Code hooks (see README.md)"
echo "  2. Add COMPLETED: lines to your agent responses"
echo "  3. Customize voices in $INSTALL_DIR/voices.json"

echo
echo -e "${BLUE}Management Commands:${NC}"
echo "  • Status:    $SCRIPT_DIR/status.sh"
echo "  • Stop:      $SCRIPT_DIR/stop.sh"
echo "  • Start:     $SCRIPT_DIR/start.sh"
echo "  • Restart:   $SCRIPT_DIR/restart.sh"
echo "  • Uninstall: $SCRIPT_DIR/uninstall.sh"

echo
echo -e "${BLUE}Test the server:${NC}"
echo "  curl -X POST http://localhost:8888/notify \\"
echo "    -H 'Content-Type: application/json' \\"
echo "    -d '{\"message\": \"Hello from AgentVoices\"}'"

echo
echo -e "${GREEN}The voice server will start automatically when you log in.${NC}"
