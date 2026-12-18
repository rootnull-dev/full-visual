"""Word-level transcription with faster-whisper (MIT, SYSTRAN/faster-whisper).

Usage:
  .venv/bin/python -I tools/python/transcribe.py AUDIO OUT_JSON [--model small.en] [--language en]

Output JSON:
  {"engine": "faster-whisper", "model": ..., "duration": seconds,
   "segments": [{"start","end","text"}],
   "words": [{"text","start","end","probability"}]}

Timestamps are measured by the model (DTW over cross-attention); they are
not estimates derived from text length. Accuracy is typically within
~50-150 ms; validate with tools in src/audio/validate-words.ts.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path


def load_audio_16k(path: str):
    """Decode any media file to 16 kHz mono float32 with the system FFmpeg.

    We avoid faster-whisper's PyAV decoder because PyAV releases have broken
    its API before; FFmpeg is already a hard dependency of the framework.
    """
    import subprocess

    import numpy as np

    raw = subprocess.run(
        ["ffmpeg", "-nostdin", "-v", "error", "-i", path, "-ac", "1", "-ar", "16000", "-f", "f32le", "-"],
        check=True,
        capture_output=True,
    ).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("audio")
    ap.add_argument("out")
    ap.add_argument("--model", default="small.en")
    ap.add_argument("--language", default="en")
    ap.add_argument("--prompt", default=None, help="initial prompt (e.g. the known script) to bias spelling")
    args = ap.parse_args()

    from faster_whisper import WhisperModel  # imported late so --help is fast

    model = WhisperModel(args.model, device="cpu", compute_type="int8")
    audio = load_audio_16k(args.audio)
    def run(vad: bool, prompt=args.prompt):
        segs, inf = model.transcribe(
            audio,
            language=args.language,
            word_timestamps=True,
            vad_filter=vad,
            beam_size=5,
            initial_prompt=prompt,
            condition_on_previous_text=False,
        )
        return list(segs), inf

    def has_hole(segs, duration: float) -> bool:
        # Whisper sometimes drops a whole 30 s window (observed: first 19 s of a 52 s narration missing).
        if not segs:
            return True
        edges = [0.0] + [x for s in segs for x in (s.start, s.end)] + [duration]
        gaps = [edges[i + 1] - edges[i] for i in range(0, len(edges) - 1, 2)]
        return max(gaps) > 6.0

    # fallback chain: as requested -> with VAD -> with VAD and no prompt (a long initial prompt can make
    # whisper skip the first window entirely)
    attempts = [(False, args.prompt), (True, args.prompt)] + ([(True, None)] if args.prompt else [])
    for vad_used, prompt in attempts:
        segments, info = run(vad_used, prompt)
        if not has_hole(segments, info.duration):
            break
        print(f"transcribe: gap > 6 s in transcript (vad={vad_used}, prompt={'yes' if prompt else 'no'}); retrying", file=sys.stderr)
    prompt_used = prompt is not None
    out_segments = []
    out_words = []
    for seg in segments:
        out_segments.append({"start": round(seg.start, 3), "end": round(seg.end, 3), "text": seg.text.strip()})
        for w in seg.words or []:
            text = w.word.strip()
            # French/Italian elisions arrive split ("l" + "'onde"): a piece that starts with an apostrophe and was
            # not preceded by a space belongs to the previous word.
            if out_words and text[:1] in ("'", "\u2019") and not w.word.startswith(" "):
                prev = out_words[-1]
                prev["text"] += text
                prev["end"] = round(w.end, 3)
                prev["probability"] = round(min(prev["probability"], float(w.probability)), 3)
                continue
            out_words.append(
                {
                    "text": text,
                    "start": round(w.start, 3),
                    "end": round(w.end, 3),
                    "probability": round(float(w.probability), 3),
                }
            )
    result = {
        "engine": "faster-whisper",
        "model": args.model,
        "vad": vad_used,
        "promptUsed": prompt_used,
        "language": info.language,
        "duration": round(info.duration, 3),
        "segments": out_segments,
        "words": out_words,
    }
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    Path(args.out).write_text(json.dumps(result, indent=1))
    print(f"transcribed {len(out_words)} words, {info.duration:.2f}s -> {args.out}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
