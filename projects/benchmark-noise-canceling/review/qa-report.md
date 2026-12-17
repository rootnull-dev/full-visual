# QA report — benchmark-noise-canceling

Video: `projects/benchmark-noise-canceling/out/benchmark-noise-canceling-final.mp4` · checked 2026-12-11T08:53:14.915Z

**0 fail · 0 warn**

| Check | Status | Detail |
|---|---|---|
| resolution | pass | 1080x1920 (expected 1080x1920) |
| frame rate | pass | 30 fps (expected 30) |
| duration | pass | video 13.200s (396 frames), container 13.200s, timeline 13.200s |
| codecs | pass | video h264/yuv420p, audio aac 48000Hz 2ch |
| black frames | pass | none ≥0.25s |
| frozen video | pass | no holds ≥1.5s |
| silence | pass | none |
| loudness | pass | -14 LUFS integrated (target -14 ±1), LRA 2.6 LU |
| true peak | pass | -1 dBTP (target ≤ -1) |
| narration placement | pass | narration offset in render 0 ms (≤ 33 ms = 1 frame), envelope correlation 0.759 |
| narration sync (render vs source) | pass | 36/37 words matched; /Δ/ median 0ms, p95 40ms |
| word timing vs words.json | info | 36/37 words; /Δ/ median 62ms, p95 300ms, signed mean -101ms (whisper base.en places starts early after pauses) |
| caption contrast (active word) | pass | min 9.81:1 at 3.63s ("just so they can erase"), 0/11 phrases below 4.5:1 |
| caption contrast (context words) | pass | min 3.7:1 at 3.63s ("just so they can erase"), 0/11 phrases below 3:1 (WCAG AA large text) |
| caption edge clipping | pass | no caption band content touches frame edges |
| empty frames | pass | 0 of 26 samples (every 0.5s) are near-uniform |
| contact sheets | info | projects/benchmark-noise-canceling/review/contact-scenes.jpg, projects/benchmark-noise-canceling/review/contact-sheet.jpg — inspect visually |

Automated checks only. Visual quality (composition, motion, storytelling) must be reviewed by looking at the contact sheets and the moving video; see review/rubric.md (if written) and references/DIRECTION.md.
