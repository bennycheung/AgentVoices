#!/usr/bin/env bun
/**
 * AgentVoices - Subagent Stop Hook for Claude Code
 *
 * This hook fires when a sub-agent (Task tool) completes and sends
 * a voice notification with the completion message.
 *
 * Installation:
 *   1. Copy this file to ~/.claude/hooks/
 *   2. Make it executable: chmod +x ~/.claude/hooks/subagent-stop-hook.ts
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

interface ProviderVoicesConfig {
  default_voice_id: string;
  voices: Record<string, VoiceConfig>;
}

interface VoicesConfig {
  elevenlabs?: ProviderVoicesConfig;
  kokoro?: ProviderVoicesConfig;
  // Legacy flat structure support
  default_voice_id?: string;
  voices?: Record<string, VoiceConfig>;
}

// Load .env to get TTS_PROVIDER
function loadEnv(): Record<string, string> {
  const envPath = join(homedir(), '.env');
  const env: Record<string, string> = {};
  if (existsSync(envPath)) {
    const content = readFileSync(envPath, 'utf-8');
    content.split('\n').forEach(line => {
      const [key, value] = line.split('=');
      if (key && value && !key.startsWith('#')) {
        env[key.trim()] = value.trim();
      }
    });
  }
  return env;
}

const ENV = loadEnv();
const TTS_PROVIDER = (ENV.TTS_PROVIDER || 'elevenlabs').toLowerCase();

// Try to load voices.json from common locations
function loadVoicesConfig(): ProviderVoicesConfig {
  const possiblePaths = [
    join(homedir(), '.claude', 'agent-voices', 'voices.json'),
    join(homedir(), '.config', 'agent-voices', 'voices.json'),
    join(homedir(), 'AgentVoices', 'voices.json'),
  ];

  for (const path of possiblePaths) {
    if (existsSync(path)) {
      try {
        const config: VoicesConfig = JSON.parse(readFileSync(path, 'utf-8'));

        // New multi-provider structure
        if (config.elevenlabs || config.kokoro) {
          const providerConfig = TTS_PROVIDER === 'kokoro' ? config.kokoro : config.elevenlabs;
          if (providerConfig) {
            return providerConfig;
          }
        }

        // Legacy flat structure
        if (config.default_voice_id && config.voices) {
          return {
            default_voice_id: config.default_voice_id,
            voices: config.voices
          };
        }
      } catch (e) {
        console.error(`Failed to load voices.json from ${path}:`, e);
      }
    }
  }

  // Return default configuration based on provider
  if (TTS_PROVIDER === 'kokoro') {
    return {
      default_voice_id: 'af_heart',
      voices: {
        researcher: { voice_id: 'bf_emma', voice_name: 'Emma', description: 'Researcher' },
        engineer: { voice_id: 'af_bella', voice_name: 'Bella', description: 'Engineer' },
        architect: { voice_id: 'bm_george', voice_name: 'George', description: 'Architect' },
        designer: { voice_id: 'af_sky', voice_name: 'Sky', description: 'Designer' },
        default: { voice_id: 'af_heart', voice_name: 'Heart', description: 'Default' },
      }
    };
  }

  return {
    default_voice_id: '21m00Tcm4TlvDq8ikWAM',
    voices: {
      researcher: { voice_id: 'AZnzlk1XvdvUeBnXmlld', voice_name: 'Domi', description: 'Researcher' },
      engineer: { voice_id: 'EXAVITQu4vr4xnSDxMaL', voice_name: 'Bella', description: 'Engineer' },
      architect: { voice_id: 'ErXwobaYiN019PkySvjV', voice_name: 'Antoni', description: 'Architect' },
      designer: { voice_id: 'MF3mGyEYCl7XYWbV9V6O', voice_name: 'Elli', description: 'Designer' },
      default: { voice_id: '21m00Tcm4TlvDq8ikWAM', voice_name: 'Rachel', description: 'Default' },
    }
  };
}

const VOICES_CONFIG = loadVoicesConfig();

// Get voice ID for an agent type
function getVoiceId(agentType: string): string {
  const normalizedType = agentType.toLowerCase();
  const voiceConfig = VOICES_CONFIG.voices[normalizedType];
  if (voiceConfig) {
    return voiceConfig.voice_id;
  }
  return VOICES_CONFIG.default_voice_id;
}

// Wait helper
async function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Find the Task result in the transcript
async function findTaskResult(transcriptPath: string, maxAttempts: number = 10): Promise<{ result: string | null, agentType: string | null }> {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (attempt > 0) {
      await delay(100 * attempt);
    }

    if (!existsSync(transcriptPath)) {
      continue;
    }

    try {
      const transcript = readFileSync(transcriptPath, 'utf-8');
      const lines = transcript.trim().split('\n');

      // Search from the end backwards
      for (let i = lines.length - 1; i >= 0; i--) {
        try {
          const entry = JSON.parse(lines[i]);

          if (entry.type === 'assistant' && entry.message?.content) {
            for (const content of entry.message.content) {
              if (content.type === 'tool_use' && content.name === 'Task') {
                const agentType = content.input?.subagent_type || 'default';

                // Find the matching result
                for (let j = i + 1; j < lines.length; j++) {
                  const resultEntry = JSON.parse(lines[j]);
                  if (resultEntry.type === 'user' && resultEntry.message?.content) {
                    for (const resultContent of resultEntry.message.content) {
                      if (resultContent.type === 'tool_result' && resultContent.tool_use_id === content.id) {
                        return { result: resultContent.content, agentType };
                      }
                    }
                  }
                }
              }
            }
          }
        } catch (e) {
          // Invalid JSON line, skip
        }
      }
    } catch (e) {
      // Error reading file, will retry
    }
  }

  return { result: null, agentType: null };
}

// Extract the COMPLETED message from agent output
function extractCompletedMessage(output: string): string | null {
  // Look for COMPLETED: line in various formats
  const patterns = [
    /COMPLETED:\s*(.+?)(?:\n|$)/im,
    /\*+COMPLETED:\*+\s*(.+?)(?:\n|$)/im,
    /Sub-agent\s+\w+\s+completed\s+(.+?)(?:\.|!|\n|$)/i,
  ];

  for (const pattern of patterns) {
    const match = output.match(pattern);
    if (match && match[1]) {
      let message = match[1].trim();

      // Clean up the message
      message = message.replace(/\*+/g, '');
      message = message.replace(/\[AGENT:\w+\]\s*/gi, '');
      message = message.replace(/\s+/g, ' ');

      // Skip generic messages
      if (message && message.length > 5 && !message.match(/^(the\s+)?task$/i)) {
        return message;
      }
    }
  }

  return null;
}

