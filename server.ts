#!/usr/bin/env bun
/**
 * AgentVoices - Voice notification server for Claude Code agents
 * Supports multiple TTS backends: ElevenLabs (cloud) and Kokoro (local)
 *
 * Repository: https://github.com/anthropics/agent-voices (example)
 * License: MIT
 */

import { serve } from "bun";
import { spawn, execSync } from "child_process";
import { homedir } from "os";
import { join } from "path";
import { existsSync } from "fs";

// Load .env from user home directory
const envPath = join(homedir(), '.env');
if (existsSync(envPath)) {
  const envContent = await Bun.file(envPath).text();
  envContent.split('\n').forEach(line => {
    const [key, value] = line.split('=');
    if (key && value && !key.startsWith('#')) {
      process.env[key.trim()] = value.trim();
    }
  });
}

const PORT = parseInt(process.env.AGENT_VOICES_PORT || process.env.PORT || "8888");

// TTS Provider selection: "elevenlabs" or "kokoro"
const TTS_PROVIDER = (process.env.TTS_PROVIDER || "elevenlabs").toLowerCase();

// ElevenLabs configuration
const ELEVENLABS_API_KEY = process.env.ELEVENLABS_API_KEY;
const DEFAULT_ELEVENLABS_VOICE_ID = process.env.ELEVENLABS_VOICE_ID || "21m00Tcm4TlvDq8ikWAM";
const DEFAULT_MODEL = process.env.ELEVENLABS_MODEL || "eleven_multilingual_v2";

// Kokoro configuration
const KOKORO_VENV_PATH = process.env.KOKORO_VENV_PATH || join(homedir(), "kokoro-env");
const KOKORO_SCRIPT_PATH = process.env.KOKORO_SCRIPT_PATH || join(process.cwd(), "kokoro_tts.py");
const DEFAULT_KOKORO_VOICE_ID = process.env.KOKORO_VOICE_ID || "af_heart";

// Validate provider configuration
if (TTS_PROVIDER === "elevenlabs" && !ELEVENLABS_API_KEY) {
  console.error('Warning: ELEVENLABS_API_KEY not found in ~/.env');
  console.error('Add: ELEVENLABS_API_KEY=your_key_here');
  console.error('Get a free key at: https://elevenlabs.io');
  console.error('Or switch to Kokoro: TTS_PROVIDER=kokoro');
}

if (TTS_PROVIDER === "kokoro") {
  if (!existsSync(KOKORO_VENV_PATH)) {
    console.error(`Warning: Kokoro venv not found at ${KOKORO_VENV_PATH}`);
    console.error('Set KOKORO_VENV_PATH in ~/.env or install Kokoro');
  }
  if (!existsSync(KOKORO_SCRIPT_PATH)) {
    console.error(`Warning: kokoro_tts.py not found at ${KOKORO_SCRIPT_PATH}`);
  }
}

// Default voice ID based on provider
const DEFAULT_VOICE_ID = TTS_PROVIDER === "kokoro" ? DEFAULT_KOKORO_VOICE_ID : DEFAULT_ELEVENLABS_VOICE_ID;

