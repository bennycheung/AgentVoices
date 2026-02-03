#!/usr/bin/env python3
"""
Kokoro TTS wrapper for AgentVoices
Generates WAV audio from text using local Kokoro model
"""

import sys
import os
import argparse
import tempfile

def generate_speech(text: str, voice: str = "af_heart", output_path: str = None) -> str:
    """Generate speech using Kokoro and save to WAV file."""

    # Import here to avoid slow startup when just checking --list-voices
    from kokoro import KPipeline
    import torch
    import numpy as np

    # Suppress warnings
    import warnings
    warnings.filterwarnings("ignore")

    # Initialize pipeline (American English)
    pipe = KPipeline(lang_code='a', repo_id='hexgrad/Kokoro-82M')

    # Generate audio
    generator = pipe(text, voice=voice)

    # Collect all audio chunks
    audio_chunks = []
    for gs, ps, audio in generator:
        audio_chunks.append(audio)

    if not audio_chunks:
        raise RuntimeError("No audio generated")

    # Concatenate chunks
    full_audio = torch.cat(audio_chunks, dim=0)

    # Convert to numpy
    audio_np = full_audio.numpy()

    # Normalize to 16-bit PCM
    audio_np = np.clip(audio_np, -1.0, 1.0)
    audio_int16 = (audio_np * 32767).astype(np.int16)

    # Create output path if not provided
    if output_path is None:
        fd, output_path = tempfile.mkstemp(suffix='.wav')
        os.close(fd)

    # Write WAV file
    import wave
    sample_rate = 24000

    with wave.open(output_path, 'wb') as wav_file:
        wav_file.setnchannels(1)  # Mono
        wav_file.setsampwidth(2)  # 16-bit
        wav_file.setframerate(sample_rate)
        wav_file.writeframes(audio_int16.tobytes())

    return output_path


def list_available_voices():
    """List all available Kokoro voices."""
    # Known Kokoro voices from the model
    voices = {
        # American Female
        "af_heart": "American Female - Heart (warm, friendly)",
        "af_bella": "American Female - Bella",
        "af_nicole": "American Female - Nicole",
        "af_sarah": "American Female - Sarah",
        "af_sky": "American Female - Sky",
        # American Male
        "am_adam": "American Male - Adam",
        "am_michael": "American Male - Michael",
        # British Female
        "bf_emma": "British Female - Emma",
        "bf_isabella": "British Female - Isabella",
        # British Male
        "bm_george": "British Male - George",
        "bm_lewis": "British Male - Lewis",
    }

    print("Available Kokoro voices:")
    for voice_id, description in voices.items():
        print(f"  {voice_id}: {description}")

    return voices


def main():
    parser = argparse.ArgumentParser(description="Kokoro TTS for AgentVoices")
    parser.add_argument("--text", "-t", help="Text to synthesize")
    parser.add_argument("--voice", "-v", default="af_heart", help="Voice ID (default: af_heart)")
    parser.add_argument("--output", "-o", help="Output WAV file path")
    parser.add_argument("--list-voices", action="store_true", help="List available voices")

    args = parser.parse_args()

    if args.list_voices:
        list_available_voices()
        return 0

    if not args.text:
        parser.error("--text is required unless using --list-voices")

    try:
        output_path = generate_speech(args.text, args.voice, args.output)
        # Print path to stdout for the caller to capture
        print(output_path)
        return 0
    except Exception as e:
        print(f"Error: {e}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
