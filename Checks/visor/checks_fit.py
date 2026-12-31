"""Does everything fit in the case? Uses the case script itself, so it always tests the shapes that get printed."""
import concurrent.futures as cf, itertools, os, re, subprocess, sys
import cadquery as cq
from kit import shapes
from kit.runner import check

MAKER = ['3954.step', '4440.step', '1119.step', '5626.step', '1085.step', '5880.step', '3692.step', 'screen.stp', 'pi5/rpi-5b_no_graphics.step']


def case(t):
    sys.path.insert(0, str(t.project.path('case').parent)); import visor_case
    return visor_case


def script(t, name, *args):
    """Runs one of the older check scripts in the source folder and returns what it printed.
    They import the copy of visor_case.py that lies next to them, so their checks watch source_case. papers-copies keeps the two the same."""
    f = t.project.path(name); r = subprocess.run([sys.executable, str(f), *map(str, args)], cwd=f.parent, capture_output=True, text=True, env={**os.environ, 'PYTHONDONTWRITEBYTECODE': '1'})
    if r.returncode:
        raise RuntimeError(f'{f.name}: {r.stderr.strip().splitlines()[-1:]}')
    return r.stdout


def report(t, got, least):
    n, bad, fine, err = got
    t.expect(n >= least, f'only {n} pairs were looked at, expected {least} or more')
    for b in bad + err:
        t.expect(False, b)
    t.note(f'{n} pairs of shapes, {len(fine)} overlaps that belong there')


@check('fit-shapes', level=2, watch=['case'], slow=True)
def simple(t):
    "No two parts overlap, with bought parts drawn as simple shapes."
    v = case(t); p = v.printed(); p['frame'] = v.placed_frame(p['frame']); del p['button_cap']
    report(t, shapes.clashes({**p, **v.bought()}, known={('encoder', 'knob'): (236, 'the knob sits on its shaft')}), 1500)


@check('fit-maker-models', level=3, watch=['case', 'realfit'], needs=MAKER, slow=True)
def real(t):
    "No overlaps when the makers' own 3D models are placed in the case."
    v = case(t); f = t.project.path('realfit'); sys.argv = ['realfit.py', str(t.project.maker_dir)]; sys.path.insert(0, str(f.parent)); import realfit
    p = v.printed(); p['frame'] = v.placed_frame(p['frame']); del p['button_cap']; b = v.bought(); q = realfit.parts()
    has = ('padboard', 'oled', 'switch', 'mux', 'adc', 'encoder', 'knob', 'volume', 'phones', 'pi5', 'display')       # realfit.py has a maker model for these. Everything else is a simple shape
    q.update({k: b[k] for k in b if not k.startswith(has)})
    known = {('silicone', 'padboard'): (220, 'the silicone is hollow over each light, the simple shape is not'), ('bar', 'phones'): (.5, 'the jack rests on the wall')}
    one = shapes.clashes(p, q, known=known); two = shapes.clashes(q, known=known); report(t, [a + b for a, b in zip(one, two)], 1500)


@check('fit-plugs', level=2, watch=['source_case', 'plugs'], slow=True)
def plugs(t):
    "There is room for plug bodies and for the first bend of their cables."
    s = script(t, 'plugs'); hits = [l for l in s.splitlines() if ' mm3 ' in l]; n = re.search(r'(\d+) pairs', s); known = {'Pi header jumper wires x display': 20, 'Screen power plug x display': 3}
    t.expect(n and int(n[1]) > 3500, 'the plug check did not finish')
    for h in hits:
        name, _, rest = h.partition(': '); t.expect(name in known and float(rest.split()[0]) <= known[name], h)
    t.concern(any('jumper wires' in h for h in hits), 'the wires on the Pi pins pass a post on the back of the screen (16 mm3 of the space set aside for them). They have to be bent beside it, as the watch list says'); t.note(f'{n[1]} pairs')


@check('fit-lower-back', level=2, watch=['source_case', 'drop'], slow=True)
def lower(t):
    "The back section, with everything in it, can be lowered over the base without hitting anything."
    with cf.ThreadPoolExecutor(3) as pool:
        got = list(pool.map(lambda h: script(t, 'drop', *h), ((0, 2, 5), (8, 12, 18), (25, 40, 60))))
    for g in got:
        t.expect('drop test hits: 0' in g, g.strip()[:300])
    t.note('Nine heights, from 0 to 60 mm. Cables are not part of this test')


