"""Do the guide, the lists, the wiring page and the programs all say the same thing?"""
import html, re, subprocess
from kit import wiring
from kit.runner import check


def words(s):
    s = re.sub(r'<(style|script)[\s\S]*?</\1>', '', s); return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s)))


@check('papers-copies', level=3, watch=['case', 'source_case', 'program', 'source_program', 'guide', 'setup', 'installer'])
def copies(t):
    "Files kept in two places are the same, and the guide shows the program and settings that are in the Software folder."
    p = t.project; t.expect(p.read('case') == p.read('source_case'), 'the two copies of visor_case.py differ'); t.expect(p.read('program') == p.read('source_program'), 'the two copies of the test program differ')
    blocks = [html.unescape(re.sub(r'<[^>]+>', '', b)).strip() for b in re.findall(r'<code[^>]*>([\s\S]*?)</code>', p.read('guide'))]; t.expect(p.read('program').strip() in blocks, 'the program in the guide is not the one in the Software folder')
    lines = lambda s: [l.strip() for l in s.splitlines() if l.strip()]; box = next((b for b in blocks if 'dtoverlay=i2c2-pi5' in b), ''); t.expect(lines(box) == lines(p.read('setup')[p.read('setup').index('[all]'):]), 'the settings in the guide differ from the settings file')
    apt = lambda s: set(re.search(r'apt install -y ([^\n]*)', s)[1].split()); t.expect(apt(p.read('installer')) == apt(next(b for b in blocks if 'apt install' in b)), 'the guide and install_tools.sh install different system programs')
    pip = lambda s: set(re.search(r'pip install ([\s\S]*?)(?:\nls|\ngit)', s)[1].replace('\\', ' ').split()); t.expect(pip(p.read('installer')) == pip(next(b for b in blocks if 'pip install adafruit' in b)), 'the guide and install_tools.sh install different things')


