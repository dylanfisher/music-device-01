# Visor

A desktop synth you can build yourself: 128 light-up pads, eight knobs and one very wide touch screen, run by a Raspberry Pi 5 in a 3D-printed case.

![3D rendering of the Visor: a cream case with a 16 by 8 grid of colored pads, a wide screen above them and eight knobs along the top](images/visor.png)

> [!WARNING]
> **Nobody has built this yet.** The case has only been checked on a computer. The wiring and the hardware test program have never run on real parts, and the synth software for the Pi still has to be written. Ask someone who knows electronics to check the design before you power it on.

## What works today

| Part | State |
|---|---|
| Patch preview in the browser | Works: 13 patches with sound, on a 3D Visor you can play |
| Case | Ready for test prints. Fit checked against makers' drawings and 3D models |
| Build guide, wiring and shopping list | Written, not tried |
| Hardware test program | Written, not run on real parts |
| Synth software for the Pi | Not started |

## Try it without building anything

You need [Node.js](https://nodejs.org). It has been tested with version 24.

```sh
cd Patches
npm install
npm start
```

This opens the Visor at `http://localhost:4848`. Click the page once so that the browser allows sound.

The [patches README](Patches/README.md) explains how to write your own patch, and how to let Claude play the synth through the included MCP server.

## The hardware

![Line drawing of the finished Visor, seen from the front left](Build%20guide/img/front.png)

- Raspberry Pi 5 with a Codec Zero sound board
- 16 × 8 grid of lit silicone pads
- Eight endless knobs that you can also push, plus a volume knob
- 8.8 inch wide touch screen
- Four front buttons, each with its own tiny screen
- On the back: USB, network, HDMI, 1/4 inch jacks and headphones. MIDI goes over USB
- Case: 250 × 237 × 98 mm, without knobs and feet

Parts and plastic cost about $700 before tax and shipping. There are about 100 solder points.

![Line drawing of the inside of the Visor](Build%20guide/img/inside.png)

## Build one

GitHub shows HTML files as code, so download or clone the project and open them in a browser.

1. Read the **build guide**: `Build guide/Visor build guide.html`, or the [PDF](Visor%20build%20guide.pdf).
2. Order from the [shopping list](Visor%20shopping%20list.xlsx).
3. Read `Print watch list.html`. It has a fit result for every part and lists what to be careful with.
4. Print [`visor_fit_test.stl`](Print%20files/visor_fit_test.stl) and [`visor_long_test.stl`](Print%20files/visor_long_test.stl), and try your parts in them before the big prints.
5. Print the rest: one of each piece, and four of `visor_button_cap`. Use PETG on a printer with a usable bed of 256 × 256 mm. No supports are needed.
6. Solder, test on the bench, then assemble, following the guide.

## What is in here

| Folder or file | What it is |
|---|---|
| [`Build guide/`](Build%20guide) | Parts, printing, wiring, soldering, tests and assembly pictures |
| [`3D views/`](3D%20views) | Every cable in 3D, and a rendering of the synth |
| [`Print files/`](Print%20files) | STL files to print, STEP files for CAD, and the script that makes them. The "Originals" folders hold old versions: don't print those |
| [`Software/`](Software) | Pi settings, installer and hardware test program |
| [`Patches/`](Patches) | The patches and the browser preview |
| [`For a new chat/`](For%20a%20new%20chat) | Project notes, and the scripts behind the case, checks and guide |

## Change the case

The case is one Python script, made with [CadQuery](https://github.com/CadQuery/cadquery). The sizes you are most likely to change are at the top.

```sh
pip install cadquery
cd "Print files"
python visor_case.py
```

The new STL and STEP files are written to `out/`.