async function main() {
  // Read input from stdin
  let input = '';
  try {
    const decoder = new TextDecoder();
    const reader = Bun.stdin.stream().getReader();

    const timeoutPromise = new Promise<void>((resolve) => {
      setTimeout(() => resolve(), 500);
    });

    const readPromise = (async () => {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        input += decoder.decode(value, { stream: true });
      }
    })();

    await Promise.race([readPromise, timeoutPromise]);
  } catch (e) {
    process.exit(0);
  }

  if (!input) {
    process.exit(0);
  }

  let transcriptPath: string;
  try {
    const parsed = JSON.parse(input);
    transcriptPath = parsed.transcript_path;
  } catch (e) {
    process.exit(0);
  }

  if (!transcriptPath) {
    process.exit(0);
  }

  // Find the Task result
  const { result: taskOutput, agentType } = await findTaskResult(transcriptPath);

  if (!taskOutput) {
    process.exit(0);
  }

  // Extract the completion message
  const completionMessage = extractCompletedMessage(taskOutput);

  if (!completionMessage) {
    process.exit(0);
  }

  // Get the voice for this agent type
  const voiceId = getVoiceId(agentType || 'default');
  const agentName = agentType ? agentType.charAt(0).toUpperCase() + agentType.slice(1) : 'Agent';

  // Send to voice server
  try {
    await fetch('http://localhost:8888/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: `${agentName} Agent`,
        message: completionMessage,
        voice_enabled: true,
        voice_id: voiceId
      })
    });

    console.log(`Voice notification sent: [${agentName}] ${completionMessage}`);
  } catch (e) {
    console.error('Failed to send voice notification:', e);
  }
}

main().catch(() => {});
