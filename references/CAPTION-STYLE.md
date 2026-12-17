# Reference caption system (mandatory)

Based on the supplied reference contact sheet. Implement as a reusable Remotion React component, not generic karaoke subtitles. Exact original font and motion curves are not verified; the values below are initial recreation targets to tune against reference.mp4.

- 1080x1920 canvas: centered text block, baseline around y=320–360 px; start with 62–68 px Inter or equivalent sans-serif, tight tracking, normal line height, max width 850 px. One or two short lines, preserve phrase grouping.
- Context words regular weight muted gray (#77777E); currently spoken word white (#F6F7FA), semibold/bold. Never use all-caps, thick outlines or yellow karaoke styling by default.
- Selected semantic keywords occasionally receive a rectangular dark navy fill (#18253A), thin muted blue stroke (#7086AC), and tiny circular editing handles at opposing corners. Fit box to glyph width plus 6–10 px padding. Do not box every word. No rounded pill.
- Use actual word alignment timestamps (seconds), with explicit punctuation handling and phrase boundaries. Do not guess timings when real narration is present. Use deterministic frame-based opacity and subtle blur/scale transitions over approximately 3–5 frames; avoid bouncing. Motion values are initial estimates, refine by reviewing consecutive reference frames.
- Keep phrase position stable while active word changes; no layout jump from weight changes. Reserve measured maximum text width or use fixed word slots. Ensure captions remain legible against scene content without large opaque backgrounds.
- Provide a caption-only preview with at least three phrase cases: plain emphasis, highlighted semantic keyword, two-line phrase. Render 1080x1920 stills and a short moving sample. Compare with reference frames before approving benchmark. Test alignment, line wraps, safe area, selection handle positions and deterministic seeking.
- Proposed API: CaptionTrack({words, phrases, emphasizedWordIds, theme, fps}); timestamp data must remain separate from styling. Allow style tokens to be overridden without changing narration alignment.
