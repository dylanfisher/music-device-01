# Visor patches

Write a patch, see it on the 3D Visor, play it, and let Claude play it too.

```
npm install      once
npm start        runs the Visor and opens the page at http://localhost:4848
npm run check    tries out every patch and lists mistakes (npm run check -- tide for one)
npm test         tests the whole thing
```

## How it fits together

One program, the **device**, holds the clock, the knobs and the current patch. The page and the MCP both talk to that same device, so what Claude plays is what you see and hear.

| Folder | What it is |
|---|---|
| `patches/` | One file per patch. Adding a file adds the patch |
| `core/` | The device, the drawing and music helpers, and the checker. No browser code |
| `web/` | The page, the 3D model and the sound engine |
| `server/` | The live device, the MCP, and rehearsals |
| `sessions/` | Saved work. `_last.json` is written automatically |
| `renders/` | WAV files made by rehearsals |

## Write a patch

1. Copy `patches/_template.js` to `patches/yourname.js`, and change `id` and `order`.
2. Keep the page open and save. The file is tried out first; if it passes, the live device swaps it in and keeps your knobs and pattern. If not, the page says what is wrong and the old version keeps playing.

A patch only imports from `../core/kit.js`. `make(dev)` returns one object:

| Part | What it does |
|---|---|
| `knobs` | Exactly 8: `{ name, value, show(v), help, push: { label, run } }`. `value` is 0 to 1. `push` is optional. `name`, `help` and `label` can be text, or a function that returns text |
| `buttons` | Up to three jobs of its own, `a`, `b` and `c`: `{ label, run, help, lit }`. `lit` is optional |
| `layout` | What front buttons 1 to 4 do: `a b c shift patch back play rec clear fresh dice fast keep` |
| `save` | Names of the fields that hold the player's work. Plain lists, numbers and text, or recorded audio |

The device calls these when they exist. Only `pad` and `screen` are required. Pads count from 0 here: `x` 0 to 15, left to right, and `y` 0 to 7, back to front.

`hears` is optional, and says what to do when another patch sends a message. See "Patches that play together".

| Hook | When |
|---|---|
| `init()` | First use, and whenever someone asks for a new pattern |
| `restore()` | After saved fields were put back. Rebuild anything worked out from them |
| `step()` | Every sixteenth note. `dev.tick` counts them from 0 |
| `frame(dt)` | 60 times a second, also while paused |
| `swing()` | Return 0 to 0.9 to delay every second step |
| `press(x, y)`, `release(x, y)` | A finger lands or lifts |
| `slide(x, y, fromX, fromY)` | A finger moves to another pad without lifting |
| `touch(u, v, first)`, `untouch()` | The wide screen. `u` is 0 to 16 across, `v` is 0 to 1 down |
| `knob(i)` | A knob was turned. `K[i]` is already new |
| `midiIn(m)` | `{ type: 'on' \| 'off' \| 'cc', note, velocity, cc, value, channel }` |
| `leave()` | Another patch was chosen. Held sounds are ended for you |
| `pad(x, y)` | Return a color, or `null` for unlit. Don't change anything here |
| `screen(c)` | Draw 1920 x 372 pixels with ordinary canvas calls. The device adds knob names below. Don't change anything here |

`dev` is everything the patch can use:

| | |
|---|---|
| Time | `tick`, `phase` (0 to 1 inside a step), `now` (stops when paused), `real` (never stops), `run`, `bpm`, `tickSec()`, `restart()` |
| Knobs | `K[0]` to `K[7]`, `setKnob(i, v)` |
| Chance | `random()`, `rnd(a, b)`, `pick(list)`. Never `Math.random()`, or rehearsals can't be repeated |
| Notes that end | `tone({ f, v, a, h, d, type, cut, cut0, q, pan, t })`, `noise({ ... })` |
| Notes that hold | `const n = voice({ f, v, type, cut, ... })`, then `n.set({ f, v, cut }, glide)` and `n.off(release)` |
| Recordings | `buffer(name, rate, [left, right])`, `sample(name, { offset, slice, rate, rev, ... })`, `capture(seconds)` for the stereo input, or `null` when nothing is connected |
| Whole patch | `fx({ wet, time, feedback, drive, driveCut })` |

| Other patches | `send(name, data)`, `other(id)`. See below |

In sounds, `f` is Hz, `v` is loudness, `a` `h` `d` are the seconds to rise, hold and fade, `cut` is the filter in Hz, `cut0` where the filter starts, and `t` a delay in seconds.

## Patches that play together

Give a front button the job **Keep on** (`keep`), or press Keep on on the page. That patch then keeps playing when you go to another one. Up to 3 can be kept on behind the one in front. They share the clock and tempo, and each has its own swing, volume, echo and overdrive. The pads, knobs and screen belong to the patch in front.

There is no central list of connections. Every patch decides for itself what it tells, who it listens to and what it does about it. There are two ways:

**Tell and listen.** The sender doesn't know or care who is listening.

```js
// in backbeat.js
dev.send('kick', { v: 0.9 });

// in tide.js, next to knobs and save
hears: {
  'backbeat.kick': (m, info) => me.drop(3, 6), // m is the data, info is { from, name }
  '*.chord': m => me.tune(m.notes),            // from any patch
},
```

**Play it directly.** This works on any patch, also one that was never written for it.

```js
const tide = dev.other('tide');
if (tide.on) tide.tap(4, 2);  // also knob(i, 0 to 1), push(i) and midi({ type, note, velocity })
```

- Only running patches send and hear. If the other one is missing or stopped, nothing happens.
- A message arrives at the same moment it was sent, so a chord lands exactly on the kick. A message sent while answering another one arrives a step later, so two patches that answer each other make a rhythm and not an endless loop.
- Send plain data: numbers, text and lists. Each listener gets its own copy.
- `dev.restart()` only moves the patch that calls it.
- `npm run check` also plays a patch next to each one it names in `hears`, and says so if a message never came.
- To try it: `visor_rehearse` with `patch: "tide", with: ["backbeat"]`. It also lists the messages and who heard them.

Backbeat tells `kick`, `snare`, `hat`, `clap`, `tom`, `block`, `shaker` and `bell`, each with its loudness `v`. Tide drops a stone on loud kicks and snares.

## Use it from Claude

`.mcp.json` in the project folder registers the MCP. Start a new Claude Code session there and approve `visor`. It starts the device by itself if needed.

| Tool | Use |
|---|---|
| `visor_do` | Play the live device: tap, hold, slide, turn, push, touch, change patch |
| `visor_look` | A picture of the screen and pads, or the 3D view if the page is open |
| `visor_status`, `visor_patches`, `visor_notes` | What is on, what exists, what just played |
| `visor_rehearse` | Run a patch on a private copy with a script. The same seed gives the same result |
| `visor_check` | Look for mistakes |
| `visor_sessions`, `visor_hardware_mode`, `visor_open` | Saved work, pads as the real wiring would show them, open the page |

Here everything counts from 1, like the labels on the synth: `[1, 1]` is the back left pad.

## Good to know

- Nothing here has run on a Raspberry Pi. `core/` and `patches/` have no browser code, so they can move there later. The pads, knobs and sound still need a Pi version.
- "Pads like the real hardware" is an estimate from the wiring (100 kHz) and the 10% light limit, not a measurement.
- The page has to be clicked once before a browser allows sound.
