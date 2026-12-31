# The test program on pretend boards

`checks_software.py` runs the real test program with Adafruit's real libraries. Only the wires and boards are pretend. Each check starts fresh.

- **Pads:** all 128 are pressed in turn. Where each key lies is traced through the wires in Adafruit's board file, and the way the case holds the board. All report the right place.
- **Knobs, small screens, buttons:** each one is found and has the right name.
- **Lights:** with all pads pressed, the brightest color byte sent is 16 of 255.
- **Faults:** the scan names every missing part, and says when the hub does not answer. With a part missing or a stuck line, the other tests stop with a message. They never hang.

## Worth improving

A pad press takes 65 ms on average to be seen, and up to 78 ms. That is fine for a test and too slow to play. It comes from pauses in Adafruit's library. Without them, all pads can be read in about 8 ms at the same line speed, so the synth program should read the boards itself. INT is not needed for that.

What this can't show: noise, weak joints, and mistakes in the boards' own chips.
