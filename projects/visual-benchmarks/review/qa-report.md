# QA report — visual-benchmarks

Video: `projects/visual-benchmarks/out/visual-benchmarks-final.mp4` · checked 2026-12-12T07:52:30.837Z

**0 fail · 0 warn**

| Check | Status | Detail |
|---|---|---|
| resolution | pass | 1080x1920 (expected 1080x1920) |
| frame rate | pass | 30 fps (expected 30) |
| duration | pass | video 36.000s (1080 frames), container 36.000s, timeline 36.000s |
| codecs | pass | video h264/yuv420p, audio none |
| black frames | pass | none ≥0.25s |
| frozen video | pass | no holds ≥1.5s |
| audio | info | no audio stream |
| empty frames | pass | 0 of 72 samples (every 0.5s) are near-uniform |
| contact sheets | info | projects/visual-benchmarks/review/contact-scenes.jpg, projects/visual-benchmarks/review/contact-sheet.jpg — inspect visually |

Automated checks only. Visual quality (composition, motion, storytelling) must be reviewed by looking at the contact sheets and the moving video; see review/rubric.md (if written) and references/DIRECTION.md.