@check('papers-pins', level=3, watch=['design', 'guide', 'cables', 'source_case', 'program', 'setup'])
def pins(t):
    "The guide's pin chart, its steps, the cable model, the program and the Pi settings all match design.toml."
    d = t.project.toml('design'); board = wiring.board(d['controller']['board']); g = t.project.read('guide'); w = words(g); used = {x['from']: x['to'] for x in d['wire'] if x['from'] in board['pins']}
    chart = re.search(r'<table class="pins">[\s\S]*?</table>', g)[0]; cells = {}
    for row in re.findall(r'<tr>([\s\S]*?)</tr>', chart):
        c = [words(x).strip() for x in re.findall(r'<td[^>]*>([\s\S]*?)</td>', row)]; n = [i for i, x in enumerate(c) if x.isdigit() and 1 <= int(x) <= 40 and re.search(r'class="pin', re.findall(r'<td[^>]*>[\s\S]*?</td>', row)[i])]
        if len(n) == 2:
            cells[c[n[0]]] = ' '.join(c[:n[0]]); cells[c[n[1]]] = ' '.join(c[n[1] + 1:])
    t.expect(len(cells) == 40, f'read {len(cells)} pins from the chart'); start = dict(hub='Hub', codec='Codec Zero', screen='Screen', pad2='Pads', button1='Button 1', button2='Button 2', button3='Button 3', button4='Button 4')
    for n, s in cells.items():
        part = used.get(n, '').split('.')[0]; t.expect(start[part] in s if part else not any(x in s for x in start.values()), f'pin {n}: the chart says "{s}", the design says {used.get(n, "nothing")}')
        k = board['pins'][n]; want = f'{k}V' if k == 3.3 else '5V' if k == 5.0 else k.replace('GPIO', ''); t.expect(want in s.replace(' V', 'V').split(), f'pin {n}: the chart does not say {want}: "{s}"')
    import runpy, sys; sys.path.insert(0, str(t.project.path('cables').parent)); names = [c['name'] for c in runpy.run_path(str(t.project.path('cables')))['C']]; seen = {}
    for s in names:
        m = re.search(r'(?:to pin|, pin) (\d+)$', s)
        if m:
            seen[m[1]] = s
    t.expect(set(seen) == set(used), f'the cable model and the design use different pins: {sorted(set(seen) ^ set(used), key=int)}')
    for n, s in seen.items():
        t.expect(n not in used or s.startswith(start[used[n].split('.')[0]]), f'pin {n}: cable "{s}", design {used.get(n)}')
    # the wire colors in the chart, and the sentences in the steps, made from the design and the cable model
    color = {n: m[1] for n, s in seen.items() if (m := re.match(r'(?:Hub|Pads) (\w+)', s))}; pin = {x['to']: x['from'] for x in d['wire']}; by = {c: n for n, c in color.items() if used.get(n, '').startswith('hub')}
    for n, c in color.items():
        t.expect(f' {c} ' in f' {cells.get(n, "")} ', f'pin {n}: the chart says "{cells.get(n)}", the wire is {c}')
    b = [[n for n, k in used.items() if k.startswith(f'button{i}.')] for i in range(1, 5)]; two = lambda i: rf'(?:{b[i][0]} and {b[i][1]}|{b[i][1]} and {b[i][0]})'; cz = sorted((n for n, k in used.items() if k.startswith('codec.')), key=int)
    for says in (f'red on pin {by["red"]}, black on {by["black"]}, blue on {by["blue"]}, yellow on {by["yellow"]}', f'white socket onto Pi pin {pin["pad2.SDA"]} and the green one onto pin {pin["pad2.SCL"]}', f'{", ".join(cz[:-1])} and {cz[-1]}', f'its 5 V wire on Pi pin {pin["screen.5V"]}, its ground wire on pin {pin["screen.GND"]}', f'Button 1 goes to Pi pins {two(0)}, button 2 to {two(1)}, button 3 to {two(2)}, button 4 to {two(3)}'):
        t.expect(re.search(says, w), f'the guide does not say "{says}"')
    t.expect([color.get(pin[k]) for k in ('hub.VIN', 'hub.GND', 'hub.SDA', 'hub.SCL')] == ['red', 'black', 'blue', 'yellow'], f'STEMMA colors on the hub wires: {color}')
    src = t.project.read('program'); ns = {}; exec(src[src.index('BRIGHT'):src.index('def bus')], ns); hub = d['bus'][1]
    t.expect([a for r in ns['PADS'] for a in r] == list(d['bus'][0]['devices'].values()), 'pad numbers differ'); t.expect(ns['BRIGHT'] <= d['limit']['brightness'], f'brightness {ns["BRIGHT"]}')
    t.expect({str(k): list(v) for k, v in ns['KNOBS'].items()} == {k: list(hub['port'][k].values()) for k in ('5', '7')}, 'knob numbers differ')
    s = t.project.read('setup')
    for b in d['bus'][:2]:
        t.expect(f'dtoverlay={b["controller"]},baudrate={b["khz"] * 1000}' in s.split(), f'the settings file does not turn on {b["controller"]} at {b["khz"]} kHz')
    table = {a: x for a, x in re.findall(r'(\d) ((?:Small screen|Volume|Knob|Analog)[^0]*?(?:0x\w+ to )?0x\w+)', w[w.index('Hub port Goes to'):w.index('Two limits')])}
    t.expect('0x3A to 0x36' in w, 'the hub table changed'); t.note(f'40 pins in the chart, {len(seen)} wires in the cable model')


@check('papers-sound', level=3, watch=['design', 'guide', 'cables', 'source_case'])
def sound(t):
    "The jack wires go to the same Codec Zero pins in the design, the cable model and the guide's drawing."
    import runpy, sys
    d = t.project.toml('design')['sound']; sys.path.insert(0, str(t.project.path('cables').parent)); C = [c for c in runpy.run_path(str(t.project.path('cables')))['C'] if c['sys'] == 'sound2']; got = {'aux_in': [''] * 4, 'aux_out': [''] * 4}
    for c in C:
        x, y = c['pts'][0][:2]
        if c['name'] not in d['links']:
            got['aux_in' if x < 50 else 'aux_out'][round((y - 204.5) / 2.54)] = c['name']
    for k in got:
        t.expect(got[k] == d[k], f'{k}: the cable model has {got[k]}, the design {d[k]}')
    t.expect({c['name'] for c in C} == {*d['links'], *d['aux_in'], *d['aux_out']} - {''}, 'the cable model has other jack wires than the design')
    svg = next(s for s in re.findall(r'<svg[\s\S]*?</svg>', t.project.read('guide')) if 'AUX OUT pins' in s); at = [(float(m[1]), float(m[2]), words(m[3]).strip()) for m in re.finditer(r'<text x="([\d.]+)" y="([\d.]+)"[^>]*>([\s\S]*?)</text>', svg)]
    said = [s for *_, s in at]; t.expect([s for s in said if s in ('tip', 'ring', 'sleeve')] == 'tip sleeve tip sleeve tip ring sleeve tip ring sleeve'.split(), f'the jack drawing has tabs {said}')
    # follow each line in the drawing from its start to its end
    head = [(y, s) for x, y, s in at if x > 200 and s in ('Left out', 'Right out', 'Headphones', 'Stereo in')]; tab = [(y, max(h for h in head if h[0] < y)[1] + ', ' + s) for x, y, s in at if x > 200 and s in ('tip', 'ring', 'sleeve')]
    hole = [(y, (d['aux_out'] if y < 300 else d['aux_in'])[int(s[0]) - 1]) for x, y, s in at if x < 100 and s[0].isdigit()]; near = lambda y, L: min(L, key=lambda q: abs(q[0] - y))[1]; ends = set()
    for a, b in re.findall(r'<path class="[LKR]" d="M([\d.]+ [\d.]+)(\S+)"', svg):
        x, y = map(float, a.split()); y2 = [float(q) for q in re.findall(r'V([\d.]+)', b)] or [y]; ends.add((near(y, hole if x < 150 else tab), near(y2[-1], tab)))
    want = {(s, s) for s in d['aux_in'] + d['aux_out'] if s} | {('Left out, tip', 'Headphones, tip'), ('Right out, tip', 'Headphones, ring'), ('Right out, sleeve', 'Headphones, sleeve')}
    t.expect(ends == want, f'the jack drawing joins {sorted(ends - want)}, expected {sorted(want - ends)}')


