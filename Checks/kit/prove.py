"""Proves that the checks can fail. Each [[mistake]] in project.toml is planted in a temporary copy of the project, and the named check must catch it.

    [[mistake]]
    what = "The hub is on the 5 V pin"
    file = "design"                     # a short name from [files]
    find = 'from = "17"'                # text that is in the file exactly once
    put = 'from = "2"'
    check = "wiring-pins"
    says = "gives 5.0 V"                # part of the message it must give

Instead of find and put:
    swap = "path/to/other file"           # replaces the whole file
    tear = true                          # takes one triangle out of an STL
A check that crashes has not caught anything, unless the mistake says  crash = true."""
import concurrent.futures as cf, multiprocessing, os, shutil, tempfile
from pathlib import Path
from .project import Problem, Project
from .runner import _one, mark


def copy(p, to):
    """Copies only the listed files and the project folder. Maker files are linked, not copied: the checks only read them."""
    for n in p.files:
        for q in p.paths(n):
            d = to / q.relative_to(p.root); d.parent.mkdir(parents=True, exist_ok=True); shutil.copy2(q, d)
    here = to / p.folder.relative_to(p.root); shutil.copytree(p.folder, here, dirs_exist_ok=True, ignore=shutil.ignore_patterns('makers', '__pycache__'))
    if p.maker_dir.exists():
        (here / 'makers').symlink_to(p.maker_dir)
    return here


def clean_names(ms):
    return sorted({m['check'] for m in ms})


def _plant(folder, m, clean):
    p = Project(folder)
    with tempfile.TemporaryDirectory() as t:
        t = Path(t).resolve(); q = Project(copy(p, t)); f = q.path(m['file'])
        if 'swap' in m:
            shutil.copy2(p.root / m['swap'], f)
        elif m.get('tear'):
            b = f.read_bytes(); n = int.from_bytes(b[80:84], 'little')
            if len(b) != 84 + 50 * n:
                return m['what'], False, f'{f.name} is not a binary STL'
            f.write_bytes(b[:80] + (n - 1).to_bytes(4, 'little') + b[84:-50])
        else:
            s = f.read_text(); n = s.count(m['find'])
            if n != 1:
                return m['what'], False, f'the text to find is in the file {n} times, not once'
            f.write_text(s.replace(m['find'], m['put']))
        r = _one(str(q.folder), m['check'])[1]
    said = ' '.join(r['details'])
    if r['status'] not in ('fail', 'concern'):
        return m['what'], False, f'{m["check"]} said {r["status"]}, so it did not notice'
    if 'Stopped with an error' in said and not m.get('crash'):
        return m['what'], False, f'{m["check"]} crashed instead of noticing it: {said[:200]}'
    if m['says'] in clean:
        return m['what'], False, f'{m["check"]} already says this without the mistake, so it proves nothing: {clean[:200]}'
    return m['what'], m['says'] in said, f'{m["check"]} did complain, but not about this: {said[:200]}'


def prove(p, checks, names=()):
    ms = p.conf.get('mistake', []); lost = [m['check'] for m in ms if m['check'] not in checks]
    if lost:
        raise Problem(f'A [[mistake]] names a check that does not exist: {lost[0]}')
    if odd := set(names) - {m['check'] for m in ms}:
        raise Problem(f'No mistake is planted for: {", ".join(sorted(odd))}')
    ms = [m for m in ms if not names or m['check'] in names]
    bad = 0; saved = p.load('results.json'); clean = {}
    with cf.ProcessPoolExecutor(max(1, min(len(ms) or 1, (os.cpu_count() or 2) - 1)), mp_context=multiprocessing.get_context('spawn'), max_tasks_per_child=1) as pool:
        # first, what each check says without any mistake. A saved result will do if it is up to date
        new = [k for k in {m['check'] for m in ms} if saved.get(k, {}).get('mark') != mark(p, checks[k]) or saved[k]['status'] == 'not run']
        for job in cf.as_completed([pool.submit(_one, str(p.folder), k) for k in new]):
            k, r = job.result(); saved[k] = r
        off = [k for k in clean_names(ms) if saved[k]['status'] == 'not run']
        if off:
            raise Problem(f'{off[0]} can not run here: {saved[off[0]]["details"][0]}')
        clean = {k: ' '.join(saved[k]['details']) for k in clean_names(ms)}
        for job in cf.as_completed([pool.submit(_plant, str(p.folder), m, clean[m['check']]) for m in ms]):
            what, ok, said = job.result(); bad += not ok; print('CAUGHT ' if ok else 'MISSED ', what + ('' if ok else f'\n         - {said}'), flush=True)
    never = sorted(set(checks) - {m['check'] for m in ms})
    print(f'{len(ms) - bad} of {len(ms)} planted mistakes were caught.' + (f' No mistake planted yet for: {", ".join(never)}' if never and not names else ''))
    return 1 if bad else 0
