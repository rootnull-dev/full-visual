# Audio analysis — reference

Measured with FFmpeg (`ebur128`, decoded PCM) and numpy (`tools/python` scripts, 20 ms frames).

## Measured
| Property | Value |
|---|---|
| Codec | AAC, 44.1 kHz, stereo, ~59 kb/s |
| Integrated loudness | **-14.1 LUFS** (LRA 1.9 LU) |
| Sample peak | **+2.0 dBFS** in decoded AAC → inter-sample/encoder overs; the master is clipping slightly. We target -1 dBTP instead. |
| Speech RMS (median) | -17.1 dB |
| Gap RMS (median) | -43.2 dB; gaps range -24 dB (SFX) to -60 dB (near silence) |
| Speech coverage | ~85 % of the runtime |
| Narration rate | 227 words / 68.5 s ≈ 199 wpm (faster-whisper small.en) |

## Observations
- **No continuous music bed is evident**: several gaps fall to -57…-60 dB (4.6 s, 35.8 s); a constant bed would keep gaps far higher. A very quiet bed under speech cannot be ruled out.
- **Sparse, event-locked SFX** in gaps (spectral analysis):
  - 22.9 s: short high-frequency tick (centroid ~5.4 kHz) → UI/selection click.
  - 27.6 s: sub-heavy thump (strong <150 Hz) → card landing.
  - 39.1 s: full-band hit with long tail → results reveal.
  - 0.0–0.3 s: low-mid impact → key press in the hook.
  - 7.1 s, 41.9 s, 60.0 s: mid-range swishes (~2.4–3 kHz) → transitions/whooshes.
- **Narration delivery**: fast, conversational, energetic; short sentences; very short pauses (~0.25–0.45 s) between phrases; a longer 0.94 s beat before the results reveal (39 s) used for emphasis.

## What we adopt
- Voice-first mix, loudness normalised to -14 LUFS integrated, true peak ≤ -1 dBTP (no clipping).
- Optional low music bed (ducked to ≤ -28 LUFS under speech) — off by default for the reference preset.
- 1 SFX per meaningful visual event, 6–14 per minute, placed on the visual event frame.
- Use our own synthesized SFX (`tools/python/sfx_synth.py`) so all audio is original.
