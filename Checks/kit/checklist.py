"""The checklist: questions from the stage files, a project's answers, and an honest score for each.

An answer's score is never higher than its evidence:
  - a failed check scores 0, and a check that has not run or is out of date scores at most 1
  - checks run by a computer score at most 3, and an answer scores no higher than its weakest check
  - an answer written by hand needs a note. Without a file to watch, it scores at most 2
  - levels 4 and 5 need a "tried" entry, which says when, by whom and on what
  - an answer that watches files has to be signed again when they change"""
import datetime
from pathlib import Path
from .project import Problem, read_toml

STAGES = Path(__file__).resolve().parent / 'stages'
LEVELS = {0: ('Unknown', 'Nobody has looked, or the check failed.'),
          1: ('Reasoned', 'Thought through or read about. No numbers.'),
          2: ('Calculated', 'Worked out or simulated, using published or estimated numbers.'),
          3: ('Cross-checked', "Agrees with the maker's own files, or with the real program code."),
          4: ('Tried', 'Tested on the real part.'),
          5: ('Proven', 'Tested in the finished device, over time.')}
GATES = ['order', 'print', 'solder', 'power', 'close', 'use']
GATE_TEXT = dict(order='ordering parts', print='printing the case', solder='soldering', power='first power-on', close='closing the case', use='everyday use')
ANSWER = {'level', 'note', 'link', 'checks', 'watch', 'tried', 'skip', 'accepted'}


def questions(p):
    """Every question in the stages the project chose, in order. A project can add its own in [[extra]]."""
    out = {}
    for s in p.stages:
        f = p.folder / 'stages' / f'{s}.toml'
        f = f if f.exists() else STAGES / f'{s}.toml'
        if not f.exists():
            raise Problem(f'No stage called "{s}". Ready-made: ' + ', '.join(sorted(q.stem for q in STAGES.glob('*.toml'))))
        d = read_toml(f)
        own = [e for e in p.conf.get('extra', []) if e.get('stage') == s]
        for q in d['item'] + own:
            k = f'{s}.{q["id"]}'
            if k in out:
                raise Problem(f'Two questions are called {k}')
            if q['before'] not in GATES or not 1 <= q['aim'] <= 5:
                raise Problem(f'{k}: "before" must be one of {GATES}, and "aim" 1 to 5')
            out[k] = dict(q, stage=s, title=d['title'])
    lost = [e for e in p.conf.get('extra', []) if e.get('stage') not in p.stages]
    if lost:
        raise Problem(f'An [[extra]] question is in a stage the project does not use: {lost[0]}')
    return out


def answers(p):
    f = p.folder / 'answers.toml'
    d = read_toml(f) if f.exists() else {}
    return {f'{s}.{k}': v for s, m in d.items() for k, v in m.items()}


