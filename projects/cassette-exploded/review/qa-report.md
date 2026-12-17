# QA report — cassette-exploded

Video: `projects/cassette-exploded/out/cassette-exploded-final.mp4` · checked 2026-12-12T05:50:40.078Z

**0 fail · 0 warn**

| Check | Status | Detail |
|---|---|---|
| resolution | pass | 1080x1920 (expected 1080x1920) |
| frame rate | pass | 30 fps (expected 30) |
| duration | pass | video 6.467s (194 frames), container 6.467s, timeline 6.467s |
| codecs | pass | video h264/yuv420p, audio aac 48000Hz 2ch |
| black frames | pass | none ≥0.25s |
| frozen video | pass | no holds ≥1.5s |
| silence | pass | 1 gap(s) ≥0.8s below -50dB: 4.732229-6.466708 |
| loudness | pass | -14.1 LUFS integrated (target -14 ±1), LRA 6.5 LU |
| true peak | pass | -1 dBTP (target ≤ -1) |
| narration placement | pass | narration offset in render 0 ms (≤ 33 ms = 1 frame), envelope correlation 0.928 |
| narration sync (render vs source) | pass | 15/15 words matched; /Δ/ median 0ms, p95 40ms |
| word timing vs words.json | info | 14/15 words; /Δ/ median 60ms, p95 245ms, signed mean -75ms (whisper base.en places starts early after pauses) |
| caption contrast (active word) | pass | min 15.33:1 at 1.37s ("Take a cassette player apart,"), 0/5 phrases below 4.5:1 |
| caption contrast (context words) | pass | min 4.73:1 at 1.37s ("Take a cassette player apart,"), 0/5 phrases below 3:1 (WCAG AA large text) |
| caption edge clipping | pass | no caption band content touches frame edges |
| empty frames | pass | 0 of 12 samples (every 0.5s) are near-uniform |
| contact sheets | info | projects/cassette-exploded/review/contact-scenes.jpg, projects/cassette-exploded/review/contact-sheet.jpg — inspect visually |

Automated checks only. Visual quality (composition, motion, storytelling) must be reviewed by looking at the contact sheets and the moving video; see review/rubric.md (if written) and references/DIRECTION.md.
