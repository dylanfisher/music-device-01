"""Are the files to print whole, up to date, and printable without supports?"""
import re, sys
import cadquery as cq
from kit import prints
from kit.runner import check

PIECES = 'deck bar base frame button_bar button_cap fit_test long_test'.split()
SET = dict(wall_loops='4', top_shell_layers='5', bottom_shell_layers='5', sparse_infill_density='20%', sparse_infill_pattern='gyroid', enable_support='0', brim_type='no_brim')
# area in mm2 that hangs in the air by design: bridges over the cable-tie loops, the cap's recess, and slopes just past 45 degrees
HANG = dict(bar=760, base=120, button_cap=50)


def files(t):
    got = {q.stem.removeprefix('visor_'): q for q in t.project.paths('stl')}
    t.expect(sorted(got) == sorted(PIECES), f'print files: {sorted(got)}'); return got


@check('print-mesh', level=3, watch=['stl'])
def mesh(t):
    "Every print file is closed, in one piece, fits the bed, and has no new overhangs."
    for k, f in files(t).items():
        m = prints.mesh(f); t.expect(m['closed'], f'{k} has holes in its surface'); t.expect(m['bodies'] == 1, f'{k} is in {m["bodies"]} pieces')
        t.expect(max(m['size'][:2]) <= 250.05, f'{k} is {m["size"]} mm'); t.expect(m['overhang_mm2'] <= HANG.get(k, 5), f'{k} has {m["overhang_mm2"]:.0f} mm2 hanging in the air, expected {HANG.get(k, 5)} at most')


@check('print-current', level=3, watch=['stl', 'step', 'case'], slow=True)
def current(t):
    "The print files are what the case script makes today, down to 0.1 mm."
    sys.path.insert(0, str(t.project.path('case').parent)); import visor_case as v
    now = {**v.printed(), 'fit_test': v.fit_test(), 'long_test': v.long_test()}; stl = files(t); step = {q.stem.removeprefix('visor_'): q for q in t.project.paths('step')}
    t.expect(sorted(now) == sorted(PIECES), f'the script makes {sorted(now)}'); t.expect(sorted(step) == sorted(PIECES), f'STEP files: {sorted(step)}'); turn = dict(deck=180, frame=180, bar=-90)              # the script turns these for printing
    for k, s in now.items():
        s = s.rotate((0, 0, 0), (1, 0, 0), turn[k]) if k in turn else s
        for kind, d in (('STL', prints.apart(stl[k], s)), ('STEP', prints.apart(stl[k], cq.importers.importStep(str(step[k]))))):
            t.expect(d < .1, f'{k}: the {kind} file is up to {d:.2f} mm different' + (' from what the script makes' if kind == 'STL' else ' from the STL'))


@check('print-slices', level=3, watch=['stl', 'watch_list', 'guide'], slow=True, tool=prints.slicer_version)
def slices(t):
    "Every piece slices in Bambu Studio for a P2S with the guide's settings, and takes as long as the watch list says."
    if not prints.can_slice():
        raise RuntimeError('Bambu Studio is not installed here')
    guide = re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', t.project.read('guide')))
    for says in ('Layer height 0.2 mm, with a 0.4 mm nozzle', f'Walls {SET["wall_loops"]} loops', f'Top and bottom {SET["top_shell_layers"]} layers', f'Infill {SET["sparse_infill_density"]} {SET["sparse_infill_pattern"]}', 'Supports and brim Both off'):
        t.expect(says in guide, f'the guide no longer says "{says}", so this check slices with other settings')
    text = re.sub(r'<[^>]+>', ' ', t.project.read('watch_list')); names = dict(deck='Pad deck', bar='Back section', base='Base', frame='Screen frame', button_bar='Button bar', fit_test='Fit test', long_test='Long test', button_cap='Button caps, 4'); grams = 0
    for k, f in files(t).items():
        r = prints.slice_stl(f, 'Bambu Lab P2S 0.4 nozzle', '0.20mm Standard @BBL P2S', 'Bambu PETG Basic @BBL P2S 0.4 nozzle', SET)
        t.expect(not any('upport' in x for x in r['kinds']), f'{k} got supports'); t.expect(r['used'] == {a: b for a, b in SET.items()}, f'{k}: the slicer changed a setting: {r["used"]}')
        n = 4 if k == 'button_cap' else 1; grams += n * r['grams']; m = re.search(names[k] + r'\s+(?:(\d+) h )?(\d+) min(?: each)?\s+(\d+) g', text)
        if t.expect(m, f'{k} is not in the watch list table'):
            say = int(m[1] or 0) * 60 + int(m[2]); t.expect(abs(say - r['minutes']) <= max(10, .1 * say), f'{k}: the watch list says {say} min, the slicer says {r["minutes"]}'); t.expect(abs(int(m[3]) - n * r['grams']) <= 2, f'{k}: the watch list says {m[3]} g, the slicer says {n * r["grams"]:.0f}')
        t.note(f'{k}: {r["minutes"]} min, {r["grams"]:.0f} g')
    t.expect(grams < 700, f'{grams:.0f} g in all'); t.note(f'{grams:.0f} g in all')
