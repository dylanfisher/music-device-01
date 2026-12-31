"""Checks a written-down design (design.toml): pins, voltages, grounds, I2C numbers, currents and data lines.

    [controller]
    board = "pi5"                   # a file in kit/boards
    taken = ["GPIO14"]              # optional: pins something else already uses

    [source.lamp_supply]            # any power that does not come from the controller's own pins
    volts = 5.0
    ma = 3000                       # what it can give
    # from_controller = true        # only for a USB port and the like: its ground is already the controller's ground

    [kind.sensor]                   # facts that several parts can share
    supply = [3.0, 3.6]             # volts it accepts
    drives = 3.3                    # volts it can put on a wire to the controller, pull-up resistors included
    ma = [2, 5]                     # current it takes: likely, and high
    pullups = [10000]               # optional: resistors on each I2C line, in ohms
    pf = 12                         # optional: capacitance it adds to each I2C line

    [parts.light]
    kind = "sensor"                 # takes over everything from [kind.sensor]. You can also write the facts here
    [parts.light2]
    kind = "sensor"
    plugs_into = "light"            # one plug carries power, ground and data, so it needs no wires of its own
    [parts.strip]
    supply = [4.5, 5.5]
    ma = [200, 1800]
    needs_high = 3.5                # optional: volts its input wants to see for "on". Too much for a 3.3 V pin
    [parts.button]
    passive = true                  # only a switch: no power wire
    [parts.display]
    supply = [4.75, 5.25]
    ma = [600, 1200]
    data_by = "flat cable"          # its data does not come over the wires listed here. Without this, a part with no signal wire is an error
    buy = "Bar display, 8.8 inch"   # optional: its line on the shopping list. bought() counts them. pack = 10 if one line holds ten
    called = "display"              # optional: what the papers or the program call it

    [[wire]]
    from = "1"                      # a controller pin, or a source: "lamp_supply"
    to = "light.VIN"                # part.pin. A source can be here too, to join its ground: "lamp_supply.GND"
    does = "power"                  # power, ground, sda, scl, or any other word for a signal

    [[bus]]
    name = "sensors"
    controller = "i2c1"             # optional: checks the pins against kit/boards
    sda = "3"
    scl = "5"
    khz = 100
    cable_m = 0.3                   # optional: all cable on this line, in metres
    devices = { light = 0x23, light2 = 0x5C }
    # behind a hub:  port.5 = { knob1 = 0x36 }

    [[solder]]                      # optional: a list of joints, so guides can be compared with it
    job = "Sensor pins"
    joints = 4
    why = "It comes without a plug."

A file in kit/boards lists the controller's pins. Copy pi5.toml and change it:
    signal_max = 3.3                # the most a signal pin accepts
    one_wire_each = true            # leave it out if wires can share a pin, as on a breadboard
    [pins]                          # a number is a power pin, "GND" is ground, and a signal pin starts with GPIO
    3V3 = 3.3
    D5 = "GPIO5"
    [can_give]                      # optional: the most milliamps for all pins of one voltage together
    "3.3" = 500
    [avoid]                         # optional: signals with a catch. A wire there needs  ok = "why it is fine"
    GPIO12 = "must be low while it starts"
    [job]                           # optional: signals that only some pins can do. Use the same word in  does = "..."
    "i2s clock" = ["GPIO26"]
    [i2c.i2c1]
    sda = "GPIO21"
    scl = "GPIO22" """
import tomllib
from pathlib import Path
from . import electric
from .project import Problem

BOARDS = Path(__file__).resolve().parent / 'boards'
FACTS = {'kind', 'supply', 'drives', 'ma', 'pullups', 'pf', 'plugs_into', 'needs_high', 'passive', 'note', 'data_by', 'buy', 'pack', 'called'}


def board(name):
    f = BOARDS / f'{name}.toml'
    if not f.exists():
        raise Problem(f'No pin list for "{name}". There is one for: {", ".join(q.stem for q in BOARDS.glob("*.toml"))}. Add yours to kit/boards')
    return tomllib.loads(f.read_text())


def parts(d):
    """Every part with its kind's facts filled in."""
    out = {}
    for k, p in d.get('parts', {}).items():
        if 'kind' in p and p['kind'] not in d.get('kind', {}):
            raise Problem(f'{k}: there is no [kind.{p["kind"]}]')
        out[k] = {**d.get('kind', {}).get(p.get('kind'), {}), **p}; odd = set(out[k]) - FACTS
        if odd:
            raise Problem(f'{k}: unknown words {sorted(odd)}. The start of kit/wiring.py lists the ones you can use')
    return out


