# First tests with real parts

In this order. Each one is cheap, and settles something the computer can't.

| Test | Before | Good result | Checklist items it settles |
|---|---|---|---|
| Print the fit test and long test | Printing the case | Parts go in without force, and the strip is 248 to 250 mm | `printing.shrink`, `printing.test-piece` |
| Run the screen alone from pin 4, at full brightness, with a USB power meter between the supply and the Pi. Take away the reading without the screen | Closing the case | Under 1.2 A | `power.measured` |
| Hub, one knob board and one pad board, before any soldering | Soldering | `scan` finds all three | part of `first-power.one-by-one` |
| Voltage on each pad board's data pins | Its data wires touch the Pi | 3.0 to 3.4 V | `data-lines.levels` |
| All eight pad boards joined: run the scan 1,000 times | Closing the case | No misses | `data-lines.real-signal` |
| `visor_first_test.py white`, all pads white at 10%: voltage between VIN and GND on board 8 | Closing the case | 4.5 V or more | `power.drop` |
| Everything on for an hour, case closed | Everyday use | Below 80 C, `get_throttled` says `0x0` | `heat.measured` |

If the scan misses boards once all eight are joined, try five or fewer first. That tells you whether the data line is overloaded or a joint is bad.
