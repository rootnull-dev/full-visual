# Brief — How your keyboard knows which key you pressed

- **Topic:** how a computer keyboard detects a key press: contact switch → row/column matrix → column-by-column scanning → debouncing → ghost keys and diodes → a key code sent to the computer.
- **Audience:** curious general viewers on vertical short-form platforms; no electronics background assumed.
- **Format:** 1080x1920 · 30 fps · target length 40–50 s
- **Core message (one sentence):** a keyboard is a grid of switches that a tiny chip scans one column at a time, cleans up, and reports as a key code.
- **Visual style preset:** reference-cinematic-technical
- **Brand profile:** default
- **Presenter:** `host` (user-supplied character sheet, `public/characters/host/`)
- **Voice:** kokoro af_heart @1.1 (local, free)
- **Constraints / do-not-say:** no scan-rate, debounce-time or latency numbers (sources give none we can verify); the only number used is the 8×8 = 64 keys / 16 wires example from the source; contact switches only (capacitive / optical / Hall-effect keyboards are out of scope and not claimed); no brand or product names.
- **Call to action:** none (explainer).
