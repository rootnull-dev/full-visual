# Research — How noise-canceling headphones work

Sources: `sources.json` (s1, s2). Text was read from the articles' current wikitext on 2026-12-11; each claim below appears in the cited article.

| # | Claim (as narrated / shown) | Source | Confidence | Notes |
|---|---|---|---|---|
| 1 | Headphones use a microphone to listen to outside sound in order to cancel it (hook) | s2 | high | "uses microphones … to detect surrounding sound and produce an inverse waveform" |
| 2 | A microphone on the outside of the earcup hears the noise before it reaches the ear | s2 | high | feedforward: "outside of the earcups to monitor environmental noise before it reaches the ear" |
| 3 | A chip produces the inverted wave and the speaker plays it | s1, s2 | high | inverse waveform / antiphase; DSP + amplifier + driver |
| 4 | When the waves meet, peaks fill valleys and they cancel | s1 | high | destructive interference; visuals show ideal cancellation (simplification) |
| 5 | A second microphone inside the cup hears what's left so the system can correct itself | s2 | medium-high | feedback mic "inside the earcup to analyze sound reaching the listener"; "correct itself" is our plain-language description of using that measurement; hybrid = both mics |
| 6 | Works best on steady, low sounds like engines and train rumble | s1, s2 | high | s2 lists aircraft engines and train rumble; s1: cyclic engine noise is easier |
| 7 | High-pitched noise has waves too short to cancel reliably | s1, s2 | high | shorter wavelength makes cancellation impractical at the headphone |
| 8 | Padding blocks the high sounds instead | s1, s2 | high | passive isolation via earcup padding; passive more effective at higher frequencies |

Accepted simplifications: perfect cancellation is drawn for clarity; transfer-function / latency details omitted; no numbers are given.
