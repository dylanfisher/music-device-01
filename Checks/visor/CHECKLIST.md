# Visor: checklist

Made by `check.py`. Change `answers.toml`, not this file.

A project is only as sure as its weakest answer, so there is no average score here. Each step says what still stands in its way.

## Can we go ahead?

| Before this step | Ready | Still to do |
|---|---|---|
| Ordering parts | 10 of 18 | `plan.outside-eye`, `parts.sizes`, `parts.ratings`, `power.budget`, `power.drop`, `data-lines.levels`, `data-lines.strength`, `data-lines.speed` |
| Printing the case | 8 of 12 | `case-fit.plugs`, `printing.shrink`, `printing.test-piece`, `assembly.reach`; 8 from earlier steps |
| Soldering | 6 of 8 | `parts.arrived`, `soldering.direction`; 12 from earlier steps |
| First power-on | 1 of 5 | `power.fault`, `wiring.plug-in`, `soldering.joints`, `first-power.shorts`; 14 from earlier steps |
| Closing the case | 0 of 7 | `power.measured`, `data-lines.real-signal`, `case-fit.real-fit`, `software.setup`, `assembly.steps`, `first-power.one-by-one`, `first-power.cool`; 18 from earlier steps |
| Everyday use | 0 of 4 | `heat.measured`, `finished.all-tests`, `finished.long-run`, `finished.knocks`; 25 from earlier steps |

## Next

The first things to do. Numbers in brackets are the level it has now and the level it needs.

1. **Has someone who did not design it looked it over?** `plan.outside-eye` (1 of 2). Ask a person who knows the field, or run reviews with fresh eyes. Keep their findings and what you did about them.
1. **Does every part have a size from its maker?** `parts.sizes` (2 of 3). Use the maker drawing or 3D model. List the parts that have none.
1. **Are voltage and current limits known for every part?** `parts.ratings` (1 of 2). Read the datasheet. Write down unknown limits as unknown.
1. **Is there enough current for everything at once, with room to spare?** `power.budget` (has a concern). if every estimate is at its high end and the USB sockets are fully used, the total is 5.5 A of 5.0 A. The screen is the biggest unknown: measure it
1. **Does the farthest part still get enough voltage?** `power.drop` (has a concern). if the USB port sinks to its lowest allowed 4.75 V, board 8 gets 4.28 V and its light chip is only promised to work from 4.5 V. Real ports usually stay near 5 V: measure it at board 8

Write what you find in `answers.toml`, then run `python check.py run`. For example, for `plan.outside-eye`:

```toml
[plan]
outside-eye = { level = 2, note = "how you know" }
```

Out of date means something changed since. For a check, use `python check.py run`. For your own answer, read it again, then use `python check.py sign` with its name. A concern stays until it is fixed, or until the owner accepts it with `accepted = [{ concern = "words from it", why = "why it is fine" }]`.

## How sure is each answer?

| Level | Name | Means |
|---|---|---|
| 0 | Unknown | Nobody has looked, or the check failed. |
| 1 | Reasoned | Thought through or read about. No numbers. |
| 2 | Calculated | Worked out or simulated, using published or estimated numbers. |
| 3 | Cross-checked | Agrees with the maker's own files, or with the real program code. |
| 4 | Tried | Tested on the real part. |
| 5 | Proven | Tested in the finished device, over time. |

## The plan

| | Question | Level | Wanted | State | How we know |
|---|---|---|---|---|---|
| ✓ | **Is it written down what the finished thing must do?** `plan.purpose` | 1 Reasoned | 1 | ok | README.md and HANDOFF.md say what it does and what it leaves out. |
| ✓ | **Are the riskiest unknowns listed, with a cheap way to test each?** `plan.unknowns` | 1 Reasoned | 1 | ok | Eight data-line boards joined together, the screen's current, and print shrinkage are the big three. Each has a cheap test.<br>[Full note](notes/first-tests.md) |
|  | **Has someone who did not design it looked it over?** `plan.outside-eye` | 1 Reasoned | 2 | not sure enough yet | Two rounds of AI review with fresh eyes. Nobody who works with electronics has looked at it yet, and that should happen before power goes on.<br>[Full note](notes/reviews.md) |

