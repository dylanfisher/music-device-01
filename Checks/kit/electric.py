"""Power, data lines and heat, worked out from numbers. Units are in the names: ohms, amps, volts, mm, pf."""
import math
import numpy as np

AWG_OHM_PER_M = {20: .033, 22: .053, 24: .084, 26: .134, 28: .213, 30: .339}     # copper at 20 C


def wire(awg, metres):
    return AWG_OHM_PER_M[awg] * metres


def trace(width_mm, length_mm, copper_oz=1.0):
    """A copper track on a circuit board. 1 oz copper is about 0.49 milliohm for each square."""
    return .00049 / copper_oz * length_mm / width_mm


def parallel(*ohms):
    return 1 / sum(1 / r for r in ohms)


def solve(source, volts, links, loads):
    """Voltage at every point of a power network.
    links: [(point, point, ohms)], loads: {point: amps drawn}. Raises ValueError when a load is cut off from the source."""
    pts = sorted({p for a, b, _ in links for p in (a, b)} | set(loads) | {source}, key=str)
    near = {p: set() for p in pts}
    for a, b, r in links:
        if r <= 0:
            raise ValueError(f'the link {a} to {b} needs a resistance above zero')
        near[a].add(b); near[b].add(a)
    seen, todo = {source}, [source]
    while todo:
        for q in near[todo.pop()] - seen:
            seen.add(q); todo.append(q)
    cut = [p for p, i in loads.items() if p not in seen]
    if cut:
        raise ValueError('no power reaches ' + ', '.join(map(str, cut)))
    pts = [p for p in pts if p in seen]; at = {p: i for i, p in enumerate(pts)}
    G = np.zeros((len(pts),) * 2); I = np.zeros(len(pts))
    for a, b, r in links:
        if a in at and b in at:
            i, j = at[a], at[b]; G[i, i] += 1 / r; G[j, j] += 1 / r; G[i, j] -= 1 / r; G[j, i] -= 1 / r
    for p, amps in loads.items():
        I[at[p]] -= amps
    s = at[source]; G[s] = 0; G[s, s] = 1; I[s] = volts
    return dict(zip(pts, np.linalg.solve(G, I)))


def supply(source, volts, plus, minus, loads):
    """Voltage each load really sees, counting the loss on the way there and on the way back through ground."""
    up = solve(source, volts, plus, loads); down = solve(source, 0, minus, {k: -v for k, v in loads.items()})
    return {k: up[k] - down[k] for k in loads}


I2C = {100: dict(rise_ns=1000, sink_ma=3), 400: dict(rise_ns=300, sink_ma=3), 1000: dict(rise_ns=120, sink_ma=20)}     # limits in the I2C standard


def i2c_line(volts, pullup_ohms, cap_pf, khz):
    """One data line: how much current a chip must swallow to pull it low, and how fast it comes back up."""
    r = parallel(*pullup_ohms); lim = I2C[khz]
    return dict(ohms=r, pf=cap_pf, sink_ma=(volts - .4) / r * 1000, rise_ns=.8473 * r * cap_pf / 1000, sink_limit=lim['sink_ma'], rise_limit=lim['rise_ns'], cap_limit=550 if khz == 1000 else 400)


def warming(watts, low_mm2, high_mm2, height_mm, wall_m2=0, room_c=25):
    """How much warmer than the room the air inside gets, with no fan. Heat leaves with the air that rises through the vents, and through the walls.
    wall_m2 is the outside surface that air can reach. A rough figure: good for "about 15 degrees", not for "15.2"."""
    a = low_mm2 * high_mm2 / math.hypot(low_mm2, high_mm2) * 1e-6; lo, hi = .01, 500.0
    for _ in range(60):
        d = (lo + hi) / 2; flow = .6 * a * math.sqrt(2 * 9.81 * height_mm / 1000 * d / (room_c + 273 + d))
        out = 1.15 * 1006 * flow * d + 4 * wall_m2 * d          # 4 W for each m2 and degree: still air on both sides of a thin plastic wall
        lo, hi = (d, hi) if out < watts else (lo, d)
    return d
