# Power and data lines

Worked out from `design.toml` by `checks_electric.py`. Numbers marked "estimate" there have no published source.

The numbers are in [the checklist](../CHECKLIST.md#every-check), next to each check, so they are always from the last run. This note says what they mean.

## Power

| What | Check | What it means |
|---|---|---|
| Pads | `power-usb` | Fine at the 12% limit. At full white they want five times what the USB ports give, so the program must never allow it |
| Whole synth | `power-supply` | Fits the 5 A supply, unless every estimate is at its high end and the USB sockets on the back are fully used |
| Pi's 3.3 V pin | `power-3v3` | Fine with the knob lights off. Later software should keep them off or dim |
| Farthest pad board | `power-pads-voltage` | Just enough, on paper. Its light chip needs 4.5 V |

The voltage is the one to watch. The guide first joined the USB cable and the pad cable with 300 mm jumper wires, and that took board 8 below 4.5 V. Since 31 December 2026 one header pin on each wire does the job. The margin is still small, so the guide has you measure it: `visor_first_test.py white` lights every pad at the level the program really uses. The likely result of too little voltage is wrong colors or flicker, not damage.

It is the worst case: all 128 pads white at once, 20 mA for each color, and a guess for the wire size (28 AWG). Pressing every pad in the test program draws about half as much.

The hub has a small switch that picks where its ports get their power: straight from the input, or from its own 3.3 V regulator. Fed with 3.3 V, the input position (V+) loses less, so the guide asks for that one. Both are safe.

Not known: the screen's current (Waveshare gives none), and how much the Pi 5 can give on its 3.3 V pin.

## Data lines

Each pad board has two 10k pull-up resistors on each data line, one on either side of its voltage shifter. When the line goes low both count, so eight boards together pull hard (`lines-pads`). The I2C standard only asks chips to manage 3 mA, which is five boards.

This doesn't mean it fails. Adafruit says up to 32 of these boards can be joined, and chips usually pull harder than the standard asks. It means the standard no longer promises it. The datasheet for the pad chip (SAMD09) could not be downloaded, so its real limit is not checked.

**If all eight don't work together:** on up to seven boards, the two resistors on the cable side of the voltage shifter (R6 and R8 in Adafruit's file) can be taken off. That brings the line down to about 2.6 mA. Don't cut the "Vi2c" link instead: that leaves those two resistors joined to each other, and links SDA to SCL.

Splitting the knobs into two groups helped here too. Each group stays inside the standard (`lines-hub`), and eight knobs on one port would not.