@check('fit-cables', level=2, watch=['source_case', 'cables', 'design'], slow=True)
def cables(t):
    "Every cable reaches, closed and with the back set behind, and goes through nothing solid."
    s = script(t, 'cables'); L = [l for l in s.splitlines() if ' route ' in l]; t.expect(len(L) > 50, f'only {len(L)} cables')
    for l in L:
        t.expect('SHORT' not in l, l.strip()); hit = re.findall(r"'(\w+)': \((\d+)", l)
        t.expect(not hit or l.startswith('Pads ') and hit == [('padboard11', '5')], l.strip())      # those four start inside the pad board's socket
    buy = {}
    for l in L:             # plug-in cables are named "Part, hub port 3" or "Part to part", and no other cable is
        if re.match(r'[A-Z][\w ]*?(, hub port \d| to \w+ ?\d*)  ', l + '  ') and not re.search(r'\bpin\b|headphone', l):
            n = int(re.search(r'buy (\d+)', l)[1]); buy[n] = buy.get(n, 0) + 1
    t.expect(buy == {int(k): v for k, v in t.project.toml('design')['cables'].items()}, f'STEMMA cables in the model: {buy}'); t.note(f'{len(L)} cables')


@check('fit-pads-held', level=3, watch=['case'], needs=['3954.step', '3954.brd'], slow=True)
def held(t):
    "The base posts hold the pad boards well, and stay clear of the silicone's pegs and of every chip."
    import xml.etree.ElementTree as ET
    v = case(t); base = shapes.solids(v.base()); posts = v.pad_posts(); mid = [(-90 + 60 * i, 56 + 60 * j) for i in range(4) for j in range(2)]
    holes = [(float(h.get('x')), float(h.get('y'))) for h in ET.parse(t.project.path('maker:3954.brd')).getroot().find('.//board').find('plain').iter('hole') if float(h.get('drill')) > 2.5]
    for i in range(4):
        for j in range(2):          # this check and realfit.py place the maker's board here
            c = v.padboard(i, j).val().BoundingBox(); t.expect(abs(c.center.x - mid[2 * i + j][0]) < .05 and abs(c.center.y - mid[2 * i + j][1]) < .05, f'pad board {i}, {j} has moved in the case script. Move it here and in realfit.py too')
    t.expect(len(holes) == 8, f'{len(holes)} peg holes in the maker file, expected 8'); hit = 0
    for (mx, my), (x, y) in itertools.product(mid, holes):
        hit += shapes.overlap(base, shapes.solids(v.cylz(mx + x, my - y, v.PCB_Z - 6, v.PCB_Z, 2.8)))[0] > .01
    t.expect(hit == 0, f'{hit} of 64 pegs would land on a post')
    model = [s for s in cq.importers.importStep(str(t.project.path('maker:3954.step'))).solids().vals() if s.BoundingBox().DiagonalLength > .9]; low = 0
    for mx, my in mid:
        w, q = shapes.overlap(base, [s.rotate((0, 0, 0), (1, 0, 0), 180).translate(cq.Vector(mx, my, v.PCB_Z + 1.57)) for s in model]); low += w > .02
    t.expect(low == 0, f'{low} pad boards touch a post with something on their underside')
    for x, y in posts:         # the posts themselves, not just their places: solid up to the board, and no higher
        top = shapes.overlap(base, shapes.solids(v.cylz(x, y, v.PCB_Z - .5, v.PCB_Z + .5, 2)))[0]; t.expect(abs(top - 3.1416 * .5) < .1, f'the post at {x}, {y} does not end at the underside of the pad boards')
    for mx, my in mid:
        on = [p for p in posts if abs(p[0] - mx) <= 30.5 and abs(p[1] - my) <= 30.5]; t.expect(len(on) >= 4, f'the board at {mx}, {my} has {len(on)} posts')
    pads = [(x, y) for x in v.PADX for y in v.PADY]; k, d = shapes.farthest(pads, posts); bend = shapes.strip_bend(8, 2 * d, 30, 1.57, 20)
    t.expect(bend < .3, f'a hard press at {k} bends the board {bend:.2f} mm'); t.note(f'{len(posts)} posts. The pad farthest from one is {d:.1f} mm away. A hard press (8 N) there bends the board about {bend:.2f} mm')