// Sanitize input for shell commands
function sanitizeForShell(input: string): string {
  return input.replace(/[^a-zA-Z0-9\s.,!?\-']/g, '').trim().substring(0, 500);
}

// Validate and sanitize user input
function validateInput(input: any): { valid: boolean; error?: string } {
  if (!input || typeof input !== 'string') {
    return { valid: false, error: 'Invalid input type' };
  }

  if (input.length > 500) {
    return { valid: false, error: 'Message too long (max 500 characters)' };
  }

  const dangerousPatterns = [
    /[;&|><`\$\(\)\{\}\[\]\\]/,
    /\.\.\//,
    /<script/i,
  ];

  for (const pattern of dangerousPatterns) {
    if (pattern.test(input)) {
      return { valid: false, error: 'Invalid characters in input' };
    }
  }

  return { valid: true };
}

// Generate speech using ElevenLabs API
async function generateSpeechElevenLabs(text: string, voiceId: string): Promise<ArrayBuffer> {
  if (!ELEVENLABS_API_KEY) {
    throw new Error('ElevenLabs API key not configured');
  }

  const url = `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Accept': 'audio/mpeg',
      'Content-Type': 'application/json',
      'xi-api-key': ELEVENLABS_API_KEY,
    },
    body: JSON.stringify({
      text: text,
      model_id: DEFAULT_MODEL,
      voice_settings: {
        stability: 0.5,
        similarity_boost: 0.5,
      },
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    if (errorText.includes('model') || response.status === 422) {
      throw new Error(`ElevenLabs API error: Invalid model "${DEFAULT_MODEL}". Check https://elevenlabs.io/docs/models`);
    }
    throw new Error(`ElevenLabs API error: ${response.status} - ${errorText}`);
  }

  return await response.arrayBuffer();
}

// Generate speech using Kokoro (local TTS)
async function generateSpeechKokoro(text: string, voiceId: string): Promise<{ path: string; isWav: boolean }> {
  const pythonPath = join(KOKORO_VENV_PATH, "bin", "python3");

  if (!existsSync(pythonPath)) {
    throw new Error(`Kokoro Python not found at ${pythonPath}`);
  }

  if (!existsSync(KOKORO_SCRIPT_PATH)) {
    throw new Error(`Kokoro script not found at ${KOKORO_SCRIPT_PATH}`);
  }

  return new Promise((resolve, reject) => {
    const proc = spawn(pythonPath, [
      KOKORO_SCRIPT_PATH,
      "--text", text,
      "--voice", voiceId,
    ], {
      env: { ...process.env, PYTHONUNBUFFERED: "1" },
    });

    let stdout = "";
    let stderr = "";

    proc.stdout.on("data", (data) => {
      stdout += data.toString();
    });

    proc.stderr.on("data", (data) => {
      stderr += data.toString();
    });

    proc.on("error", (error) => {
      reject(new Error(`Failed to spawn Kokoro: ${error.message}`));
    });

    proc.on("exit", (code) => {
      if (code === 0) {
        const wavPath = stdout.trim();
        if (existsSync(wavPath)) {
          resolve({ path: wavPath, isWav: true });
        } else {
          reject(new Error(`Kokoro output file not found: ${wavPath}`));
        }
      } else {
        reject(new Error(`Kokoro failed (code ${code}): ${stderr}`));
      }
    });
  });
}

// Unified speech generation - dispatches to the configured provider
async function generateSpeech(text: string, voiceId: string): Promise<ArrayBuffer | { path: string; isWav: boolean }> {
  if (TTS_PROVIDER === "kokoro") {
    return generateSpeechKokoro(text, voiceId);
  } else {
    return generateSpeechElevenLabs(text, voiceId);
  }
}

// Play audio using afplay (macOS) - supports both MP3 and WAV
async function playAudio(audioBuffer: ArrayBuffer, format: "mp3" | "wav" = "mp3"): Promise<void> {
  const tempFile = `/tmp/agent-voice-${Date.now()}.${format}`;

  // Write audio to temp file
  await Bun.write(tempFile, audioBuffer);

  return new Promise((resolve, reject) => {
    const proc = spawn('/usr/bin/afplay', [tempFile]);

    proc.on('error', (error) => {
      console.error('Error playing audio:', error);
      reject(error);
    });

    proc.on('exit', (code) => {
      // Clean up temp file
      spawn('/bin/rm', [tempFile]);

      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`afplay exited with code ${code}`));
      }
    });
  });
}

// Play audio file directly (for Kokoro which generates files)
async function playAudioFile(filePath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn('/usr/bin/afplay', [filePath]);

    proc.on('error', (error) => {
      console.error('Error playing audio:', error);
      reject(error);
    });

    proc.on('exit', (code) => {
      // Clean up temp file
      spawn('/bin/rm', [filePath]);

      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`afplay exited with code ${code}`));
      }
    });
  });
}

// Spawn a process safely
function spawnSafe(command: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn(command, args);

    proc.on('error', (error) => {
      console.error(`Error spawning ${command}:`, error);
      reject(error);
    });

    proc.on('exit', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`${command} exited with code ${code}`));
      }
    });
  });
}

// Send notification with voice
async function sendNotification(
  title: string,
  message: string,
  voiceEnabled = true,
  voiceId: string | null = null
) {
  // Validate inputs
  const titleValidation = validateInput(title);
  const messageValidation = validateInput(message);

  if (!titleValidation.valid) {
    throw new Error(`Invalid title: ${titleValidation.error}`);
  }

  if (!messageValidation.valid) {
    throw new Error(`Invalid message: ${messageValidation.error}`);
  }

  // Sanitize inputs
  const safeTitle = sanitizeForShell(title);
  const safeMessage = sanitizeForShell(message);

  // Generate and play voice
  const canUseVoice = TTS_PROVIDER === "kokoro" || (TTS_PROVIDER === "elevenlabs" && ELEVENLABS_API_KEY);

  if (voiceEnabled && canUseVoice) {
    try {
      const voice = voiceId || DEFAULT_VOICE_ID;
      console.log(`Generating speech (provider: ${TTS_PROVIDER}, voice: ${voice})`);

      const result = await generateSpeech(safeMessage, voice);

      if (TTS_PROVIDER === "kokoro" && typeof result === "object" && "path" in result) {
        // Kokoro returns a file path
        await playAudioFile(result.path);
      } else if (result instanceof ArrayBuffer) {
        // ElevenLabs returns an ArrayBuffer
        await playAudio(result, "mp3");
      }
    } catch (error) {
      console.error("Failed to generate/play speech:", error);
    }
  }

  // Display macOS notification (optional visual notification)
  try {
    const script = `display notification "${safeMessage}" with title "${safeTitle}"`;
    await spawnSafe('/usr/bin/osascript', ['-e', script]);
  } catch (error) {
    console.error("Notification display error:", error);
  }
}

