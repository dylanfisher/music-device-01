"""One project's settings, and the fingerprints that show when its files have changed."""
import hashlib, json, tomllib
from pathlib import Path


class Problem(Exception):
    """Something the person has to fix, shown without a traceback."""


def read_toml(f):
    try:
        return tomllib.loads(Path(f).read_text())
    except tomllib.TOMLDecodeError as e:
        raise Problem(f'{f} has a typing mistake: {e}')


class Project:
    def __init__(self, folder):
        self.folder = Path(folder).resolve()
        f = self.folder / 'project.toml'
        if not f.exists():
            raise Problem(f'No project.toml in {self.folder}')
        self.conf = read_toml(f)
        try:
            self.name = self.conf['project']['name']
            self.root = (self.folder / self.conf['project'].get('root', '..')).resolve()
            self.stages = self.conf['project']['stages']
        except KeyError as e:
            raise Problem(f'project.toml has no {e} under [project]')
        self.files = self.conf.get('files', {})
        self.maker_dir = self.folder / 'makers'

    def path(self, name):
        """The one file with this short name in [files]."""
        got = self.paths(name)
        if len(got) != 1:
            raise Problem(f'"{name}" should be one file, but it matches {len(got)}')
        return got[0]

    def paths(self, name):
        if name.startswith('maker:'):
            got = [self.maker_dir / name[6:]]
        elif name in self.files:
            v = self.files[name]
            got = [q for g in ([v] if isinstance(v, str) else v) for q in sorted(self.root.glob(g))]
        else:
            raise Problem(f'"{name}" is not listed under [files] in project.toml')
        if not got or not all(q.exists() for q in got):
            raise Problem(f'No file found for "{name}". Looked for {self.files.get(name, name)} in {self.root}')
        return got

    def read(self, name):
        return self.path(name).read_text()

    def toml(self, name):
        return read_toml(self.path(name))

    def missing(self, needs):
        """Maker files that are not here, or are not the version listed in project.toml."""
        want = {m['file']: m.get('sha256') for m in self.conf.get('maker', [])}; bad = []
        for n in needs:
            f = self.maker_dir / n
            if not f.exists():
                bad.append(n)
            elif want.get(n) and hashlib.sha256(f.read_bytes()).hexdigest() != want[n]:
                bad.append(f'{n} (a different version than the one listed)')
        return bad

    def fingerprint(self, names, extra=(), also=''):
        """Changes when any watched file changes, appears or goes away."""
        h = hashlib.sha256(also.encode())
        for n in sorted(names):
            try:
                qs = self.paths(n)
            except Problem:
                qs = []
            h.update(f'{n}:{len(qs)}'.encode())
            for q in qs:
                h.update(q.name.encode() + hashlib.sha256(q.read_bytes()).digest())
        for q in sorted(extra):
            h.update(hashlib.sha256(Path(q).read_bytes()).digest())
        return h.hexdigest()[:16]

    def hashes(self, names):
        """A short mark for each watched name, to say later which of them changed."""
        return {n: self.fingerprint([n]) for n in names}

    def changed(self, names, old):
        """The watched names that differ from an earlier hashes()."""
        return [n for n, h in self.hashes(names).items() if old and old.get(n) != h]

    def load(self, name):
        f = self.folder / name
        return json.loads(f.read_text()) if f.exists() else {}

    def save(self, name, data):
        (self.folder / name).write_text(json.dumps(data, indent=1, sort_keys=True, ensure_ascii=False) + '\n')
