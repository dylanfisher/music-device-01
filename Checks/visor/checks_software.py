"""Runs the real test program with Adafruit's real libraries on pretend boards that are wired like design.toml."""
import builtins, gc, importlib.util, re, traceback
import xml.etree.ElementTree as ET
from kit import simbus as sim
from kit.runner import check

# watches the pretend boards through the kit, the program, and the design
LIB = ['design', 'program']; PAD_FILE = '3954.brd'


class Rig:
    """A pretend Visor. change(rig) can break something before the program starts."""
    def __init__(self, t, change=None, buttons=None):
        d = t.project.toml('design'); self.t, self.clock, self.said, self.buttons = t, sim.Clock(), [], buttons or {}
        spec = {b['name']: b for b in d['bus']}; self.part = {}; self.bus = {}
        for name, n in (('pads', 2), ('hub', 3)):
            self.bus[n] = sim.Bus(self.clock, spec[name]['khz'])
        for k, a in spec['pads']['devices'].items():
            self.part[k] = self.bus[2].add(a, sim.Seesaw(self.clock, keys=True, pixels=16))
        self.hub = self.bus[3].add(spec['hub']['devices']['hub'], sim.Hub())
        for port, m in spec['hub']['port'].items():
            for k, a in m.items():
                kind = d['parts'][k].get('kind')                # anything without a pretend board of its own just answers when called
                new = sim.SSD1306() if kind == 'small_screen' else sim.Seesaw(self.clock, encoder=True, chip=0x87, product=5880) if kind == 'knob' else sim.Plain()
                self.part[k] = self.hub.add(int(port), a, new)
        if change:
            change(self)

    def lose(self, name):
        for n in (2, 3):
            self.bus[n].remove(self.part[name])
        for p in self.hub.ports.values():
            p[:] = [(a, d) for a, d in p if d is not self.part[name]]

    def renumber(self, name, address):
        for l in [self.bus[2].boards, *self.hub.ports.values()]:
            l[:] = [(address if d is self.part[name] else a, d) for a, d in l]

    def run(self, test, seconds):
        """Returns the lines it printed, and the error that stopped it, if any."""
        self.clock.stop_at = self.clock.now + seconds; old = builtins.print; err = None
        builtins.print = lambda *a, **k: self.said.append((self.clock.now, ' '.join(map(str, a))))
        try:
            with sim.world(self.clock, self.bus, self.buttons):
                s = importlib.util.spec_from_file_location('visor_program', self.t.project.path('program')); m = importlib.util.module_from_spec(s); s.loader.exec_module(m); self.m = m
                getattr(m, test)()
        except sim.Done:
            pass
        except SystemExit as e:                             # the program stopped itself, with a message
            err = str(e.code or '') or None
        except Exception as e:
            err = f'{type(e).__name__}: {e}'
        finally:
            builtins.print = old
        return [s for _, s in self.said], err


def key_place(t):
    """Where each key of a pad board ends up, seen from above, traced through the wires in Adafruit's board file and the way the case model holds it.
    Returns the way it lies, {(key row, key column): (column from the left, row from the back)}, and the same for the lights in the order the chip sends them."""
    b = ET.parse(t.project.path(f'maker:{PAD_FILE}')).getroot().find('.//board'); at = {e.get('name'): (float(e.get('x')), float(e.get('y'))) for e in b.find('elements')}
    net = {s.get('name'): [(c.get('element'), c.get('pad')) for c in s.iter('contactref')] for s in b.find('signals')}; on = {q: n for n, v in net.items() for q in v}
    src = t.project.read('case'); m = re.search(r'def padboard.*?\n.*?\n.*?box\(x0\+([\d.]+),y0\+([\d.]+),PCB_Z-4\.8,x0\+([\d.]+),y0\+([\d.]+)', src)
    x, y = (float(m[1]) + float(m[3])) / 2 - 30, (float(m[2]) + float(m[4])) / 2 - 30          # the cable socket in the case, from the middle of the board
    sx, sy = at['X2']; ways = {'turned': (sx, -sy), 'upright': (-sx, sy)}                       # face down, seen from above: two ways to lay it
    way = min(ways, key=lambda k: abs(ways[k][0] - x) + abs(ways[k][1] - y)); fx, fy = (1, -1) if way == 'turned' else (-1, 1)
    spot = lambda e: (round((fx * at[e][0] + 22.5) / 15), round((22.5 - fy * at[e][1]) / 15)); keys = {}; lights = []
    for col in range(4):
        for contact in (e for e, _ in net[f'COL{col}'] if e.startswith('U$')):
            diode = next(e for e, _ in net[on[contact, 'P$2']] if e.startswith('D')); keys[int(on[diode, 'A'][3:]), col] = spot(contact)
    wire = 'LED_IN'
    while wire:                                     # follow the light chain from one light to the next
        led = next(e for e, p in net[wire] if e.startswith('LED') and p == '1'); lights.append(spot(led)); wire = on.get((led, '3'))
    return way, keys, lights


