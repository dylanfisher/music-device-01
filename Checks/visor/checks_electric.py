"""Wires, power, data lines and heat, worked out from design.toml."""
import re
from kit import electric as e, wiring
from kit.runner import check


@check('wiring-pins', level=2, watch=['design'])
def pins(t):
    "Every wire is on a Pi pin that can do its job, and no two parts on a line share a number."
    d = t.project.toml('design')
    for b in wiring.problems(d):
        t.expect(False, b)
    plugs = sum('plugs_into' in p and not k.startswith('pad') for k, p in d['parts'].items()); t.expect(sum(d['cables'].values()) == plugs, f'{plugs} parts plug in with a STEMMA cable, but [cables] has {sum(d["cables"].values())}')
    t.note(f'{len(d["wire"])} wires, {len(d["parts"])} parts, {len(d["bus"])} data lines')


def pads_ma(d, level):
    c = d['light']; n = 8 * 16
    return n * c['idle_ma'] + 8 * c['chip_ma'] + n * 3 * c['color_full_ma'] * level


@check('power-usb', level=2, watch=['design'])
def usb(t):
    "With every pad white at the highest allowed brightness, the USB ports stay within their limit."
    d = t.project.toml('design'); lim = d['source']['usb_port_4']['ma']; fan = d['current']['fan'][1]
    for b in (.10, d['limit']['brightness']):
        ma = pads_ma(d, b) + fan; t.expect(ma < lim, f'pads at {b:.0%} and the fan want {ma:.0f} mA, the ports give {lim}'); t.note(f'At {b:.0%}: pads {ma - fan:.0f} mA, fan up to {fan} mA, {lim - ma:.0f} mA left for USB devices')
    listed = wiring.currents(d)['usb_port_4'][1]; t.expect(abs(listed - pads_ma(d, .10)) < 10, f'[kind.pad] adds up to {listed} mA, [light] to {pads_ma(d, .10):.0f}'); t.note(f'At full white the pads would want {pads_ma(d, 1) / 1000:.1f} A, so the program must hold them down')


@check('power-supply', level=2, watch=['design'])
def total(t):
    "Everything at once stays within the 27 W supply."
    d = t.project.toml('design'); c = d['current']; lim = d['limit']['supply_ma']; parts = wiring.parts(d); usb_lim = d['source']['usb_port_4']['ma']
    low, high = (c['pi'][i] + c['fan'][i] + sum(p['ma'][i] for p in parts.values() if 'ma' in p) for i in (0, 1)); spare = usb_lim - wiring.currents(d)['usb_port_4'][1] - c['fan'][1]
    t.expect(low < lim, f'likely use is {low:.0f} mA, the supply gives {lim}')
    t.concern(high + spare > lim, f'if every estimate is at its high end and the USB sockets are fully used, the total is {(high + spare) / 1000:.1f} A of {lim / 1000:.1f} A. The screen is the biggest unknown: measure it')
    t.note(f'Likely {low / 1000:.1f} A with the pads dark, high {high / 1000:.1f} A with them all lit, before anything is plugged into the back')


@check('power-3v3', level=2, watch=['design', 'program'])
def three(t):
    "The knobs, small screens and hub don't ask too much of the Pi's 3.3 V pins."
    d = t.project.toml('design'); likely, high = wiring.currents(d)['3.3 V pins']; lit = high + 9 * d['current']['knob_light_white']
    t.expect(high < 400, f'{high} mA from the 3.3 V pins'); t.expect('neopixel' not in t.project.read('program').lower(), 'the test program uses the lights on the knob boards')
    t.concern(lit > 500, f"with all nine knob lights at full white it would be {lit} mA. Raspberry Pi gives no limit for this pin on the Pi 5, so later software should keep those lights off or dim")
    t.note(f'About {likely} mA likely, {high} mA high, with the knob lights off')


@check('power-pads-voltage', level=2, watch=['design'])
def loss(t):
    "The pad board farthest from the cable still gets enough voltage."
    d = t.project.toml('design'); f = d['pad_feed']; need = d['kind']['pad']['supply'][0]
    lead = e.wire(f['awg'], f['metres'] + f['jumper_metres']) + f['contacts'] * f['contact_ohm']; short = e.wire(f['awg'], f['metres']) + f['contacts'] * f['contact_ohm']; up = e.trace(*f['board_track']); down = e.trace(10, f['board_track'][1])   # ground is a filled area
    joins = [(n, n + 1) for n in (1, 2, 3, 5, 6, 7)] + [(n, n + 4) for n in (1, 2, 3, 4)]; t.expect(len(joins) == 10, 'there are ten joins')
    def lowest(brightness, volts, links, lead=lead):
        amps = pads_ma(d, brightness) / 8000; v = e.supply('usb', volts, [('usb', f['enters_at'], lead)] + [(a, b, up + .002) for a, b in links], [('usb', f['enters_at'], lead)] + [(a, b, down + .002) for a, b in links], {n: amps for n in range(1, 9)})
        k = min(v, key=v.get); return k, v[k]
    most = d['limit']['brightness']; k, v = lowest(most, 5.0, joins); k2, v2 = lowest(most, f['usb_volts_low'], joins); pin = lowest(most, 5.0, joins, short)[1]
    t.expect(v > need, f'with every pad white at {most:.0%}, the most the program may use, board {k} gets {v:.2f} V. Its light chip needs {need}. '+(f'The extra {f["jumper_metres"] * 1000:.0f} mm of wire between the two cables is part of the loss: without it, it would be {pin:.2f} V' if f['jumper_metres'] else ''))
    t.expect(pin > need, f'even with the two cables joined directly it would be {pin:.2f} V')
    t.concern(v2 < need, f'if the USB port sinks to its lowest allowed {f["usb_volts_low"]} V, board {k2} gets {v2:.2f} V and its light chip is only promised to work from {need} V. Real ports usually stay near 5 V: measure it at board 8')
    worst = min(lowest(most, 5.0, [j for j in joins if j != c])[1] for c in joins)
    t.note(f'At {most:.0%}: board {k} at {v:.2f} V from a 5.0 V port, {worst:.2f} V if any one join fails, {v2:.2f} V from a {f["usb_volts_low"]} V port. At 10%: {lowest(.10, 5.0, joins)[1]:.2f} V')


