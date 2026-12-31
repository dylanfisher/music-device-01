# Reviews

Each reviewer started with no knowledge of earlier work, and had their own copy of the project to break.

## Round one

**The checks themselves.** The reviewer broke things on purpose to see which checks still said ok. Sixteen gaps. Examples: the pad check did not notice a press lighting the wrong pad, the button check ignored a missing pull-up, changed maker files were still trusted, and a standing failure was not counted. All fixed. Most now have a planted mistake or a test, so they can't come back unnoticed.

**The electronics.** No wiring mistake that would damage a part. One wrong sum of ours: the pad power path left out the 300 mm jumpers. With them, the farthest pad board can get less than the 4.5 V its light chip needs. The guide now uses header pins instead. Also corrected: resistor counts for the hub and small screens, and a sentence about how much current the pad test draws. New check: the jack wires.

**Reuse.** The reviewer set up a desk lamp project from the README. Main gap: a part with its own power supply was not checked for voltage or ground. Fixed, along with current being added up by hand, missing explanations, and errors that were hard to understand.

## Round two

**The checks again.** Twelve more gaps, all fixed, each with a planted mistake or a wider test. Examples: a missing hole in a print file went unnoticed, a knob button pulled the wrong way still passed, and the PDF could be older than the guide.

**Building from the guide, step by step.** Nothing in the parts count was wrong. These points are about the guide, the lists or the test program. **All were changed in the guide, shopping list and test program on 31 December 2026,** after the owner agreed. The screen's wires turned out to be yellow, blue, purple and green in Waveshare's photo, so the guide uses the meter and the labelled FAN pins beside the screen's socket.

- The screen's 5 V and ground wires are not told apart. Swapped, they could destroy the screen.
- "From the left" is unclear on parts that are soldered upside down.
- The step that tests one pad board alone runs a scan that stops with an error, because the hub is not connected yet.
- "Every pad lights when pressed" also passes with two boards swapped.
- Nothing is tested again just before the case closes.
- The sound test only covers headphones.
- A stereo cable with a 6.35 mm plug, one with a 3.5 mm plug, headphones and a card reader are used but not listed.

**Reuse, with a plant watering box.** Wrong voltage, missing ground, same number and reused pin were caught. Main gap: a new device could be missing from the guide, the shopping list and the program without any check noticing. Fixed, along with wires left out, parts on no data line, power pins that several wires share, and unclear steps in the README.

## Still not covered

- Nobody who works with electronics has looked at it.
- A new part that is not drawn in the case script is not noticed.
- The real parts. See [first tests](first-tests.md).
