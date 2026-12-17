# QA report — keyboard-matrix

Video: `projects/keyboard-matrix/out/keyboard-matrix-final.mp4` · checked 2026-12-11T08:52:08.420Z

**0 fail · 0 warn**

| Check | Status | Detail |
|---|---|---|
| resolution | pass | 1080x1920 (expected 1080x1920) |
| frame rate | pass | 30 fps (expected 30) |
| duration | pass | video 53.333s (1600 frames), container 53.333s, timeline 53.333s |
| codecs | pass | video h264/yuv420p, audio aac 48000Hz 2ch |
| black frames | pass | none ≥0.25s |
| frozen video | pass | no holds ≥1.5s |
| silence | pass | none |
| loudness | pass | -14 LUFS integrated (target -14 ±1), LRA 2.6 LU |
| true peak | pass | -1 dBTP (target ≤ -1) |
| narration placement | pass | narration offset in render 0 ms (≤ 33 ms = 1 frame), envelope correlation 0.887 |
| narration sync (render vs source) | pass | 169/169 words matched; /Δ/ median 0ms, p95 40ms |
| word timing vs words.json | info | 165/167 words; /Δ/ median 52ms, p95 245ms, signed mean -78ms (whisper base.en places starts early after pauses) |
| caption contrast (active word) | pass | min 8.67:1 at 29.77s ("flickering on and off before"), 0/44 phrases below 4.5:1 |
| caption contrast (context words) | pass | min 3.27:1 at 29.77s ("flickering on and off before"), 0/44 phrases below 3:1 (WCAG AA large text) |
| caption edge clipping | pass | no caption band content touches frame edges |
| empty frames | pass | 0 of 106 samples (every 0.5s) are near-uniform |
| contact sheets | info | projects/keyboard-matrix/review/contact-scenes.jpg, projects/keyboard-matrix/review/contact-sheet.jpg — inspect visually |

Automated checks only. Visual quality (composition, motion, storytelling) must be reviewed by looking at the contact sheets and the moving video; see review/rubric.md (if written) and references/DIRECTION.md.
