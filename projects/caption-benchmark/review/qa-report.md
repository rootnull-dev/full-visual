# QA report — caption-benchmark

Video: `projects/caption-benchmark/out/caption-benchmark-final.mp4` · checked 2026-12-11T08:24:38.979Z

**0 fail · 1 warn**

| Check | Status | Detail |
|---|---|---|
| resolution | pass | 1080x1920 (expected 1080x1920) |
| frame rate | pass | 30 fps (expected 30) |
| duration | pass | video 9.033s (271 frames), container 9.033s, timeline 9.033s |
| codecs | pass | video h264/yuv420p, audio aac 48000Hz 2ch |
| black frames | pass | none ≥0.25s |
| frozen video | pass | no holds ≥1.5s |
| silence | pass | 1 gap(s) ≥0.8s below -50dB: 8.073187-9.033292 |
| loudness | pass | -14 LUFS integrated (target -14 ±1), LRA 2.6 LU |
| true peak | pass | -1 dBTP (target ≤ -1) |
| narration placement | pass | narration offset in render 0 ms (≤ 33 ms = 1 frame), envelope correlation 0.988 |
| narration sync (render vs source) | pass | 24/24 words matched; /Δ/ median 0ms, p95 20ms |
| word timing vs words.json | info | 24/24 words; /Δ/ median 98ms, p95 275ms, signed mean -103ms (whisper base.en places starts early after pauses) |
| caption contrast (active word) | pass | min 11.33:1 at 1.90s ("Most captions shout every word."), 0/6 phrases below 4.5:1 |
| caption contrast (context words) | pass | min 4.27:1 at 1.90s ("Most captions shout every word."), 0/6 phrases below 3:1 (WCAG AA large text) |
| caption edge clipping | pass | no caption band content touches frame edges |
| empty frames | warn | 2 near-uniform samples at 0.25, 5.75s |
| contact sheets | info | projects/caption-benchmark/review/contact-scenes.jpg, projects/caption-benchmark/review/contact-sheet.jpg — inspect visually |

Automated checks only. Visual quality (composition, motion, storytelling) must be reviewed by looking at the contact sheets and the moving video; see review/rubric.md (if written) and references/DIRECTION.md.