@check('papers-parts', level=3, watch=['design', 'guide', 'list', 'program'])
def every_part(t):
    "Every part in the design is on the shopping list, in the guide's parts list and hub table, and in the scan of the test program."
    import openpyxl
    d = t.project.toml('design'); w = words(t.project.read('guide')); shop = {r[2]: r[3] for r in openpyxl.load_workbook(t.project.path('list'))['Shopping list'].iter_rows(min_row=5, values_only=True) if r[2]}; guide = w[w.index('The computer 1×'):w.index('Total: about')]
    for name, n in wiring.bought(d).items():
        t.expect(shop.get(name) == n, f'the design needs {n}× "{name}", the shopping list has {shop.get(name, 0)}'); t.expect(f'{n}× {name}' in guide, f'the guide\'s parts list does not say "{n}× {name}"')
    for name, n in shop.items():
        t.expect(not isinstance(n, (int, float)) or f'{n:g}× {name}' in guide, f'"{n}× {name}" is on the shopping list, but not in the guide')
    src = t.project.read('program'); ns = {}; exec(src[src.index('BRIGHT'):src.index('def bus')], ns); P = wiring.parts(d); ports = d['bus'][1]['port']
    table = w[w.index('Hub port Goes to Address Cable') + 30:w.index('Two limits')]; row = dict(re.findall(r'(?<!\S)([0-7]) ((?:[A-Z]).*?mm)(?= [0-7] [A-Z]| *$)', table)); t.expect(set(row) == set(ports) == {str(k) for k in ns['HUB']}, f'hub ports: design {sorted(ports)}, guide {sorted(row)}, program {sorted(ns["HUB"])}')
    for n, m in ports.items():
        has = [int(x, 16) for x in re.findall(r'0x\w+', row.get(n, ''))]; many = ' to 0x' in row.get(n, '')
        for k, a in m.items():
            t.expect(min(has, default=0) <= a <= max(has, default=0) if many else a in has, f'{k} ({a:#x}) is not in the guide\'s table for hub port {n}: "{row.get(n)}"')
            t.expect(P.get(k, {}).get('called', '\0') in ns['HUB'].get(int(n), ''), f'the scan does not name {k} on hub port {n}. Add it to HUB in the program, and say what it is called there with called = "..." in the design')
        t.expect(not many or len(m) == 4, f'hub port {n} has {len(m)} parts, the guide\'s table lists four')
    t.note(f'{len(P)} parts, {len(wiring.bought(d))} kinds to buy')


