#!/usr/bin/env bun
/**
 * AgentVoices - Main Agent Stop Hook for Claude Code
 *
 * This hook fires when the main Claude Code agent completes and sends
 * a voice notification with the completion message.
 *
 * Installation:
 *   1. Copy this file to ~/.claude/hooks/
 *   2. Make it executable: chmod +x ~/.claude/hooks/stop-hook.ts
 *   3. Configure in ~/.claude/settings.json (see README)
 */

import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';

// Load voice configuration
interface VoiceConfig {
  voice_id: string;
  voice_name: string;
  description: string;
}

interface VoicesConfig {
  default_voice_id: string;
  voices: Record<string, VoiceConfig>;
}

// Try to load voices.json
function loadVoicesConfig(): VoicesConfig {
  const possiblePaths = [
    join(homedir(), '.claude', 'agent-voices', 'voices.json'),
    join(homedir(), '.config', 'agent-voices', 'voices.json'),
    join(homedir(), 'AgentVoices', 'voices.json'),
  ];

  for (const path of possiblePaths) {
    if (existsSync(path)) {
      try {
        return JSON.parse(readFileSync(path, 'utf-8'));
      } catch (e) {
        // Continue to next path
      }
    }
  }

  return {
    default_voice_id: '21m00Tcm4TlvDq8ikWAM',
    voices: {
      main: { voice_id: '21m00Tcm4TlvDq8ikWAM', voice_name: 'Rachel', description: 'Main' },
    }
  };
}

const VOICES_CONFIG = loadVoicesConfig();

// Convert Claude content to text
function contentToText(content: any): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((c) => {
        if (typeof c === 'string') return c;
        if (c?.text) return c.text;
        if (c?.content) return String(c.content);
        return '';
      })
      .join(' ')
      .trim();
  }
  return '';
}

// Extract COMPLETED message from response
function extractCompletedMessage(content: string): string | null {
  const patterns = [
    /COMPLETED:\s*(.+?)(?:\n|$)/im,
    /\*+COMPLETED:\*+\s*(.+?)(?:\n|$)/im,
  ];

  for (const pattern of patterns) {
    const match = content.match(pattern);
    if (match && match[1]) {
      let message = match[1].trim();
      message = message.replace(/\*+/g, '');
      message = message.replace(/\[.*?\]/g, '');
      message = message.replace(/\s+/g, ' ');

      if (message && message.length > 5) {
        return message;
      }
    }
  }

  return null;
}

async function main() {
  // Read input from stdin
  let input = '';
  const decoder = new TextDecoder();
  const reader = Bun.stdin.stream().getReader();

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      input += decoder.decode(value, { stream: true });
    }
  } catch (e) {
    process.exit(0);
  }

  if (!input) {
    process.exit(0);
  }

  let transcriptPath;
  try {
    const parsed = JSON.parse(input);
    transcriptPath = parsed.transcript_path;
  } catch (e) {
    process.exit(0);
  }

  if (!transcriptPath) {
    process.exit(0);
  }

  // Read the transcript
  let transcript;
  try {
    transcript = readFileSync(transcriptPath, 'utf-8');
  } catch (e) {
    process.exit(0);
  }

  const lines = transcript.trim().split('\n');

  // Find the last assistant message
  let completionMessage: string | null = null;

  for (let i = lines.length - 1; i >= 0; i--) {
    try {
      const entry = JSON.parse(lines[i]);

      if (entry.type === 'assistant' && entry.message?.content) {
        const content = contentToText(entry.message.content);
        completionMessage = extractCompletedMessage(content);
        break;
      }
    } catch (e) {
      // Skip invalid JSON
    }
  }

  if (!completionMessage) {
    process.exit(0);
  }

  // Get main voice
  const voiceId = VOICES_CONFIG.voices.main?.voice_id || VOICES_CONFIG.default_voice_id;

  // Send to voice server
  try {
    await fetch('http://localhost:8888/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Claude Code',
        message: completionMessage,
        voice_enabled: true,
        voice_id: voiceId
      })
    });

    console.log(`Voice notification sent: ${completionMessage}`);
  } catch (e) {
    console.error('Failed to send voice notification:', e);
  }
}

main().catch(() => {});