def feeds(d):
    """Where each part gets its power: {part: [(supply name, volts)]}. Follows plugs from part to part."""
    b = board(d['controller']['board'])['pins']; P = parts(d); src = d.get('source', {}); out = {k: [] for k in P}
    for w in d.get('wire', []):
        k = w['to'].partition('.')[0]
        if w['does'] == 'power' and k in P:
            f = str(w['from']); v = src[f]['volts'] if f in src else b.get(f)
            if isinstance(v, (int, float)):
                out[k].append((f if f in src else f'{v} V pins', v))
    def of(k, seen=()):
        up = P[k].get('plugs_into')
        return out[k] if not up or up not in P or k in seen else out[k] + of(up, (*seen, k))
    return {k: of(k) for k in P}


def currents(d):
    """Milliamps drawn from each supply, [likely, high]. A part on two supplies counts fully on both, to be safe."""
    P = parts(d); sums = {}
    for k, f in feeds(d).items():
        for name in {n for n, _ in f}:
            s = sums.setdefault(name, [0, 0]); a = P[k].get('ma', [0, 0]); s[0] += a[0]; s[1] += a[1]
    return sums


def problems(d):
    """Every rule the design breaks, as plain sentences. An empty list means none."""
    b = board(d['controller']['board']); pins = b['pins']; taken = set(d['controller'].get('taken', [])); P = parts(d); src = d.get('source', {}); bad = []; used = {}; used_for = {}; has = {k: set() for k in [*P, *src]}
    for w in d.get('wire', []):
        f, k, does = str(w['from']), w['to'].partition('.')[0], w['does']; name = f'{w["to"]} on {f if f in src else f"pin {f}"}'
        if f not in pins and f not in src:
            bad.append(f'{name}: the controller has no such pin, and there is no [source.{f}]'); continue
        if k not in has:
            bad.append(f'{name}: no part called {k}'); continue
        what = src[f]['volts'] if f in src and does == 'power' else 'GND' if f in src else pins[f]
        if does == 'power':
            if not isinstance(what, (int, float)):
                bad.append(f'{name}: this is not a power pin')
            has[k].add('power')
        elif does == 'ground':
            if what != 'GND':
                bad.append(f'{name}: this is not a ground pin')
            else:
                has[k].add('ground'); has[k].add('ground from ' + (f if f in src else 'controller'))
        elif f in src or not str(what).startswith('GPIO'):
            bad.append(f'{name}: a signal wire is on something that carries {src[f]["volts"] if f in src else what}')
        else:
            has[k].add(does); has[k].add('signal'); leg = w['to'].partition('.')[2].lower()
            if what in b.get('avoid', {}) and not w.get('ok'):
                bad.append(f'{name}: {what} {b["avoid"][what]}. Move it, or add  ok = "why it is fine"  to the wire')
            if {does, leg} == {'sda', 'scl'}:
                bad.append(f'{name}: an {does.upper()} wire goes to the {leg.upper()} pin')
            if does in b.get('job', {}) and what not in b['job'][does]:
                bad.append(f'{name}: {does} only works on {", ".join(b["job"][does])}, not on {what}')
            if what in taken:
                bad.append(f'{name}: {what} is already taken')
            high = P.get(k, {}).get('needs_high', 0)
            if high > b['signal_max']:
                bad.append(f'{name}: {k} wants {high} V for "on", but this pin gives {b["signal_max"]} V. It needs a level shifter')
        if f in used and f not in src and (b.get('one_wire_each') or does not in ('power', 'ground', 'sda', 'scl') or used_for[f] != does):
            bad.append(f'pin {f} has two wires: {used[f]} and {w["to"]}')
        used[f] = w['to']; used_for[f] = does
    fed = feeds(d)
    for k, p in P.items():
        up = p.get('plugs_into')
        if up and up not in P:
            bad.append(f'{k}: plugs into "{up}", which is not under [parts]'); continue
        if not up:
            if 'power' not in has[k] and not p.get('passive'):
                bad.append(f'{k} has no power wire')
            if 'ground' not in has[k]:
                bad.append(f'{k} has no ground wire')
        elif not fed[k] and not p.get('passive'):
            bad.append(f'{k} gets no power: the parts it plugs into lead nowhere')
        if fed[k] and 'supply' not in p:
            bad.append(f'{k}: say which voltages it accepts, with supply = [low, high]')
        for n, v in set(fed[k]):
            if 'supply' in p and not p['supply'][0] <= v <= p['supply'][1]:
                bad.append(f'{k} gets {v} V from {n}, but takes {p["supply"][0]} to {p["supply"][1]} V')
        if fed[k] and 'ma' not in p:
            bad.append(f'{k}: say how much current it takes, with ma = [likely, high]')
        if p.get('drives', 0) > b['signal_max']:
            bad.append(f'{k} puts {p["drives"]} V on its wires, but the controller allows {b["signal_max"]} V')
    for n, s in src.items():
        if not s.get('from_controller') and 'ground from controller' not in has[n]:
            bad.append(f'{n}: join its ground to the controller, or signals have no way back. Add a ground wire to "{n}.GND"')
    for n, (_, high) in currents(d).items():
        if n in src and 'ma' in src[n] and high > src[n]['ma']:
            bad.append(f'{n} can give {src[n]["ma"]} mA, but its parts may take {high:.0f}')
    for v, most in b.get('can_give', {}).items():
        high = currents(d).get(f'{float(v)} V pins', [0, 0])[1]
        if high > most:
            bad.append(f'the {v} V pins can give {most} mA, but the parts on them may take {high:.0f}')
    on_line = {}; port = {}
    for u in d.get('bus', []):
        bad += addresses(u); hub = u.get('hub_ports', 8)
        for n, m in u.get('port', {}).items():
            if not (n.isdigit() and int(n) < hub):
                bad.append(f'bus {u["name"]}: the hub has ports 0 to {hub - 1}, not {n}')
            port.update({k: n for k in m})
        for k in [*u.get('devices', {}), *(k for m in u.get('port', {}).values() for k in m)]:
            on_line[k] = u['name']
            if k not in P:
                bad.append(f'bus {u["name"]}: {k} is not under [parts], so its voltage and current were not checked')
            elif 'drives' not in P[k]:
                bad.append(f'{k}: say how many volts it puts on the data line, with drives = 3.3')
        for line in ('sda', 'scl'):
            pin = str(u[line]); ways = b.get('i2c', {})
            if 'controller' in u and u['controller'] not in ways:
                bad.append(f'bus {u["name"]}: {d["controller"]["board"]} has no line called {u["controller"]}. It has {", ".join(ways)}'); break
            want = ways[u['controller']][line] if 'controller' in u else pins.get(pin)
            if pins.get(pin) != want:
                bad.append(f'bus {u["name"]}: {line} is on {pins.get(pin)}, but {u["controller"]} uses {want}')
            got = [w for w in d.get('wire', []) if str(w['from']) == pin]
            if not got or got[0]['does'] != line:
                bad.append(f'bus {u["name"]}: no {line} wire on pin {pin}')
    for k, p in P.items():
        up = p.get('plugs_into')
        if k in on_line:
            if not up and not {'sda', 'scl'} <= has[k]:
                bad.append(f'{k} is on bus {on_line[k]}, but has no sda and scl wires')
            if up in on_line and (on_line[up] != on_line[k] or up in port and port[up] != port.get(k)):
                bad.append(f'{k} plugs into {up}, but is listed on another line or hub port than {up}')
        elif 'pullups' in p or {'sda', 'scl'} & has[k]:
            bad.append(f'{k} is an I2C part, but is on no [[bus]], so its number was not checked')
        elif not up and 'signal' not in has[k] and 'data_by' not in p:
            bad.append(f'{k} has no signal wire. If its data comes another way, say so with  data_by = "..."')
    return bad


