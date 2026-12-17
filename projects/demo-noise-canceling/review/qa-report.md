# QA report — demo-noise-canceling

Video: `projects/demo-noise-canceling/out/demo-noise-canceling-final.mp4` · checked 2026-12-11T08:52:55.031Z

**0 fail · 0 warn**

| Check | Status | Detail |
|---|---|---|
| resolution | pass | 1080x1920 (expected 1080x1920) |
| frame rate | pass | 30 fps (expected 30) |
| duration | pass | video 39.233s (1177 frames), container 39.233s, timeline 39.233s |
| codecs | pass | video h264/yuv420p, audio aac 48000Hz 2ch |
| black frames | pass | none ≥0.25s |
| frozen video | pass | no holds ≥1.5s |
| silence | pass | 1 gap(s) ≥0.8s below -50dB: 38.391271-39.233292 |
| loudness | pass | -14 LUFS integrated (target -14 ±1), LRA 2.5 LU |
| true peak | pass | -1 dBTP (target ≤ -1) |
| narration placement | pass | narration offset in render 0 ms (≤ 33 ms = 1 frame), envelope correlation 0.753 |
| narration sync (render vs source) | pass | 113/113 words matched; /Δ/ median 0ms, p95 20ms |
| word timing vs words.json | info | 109/111 words; /Δ/ median 80ms, p95 265ms, signed mean -93ms (whisper base.en places starts early after pauses) |
| caption contrast (active word) | pass | min 9.04:1 at 29.47s ("High-pitched noise has"), 0/31 phrases below 4.5:1 |
| caption contrast (context words) | pass | min 3.41:1 at 29.47s ("High-pitched noise has"), 0/31 phrases below 3:1 (WCAG AA large text) |
| caption edge clipping | pass | no caption band content touches frame edges |
| empty frames | pass | 0 of 78 samples (every 0.5s) are near-uniform |
| contact sheets | info | projects/demo-noise-canceling/review/contact-scenes.jpg, projects/demo-noise-canceling/review/contact-sheet.jpg — inspect visually |

Automated checks only. Visual quality (composition, motion, storytelling) must be reviewed by looking at the contact sheets and the moving video; see review/rubric.md (if written) and references/DIRECTION.md.