def judge(t, name, q, extra=''):
    t.expect(q['pf'] < q['cap_limit'], f'{name}: {q["pf"]:.0f} pF on the line, the standard allows {q["cap_limit"]}')
    t.expect(q['rise_ns'] < q['rise_limit'], f'{name}: rise time {q["rise_ns"]:.0f} ns, the limit is {q["rise_limit"]}'); t.expect(q['sink_ma'] < 12, f'{name}: {q["sink_ma"]:.1f} mA is more than the Pi pins can pull at any setting')
    t.concern(q['sink_ma'] > q['sink_limit'], f'{name}: the pull-up resistors make {q["ohms"]:.0f} ohm together. A chip must pull {q["sink_ma"]:.1f} mA to make a clean low, and the standard only promises {q["sink_limit"]} mA{extra}')


@check('lines-pads', level=2, watch=['design'])
def pad_line(t):
    "The pad data lines stay within the I2C standard with all eight boards joined."
    d = t.project.toml('design'); bus = d['bus'][0]; q = wiring.lines(d, bus)['pads']; names = list(bus['devices'])
    most = max(n for n in range(1, 9) if wiring.lines(d, {**bus, 'devices': {k: 0 for k in names[:n]}})['pads']['sink_ma'] <= 3)
    judge(t, 'pads', q, f'. Up to {most} boards are inside the standard. Adafruit says 32 boards can be joined, so it will probably work, but test with all eight joined before closing the case'); t.note(f'{q["ohms"]:.0f} ohm, {q["sink_ma"]:.1f} mA, {q["rise_ns"]:.0f} ns rise (limit {q["rise_limit"]})')


@check('lines-hub', level=2, watch=['design'])
def hub_line(t):
    "Every line behind the hub stays within the I2C standard."
    d = t.project.toml('design'); got = wiring.lines(d, d['bus'][1]); t.expect(len(got) == 8, f'{len(got)} ports')
    for name, q in got.items():
        judge(t, name, q)
    k = max(got, key=lambda n: got[n]['sink_ma']); t.note(f'The busiest is {k} at {got[k]["sink_ma"]:.1f} of {got[k]["sink_limit"]} mA')


@check('heat-vents', level=2, watch=['design', 'case'])
def heat(t):
    "Warm air can leave through the vents fast enough."
    import sys; sys.path.insert(0, str(t.project.path('case').parent)); import visor_case as v
    from kit import shapes
    src = t.project.read('case'); d = t.project.toml('design')
    top = re.search(r'box\(-113\.5\+7\*i,y0,67,-110\.5\+7\*i,y1,79\) for i in range\((\d+)\)', src); base = re.search(r'box\(-64\+7\*i,186,-1,-61\+7\*i,222,4\) for i in range\((\d+)\)', src)
    if not t.expect(top and base, 'the vents in visor_case.py have changed; update this check'):
        return
    high, low = int(top[1]) * 3 * 12, int(base[1]) * 3 * 36
    # the holes have to be there in the shape too: look at a thin slice in the middle of each wall
    top_solid = shapes.overlap(v.bar(), v.box(-118, v.YB - v.WALL / 2 - .05, 67.5, 118, v.YB - v.WALL / 2 + .05, 78.5))[0]; low_solid = shapes.overlap(v.base(), v.box(-66, 187, 1, -1, 221, 1.1))[0]
    t.expect(abs((236 * 1.1 - top_solid) / 1.1 - int(top[1]) * 3) < 2, f'the back wall has {(236 * 1.1 - top_solid) / 1.1:.0f} mm of openings side by side, expected {int(top[1]) * 3}')
    t.expect(abs((65 * 3.4 - low_solid) / 3.4 - int(base[1]) * 3) < 2, f'the base has {(65 * 3.4 - low_solid) / 3.4:.0f} mm of openings side by side, expected {int(base[1]) * 3}')
    # walls that air can reach: back, two ends, slanted face and deck, without the feet side. About 0.13 m2
    likely, most = (e.warming(w, low, high, 72, .13) for w in d['heat']['watts'])
    t.expect(likely < 35, f'the air inside would be {likely:.0f} C warmer than the room'); t.concern(most > 35, f'at {d["heat"]["watts"][1]} W the air inside could be {most:.0f} C warmer than the room')
    t.note(f'Vents: {low} mm2 low, {high} mm2 high. Air inside about {likely:.0f} C warmer than the room at {d["heat"]["watts"][0]} W, {most:.0f} C at {d["heat"]["watts"][1]} W. Rough: leaves out the fan')
