# Checks

A checklist for the whole project, from the first plan to the finished device, and the tests behind it. The `kit` folder knows nothing about the Visor, so any hardware project can use it.

**The Visor's checklist is [visor/CHECKLIST.md](visor/CHECKLIST.md).**

## How it works

- **A stage** is a small file of questions, such as `kit/stages/power.toml`. A project picks the stages it needs.
- **An answer** says how we know: a check, a note, or a test on the real thing. It lives in the project's `answers.toml`.
- **A check** is a small program that tests the design. When a file it looks at changes, its result is marked out of date.
- **The level** says how sure the answer is.

| Level | Name | Means |
|---|---|---|
| 0 | Unknown | Nobody has looked, or the check failed |
| 1 | Reasoned | Thought through or read about |
| 2 | Calculated | Worked out or simulated |
| 3 | Cross-checked | Agrees with the maker's own files, or with the real program code |
| 4 | Tried | Tested on the real part |
| 5 | Proven | Tested in the finished device, over time |

A computer check can't give more than level 3. Levels 4 and 5 need a date, a name and what was measured. There is no average, because one weak answer can sink a project and an average would hide it.

## Use it

Use Python 3.12. Newer versions can fail: on 3.15, pip installs an old CadQuery that does not start.

```sh
cd Checks
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python check.py fetch     # the makers' 3D models, about 100 MB, once
python check.py run       # what changed since last time
```

| Command | What it does |
|---|---|
| `check.py run` | Runs checks that are new or out of date, then rewrites the checklist |
| `check.py run fit` | Runs the checks whose name starts with `fit` |
| `check.py run --all` | Runs everything |
| `check.py prove` | Plants known mistakes in a temporary copy, and sees that the checks catch them |
| `check.py report` | Rewrites the checklist only |
| `check.py sign power.fault` | Says a hand-written answer still holds after its files changed |
| `check.py new lamp` | Starts another project |
| `python -m pytest kit` | Tests the kit itself |

Slicing needs Bambu Studio on a Mac. Comparing the PDF needs `pdftotext`, which comes with Poppler. The Mac's own `python3` can be too old; [python.org](https://www.python.org) and Homebrew (`brew install python@3.12`) have 3.12.

## When you test a real part

Add what you did to `answers.toml`, then run `check.py report`:

```toml
[data-lines]
real-signal = { level = 4, tried = { date = 2027-02-14, by = "Sam", what = "1,000 scans with all eight boards, no misses" } }
```

## When you add a device to the Visor

1. **Say what it is, in `visor/design.toml`.** This is a light sensor that plugs into the analog board, on hub port 6:

   ```toml
   [parts.light]
   buy = "Light sensor, 1234"  # its line on the shopping list
   called = "light"            # what the scan calls it
   plugs_into = "analog"
   supply = [3.0, 5.5]         # volts it accepts
   drives = 3.3                # volts it puts on the data line
   ma = [1, 3]                 # current: likely, and high
   pullups = [10000]           # resistors on each data line
   ```

   Then add `light = 0x23` to port 6 under `[[bus]]`, and its cable to `[cables]`. If it has wires of its own to the Pi, add a `[[wire]]` for each. All eight hub ports are in use, so a new device plugs into the last board of a chain, and needs a number no other part on that port has.
2. **Run `check.py run`.** It finds pin and number clashes, wrong voltages, too much current and overloaded data lines. Then it fails for each of the places below, until they agree with the design.
3. **Add it to the papers:** the shopping list, the guide's parts list and hub table, and `HUB` in both copies of the test program and in the guide. Then export the PDF again.
4. **Add its cable** to `For a new chat/source/cables.py`, named like the others: `Analog board to light`.
5. **If it goes in the case,** add its shape to `bought()` in both copies of `visor_case.py`. **No check notices if you forget this.**
6. **If the test program does more than scan for it,** give it a pretend board in `Rig` in `visor/checks_software.py`. Until then it only answers when called.

## Start another project

Copy `check.py`, `requirements.txt`, `.gitignore` and `kit` into a `Checks` folder in the other project. In `requirements.txt`, remove the groups you don't need, then install as in "Use it" above. Run `python check.py new lamp`. It makes a small working example, with one sensor on a Raspberry Pi 5. Then:

1. In `project.toml`, choose stages and name the files your checks look at.
2. Describe your parts and wires in `design.toml`. The start of `kit/wiring.py` explains every word, with examples for a separate power supply and for parts that plug into each other. It also shows how to add the pins of another controller.
3. Add checks to `checks_basic.py`, or to more files named `checks_something.py`. The start of `kit/runner.py` shows how. With I2C parts, add one that uses `wiring.lines`, as `lines-hub` does in `visor/checks_electric.py`.
4. Answer the questions in `answers.toml`. Anything you leave out shows up as open.
5. Plant a few mistakes with `[[mistake]]`, so you know the checks can fail.

**To add a question,** use `[[extra]]` in `project.toml`. **To change a stage or make a new one,** put a copy in a `stages` folder next to your `project.toml`. It is used instead of the one in the kit.

## What is in the kit

| File | What it does |
|---|---|
| `electric.py` | Voltage loss in cables and boards, I2C line strength and speed, heat through vents |
| `wiring.py` | Pins, voltages, grounds, I2C numbers, currents and data lines, all from `design.toml` |
| `simbus.py` | A pretend I2C bus, to run a real Python program without hardware. It has Adafruit's knob and pad boards, a hub and a small screen. Other boards need a small class of their own |
| `shapes.py` | Overlaps between 3D shapes, and how well boards are held up |
| `prints.py` | Print files: holes, overhangs, slicing, and whether they match the script |
| `runner.py`, `checklist.py`, `prove.py`, `project.py` | Running, scoring, planted mistakes, and project files |
