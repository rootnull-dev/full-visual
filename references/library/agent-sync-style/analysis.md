# Style reference — "GitHub repo explainer, cream UI" (user-supplied reel, 2026-12-15)

Source: `~/Desktop/trendtrack_instagram_Df9TvghMbpw.mp4` (720x1280, 43.2 s, 30 fps). Style-analysis input
only: no footage, audio, text, handle or UI from it is reused. Raw frames/transcript in `raw/` (git-ignored, do not reopen).
Measured: `fv analyze-reference` → 114 words in 43.1 s = **2.64 words/s**; hard visual changes at 3.3, 9.5, 32.8, 34.1, 40.0 s.

## What it is
A voice-over GitHub-repo explainer: hook on the repo → proof numbers → what's inside → one favourite feature walked
through → "don't just clone it, do X" twist → comment-keyword CTA. No presenter on screen; a small handle watermark at
the bottom centre on every frame.

## Look
- **Two worlds.** Dark open (near-black, faint grid, soft blue glow behind the hero card) for the hook, the proof stat,
  the twist and the CTA; **warm cream paper** (≈ #E9E7DF, soft top-left light, gentle vignette) for everything inside
  the repo. Dark→cream switch happens on the repo-name beat; cream→dark via a big curved wipe on "But".
- **Recreated UI, not screenshots.** Clean, simplified cards: GitHub repo card (browser bar, repo name, buttons, file
  list with skeleton lines), stat card (big number + line chart drawing in), stacked project cards, 2x2 category tiles
  that tick green one by one, app panel crops, org-chart with dashed connectors, risk table, isometric stacked layers
  (flat isometric diamonds, dashed outlines for empty layers), 3-step progress tracker, terminal card, Instagram
  profile/comment card. Real colours only for accents (GitHub green Code button, red icons, star yellow).
- Cards: white/near-white on cream (dark-grey on black), 14–18 px radius at 720p, large soft shadow, thin border.
  One hero object per beat, centred in the middle third (y ≈ 25–75 %).
- Stickers and pops: angled green "FREE" price-tag sticker, heart pop, cursor with a click ripple on buttons.

## Captions (the signature)
- Top band, centred, one short phrase (2–5 words) at a time, word-by-word: upcoming words are blurred and fade in.
- Context words grey regular sans; important words **bold** (white on dark, near-black on cream).
- Keyword per phrase in **italic serif** (Instrument-Serif-like), often inside a **blue selection box with corner
  handles** (like selected text in a design tool); numbers in a **solid blue chip** with white bold digits ("100", "143K").
- Matches house rule: one keyword per caption page.

## Motion
- Visual change every ~1.5–3 s, each locked to a spoken word: cards slide up with ease-out + slight scale, tick marks
  pop, counters roll, charts draw left→right, connectors draw dashed, a cursor glides and clicks.
- Slow push-in on the hero card; occasional zoom *into* a UI panel until it fills the frame (cut to the panel view).
- Sound: soft UI pops/clicks under the voice (no music bed audible over VO).

## Story pattern (to model, not copy)
1. Hook: "This free GitHub repo …" + concrete promise (≤ 3 s, dark, repo card + sticker).
2. Proof: one big number (stars) with chart.
3. Name it: repo name in serif selection box; switch to cream.
4. What's inside: 3–4 categories ticking on.
5. Favourite feature walked through as a mini-UI story (upload → agents → result).
6. Twist "But don't just X — do Y because that's what actually gets you Z" (dark wipe, terminal card struck through).
7. CTA: comment keyword, comment UI typing it.

## Build notes for FV
- Caption treatment needs a variant of the `reference` preset: cream/dark aware colours, serif italic keyword, blue
  selection box with handles, blue number chip, blur-in for upcoming words. Check `fv ref-search caption serif`.
- Cards and UI are 2D (renderer policy: UI = flat). Isometric layers = 2D isometric drawing (abstract diagram).
