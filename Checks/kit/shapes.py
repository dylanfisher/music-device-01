"""Do solid shapes run into each other? Works on CadQuery shapes. Needs: pip install cadquery"""
import itertools
import cadquery as cq


def solids(x):
    return x.solids().vals() if isinstance(x, cq.Workplane) else list(x)


def _box(s):
    b = s.BoundingBox(); return b.xmin, b.xmax, b.ymin, b.ymax, b.zmin, b.zmax


def _near(a, b, gap=0):
    return all(a[i] < b[i + 1] + gap and b[i] < a[i + 1] + gap for i in (0, 2, 4))


def boxed(x):
    """Each solid with its outer box, worked out once. Big maker models have thousands of solids, so this matters."""
    return [(s, _box(s)) for s in solids(x)]


def _overlap(a, b):
    total, where = 0, None
    for s, bs in a:
        for t, bt in b:
            if _near(bs, bt, -.02):
                v = s.intersect(t); w = v.Volume()
                if w > 1e-3:
                    q = _box(v); total += w; where = q if where is None else tuple(f(m, n) for f, m, n in zip((min, max) * 3, where, q))
    return total, where


def overlap(a, b):
    """Shared volume in mm3, and the box it sits in. A pair the geometry engine can't work out raises an error: unknown is not zero."""
    return _overlap(boxed(a), boxed(b))


def clashes(first, second=None, limit=.05, known=()):
    """Look at every pair and report the ones that share more than limit mm3.
    known: {(name start, name start): (most mm3 allowed, reason)} for overlaps that are meant to be there.
    Returns (pairs looked at, unexpected, expected, errors)."""
    F = {k: boxed(x) for k, x in first.items()}; S = {k: boxed(x) for k, x in (second or {}).items()}
    for k, v in {**F, **S}.items():
        if not v:
            raise ValueError(f'{k} has no solid shape in it')
    whole = {k: tuple(f(b[i] for _, b in v) for i, f in enumerate((min, max) * 3)) for k, v in {**F, **S}.items()}
    pairs = list(itertools.product(F, S)) if second is not None else list(itertools.combinations(F, 2))
    bad, fine, err = [], [], []
    for a, b in pairs:
        if not _near(whole[a], whole[b], -.02):
            continue
        near = lambda v, w: [(s, q) for s, q in v if _near(q, w, -.02)]          # leave out solids that are nowhere near the other part
        try:
            v, q = _overlap(near(F[a], whole[b]), near((S or F)[b], whole[a]))
        except Exception as e:
            err.append(f'{a} and {b}: could not be worked out ({type(e).__name__}: {e})'); continue
        if v > limit:
            ok = [r for (m, n), r in dict(known).items() if a.startswith(m) and b.startswith(n) or a.startswith(n) and b.startswith(m)]
            text = f'{a} and {b} share {v:.2f} mm3 near x {q[0]:.0f} to {q[1]:.0f}, y {q[2]:.0f} to {q[3]:.0f}, z {q[4]:.0f} to {q[5]:.0f}'
            (fine if ok and v <= ok[0][0] else bad).append(text)
    return len(pairs), bad, fine, err


def farthest(points, supports):
    """The point farthest from any support, and how far."""
    d = {p: min(((p[0] - x) ** 2 + (p[1] - y) ** 2) ** .5 for x, y in supports) for p in points}
    k = max(d, key=d.get); return k, d[k]


def strip_bend(newtons, span_mm, width_mm, thick_mm, gpa):
    """Bend in mm of a flat strip held at both ends and pressed in the middle. Real boards are held on more sides and bend less."""
    return newtons * span_mm ** 3 / (48 * gpa * 1000 * width_mm * thick_mm ** 3 / 12)
