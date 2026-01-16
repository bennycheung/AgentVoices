#!/bin/bash

# Restart the AgentVoices Server

SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"

# Colors
YELLOW='\033[1;33m'
NC='\033[0m'

echo -e "${YELLOW}Restarting AgentVoices Server...${NC}"
echo

"$SCRIPT_DIR/stop.sh"
sleep 1
"$SCRIPT_DIR/start.sh"