@check('papers-counts', level=3, watch=['design', 'guide', 'list', 'readme', 'case'])
def counts(t):
    "Solder joints, cables, prices and screws are the same in the guide, the shopping list and the design."
    import openpyxl
    d = t.project.toml('design'); w = words(t.project.read('guide')); n = wiring.solder(d); say = re.findall(r'[Aa]bout (\d+) (?:solder points|joints)', w + words(t.project.read('readme')))
    t.expect(say and all(abs(int(x) - n) <= 3 for x in say), f'the design has {n} joints, the papers say about {say}'); t.expect(f'{n} joints instead of' in w, f'the change note does not say {n}')
    for part, name in (('Only {} blobs in total', 'Knob numbers'), ('{} jumpers, then', 'Pad numbers'), ('then {} edge bridges', 'Joining pads'), ('3. Wires on the four front buttons {} joints', 'Front buttons'), ('4. Power button {} joints', 'Power button'), ('{} joints on the Codec Zero', 'Sound pins'), ('then {} on the jacks', 'Sound jacks')):
        j = next(s['joints'] for s in d['solder'] if s['job'] == name); t.expect(part.format(j) in w, f'{name}: the guide does not say "{part.format(j)}"')
    book = openpyxl.load_workbook(t.project.path('list')); rows = [[c for c in r] for r in book['Shopping list'].iter_rows(min_row=5, values_only=True) if isinstance(r[3], (int, float)) and isinstance(r[4], (int, float))]; total = sum(r[3] * r[4] for r in rows)
    t.expect(f'Total: about ${total:.0f}' in w, f'the list adds up to ${total:.2f}, the guide says otherwise'); html_rows = re.findall(r'(\d+)× ', w[w.index('The computer 1×'):w.index('Total: about')]); t.expect([int(x) for x in html_rows] == [int(r[3]) for r in rows], 'the guide and the list have different quantities')
    c = d['cables']; text = f'{c["100"]} of 100 mm, {c["300"]} of 300 mm, {c["400"]} of 400 mm'; stem = next(r for r in rows if r[2] == 'STEMMA QT cables'); t.expect(text in w and text in stem[10] and stem[3] == sum(c.values()), f'STEMMA cables: expected {text}')
    small = {r[0]: r[2] for r in book['Screws and small bits'].iter_rows(min_row=2, values_only=True) if r[0]}; build = {}
    for q, l in re.findall(r'(\d+)× ([A-H]) (?!M|Stick)', w[w.index('1 Press in the inserts'):w.index('First start in the case')]):
        build[l] = build.get(l, 0) + int(q)
    t.expect(build == small, f'screws used in the steps {build}, on the list {small}'); t.note(f'{n} joints, ${total:.2f}, {len(rows)} lines on the list')


@check('papers-pages', level=2, watch=['guide', 'guide_images', 'watch_list', 'wiring_page', 'guide_pdf'])
def pages(t):
    "The pages have all their pictures, their links inside the page work, and the PDF holds the same text."
    for n in ('guide', 'watch_list', 'wiring_page'):
        f = t.project.path(n); s = f.read_text(); ids = set(re.findall(r'\bid="?([\w-]+)', s))
        for src in re.findall(r'<img[^>]*\bsrc="([^"]+)"', s):
            t.expect(src.startswith('data:') or (f.parent / html.unescape(src)).exists(), f'{f.name}: picture {src} is missing')
        for a in re.findall(r'href="#([\w-]+)"', s):
            t.expect(a in ids, f'{f.name}: the link to #{a} goes nowhere')
        t.expect('/Users/' not in s and '/home/' not in s, f'{f.name} has a path from this computer in it')
    try:
        pdf = subprocess.run(['pdftotext', str(t.project.path('guide_pdf')), '-'], capture_output=True, text=True).stdout
    except FileNotFoundError:
        t.concern(True, 'pdftotext is not installed, so the PDF was not compared'); return
    # every pair of neighboring words in the guide has to be in the PDF too. The program and the drawings are left out: they come out of a PDF differently
    near = lambda s: [x for x in (y.strip('.') for y in re.sub(r'[^\w.]+', ' ', s).split()) if x]; both = set(); body = re.sub(r'<(style|script|svg|pre)[\s\S]*?</\1>|<caption class="sr">[\s\S]*?</caption>', '', t.project.read('guide'))
    for s in (pdf, subprocess.run(['pdftotext', '-raw', str(t.project.path('guide_pdf')), '-'], capture_output=True, text=True).stdout):
        k = near(re.sub(r'(?<=\w)-\s+', ' ', s)); both |= set(zip(k, k[1:]))
    pairs = [q for s in re.findall(r'>([^<]+)<', body) for k in [near(html.unescape(s))] for q in zip(k, k[1:])]; old = [' '.join(q) for q in pairs if q not in both]
    t.expect(len(pairs) > 5000, f'only {len(pairs)} word pairs to compare'); t.expect(not old, f'the PDF is older than the guide. Export it again. Not in it: {old[:4]}'); t.note(f'{len(pairs)} word pairs found in the PDF')