def score(p, key, a, results, checks, signed):
    """Returns (level, state, reasons). state is ok, concern, fail, stale, open or skip."""
    if not a:
        return 0, 'open', ['no answer yet']
    if set(a) - ANSWER:
        raise Problem(f'{key}: unknown words in the answer: {sorted(set(a) - ANSWER)}')
    if a.get('skip'):
        return 0, 'skip', [a['skip']]
    from .runner import mark
    if not isinstance(a.get('checks', []), list) or not isinstance(a.get('watch', []), list):
        raise Problem(f'{key}: write checks and watch as lists, like ["one"]')
    if a.get('level') is not None and (not isinstance(a['level'], int) or isinstance(a['level'], bool)):
        raise Problem(f'{key}: write the level as a plain number, like 2')
    level = a.get('level'); worry = []; why = []; state = 'ok'; auto = []
    order = ['ok', 'concern', 'stale', 'fail']
    def worse(s):
        nonlocal state
        state = max(state, s, key=order.index)
    for c in a.get('checks', []):
        if c not in checks:
            raise Problem(f'{key} names a check that does not exist: {c}')
        r = results.get(c); auto.append(checks[c].level)
        if not r or r['status'] == 'not run':
            worse('stale'); why.append(f'{c} has not run')
        elif r['mark'] != mark(p, checks[c]):
            worse('stale'); ch = p.changed(checks[c].watch, r.get('files')); why.append(f'{c} is out of date: ' + (', '.join(ch) + ' changed' if ch else 'the check, the kit or a library changed'))
        elif r['status'] != 'ok':
            worse(r['status']); why += r['details']; worry += r['details'] if r['status'] == 'concern' else []
    if level is None and not auto:
        raise Problem(f'{key}: an answer needs a level, checks, or a reason to skip it')
    if level is None:
        level = min(auto)
    if not 0 <= level <= 5:
        raise Problem(f'{key}: level must be 0 to 5')
    if level > 3:
        t = a.get('tried')
        if not (isinstance(t, dict) and isinstance(t.get('date'), datetime.date) and t.get('by') and t.get('what')):
            raise Problem(f'{key}: level {level} needs  tried = {{ date = 2027-01-31, by = "...", what = "..." }}')
        if t['date'] > datetime.date.today():
            raise Problem(f'{key}: the test date {t["date"]} is in the future')
    elif auto and level > min(auto):
        raise Problem(f'{key}: level {level} is higher than its checks can show ({min(auto)})')
    elif not auto and level and not a.get('note'):
        raise Problem(f'{key}: say how you know, with a note')
    elif not auto and level > 2 and not a.get('watch'):
        raise Problem(f'{key}: level 3 by hand needs watch = [...], so it goes out of date when those files change')
    if a.get('link') and not (p.folder / a['link'].split('#')[0]).exists():
        raise Problem(f'{key}: the note {a["link"]} does not exist')
    if a.get('watch') and signed.get(key, {}).get('mark') != p.fingerprint(a['watch']):
        worse('stale'); ch = p.changed(a['watch'], signed.get(key, {}).get('files')); why.append((', '.join(ch) or 'its files') + ' changed since it was signed' if key in signed else 'not signed yet')
    if state == 'fail':
        level = 0
    if state == 'stale':
        level = min(level, 1)
    for ok in a.get('accepted', []):
        if not (isinstance(ok, dict) and ok.get('concern') and ok.get('why')):
            raise Problem(f'{key}: write accepted = [{{ concern = "words from the concern", why = "why it is fine" }}]')
    if state == 'concern' and all(any(ok['concern'] in w for ok in a.get('accepted', [])) for w in worry):     # a new or different concern is not covered
        state = 'ok'; why = ['accepted: ' + ok['why'] for ok in a['accepted']] + why
    return level, state, why


def sign(p, names):
    q, a, signed = questions(p), answers(p), p.load('signed.json')
    if not names:
        raise Problem('Name the answers to sign, for example: python check.py sign parts.sizes')
    for k in names:
        if k not in q or k not in a:
            raise Problem(f'No answer called {k}')
        if not a[k].get('watch'):
            raise Problem(f'{k} does not watch any files, so there is nothing to sign')
        for n in a[k]['watch']:
            p.paths(n)                               # stops here if a file is missing
        signed[k] = dict(date=str(datetime.date.today()), mark=p.fingerprint(a[k]['watch']), files=p.hashes(a[k]['watch'])); print('signed', k)
    p.save('signed.json', signed); return 0


def judge(p, checks):
    q, a, results, signed = questions(p), answers(p), p.load('results.json'), p.load('signed.json')
    lost = set(a) - set(q)
    if lost:
        raise Problem(f'Answers without a question: {sorted(lost)}')
    rows = {}
    for k, i in q.items():
        level, state, why = score(p, k, a.get(k, {}), results, checks, signed)
        rows[k] = dict(i, level=level, state=state, why=why, answer=a.get(k, {}), ready=state == 'skip' or state == 'ok' and level >= i['aim'])
    return rows


def cell(t):
    return str(t).replace('|', '\\|').replace('\n', ' ').strip()


