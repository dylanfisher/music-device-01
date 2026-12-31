# Visor synth: handoff for a new chat

The owner is a hobbyist, new to 3D printing, soldering and electronics. Use plain language and ready-made parts where possible. Metric in files; inches are welcome in answers.

## What it is
Raspberry Pi 5 synth computer: 128 lit pads (16 x 8), eight endless push knobs, one 8.8 inch wide touch screen, four assignable front buttons each with a tiny screen. No speakers in this version. Case 250 x 237 x 98 mm.

## Where things live
This folder is the source for everything. The owner stopped using artifact pages on 29 December 2026, so don't publish or update them.
- Build guide: Build guide/Visor build guide.html
- Wiring in 3D and the first synth rendering: 3D views/
- Patches: Patches/ (start with its README.md). All 13 patches use one format, with one live preview, a checker, rehearsals and an MCP server.

## Decisions already made
- Plain bought knobs in one row. One wide screen. No motion sensor. No magnets.
- Every port is on the back wall, so both ends stay flat for optional speakers.
- MIDI over USB. No fuse or split power wires: the pads run from the Pi's fourth USB port, lights held to 10%.
- Top vents run the full width of the back wall: 33 slots, 3 x 12 mm, 7 mm apart, centered. The lower vents stay as they were.
- Front row: every gap is 12.5 mm. Guide style: black-and-white line drawings, mint for new parts.
- Printer advice so far: Bambu P2S Combo, or H2S for bigger builds.
- The owner wants one zip holding everything, kept up to date with each change.

## Not proven yet
- Nothing has been printed, wired or run on real parts.
- Print shrinkage over the full width. The long test strip checks it before the big prints.
- Pad boards' signal voltage must be 3.4 V or less before connecting to the Pi.
- Codec Zero, silicone pads, 1/4 inch jacks, USB and network sockets are still simple boxes, sized from maker drawings or shop pages. No size was found for the power button or for plug bodies.
- Knob plugs pass just above the screen's circuit board; their wires must bend straight down.

## Independent review (29 December 2026)
The review had 19 findings. All were applied except finding 2: the case is modeled on Adafruit 1119 (6 mm tall, round 7.1 mm top), so that button stays and the Omron B3F-4055 name was removed. The back wall is 1.5 mm thick around the headphone jack.
The patches from that time now live in Patches/.

## Hardware fit review (30 December 2026)
Every part on the shopping list was checked against maker sources; results are in Print watch list.html. The screen is 240.5 x 68.0 x 17.6 mm (Waveshare STEP file), not 231.3 x 64.3 x 13.5, so the back section and frame were redrawn (SLOPE 72 to 85.4, knob row 1 mm back). Also fixed: foam ledges moved off the screen's flat circuit, network screw slots, USB openings, small-display windows, switch leg slots, deeper button caps, relief for the knob boards' locating tab, PAD_HOLE 11.0. Earlier files are in Print files/Originals before screen change. All pieces slice in Bambu Studio for a P2S with no supports. The base did not change that day.

## Solder review (31 December 2026)
Solder joints went from 104 to 88. Checked against Adafruit's NeoTrellis and encoder board files and Raspberry Pi's Codec Zero pages.
- Knobs run in two groups of four: 1 to 4 on hub port 5, 5 to 8 on hub port 7. Both groups use 0x36, 0x37, 0x38, 0x3A. The hub has no spare port now.
- The pad boards' INT pads are not bridged. Nothing uses them. All ten places where boards meet are still joined, so one bad joint does not cut off a board.
- The pad board jumper table stayed as it was on purpose. Using A3 and A4 would save three blobs, but puts the addresses out of order.
- Each pad board sits turned half way round (its key 1 is front right), as in the case model. The test program allows for this, and the Pi software must too.
- The silicone has eight pegs per sheet that sit in holes in the pad board. Their length is not published. 36 base posts moved clear of them. The old base is in Print files/Originals before post change.

## Walkthrough review (31 December 2026)
Reviewers walked the guide as a beginner. Changed in the guide, shopping list and test program:
- Pad power: the USB cable and pad cable join with one header pin per wire. 300 mm jumpers lost too much voltage for board 8 (needs 4.5 V). `visor_first_test.py white` lights every pad so it can be measured.
- Screen power: the wires in Waveshare's box are yellow, blue, purple and green. The guide finds 5 V and ground with the meter, from the labelled FAN pins beside the screen's white socket.
- Left and right always mean as you sit and play.
- Everything is tested again before the deck goes on and before the back is lowered. Every sound socket has a test.
- The test program names missing knobs and small screens, and says when the hub does not answer.
- The checks for all of this are in Checks/. Start with its README.md.

## Next step offered, not started
Make the small test prints, then follow Checks/visor/notes/first-tests.md as the real parts arrive. Someone who works with electronics should look at the wiring before power goes on.
The software for the Pi has not been written. Patches/core and Patches/patches have no browser code, so they are meant to move there. The pads, knobs, screens and sound still need a Pi version.

## Source files
- visor_case.py: the case (CadQuery). Writes STL and STEP to out/.
- clash.py, drop.py, plugs.py, over.py: fit, assembly, plug and overhang checks. drop.py can take a few lift heights, to run in parts.
- realfit.py: the same fit check with the makers' own 3D models. Its first lines say where to download them.
- cables.py, cross.py: cable routes, lengths, collisions.
- view.py, steps.py, prn.py, scale.py: line drawings, written to img/.
- page.py: builds the guide into site/. scene3d.py then mkwire.py: build the wiring page.
- pack.py, pdf.py: refresh the "Visor project" folder and PDF.
- rendering_index.html: the first synth rendering page. Its five patches were ported to Patches/, which replaces it for patch work.
Some scripts use absolute paths under /home/claude/guide and /home/claude/visor; adjust them. Needs cadquery, vtk, trimesh, rtree, pillow, openpyxl, playwright and three.js 0.160.
