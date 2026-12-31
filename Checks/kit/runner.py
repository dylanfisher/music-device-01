"""Finds a project's checks, runs them side by side, and remembers each result with a fingerprint of what it looked at.

A check is a function in a file named checks_*.py in the project folder:

    from kit.runner import check

    @check('wiring-pins', level=2, watch=['design'])
    def pins(t):
        "Every wire goes to a pin that can do its job."
        t.expect(3.3 == 3.3, 'the hub gets 3.3 V')       # a false one fails the check
        t.concern(True, 'only 0.1 mm to spare')          # a true one is a worry, not a failure
        t.note('41 wires looked at')                     # shown with the result

t.project is the project. watch names files from [files] in project.toml: when one changes, the result is out of date.
needs lists downloaded maker files. If one is missing or changed, the check is reported as not run, never as passed.
tool is for checks that use another program: a function that returns its version. A new version makes the result out of date.
A result also goes out of date when the check itself, the kit, or a library in requirements.txt changes."""
import concurrent.futures as cf, datetime, functools, hashlib, importlib.metadata, importlib.util, multiprocessing, os, re, sys, time, traceback, urllib.request, zipfile
from dataclasses import dataclass, field
from pathlib import Path
from .project import Problem, Project

HIGHEST = 3          # a computer can't prove more than this. Levels 4 and 5 need the real thing.
KIT = Path(__file__).resolve().parent
_found = {}


@dataclass
class Check:
    name: str
    level: int
    watch: list
    needs: list
    slow: bool
    fn: object
    about: str
    tool: object = None
    code: list = field(default_factory=list)


class Talk:
    """What a check uses to say what it found."""
    def __init__(self, project):
        self.project, self.bad, self.worry, self.notes, self.count = project, [], [], [], 0

    def expect(self, ok, text):
        self.count += 1
        if not ok:
            self.bad.append(text)
        return bool(ok)

    def concern(self, yes, text):
        self.count += 1
        if yes:
            self.worry.append(text)
        return bool(yes)

    def note(self, text):
        self.notes.append(text)


def check(name, level, watch=(), needs=(), slow=False, tool=None):
    if not 1 <= level <= HIGHEST:
        raise Problem(f'Check {name}: level must be 1 to {HIGHEST}. Higher levels need a test on real parts.')

    def keep(fn):
        if name in _found:
            raise Problem(f'Two checks are called {name}: in {Path(_found[name].fn.__code__.co_filename).name} and {Path(fn.__code__.co_filename).name}')
        _found[name] = Check(name, level, list(watch), list(needs), slow, fn, (fn.__doc__ or '').strip().split('\n')[0], tool)
        return fn
    return keep


def load(p):
    _found.clear()
    for d in (p.folder, KIT.parent):
        if str(d) not in sys.path:
            sys.path.insert(0, str(d))
    for f in sorted(p.folder.glob('checks_*.py')):
        before = set(_found)
        spec = importlib.util.spec_from_file_location(f'{p.folder.name}_{f.stem}', f)
        m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
        for n in set(_found) - before:           # the result also depends on the check's own code and on the kit
            _found[n].code = [f, *(q for q in KIT.glob('*.py') if q.name not in ('test_kit.py', 'checklist.py', 'prove.py')), *KIT.glob('boards/*.toml')]
    return dict(_found)


@functools.cache
def versions():
    f = KIT.parent / 'requirements.txt'; out = []
    for n in re.findall(r'^[\w-]+', f.read_text(), re.M) if f.exists() else []:
        try:
            out.append(f'{n} {importlib.metadata.version(n)}')
        except importlib.metadata.PackageNotFoundError:
            out.append(f'{n} none')
    return '; '.join(out)


def mark(p, c):
    return p.fingerprint(c.watch + [f'maker:{n}' for n in c.needs], c.code, versions() + (str(c.tool()) if c.tool else ''))