@check('program-pads', level=3, watch=LIB + ['case'], needs=[PAD_FILE])
def pads(t):
    "All 128 pads light up and report the right place, allowing for how the boards lie in the case."
    way, where, lamps = key_place(t); t.expect(len(set(where.values())) == 16, 'two keys landed on one spot'); t.expect([where[n // 4, n % 4] for n in range(16)] == lamps, 'a key and its light are in different places'); r = Rig(t); want = []; dark = []; when = 8.0
    for b in range(8):
        for (row, col), (cx, cy) in where.items():
            s = r.part[f'pad{b + 1}']; r.clock.at(when, lambda s=s, a=row, c=col: s.press(a, c)); r.clock.at(when + .3, lambda s=s, a=row, c=col: s.press(a, c, False))
            r.clock.at(when + .28, lambda b=b, n=row * 4 + col: dark.extend([(b + 1, n)] if [i for k in range(8) for i in range(16) if any(r.part[f'pad{k + 1}'].shown[3 * i:3 * i + 3]) and (k, i) != (b, n)] or not any(r.part[f'pad{b + 1}'].shown[3 * n:3 * n + 3]) else []))
            want.append(f'pad {b % 4 * 4 + cx + 1} {b // 4 * 4 + cy + 1}'); when += .6
    said, err = r.run('pads', when + 1); got = [s for s in said if s.startswith('pad ')]
    t.expect(not err, f'stopped with {err}'); t.expect(got == want, f'{sum(a != b for a, b in zip(got, want)) + abs(len(got) - len(want))} of 128 pads were wrong, for example {next(((a, b) for a, b in zip(got, want) if a != b), "")}')
    t.expect(not dark, f'{len(dark)} presses lit the wrong pad, or more than one, for example board and light {dark[:1]}'); t.expect(not any(any(p.shown) for k, p in r.part.items() if k.startswith('pad')), 'a pad stayed lit after it was let go')
    t.note(f'Boards lie {way} in the case. {len(got)} presses, all in the right place')


@check('program-lights', level=3, watch=LIB)
def lights(t):
    "The light bytes the program really sends stay within the power limit."
    d = t.project.toml('design'); r = Rig(t)
    def all_on():
        for k in [k for k in r.part if k.startswith('pad')]:
            for n in range(16):
                r.part[k].press(n // 4, n % 4)
    held = []
    r.clock.at(8, all_on); r.clock.at(50, lambda: held.extend(o.brightness for o in gc.get_objects() if type(o).__name__ == 'NeoPixel')); said, err = r.run('pads', 60); boards = [r.part[f'pad{n}'] for n in range(1, 9)]
    ma = sim.light_ma(boards, d['light']['color_full_ma']); t.expect(not err, f'stopped with {err}'); t.expect(sum('pad ' in s for s in said) == 128, 'not all pads were seen')
    t.expect(len(held) == 8 and max(held) <= d['limit']['brightness'], f'the program set the brightness of the boards to {held}, the limit is {d["limit"]["brightness"]}')
    w = Rig(t); told, err = w.run('white', 60); shown = [w.part[f'pad{n}'].shown for n in range(1, 9)]; white = sim.light_ma([w.part[f'pad{n}'] for n in range(1, 9)], d['light']['color_full_ma'])
    t.expect(not err and 'pad board 8' in told[-1], f'the white test said {told[-1:]} {err or ""}'); t.expect(all(min(s) > 0 for s in shown), 'the white test leaves some pads dark'); t.expect(max(max(s) for s in shown) <= 255 * d['limit']['brightness'] + 1, 'the white test is brighter than the limit')
    top = max(max(b.shown) for b in boards); t.expect(top <= 255 * d['limit']['brightness'] + 1, f'one color was sent at {top} of 255'); t.expect(ma > 100, 'the pretend pads hardly lit')
    t.note(f'With all 128 pressed: brightest color byte {top} of 255, lights {ma:.0f} mA. In the white test: {white:.0f} mA')


@check('program-knobs', level=3, watch=LIB)
def knobs(t):
    "All nine knobs are found, and each turn and push is reported under the right name."
    r = Rig(t); names = [f'knob{n}' for n in range(1, 9)] + ['volume']; when = 12
    for i, k in enumerate(names):
        def turn(k=k, i=i):
            r.part[k].position = i + 3
        r.clock.at(when, turn); r.clock.at(when + 1, lambda k=k: setattr(r.part[k], 'pushed', True)); r.clock.at(when + 2, lambda k=k: setattr(r.part[k], 'pushed', False)); when += 3
    said, err = r.run('knobs', when + 1); t.expect(not err, f'stopped with {err}')
    for i, k in enumerate(names):
        n = k.replace('knob', 'knob '); a = f'{n} position {i + 3}'; got = [s.strip() for s in said if s.startswith(n + ' ')]
        t.expect(got == [f'{n} position 0', a, a + ' pushed', a], f'{n} said {got}')


@check('program-screens', level=3, watch=LIB)
def screens(t):
    "Each small screen gets a picture."
    r = Rig(t); said, err = r.run('screens', 30); t.expect(not err, f'stopped with {err}'); lit = [r.part[f'screen{n}'].lit for n in range(1, 5)]
    t.expect(all(50 < n < 2000 for n in lit), f'dots lit: {lit}'); t.expect(len(set(lit)) > 1, 'all four show the same picture'); t.note(f'Dots lit on screens 1 to 4: {lit}')


@check('program-buttons', level=3, watch=LIB)
def buttons(t):
    "Each front button is on the GPIO that its wire goes to."
    from kit import wiring
    d = t.project.toml('design'); pin = wiring.board(d['controller']['board'])['pins']
    for n in range(1, 5):
        g = next(int(pin[w['from']][4:]) for w in d['wire'] if w['to'] == f'button{n}.A'); said, err = Rig(t, buttons={g: True}).run('buttons', 1)
        t.expect(not err and said[-1] == f'pressed: [{n}]', f'button {n} on GPIO {g} gave {said[-1:]} {err or ""}')


@check('program-scan', level=3, watch=LIB)
def scan(t):
    "The scan lists every part, and its answer shows which one is missing or has the wrong number."
    good, err = Rig(t).run('scan', 60); t.expect(not err, f'stopped with {err}'); t.expect("missing: []" in good[0], good[0]); port = {s.split('(')[0]: s for s in good[1:]}
    d = t.project.toml('design')['bus'][1]['port']
    for n, m in d.items():
        s = port.get(f'Hub port {n} ', f'the scan says nothing about hub port {n}'); t.expect(re.findall(r'0x\w+', s) == [hex(a) for a in sorted(m.values())], s)
    for k, a in t.project.toml('design')['bus'][0]['devices'].items():
        s, err = Rig(t, lambda r: r.lose(k)).run('scan', 60); t.expect(not err and f"missing: ['{a:#x}']" in s[0], f'without {k} it said {s[:1]} {err or ""}')
    s, err = Rig(t, lambda r: r.renumber('pad3', 0x2E)).run('scan', 60); t.expect("missing: ['0x30']" in s[0], f'with board 3 not numbered it said {s[0]}')
    s, err = Rig(t, lambda r: r.renumber('knob2', 0x36)).run('scan', 60); line = next(x for x in s if x.startswith('Hub port 5')); t.expect('0x37' not in line, line)
    t.expect('missing: knob 2' in line, f'knob 2 is missing, and the scan only said "{line}"')
    for n, m in d.items():
        for k in m:
            s, err = Rig(t, lambda r: r.lose(k)).run('scan', 60); line = next((x for x in s if x.startswith(f'Hub port {n} ')), ''); name = {'volume': 'volume knob', 'analog': 'analog board'}.get(k, re.sub(r'(\d)', r' \1', k)); t.expect(not err and line.rstrip().split('missing: ')[-1].startswith(name) and line.count(',') <= max(0, len(m) - 2), f'without {k} it said "{line}" {err or ""}')
    s, err = Rig(t, lambda r: [r.lose(k) for k in list(r.part) if k != 'pad5'] and r.bus[3].boards.clear()).run('scan', 60); t.expect(not err and "found: ['0x32']" in s[0], f'with one pad board and nothing else, as in solder job 2, it said {s[:1]} {err or ""}')
    r = Rig(t); r.bus[3].boards.clear(); s, err = r.run('scan', 60); t.expect(not err and 'Pad boards found' in s[0] and 'hub does not answer' in s[-1], f'with the hub unplugged it said {s} {err or ""}')


@check('program-faults', level=3, watch=LIB)
def faults(t):
    "When a part is missing or its line is stuck, a test stops with an error instead of hanging or pretending."
    for test, k, says in (('pads', 'pad3', 'No I2C device at address'), ('white', 'pad3', 'No I2C device at address'), ('knobs', 'knob2', 'Not found: knob 2 '), ('knobs', 'knob6', 'Not found: knob 6 '), ('knobs', 'volume', 'Not found: volume knob '), ('screens', 'screen4', 'Not found: screen 4 '), ('knobs', 'hub', 'hub does not answer'), ('screens', 'hub', 'hub does not answer')):
        said, err = Rig(t, lambda r: r.bus[3].boards.clear() if k == 'hub' else r.lose(k)).run(test, 60); t.expect(err and says in err, f'{test} without {k}: {err or said[-1:]}')
    for n, test in ((2, 'pads'), (3, 'knobs')):
        r = Rig(t); r.bus[n].stuck = True; said, err = r.run(test, 60); t.expect(err, f'{test} with a stuck line said {said[-1:]}')
        r = Rig(t); r.clock.at(20, lambda b=r.bus[n]: setattr(b, 'stuck', True)); said, err = r.run(test, 60); t.expect(err, f'{test} went on as if nothing happened when the line got stuck halfway')


@check('program-speed', level=2, watch=LIB)
def speed(t):
    "How long a press waits before the program sees it, on a line this slow."
    r = Rig(t); wait = []
    for i in range(40):
        at = 8 + i * .5003 + i * .0017; r.clock.at(at, lambda i=i: r.part[f'pad{i % 8 + 1}'].press(0, 0)); r.clock.at(at + .25, lambda i=i: r.part[f'pad{i % 8 + 1}'].press(0, 0, False)); wait.append(at)
    r.run('pads', 32); seen = [w for w, s in r.said if s.startswith('pad ')]; t.expect(len(seen) == 40, f'{len(seen)} of 40 presses seen')
    late = [1000 * (b - a) for a, b in zip(wait, seen)]
    byte = 9 / 100; quick = 8 * ((3 + 2) * byte + .5); draw = 8 * (sum(5 + n for n in (22, 22, 4)) + 3) * byte      # milliseconds, sent without the library's 8 ms pauses
    t.expect(max(late) < 250, f'slowest press took {max(late):.0f} ms')
    t.concern(max(late) > 20, f'a press waits {sum(late) / 40:.0f} ms on average and up to {max(late):.0f} ms. That is fine for a test and too slow for playing. Most of it is pauses in the library, so the synth program needs its own faster reading')
    t.note(f'Without the pauses, one look at all 128 pads takes about {quick:.0f} ms and repainting all lights about {draw:.0f} ms. So leaving INT unsoldered does not stop the pads from being quick')
