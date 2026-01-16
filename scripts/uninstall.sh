#!/bin/bash

# Uninstall AgentVoices Server

SERVICE_NAME="com.agentvoices.server"
PLIST_PATH="$HOME/Library/LaunchAgents/${SERVICE_NAME}.plist"
LOG_PATH="$HOME/Library/Logs/agent-voices.log"
INSTALL_DIR="$HOME/.claude/agent-voices"
HOOKS_DIR="$HOME/.claude/hooks"

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

echo -e "${BLUE}"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "     AgentVoices Uninstaller"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo -e "${NC}"
echo

read -p "Are you sure you want to uninstall AgentVoices? (y/n): " -n 1 -r
echo
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    echo "Uninstall cancelled"
    exit 0
fi

# Stop the service
echo -e "${YELLOW}Stopping service...${NC}"
if launchctl list | grep -q "$SERVICE_NAME" 2>/dev/null; then
    launchctl unload "$PLIST_PATH" 2>/dev/null
    echo -e "${GREEN}✓ Service stopped${NC}"
fi

# Kill any remaining processes
if lsof -i :8888 > /dev/null 2>&1; then
    lsof -ti :8888 | xargs kill -9 2>/dev/null
fi

# Remove LaunchAgent plist
echo -e "${YELLOW}Removing LaunchAgent...${NC}"
if [ -f "$PLIST_PATH" ]; then
    rm "$PLIST_PATH"
    echo -e "${GREEN}✓ LaunchAgent removed${NC}"
fi

# Remove installation directory
echo -e "${YELLOW}Removing installation files...${NC}"
if [ -d "$INSTALL_DIR" ]; then
    rm -rf "$INSTALL_DIR"
    echo -e "${GREEN}✓ Installation directory removed${NC}"
fi

# Ask about hooks
echo
read -p "Remove Claude Code hooks? (y/n): " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    if [ -f "$HOOKS_DIR/stop-hook.ts" ]; then
        rm "$HOOKS_DIR/stop-hook.ts"
        echo -e "${GREEN}✓ stop-hook.ts removed${NC}"
    fi
    if [ -f "$HOOKS_DIR/subagent-stop-hook.ts" ]; then
        rm "$HOOKS_DIR/subagent-stop-hook.ts"
        echo -e "${GREEN}✓ subagent-stop-hook.ts removed${NC}"
    fi
fi

# Ask about logs
echo
read -p "Remove log files? (y/n): " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    if [ -f "$LOG_PATH" ]; then
        rm "$LOG_PATH"
        echo -e "${GREEN}✓ Log file removed${NC}"
    fi
fi

echo
echo -e "${GREEN}"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "     ✓ Uninstall Complete"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo -e "${NC}"
echo
echo "Note: Your ~/.env file was not modified."
echo "To remove the ElevenLabs API key, edit ~/.env manually."
