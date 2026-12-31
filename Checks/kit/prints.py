"""Is a file ready to print? Looks at the mesh, then slices it with Bambu Studio if that is installed."""
import json, plistlib, re, shutil, subprocess, tempfile
from pathlib import Path
import numpy as np, trimesh

BAMBU = Path('/Applications/BambuStudio.app/Contents')


def mesh(path):
    """Facts about an STL: closed, size, volume, and the area that would print in thin air (steeper than 46 degrees, above the bed)."""
    m = trimesh.load(path); low = m.bounds[0][2]
    hang = (m.face_normals[:, 2] < -.72) & (m.triangles_center[:, 2] > low + .3)
    return dict(closed=bool(m.is_watertight), size=(m.bounds[1] - m.bounds[0]).round(2).tolist(), cm3=abs(m.volume) / 1000, overhang_mm2=float(m.area_faces[hang].sum()), bodies=int(m.body_count))


def apart(path, shape):
    """The farthest any point of a print file is from the surface of a CadQuery shape, and the other way round, in mm.
    Both are centered and set on the bed first. Finds a post that moved half a millimeter, or a missing hole, which size and volume don't."""
    a = trimesh.load(path); p, f = shape.val().tessellate(.05, .2); b = trimesh.Trimesh([q.toTuple() for q in p], f)
    for m in (a, b):
        c = (m.bounds[0] + m.bounds[1]) / 2; m.apply_translation((-c[0], -c[1], -m.bounds[0][2]))
    def far(m, n):
        # corners, and a point for every few mm2 of surface: the corners of a filled-in hole lie on the flat face that replaced it
        at = np.vstack([m.vertices, trimesh.sample.sample_surface(m, max(500, int(m.area / 4)), seed=1)[0]])
        return max(float(trimesh.proximity.closest_point(n, at[i:i + 2000])[1].max()) for i in range(0, len(at), 2000))
    return max(far(a, b), far(b, a))


def _settings(kind, name):
    """Bambu's settings files build on each other. This joins the chain into one complete set."""
    d = json.loads((BAMBU / 'Resources/profiles/BBL' / kind / f'{name}.json').read_text()); o = {}
    for i in [d.get('inherits'), *d.get('include', [])]:
        if i:
            o.update({k: v for k, v in _settings(kind, i).items() if k not in ('name', 'from')})
    o.update(d); return {k: v for k, v in o.items() if k not in ('inherits', 'include')}


def slicer_version():
    try:
        return plistlib.loads((BAMBU / 'Info.plist').read_bytes()).get('CFBundleShortVersionString')
    except OSError:
        return 'no slicer'


def can_slice():
    return (BAMBU / 'MacOS/BambuStudio').exists()


def slice_stl(path, printer, process, filament, change, bed='Textured PEI Plate', center=(128, 128)):
    """Slice one STL and read the result. change: settings to replace, for example dict(wall_loops='4').
    Returns grams, minutes, layers, the kinds of moves used, and what the slicer complained about."""
    with tempfile.TemporaryDirectory() as t:
        t = Path(t); m = trimesh.load(path); c = (m.bounds[0] + m.bounds[1]) / 2; m.apply_translation((center[0] - c[0], center[1] - c[1], -m.bounds[0][2])); m.export(t / 'part.stl')
        for kind, name, extra in (('machine', printer, {}), ('process', process, change), ('filament', filament, {})):
            s = _settings(kind, name)
            (t / f'{kind}.json').write_text(json.dumps({**s, **extra, 'from': 'system'}))
        r = subprocess.run([str(BAMBU / 'MacOS/BambuStudio'), '--slice', '0', '--debug', '2', '--load-settings', f'{t}/machine.json;{t}/process.json', '--load-filaments', f'{t}/filament.json',
                            '--curr-bed-type', bed, '--arrange', '0', '--orient', '0', '--outputdir', str(t), str(t / 'part.stl')], capture_output=True, text=True, timeout=600, cwd=t)
        g = t / 'plate_1.gcode'
        if not g.exists():
            why = json.loads((t / 'result.json').read_text())['error_string'] if (t / 'result.json').exists() else (r.stdout + r.stderr)[-300:]
            raise RuntimeError('Bambu Studio could not slice it: ' + why)
        text = g.read_text(errors='replace')
    clock = re.search(r'total estimated time: ([^\n]+)', text)[1]; mins = sum(int(n) * dict(d=1440, h=60, m=1, s=1 / 60)[u] for n, u in re.findall(r'(\d+)([dhms])', clock))
    conf = dict(re.findall(r'^; (\w+) = (.*)$', text, re.M))
    lost = [k for k in change if k not in conf]
    if lost:
        raise ValueError(f'Bambu Studio has no setting called {lost[0]}')
    return dict(grams=float(re.search(r'total filament weight \[g\] : ([\d.]+)', text)[1]), minutes=round(mins), layers=int(re.search(r'total layer number: (\d+)', text)[1]),
                kinds={k: text.count(f'; FEATURE: {k}\n') for k in set(re.findall(r'^; FEATURE: (.+)$', text, re.M))}, used={k: conf.get(k) for k in change})
