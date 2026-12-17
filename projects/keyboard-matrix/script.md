# Script — How your keyboard knows which key you pressed

<!-- Narration only below. Paragraph breaks become short pauses. Visual notes live in storyboard.json. -->

Press a key, and your keyboard has to work out which one you hit. It finds it on a grid.

Under the key, two contacts touch and close a circuit.

Wiring every key on its own would take a thick bundle of wires. So the switches sit where rows and columns cross. Sixteen wires can cover sixty-four keys.

A tiny chip sends a signal down one column at a time, and reads every row at once. When a row lights up, that crossing is your key.

But the contacts bounce, flickering on and off before they settle. So the chip waits for a steady signal, or one tap could type several letters.

Press three keys at the corners of a square, and current can sneak around to the fourth. That's a ghost key. A diode at each switch blocks the detour.

Then the chip sends a code for that key over USB, and your computer shows the letter.

All of that happens so fast, you never notice.
