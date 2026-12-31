#!/usr/bin/env python3
"""Checks for a hardware project, and the checklist that keeps score.

    python check.py run                run every check that is new or out of date, then rewrite the checklist
    python check.py run fit wiring     run only the checks whose name starts with these words (always reruns them)
    python check.py run --all          run everything again
    python check.py run --quick        leave out the slow ones
    python check.py prove              plant known mistakes in a copy, and see that the checks catch them
    python check.py prove lines-hub    only the mistakes for one check
    python check.py report             rewrite the checklist without running anything
    python check.py list               show the project's checks
    python check.py sign fit.pads      say that a hand-written answer still holds, after rereading it
    python check.py fetch              download the makers' files the project lists
    python check.py new <folder>       start another project

Add -p <folder> to choose the project. With only one project next to this file, you can leave it out."""
import argparse, shutil, sys
if sys.version_info < (3, 11):
    sys.exit('This needs Python 3.11 or newer. This one is ' + sys.version.split()[0] + '. See "Use it" in README.md.')
from pathlib import Path
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE)); sys.dont_write_bytecode = True
from kit import checklist, prove, runner
from kit.project import Project, Problem


def pick(folder):
    if folder:
        return next((q for q in (Path(folder), HERE / folder) if (q / 'project.toml').exists()), Path(folder))
    found = sorted(p.parent for p in HERE.glob('*/project.toml'))
    if len(found) != 1:
        raise Problem('Say which project with -p. Found: ' + (', '.join(p.name for p in found) or 'none'))
    return found[0]


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument('do', choices='run prove report list sign fetch new'.split())
    a.add_argument('names', nargs='*')
    a.add_argument('-p', '--project')
    a.add_argument('--all', action='store_true')
    a.add_argument('--quick', action='store_true')
    a = a.parse_args()
    if a.do == 'new':
        if len(a.names) != 1:
            raise Problem('Give one folder name, for example: python check.py new lamp')
        to = Path(a.names[0]) if '/' in a.names[0] else HERE / a.names[0]
        if to.exists():
            raise Problem(f'{to} already exists')
        shutil.copytree(HERE / 'kit' / 'starter', to); f = to / 'project.toml'; top = HERE.parent.resolve(); here = to.resolve()
        top = top if top in here.parents else here.parent
        f.write_text(f.read_text().replace('CHANGE-ME', str(here.relative_to(top) / 'design.toml')).replace('"My project"', f'"{to.name}"').replace('root = "../.."', f'root = "{"/".join([".."] * len(here.relative_to(top).parts))}"'))
        print(f'Made {to}. Next:\n  1. choose your stages in project.toml\n  2. describe your parts and wires in design.toml\n  3. python check.py run -p {a.names[0]}')
        return 0
    p = Project(pick(a.project))
    if a.do == 'fetch':
        return runner.fetch(p)
    if a.do == 'sign':
        return checklist.sign(p, a.names)
    checks = runner.load(p)
    if a.do == 'list':
        for c in checks.values():
            print(f'{c.name:28s} level {c.level}{"  slow" if c.slow else "      "}  {c.about}')
        return 0
    if a.do == 'prove':
        return prove.prove(p, checks, a.names)
    failed = runner.run(p, checks, a.names, a.all, a.quick) if a.do == 'run' else 0
    print(checklist.write(p, checks))
    return 1 if failed else 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except Problem as e:
        sys.exit(f'Stopped: {e}')