## Parts

| | Question | Level | Wanted | State | How we know |
|---|---|---|---|---|---|
|  | **Does every part have a size from its maker?** `parts.sizes` | 2 Calculated | 3 | not sure enough yet | Maker models for the screen, Pi, pad boards, knobs, small screens, buttons, hub, analog board and headphone jack. None for the power button, the plugs, or heights on the Codec Zero.<br>Checked by `fit-maker-models` (1586 pairs of shapes, 9 overlaps that belong there) |
|  | **Are voltage and current limits known for every part?** `parts.ratings` | 1 Reasoned | 2 | not sure enough yet | Known for most chips. No published figure for the screen's current, the Pi 5's 3.3 V pin, or the pad chip's pull strength.<br>[Full note](notes/electrical.md) |
| ✓ | **Can every part be bought, and is there a plan for the scarce ones?** `parts.stock` | 1 Reasoned | 1 | ok | Shop pages were read on 28 December 2026. The pad boards are the scarce part, so they come first. |
| ✓ | **Does the shopping list match the design, counts included?** `parts.list` | 3 Cross-checked | 2 | ok | Checked by `papers-parts` (29 parts, 8 kinds to buy); `papers-counts` (88 joints, $732.84, 37 lines on the list) |
|  | **Is each part that arrived the one the design expects?** `parts.arrived` | 0 Unknown | 4 | open | To do: Measure it, compare the part number, and look at it before the return window ends. |

## Power

| | Question | Level | Wanted | State | How we know |
|---|---|---|---|---|---|
|  | **Is there enough current for everything at once, with room to spare?** `power.budget` | 2 Calculated | 2 | concern | if every estimate is at its high end and the USB sockets are fully used, the total is 5.5 A of 5.0 A. The screen is the biggest unknown: measure it; with all nine knob lights at full white it would be 665 mA. Raspberry Pi gives no limit for this pin on the Pi 5, so later software should keep those lights off or dim<br>Checked by `power-usb`; `power-supply`; `power-3v3`<br>[Full note](notes/electrical.md) |
|  | **Does the farthest part still get enough voltage?** `power.drop` | 2 Calculated | 2 | concern | if the USB port sinks to its lowest allowed 4.75 V, board 8 gets 4.28 V and its light chip is only promised to work from 4.5 V. Real ports usually stay near 5 V: measure it at board 8<br>Checked by `power-pads-voltage`<br>[Full note](notes/electrical.md) |
|  | **What limits the current if something shorts?** `power.fault` | 1 Reasoned | 2 | not sure enough yet | The Pi limits its USB ports to 1.6 A together, and the supply stops at 5 A. The screen's wires on pin 4 have no smaller limit of their own. |
|  | **Does the real current match the sum?** `power.measured` | 0 Unknown | 4 | open | To do: Measure with a USB power meter or multimeter, idle and at the brightest and loudest setting. |

## Data lines (I2C)