// Rate limiting
const requestCounts = new Map<string, { count: number; resetTime: number }>();
const RATE_LIMIT = 10;
const RATE_WINDOW = 60000;

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const record = requestCounts.get(ip);

  if (!record || now > record.resetTime) {
    requestCounts.set(ip, { count: 1, resetTime: now + RATE_WINDOW });
    return true;
  }

  if (record.count >= RATE_LIMIT) {
    return false;
  }

  record.count++;
  return true;
}

// Start HTTP server
const server = serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    const clientIp = req.headers.get('x-forwarded-for') || 'localhost';

    const corsHeaders = {
      "Access-Control-Allow-Origin": "http://localhost",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    };

    if (req.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders, status: 204 });
    }

    if (!checkRateLimit(clientIp)) {
      return new Response(
        JSON.stringify({ status: "error", message: "Rate limit exceeded" }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 429
        }
      );
    }

    // Main notification endpoint
    if (url.pathname === "/notify" && req.method === "POST") {
      try {
        const data = await req.json();
        const title = data.title || "Agent Notification";
        const message = data.message || "Task completed";
        const voiceEnabled = data.voice_enabled !== false;
        const voiceId = data.voice_id || null;

        if (voiceId && typeof voiceId !== 'string') {
          throw new Error('Invalid voice_id');
        }

        console.log(`Notification: "${title}" - "${message}" (voice: ${voiceEnabled})`);

        await sendNotification(title, message, voiceEnabled, voiceId);

        return new Response(
          JSON.stringify({ status: "success", message: "Notification sent" }),
          {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: 200
          }
        );
      } catch (error: any) {
        console.error("Notification error:", error);
        return new Response(
          JSON.stringify({ status: "error", message: error.message || "Internal server error" }),
          {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: error.message?.includes('Invalid') ? 400 : 500
          }
        );
      }
    }

    // Health check endpoint
    if (url.pathname === "/health") {
      const healthInfo: Record<string, any> = {
        status: "healthy",
        port: PORT,
        tts_provider: TTS_PROVIDER,
        default_voice_id: DEFAULT_VOICE_ID,
      };

      if (TTS_PROVIDER === "elevenlabs") {
        healthInfo.voice_system = "ElevenLabs";
        healthInfo.model = DEFAULT_MODEL;
        healthInfo.api_key_configured = !!ELEVENLABS_API_KEY;
      } else if (TTS_PROVIDER === "kokoro") {
        healthInfo.voice_system = "Kokoro (local)";
        healthInfo.kokoro_venv = KOKORO_VENV_PATH;
        healthInfo.kokoro_venv_exists = existsSync(KOKORO_VENV_PATH);
        healthInfo.kokoro_script_exists = existsSync(KOKORO_SCRIPT_PATH);
      }

      return new Response(
        JSON.stringify(healthInfo),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 200
        }
      );
    }

    return new Response("AgentVoices Server - POST to /notify for voice notifications", {
      headers: corsHeaders,
      status: 200
    });
  },
});

console.log(`AgentVoices Server running on port ${PORT}`);
console.log(`TTS Provider: ${TTS_PROVIDER.toUpperCase()}`);
if (TTS_PROVIDER === "elevenlabs") {
  console.log(`Using ElevenLabs TTS (model: ${DEFAULT_MODEL})`);
  console.log(`API Key: ${ELEVENLABS_API_KEY ? 'Configured' : 'Missing - add ELEVENLABS_API_KEY to ~/.env'}`);
} else if (TTS_PROVIDER === "kokoro") {
  console.log(`Using Kokoro TTS (local)`);
  console.log(`Venv: ${KOKORO_VENV_PATH} (${existsSync(KOKORO_VENV_PATH) ? 'found' : 'NOT FOUND'})`);
  console.log(`Script: ${KOKORO_SCRIPT_PATH} (${existsSync(KOKORO_SCRIPT_PATH) ? 'found' : 'NOT FOUND'})`);
}
console.log(`Default voice: ${DEFAULT_VOICE_ID}`);
console.log(`POST to http://localhost:${PORT}/notify`);