def write(p, checks):
    rows = judge(p, checks); results = p.load('results.json'); face = dict(ok='ok', concern='concern', fail='**failed**', stale='out of date', open='open', skip='not needed')
    o = [f'# {p.name}: checklist', '', 'Made by `check.py`. Change `answers.toml`, not this file.', '',
         'A project is only as sure as its weakest answer, so there is no average score here. Each step says what still stands in its way.', '', '## Can we go ahead?', '',
         '| Before this step | Ready | Still to do |', '|---|---|---|']
    done = []
    for g in GATES:
        done.append(g); mine = [k for k in rows if rows[k]['before'] in done]; now = [k for k in mine if rows[k]['before'] == g]
        if now:
            left = [k for k in mine if not rows[k]['ready']]
            here = [k for k in left if k in now]; earlier = len(left) - len(here)
            s = ', '.join(f'`{k}`' for k in here) + (f'{"; " if here else ""}{earlier} from earlier steps' if earlier else '')
            o.append(f'| {GATE_TEXT[g].capitalize()} | {"**yes**" if not left else f"{len(now) - len(here)} of {len(now)}"} | {s or "nothing"} |')
    todo = [k for g in GATES for k in rows if rows[k]['before'] == g and not rows[k]['ready']][:5]
    if todo:
        o += ['', '## Next', '', 'The first things to do. Numbers in brackets are the level it has now and the level it needs.', '']
        for k in todo:
            r = rows[k]; o.append(f'1. **{r["ask"]}** `{k}` ({"has a concern" if r["state"] == "concern" else "failed" if r["state"] == "fail" else "out of date" if r["state"] == "stale" else str(r["level"]) + " of " + str(r["aim"])}). ' + (cell(r['why'][0]) if r['state'] in ('concern', 'fail', 'stale') else r['how']))
        eg = next((k for k in todo if rows[k]['aim'] > 3), None) or todo[0]; s, i = eg.split('.', 1)
        o += ['', f'Write what you find in `answers.toml`, then run `python check.py run`. For example, for `{eg}`:', '', '```toml', f'[{s}]',
              f'{i} = {{ level = 4, tried = {{ date = {datetime.date.today()}, by = "your name", what = "what you measured, with the number" }} }}' if rows[eg]['aim'] > 3 else f'{i} = {{ level = {rows[eg]["aim"]}, note = "how you know" }}', '```', '',
              'Out of date means something changed since. For a check, use `python check.py run`. For your own answer, read it again, then use `python check.py sign` with its name. A concern stays until it is fixed, or until the owner accepts it with `accepted = [{ concern = "words from it", why = "why it is fine" }]`.']
    o += ['', '## How sure is each answer?', '', '| Level | Name | Means |', '|---|---|---|'] + [f'| {n} | {a} | {b} |' for n, (a, b) in LEVELS.items()]
    for s in p.stages:
        mine = {k: r for k, r in rows.items() if r['stage'] == s}
        if not mine:
            continue
        o += ['', f'## {next(iter(mine.values()))["title"]}', '', '| | Question | Level | Wanted | State | How we know |', '|---|---|---|---|---|---|']
        for k, r in mine.items():
            a = r['answer']; n = a.get('note', ''); how = [n] if n else []
            if r['why'] and r['state'] != 'skip':
                how.append('; '.join(r['why'][:4]) + (f' (and {len(r["why"]) - 4} more)' if len(r['why']) > 4 else ''))
            if r['state'] == 'skip':
                how = [a['skip']]
            if r['state'] == 'open':
                how = ['To do: ' + r['how']]
            if a.get('tried'):
                t = a['tried']; how.append(f'Tried {t["date"]} by {t["by"]}: {t["what"]}')
            if a.get('checks'):
                how.append('Checked by ' + '; '.join(f'`{c}`' + (f' ({results[c]["notes"][0]})' if r['state'] == 'ok' and results.get(c, {}).get('notes') else '') for c in a['checks']))
            if a.get('link'):
                how.append(f'[Full note]({a["link"]})')
            lv = '' if r['state'] == 'skip' else f'{r["level"]} {LEVELS[r["level"]][0]}'
            o.append('| ' + ' | '.join(cell(x) for x in ('✓' if r['ready'] else '', f'**{r["ask"]}** `{k}`', lv, r['aim'], 'not sure enough yet' if r['state'] == 'ok' and not r['ready'] else face[r['state']], '<br>'.join(how))) + ' |')
    if checks:
        o += ['', '## Every check', '', '| Check | What it tests | Level | Result | Run on |', '|---|---|---|---|---|']
        from .runner import mark
        for k, c in checks.items():
            r = results.get(k); st = 'not run' if not r else 'out of date' if r['mark'] != mark(p, c) and r['status'] != 'not run' else r['status']
            extra = '<br>'.join(cell(x) for x in (r or {}).get('notes', [])) if r and r['status'] != 'fail' else ''
            o.append(f'| `{k}` | {cell(c.about)}{"<br>" + extra if extra else ""} | {c.level} | {st} | {(r or {}).get("date", "")} |')
    (p.folder / 'CHECKLIST.md').write_text('\n'.join(o) + '\n')
    n = [r for r in rows.values() if r['state'] != 'skip']
    return f'{sum(r["ready"] for r in n)} of {len(n)} answers are ready, {sum(r["state"] == "concern" for r in n)} have a concern, {sum(r["state"] == "open" for r in n)} are open. See {p.folder.name}/CHECKLIST.md'