| | Question | Level | Wanted | State | How we know |
|---|---|---|---|---|---|
| ✓ | **Can every part be told apart?** `data-lines.addresses` | 2 Calculated | 2 | ok | Checked by `wiring-pins` (28 wires, 29 parts, 3 data lines) |
|  | **Does no pin ever see more voltage than it allows?** `data-lines.levels` | 1 Reasoned | 2 | out of date | Adafruit's board file and photo show the pad boards' pull-ups joined to 3 V. Solder job 2 measures every board before its data wires touch the Pi.<br>design, guide changed since it was signed |
|  | **Are the pull-up resistors within the limits, all added together?** `data-lines.strength` | 2 Calculated | 2 | concern | pads: the pull-up resistors make 625 ohm together. A chip must pull 4.6 mA to make a clean low, and the standard only promises 3 mA. Up to 5 boards are inside the standard. Adafruit says 32 boards can be joined, so it will probably work, but test with all eight joined before closing the case<br>Checked by `lines-pads`; `lines-hub`<br>[Full note](notes/electrical.md#data-lines) |
|  | **Is the line fast enough for what the program needs?** `data-lines.speed` | 2 Calculated | 2 | concern | a press waits 65 ms on average and up to 78 ms. That is fine for a test and too slow for playing. Most of it is pauses in the library, so the synth program needs its own faster reading<br>Checked by `program-speed`<br>[Full note](notes/software.md) |
|  | **Do the lines work with every part connected?** `data-lines.real-signal` | 0 Unknown | 4 | open | To do: Scan 1,000 times without a miss. If you can, look at the signal with an oscilloscope. |

## Wiring

| | Question | Level | Wanted | State | How we know |
|---|---|---|---|---|---|
| ✓ | **Is every wire on a pin that can do its job, with no pin used twice?** `wiring.pins` | 2 Calculated | 2 | ok | Checked by `wiring-pins` (28 wires, 29 parts, 3 data lines) |
| ✓ | **Do the guide, the drawings and the program all use the same pins?** `wiring.same-everywhere` | 3 Cross-checked | 3 | ok | Checked by `papers-pins` (40 pins in the chart, 26 wires in the cable model); `papers-parts` (29 parts, 8 kinds to buy) |
| ✓ | **Does every cable reach, also with the case open?** `wiring.length` | 2 Calculated | 2 | ok | Checked by `fit-cables` (59 cables) |
|  | **Is it clear which way every plug goes, and what a wrong one would do?** `wiring.plug-in` | 1 Reasoned | 2 | not sure enough yet | STEMMA plugs fit one way. The single sockets on the Pi's pins fit anywhere, so those are the ones to check twice: the guide gives a pin number for each. |

## Case and fit

| | Question | Level | Wanted | State | How we know |
|---|---|---|---|---|---|
| ✓ | **Do all the parts fit without touching what they should not?** `case-fit.overlap` | 3 Cross-checked | 3 | ok | The Codec Zero, silicone, large jacks, USB and network sockets are simple shapes.<br>Checked by `fit-maker-models` (1586 pairs of shapes, 9 overlaps that belong there)<br>[Full note](notes/fit-and-print.md) |
|  | **Is there room for plugs and for cables to bend?** `case-fit.plugs` | 2 Calculated | 2 | concern | the wires on the Pi pins pass a post on the back of the screen (16 mm3 of the space set aside for them). They have to be bent beside it, as the watch list says<br>Checked by `fit-plugs`; `fit-shapes`<br>[Full note](notes/fit-and-print.md) |
| ✓ | **Can it be put together in the order the guide says?** `case-fit.order` | 2 Calculated | 2 | ok | Checked by `fit-lower-back` (Nine heights, from 0 to 60 mm. Cables are not part of this test) |
| ✓ | **Are parts that get pressed held up close to where they are pressed?** `case-fit.support` | 2 Calculated | 2 | ok | Places are from the maker's files. The bending is a sum with a guessed press of 8 N.<br>Checked by `fit-pads-held` (51 posts. The pad farthest from one is 14.2 mm away. A hard press (8 N) there bends the board about 0.02 mm) |
|  | **Do the real parts fit the printed pieces?** `case-fit.real-fit` | 0 Unknown | 4 | open | To do: Print a small test piece first. Try every part in its place. |

## 3D printing

| | Question | Level | Wanted | State | How we know |
|---|---|---|---|---|---|
| ✓ | **Is every file closed, one piece, and small enough for the bed?** `printing.mesh` | 3 Cross-checked | 3 | ok | Checked by `print-mesh` |
| ✓ | **Do the print files match the design script as it is now?** `printing.current` | 3 Cross-checked | 3 | ok | Checked by `print-current` |
| ✓ | **Does every file slice, without supports it should not need?** `printing.slices` | 3 Cross-checked | 3 | ok | Checked by `print-slices` (bar: 273 min, 144 g)<br>[Full note](notes/fit-and-print.md) |
|  | **Is shrinkage measured, not guessed?** `printing.shrink` | 0 Unknown | 4 | open | To do: Print a strip as long as the longest part, and measure it. |
|  | **Did a small test piece work before the big print?** `printing.test-piece` | 0 Unknown | 4 | open | To do: Print the tightest spots only: holes, inserts, pegs. |

## Soldering

| | Question | Level | Wanted | State | How we know |
|---|---|---|---|---|---|
| ✓ | **Is every joint needed, and is the count right?** `soldering.count` | 2 Calculated | 2 | ok | 88 joints. design.toml gives the reason for each kind.<br>Checked by `papers-counts` (88 joints, $732.84, 37 lines on the list) |
|  | **Can a beginner tell which way every board goes?** `soldering.direction` | 1 Reasoned | 2 | out of date | Board directions were traced through Adafruit's board file, and the pictures were looked at.<br>guide changed since it was signed |
| ✓ | **Can each step be tested before the next one hides it?** `soldering.undo` | 1 Reasoned | 1 | ok | Each job in the guide ends with a test, and every pad board is tested alone before joining. |
|  | **Did every joint pass its test?** `soldering.joints` | 0 Unknown | 4 | open | To do: Meter on beep: joined where it should be, and silent between neighbours. |

## Software

| | Question | Level | Wanted | State | How we know |
|---|---|---|---|---|---|
| ✓ | **Does the program run from start to end with the real libraries?** `software.runs` | 3 Cross-checked | 3 | ok | The hardware test program only. The synth program for the Pi does not exist yet.<br>Checked by `program-pads` (Boards lie turned in the case. 128 presses, all in the right place); `program-knobs`; `program-screens` (Dots lit on screens 1 to 4: [81, 72, 132, 100]); `program-buttons`; `program-scan`<br>[Full note](notes/software.md) |
| ✓ | **Does each button, light and knob report the right place?** `software.right-place` | 3 Cross-checked | 3 | ok | Checked by `program-pads` (Boards lie turned in the case. 128 presses, all in the right place); `program-knobs`; `program-buttons` |
| ✓ | **Does the program itself keep within the power limits?** `software.safe-limits` | 3 Cross-checked | 3 | ok | Checked by `program-lights` (With all 128 pressed: brightest color byte 16 of 255, lights 281 mA. In the white test: 753 mA) |
| ✓ | **Does it say something useful when a part is missing?** `software.faults` | 3 Cross-checked | 3 | ok | Checked by `program-faults`; `program-scan`<br>[Full note](notes/software.md) |
|  | **Do the setup steps work on a clean computer?** `software.setup` | 0 Unknown | 4 | open | To do: Follow the steps on a fresh card, exactly as written. |

## Heat

| | Question | Level | Wanted | State | How we know |
|---|---|---|---|---|---|
| ✓ | **Is there enough airflow for the heat inside?** `heat.estimate` | 2 Calculated | 2 | ok | Checked by `heat-vents` (Vents: 972 mm2 low, 1188 mm2 high. Air inside about 18 C warmer than the room at 12 W, 28 C at 20 W. Rough: leaves out the fan) |
|  | **Is it cool enough after an hour of hard work in the closed case?** `heat.measured` | 0 Unknown | 4 | open | To do: Log the temperature with everything on. |

## Guide and files

| | Question | Level | Wanted | State | How we know |
|---|---|---|---|---|---|
| ✓ | **Do the guide, lists and files agree with each other?** `papers.agree` | 3 Cross-checked | 3 | ok | Checked by `papers-copies`; `papers-pins` (40 pins in the chart, 26 wires in the cable model); `papers-parts` (29 parts, 8 kinds to buy); `papers-counts` (88 joints, $732.84, 37 lines on the list); `papers-sound` |
| ✓ | **Do the pages open without missing pictures?** `papers.look` | 2 Calculated | 2 | ok | Checked by `papers-pages` (7048 word pairs found in the PDF) |
| ✓ | **Are old versions clearly kept apart from the ones to use?** `papers.old-files` | 1 Reasoned | 1 | ok | Old print files are in folders named Originals, and the README says not to print them. |

## Assembly

| | Question | Level | Wanted | State | How we know |
|---|---|---|---|---|---|
|  | **Has someone followed the guide word for word?** `assembly.steps` | 0 Unknown | 4 | open | To do: Let a person who did not write it read each step out loud and do it. |
|  | **Can every plug and screw be reached when its step comes?** `assembly.reach` | 1 Reasoned | 2 | not sure enough yet | Step 5 says it is the last time the plugs under the pads can be reached, and lists them. |
| ✓ | **Do the screws, inserts and nuts match the holes, counts included?** `assembly.hardware` | 2 Calculated | 2 | ok | Counts match in the steps and the list. Lengths were worked out by hand on 30 December 2026.<br>Checked by `papers-counts` (88 joints, $732.84, 37 lines on the list) |

## First power-on

| | Question | Level | Wanted | State | How we know |
|---|---|---|---|---|---|
|  | **Is there no short between power and ground?** `first-power.shorts` | 0 Unknown | 4 | open | To do: Meter on beep, power off, before the first plug. |
|  | **Did each part work alone on the table before being combined?** `first-power.one-by-one` | 0 Unknown | 4 | open | To do: Add one part at a time and run its test. |
|  | **Does nothing get hot in the first minutes?** `first-power.cool` | 0 Unknown | 4 | open | To do: Stay with it, touch the boards, and pull the plug if one is too hot to hold. |

## Finished device

| | Question | Level | Wanted | State | How we know |
|---|---|---|---|---|---|
|  | **Does every test pass again after the case is closed?** `finished.all-tests` | 0 Unknown | 4 | open | To do: Run the whole test program once more. |
|  | **Has it run for a full day without a fault?** `finished.long-run` | 0 Unknown | 5 | open | To do: Leave it on, with someone nearby, and read the logs. |
|  | **Does it survive being carried, plugged and pressed hard?** `finished.knocks` | 0 Unknown | 5 | open | To do: Carry it, plug every socket ten times, then test again. |

## Every check

| Check | What it tests | Level | Result | Run on |
|---|---|---|---|---|
| `wiring-pins` | Every wire is on a Pi pin that can do its job, and no two parts on a line share a number.<br>28 wires, 29 parts, 3 data lines | 2 | ok | 2026-12-31 |
| `power-usb` | With every pad white at the highest allowed brightness, the USB ports stay within their limit.<br>At 10%: pads 976 mA, fan up to 200 mA, 424 mA left for USB devices<br>At 12%: pads 1130 mA, fan up to 200 mA, 270 mA left for USB devices<br>At full white the pads would want 7.9 A, so the program must hold them down | 2 | ok | 2026-12-31 |
| `power-supply` | Everything at once stays within the 27 W supply.<br>Likely 2.6 A with the pads dark, high 5.1 A with them all lit, before anything is plugged into the back | 2 | concern | 2026-12-31 |
| `power-3v3` | The knobs, small screens and hub don't ask too much of the Pi's 3.3 V pins.<br>About 134 mA likely, 305 mA high, with the knob lights off | 2 | concern | 2026-12-31 |
| `power-pads-voltage` | The pad board farthest from the cable still gets enough voltage.<br>At 12%: board 8 at 4.53 V from a 5.0 V port, 4.47 V if any one join fails, 4.28 V from a 4.75 V port. At 10%: 4.60 V | 2 | concern | 2026-12-31 |
| `lines-pads` | The pad data lines stay within the I2C standard with all eight boards joined.<br>625 ohm, 4.6 mA, 126 ns rise (limit 1000) | 2 | concern | 2026-12-31 |
| `lines-hub` | Every line behind the hub stays within the I2C standard.<br>The busiest is hub port 5 at 2.9 of 3 mA | 2 | ok | 2026-12-31 |
| `heat-vents` | Warm air can leave through the vents fast enough.<br>Vents: 972 mm2 low, 1188 mm2 high. Air inside about 18 C warmer than the room at 12 W, 28 C at 20 W. Rough: leaves out the fan | 2 | ok | 2026-12-31 |
| `fit-shapes` | No two parts overlap, with bought parts drawn as simple shapes.<br>2080 pairs of shapes, 8 overlaps that belong there | 2 | ok | 2026-12-31 |
| `fit-maker-models` | No overlaps when the makers' own 3D models are placed in the case.<br>1586 pairs of shapes, 9 overlaps that belong there | 3 | ok | 2026-12-31 |
| `fit-plugs` | There is room for plug bodies and for the first bend of their cables.<br>3912 pairs | 2 | concern | 2026-12-31 |
| `fit-lower-back` | The back section, with everything in it, can be lowered over the base without hitting anything.<br>Nine heights, from 0 to 60 mm. Cables are not part of this test | 2 | ok | 2026-12-31 |
| `fit-cables` | Every cable reaches, closed and with the back set behind, and goes through nothing solid.<br>59 cables | 2 | ok | 2026-12-31 |
| `fit-pads-held` | The base posts hold the pad boards well, and stay clear of the silicone's pegs and of every chip.<br>51 posts. The pad farthest from one is 14.2 mm away. A hard press (8 N) there bends the board about 0.02 mm | 3 | ok | 2026-12-31 |
| `papers-copies` | Files kept in two places are the same, and the guide shows the program and settings that are in the Software folder. | 3 | ok | 2026-12-31 |
| `papers-pins` | The guide's pin chart, its steps, the cable model, the program and the Pi settings all match design.toml.<br>40 pins in the chart, 26 wires in the cable model | 3 | ok | 2026-12-31 |
| `papers-sound` | The jack wires go to the same Codec Zero pins in the design, the cable model and the guide's drawing. | 3 | ok | 2026-12-31 |
| `papers-parts` | Every part in the design is on the shopping list, in the guide's parts list and hub table, and in the scan of the test program.<br>29 parts, 8 kinds to buy | 3 | ok | 2026-12-31 |
| `papers-counts` | Solder joints, cables, prices and screws are the same in the guide, the shopping list and the design.<br>88 joints, $732.84, 37 lines on the list | 3 | ok | 2026-12-31 |
| `papers-pages` | The pages have all their pictures, their links inside the page work, and the PDF holds the same text.<br>7048 word pairs found in the PDF | 2 | ok | 2026-12-31 |
| `print-mesh` | Every print file is closed, in one piece, fits the bed, and has no new overhangs. | 3 | ok | 2026-12-31 |
| `print-current` | The print files are what the case script makes today, down to 0.1 mm. | 3 | ok | 2026-12-31 |
| `print-slices` | Every piece slices in Bambu Studio for a P2S with the guide's settings, and takes as long as the watch list says.<br>bar: 273 min, 144 g<br>base: 358 min, 189 g<br>button_bar: 41 min, 14 g<br>button_cap: 17 min, 1 g<br>deck: 213 min, 105 g<br>fit_test: 27 min, 7 g<br>frame: 51 min, 26 g<br>long_test: 27 min, 8 g<br>497 g in all | 3 | ok | 2026-12-31 |
| `program-pads` | All 128 pads light up and report the right place, allowing for how the boards lie in the case.<br>Boards lie turned in the case. 128 presses, all in the right place | 3 | ok | 2026-12-31 |
| `program-lights` | The light bytes the program really sends stay within the power limit.<br>With all 128 pressed: brightest color byte 16 of 255, lights 281 mA. In the white test: 753 mA | 3 | ok | 2026-12-31 |
| `program-knobs` | All nine knobs are found, and each turn and push is reported under the right name. | 3 | ok | 2026-12-31 |
| `program-screens` | Each small screen gets a picture.<br>Dots lit on screens 1 to 4: [81, 72, 132, 100] | 3 | ok | 2026-12-31 |
| `program-buttons` | Each front button is on the GPIO that its wire goes to. | 3 | ok | 2026-12-31 |
| `program-scan` | The scan lists every part, and its answer shows which one is missing or has the wrong number. | 3 | ok | 2026-12-31 |
| `program-faults` | When a part is missing or its line is stuck, a test stops with an error instead of hanging or pretending. | 3 | ok | 2026-12-31 |
| `program-speed` | How long a press waits before the program sees it, on a line this slow.<br>Without the pauses, one look at all 128 pads takes about 8 ms and repainting all lights about 48 ms. So leaving INT unsoldered does not stop the pads from being quick | 2 | concern | 2026-12-31 |