def _one(folder, name):
    sys.dont_write_bytecode = True
    p = Project(folder); c = load(p)[name]; t = Talk(p); start = time.time()
    seen = mark(p, c)
    miss = p.missing(c.needs)
    if miss:
        r = dict(status='not run', details=['Maker files that are missing or changed: ' + ', '.join(miss) + '. Run: python check.py fetch'])
    else:
        try:
            c.fn(t)
            t.expect(t.count > 0, 'this check never tested anything')
            r = dict(status='fail' if t.bad else 'concern' if t.worry else 'ok', details=t.bad + t.worry, notes=t.notes)
        except Exception as e:
            r = dict(status='fail', details=[f'Stopped with an error: {type(e).__name__}: {e}'], notes=traceback.format_exc().splitlines()[-4:-1])
    if mark(p, c) != seen:
        r = dict(status='not run', details=['A watched file changed while this ran. Run it again.'])
    return name, dict(r, level=c.level, date=str(datetime.date.today()), seconds=round(time.time() - start, 1), mark=seen, files=p.hashes(c.watch))


def run(p, checks, names=(), everything=False, quick=False):
    old = p.load('results.json'); todo = []
    for n in names:
        if not any(k.startswith(n) for k in checks):
            raise Problem(f'No check starts with "{n}"')
    for k, c in checks.items():
        if names and not any(k.startswith(n) for n in names) or quick and c.slow:
            continue
        r = old.get(k)
        if everything or names or not r or r['mark'] != mark(p, c) or r['status'] == 'not run':
            todo.append(k)
    if not todo:
        print('Every result is up to date.')
    failed = 0; new = {k: v for k, v in old.items() if k in checks}
    todo.sort(key=lambda k: not checks[k].slow)      # start the slow ones first
    # a fresh process for each check, so nothing one leaves behind can change another
    with cf.ProcessPoolExecutor(max(1, min(len(todo) or 1, (os.cpu_count() or 2) - 1)), mp_context=multiprocessing.get_context('spawn'), max_tasks_per_child=1) as pool:
        for job in cf.as_completed([pool.submit(_one, str(p.folder), k) for k in todo]):
            k, r = job.result(); new[k] = r; failed += r['status'] == 'fail'
            print(f'{r["status"].upper():8s} {k:28s} {r["seconds"]:6.1f} s', flush=True)
            for d in r['details'][:12]:
                print('         -', d, flush=True)
            p.save('results.json', new)              # keep what is done if the run is stopped
    p.save('results.json', new)
    still = [k for k, r in new.items() if r['status'] == 'fail']       # a failure counts until it is fixed, also when it did not run this time
    print(f'{len(todo)} run, {failed} failed.' + (f' Failing now: {", ".join(sorted(still))}' if still else ''))
    return len(still)


def fetch(p):
    p.maker_dir.mkdir(exist_ok=True); bad = 0
    for m in p.conf.get('maker', []):
        f = p.maker_dir / m['file']
        if not f.exists():
            print('getting', m['file']); f.parent.mkdir(parents=True, exist_ok=True); part = f.with_name(f.name + '.part')
            try:
                with urllib.request.urlopen(urllib.request.Request(m['url'], headers={'User-Agent': 'hardware-checks'}), timeout=120) as r:
                    part.write_bytes(r.read())
                if m.get('inside'):                  # the file sits in a zip
                    with zipfile.ZipFile(part) as z:
                        data = z.read(m['inside'])
                    part.write_bytes(data)
                part.rename(f)
            except Exception as e:
                part.unlink(missing_ok=True); print('  could not get it:', e); bad = 1; continue
        got = hashlib.sha256(f.read_bytes()).hexdigest()
        if m.get('sha256') and got != m['sha256']:
            print(f'  {m["file"]} is not the version this project was checked with. The maker may have changed it: compare before you trust it.'); bad = 1
        elif not m.get('sha256'):
            print(f'  add this to project.toml:  sha256 = "{got}"')
    print('Maker files are complete.' if not bad else 'Some maker files need attention.')
    return bad