def bought(d):
    """What the shopping list should hold: {line on the list: how many}. Every part needs a "buy"."""
    n = {}; pack = {}
    for k, p in parts(d).items():
        if 'buy' not in p:
            raise Problem(f'{k}: say which line of the shopping list it is, with buy = "..."')
        n[p['buy']] = n.get(p['buy'], 0) + 1; pack[p['buy']] = p.get('pack', 1)
    return {b: -(-c // pack[b]) for b, c in n.items()}


def addresses(u):
    """Two parts must not answer to the same number at the same time. Behind a hub, only one port is open at once."""
    bad = []; front = u.get('devices', {})
    def look(m, where):
        seen = {}
        for k, a in m.items():
            if not isinstance(a, int):
                bad.append(f'{k}: write its number without quotes, like 0x23'); continue
            if not 0x08 <= a <= 0x77:
                bad.append(f'{k}: {a:#x} is not a usable I2C number')
            if a in seen:
                bad.append(f'{where}: {seen[a]} and {k} both answer to {a:#x}')
            seen[a] = k
    look(front, f'bus {u["name"]}')
    for n, m in u.get('port', {}).items():
        both = set(front) & set(m)
        if both:
            bad.append(f'{sorted(both)[0]} is both in front of the hub and behind it')
        look({**front, **m}, f'bus {u["name"]}, hub port {n}')
    return bad


def lines(d, u):
    """How hard each I2C line is to pull low, and how fast it rises: {name: numbers from electric.i2c_line}.
    With a hub there is one entry for each port. An open port joins both sides, so the parts in front count too."""
    P = parts(d); b = board(d['controller']['board'])
    def one(names):
        r = [x for k in names for x in P[k].get('pullups', [])]
        if not r:
            raise Problem(f'bus {u["name"]}: no pull-up resistors are written down for {", ".join(names)}')
        return electric.i2c_line(b['signal_max'], r, sum(P[k].get('pf', 10) for k in names) + 60 * u.get('cable_m', .5) + 10, u['khz'])     # 60 pF for each metre of cable, 10 pF for the controller
    front = list(u.get('devices', {})); out = {u['name']: one(front)} if not u.get('port') else {}
    return {**out, **{f'{u["name"]} port {n}': one([*front, *m]) for n, m in u.get('port', {}).items()}}


def solder(d):
    """How many joints the design's [[solder]] list adds up to."""
    return sum(j['joints'] for j in d.get('solder', []))
