# Research — How your keyboard knows which key you pressed

Sources: `sources.json` (s1–s5). Text read on 2026-12-11 from the QMK documentation page and the articles' current wikitext; each claim below appears in the cited source.

| # | Claim (as narrated / shown) | Source | Confidence | Notes |
|---|---|---|---|---|
| 1 | The keyboard has to work out which key was pressed, and does it with a grid | s2, s4 | high | "By scanning these crossings, a keyboard controller can determine which keys are currently pressed" |
| 2 | Under the key, two contacts touch and close a circuit | s1 | high | "a column wire makes contact with a row wire and completes a circuit". Applies to contact switches; capacitive/optical designs exist (s3) and are not covered |
| 3 | One wire per key would be a thick bundle; switches sit where rows and columns cross | s2 | high | "62 wires … an awkwardly thick bundle of wiring"; switch at every intersection |
| 4 | Sixteen wires can cover sixty-four keys | s2 | high | "16 wires arranged in 8 rows and 8 columns can connect 64 keys" |
| 5 | A chip drives one column at a time and reads every row at once; the row that responds marks the key | s1 | high | "send a logical 1 to the columns, one at a time, and read from the rows, all at once". s4 describes the same with X/Y lines (direction is a design choice) |
| 6 | Contacts bounce on and off before settling; one tap could register as several | s3, s4 | high | "make and break contact several times before settling … enough to register multiple keystrokes" |
| 7 | The chip waits for a steady signal (debouncing) | s3 | high | "filtering brief transitions or waiting for the signal to remain stable" — we show the waiting method |
| 8 | Three keys at the corners of a square make the fourth look pressed (ghost key) | s1, s4 | high | QMK 2×2 example; s4 "a fourth 'phantom' key which is the intersection of the X and Y lines of the three keys" |
| 9 | A diode at each switch blocks the detour | s1, s2 | high | "placing a diode after the keyswitch … only allows current to pass through one way" |
| 10 | The chip sends a code for the key over USB; the computer shows the letter | s3, s4, s5 | high | key reports / key codes (scancodes); USB keyboards use USB HID scancodes. The letter mapping on the computer side is simplified to "shows the letter" |
| 11 | It all happens so fast you never notice | s2 | high | "This process occurs so quickly that the user is unaware of any delay" |

Accepted simplifications: the grid drawn is small (5×4 / 4×4) for legibility, not a real layout; current flow is drawn as a glow; bounce trace is illustrative (no timings); no scan rates or debounce times are stated.
