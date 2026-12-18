"""Local, free narration with Kokoro-82M (Apache-2.0, hexgrad/kokoro).

Usage:
  .venv/bin/python -I tools/python/tts_kokoro.py SCRIPT_TXT OUT_WAV OUT_TIMINGS_JSON \
      [--voice af_heart] [--speed 1.0] [--lang a] [--pause-ms 220]

* Synthesizes paragraph by paragraph (blank line = paragraph); sentences inside a paragraph are
  synthesized by Kokoro's own splitter. `--pause-ms` inserts real silence between paragraphs.
* Writes 24 kHz mono 16-bit WAV.
* Writes the model's own token timestamps (derived from predicted phoneme durations, i.e. they
  describe exactly the audio that was generated). These are later validated against an
  independent faster-whisper pass by `fv align`.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

SR = 24000


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("script")
    ap.add_argument("out_wav")
    ap.add_argument("out_json")
    ap.add_argument("--voice", default="af_heart")
    ap.add_argument("--speed", type=float, default=1.0)
    ap.add_argument("--lang", default="a", help="a=US English, b=UK English, e=Spanish, f=French, h=Hindi, i=Italian, p=Portuguese (BR), j=Japanese, z=Mandarin")
    ap.add_argument("--pause-ms", type=int, default=220)
    args = ap.parse_args()

    import numpy as np
    import soundfile as sf
    from kokoro import KPipeline

    text = Path(args.script).read_text().strip()
    paragraphs = [re.sub(r"\s+", " ", p).strip() for p in re.split(r"\n\s*\n", text) if p.strip()]

    pipe = KPipeline(lang_code=args.lang, repo_id="hexgrad/Kokoro-82M")
    audio_parts: list = []
    tokens_out: list[dict] = []
    offset = 0.0
    pause = np.zeros(int(SR * args.pause_ms / 1000), dtype=np.float32)
    for pi, para in enumerate(paragraphs):
        for result in pipe(para, voice=args.voice, speed=args.speed, split_pattern=None):
            audio = result.audio
            if audio is None:
                continue
            a = audio.detach().cpu().numpy().astype(np.float32) if hasattr(audio, "detach") else np.asarray(audio, dtype=np.float32)
            for t in result.tokens or []:
                if t.start_ts is None or t.end_ts is None:
                    continue
                tokens_out.append(
                    {
                        "text": t.text,
                        "whitespace": t.whitespace,
                        "start": round(offset + float(t.start_ts), 3),
                        "end": round(offset + float(t.end_ts), 3),
                        "paragraph": pi,
                    }
                )
            audio_parts.append(a)
            offset += len(a) / SR
        if pi < len(paragraphs) - 1:
            audio_parts.append(pause)
            offset += len(pause) / SR

    full = np.concatenate(audio_parts) if audio_parts else np.zeros(1, dtype=np.float32)
    Path(args.out_wav).parent.mkdir(parents=True, exist_ok=True)
    sf.write(args.out_wav, full, SR, subtype="PCM_16")
    meta = {
        "engine": "kokoro",
        "model": "hexgrad/Kokoro-82M",
        "voice": args.voice,
        "speed": args.speed,
        "lang": args.lang,
        "sampleRate": SR,
        "duration": round(len(full) / SR, 3),
        "tokens": tokens_out,
    }
    Path(args.out_json).write_text(json.dumps(meta, indent=1))
    print(f"kokoro: {len(tokens_out)} tokens, {meta['duration']}s -> {args.out_wav}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
