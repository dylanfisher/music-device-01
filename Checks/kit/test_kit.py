"""Tests for the kit itself: every tool must catch the mistake it is there for.   python -m pytest Checks/kit"""
import copy, shutil, subprocess, sys, tomllib
from pathlib import Path
import pytest
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from kit import checklist, electric, runner, wiring
from kit.project import Problem, Project
KIT = Path(__file__).resolve().parent


# ---- electric
def test_two_resistors_and_a_load():
    v = electric.solve('in', 5, [('in', 'a', 1), ('a', 'b', 1)], {'b': 1})
    assert v['a'] == pytest.approx(4) and v['b'] == pytest.approx(3)

def test_a_loop_shares_the_current():
    assert electric.solve('in', 5, [('in', 'a', 1), ('in', 'a', 1)], {'a': 1})['a'] == pytest.approx(4.5)

def test_ground_loss_counts_too():
    assert electric.supply('in', 5, [('in', 'a', 1)], [('in', 'a', .5)], {'a': 1})['a'] == pytest.approx(3.5)

def test_a_cut_wire_is_an_error():
    with pytest.raises(ValueError, match='no power reaches b'):
        electric.solve('in', 5, [('in', 'a', 1)], {'b': 1})

def test_i2c_numbers():
    q = electric.i2c_line(3.3, [10e3] * 10, 100, 100)
    assert q['ohms'] == pytest.approx(1000) and q['sink_ma'] == pytest.approx(2.9) and q['rise_ns'] == pytest.approx(84.73)

def test_vents():
    d = electric.warming(15, 1000, 1000, 80)
    assert 40 < d < 80 and electric.warming(15, 4000, 4000, 80) < d and electric.warming(15, 1000, 1000, 80, .15) < d
    assert electric.warming(12, 1e-6, 1e-6, 80, .2) == pytest.approx(15, rel=.01)      # no vents: walls only, 12 / (4 x 0.2)

def test_mixed_names():
    assert electric.solve('in', 5, [('in', 2, 1)], {2: 1})[2] == pytest.approx(4)


# ---- wiring
@pytest.fixture
def design():
    return tomllib.loads((KIT / 'starter/design.toml').read_text())

def test_good_design(design):
    assert wiring.problems(design) == []

@pytest.mark.parametrize('change, says', [
    (lambda d: d['wire'][0].update({'from': '2'}), 'gets 5.0 V'),
    (lambda d: d['wire'][0].update({'from': '9'}), 'not a power pin'),
    (lambda d: d['wire'][1].update({'from': '7'}), 'not a ground pin'),
    (lambda d: d['wire'].pop(1), 'no ground wire'),
    (lambda d: d['wire'].pop(0), 'no power wire'),
    (lambda d: d['wire'][3].update({'from': '3'}), 'two wires'),
    (lambda d: d['wire'][2].update({'from': '1'}), 'carries 3.3'),
    (lambda d: d['wire'][2].update({'from': '99'}), 'no such pin'),
    (lambda d: d['wire'][2].update({'to': 'motor.SDA'}), 'no part called motor'),
    (lambda d: d['parts']['sensor'].update(drives=5.0), 'puts 5.0 V'),
    (lambda d: d['bus'][0].update(controller='i2c2-pi5'), 'uses GPIO4'),
    (lambda d: d['bus'][0].update(controller='i2c9'), 'no line called'),
    (lambda d: (d['wire'][2].update(to='sensor.SCL'), d['wire'][3].update(to='sensor.SDA')), 'goes to the SCL pin'),
    (lambda d: d['bus'][0]['devices'].update(other=0x48), 'both answer'),
    (lambda d: d['bus'][0]['devices'].update(other=0x02), 'not a usable'),
    (lambda d: d['bus'][0]['devices'].update(sensor='0x48'), 'without quotes'),
    (lambda d: d['bus'][0]['devices'].update(other=0x49), 'other is not under'),
    (lambda d: d['parts']['sensor'].pop('ma'), 'how much current'),
    (lambda d: d['parts']['sensor'].pop('supply'), 'which voltages'),
    (lambda d: d['controller'].update(taken=['GPIO2']), 'already taken')])
def test_wiring_mistakes(design, change, says):
    change(design); assert any(says in b for b in wiring.problems(design)), wiring.problems(design)

@pytest.fixture
def lamp(design):
    design['source'] = {'psu': dict(volts=5.0, ma=2000)}; design['parts']['strip'] = dict(supply=[4.5, 5.5], ma=[200, 1800])
    design['wire'] += [{'from': 'psu', 'to': 'strip.5V', 'does': 'power'}, {'from': 'psu', 'to': 'strip.GND', 'does': 'ground'}, {'from': '12', 'to': 'strip.DIN', 'does': 'light data'}, {'from': '14', 'to': 'psu.GND', 'does': 'ground'}]
    return design

def test_a_part_with_its_own_supply(lamp):
    assert wiring.problems(lamp) == [] and wiring.currents(lamp) == {'psu': [200, 1800], '3.3 V pins': [2, 5]}

@pytest.mark.parametrize('change, says', [
    (lambda d: d['source']['psu'].update(volts=12.0), 'strip gets 12.0 V'),
    (lambda d: d['source']['psu'].update(ma=1000), 'may take 1800'),
    (lambda d: d['wire'].pop(5), 'strip has no ground wire'),
    (lambda d: d['wire'].pop(4), 'strip has no power wire'),
    (lambda d: d['wire'].pop(7), 'join its ground'),
    (lambda d: d['parts']['strip'].update(needs_high=3.5), 'level shifter'),
    (lambda d: d['parts'].update(more=dict(plugs_into='strip', supply=[3.0, 3.6], ma=[1, 1])), 'more gets 5.0 V'),
    (lambda d: d['parts'].update(more=dict(plugs_into='nothing')), 'not under [parts]')])
def test_own_supply_mistakes(lamp, change, says):
    change(lamp); assert any(says in b for b in wiring.problems(lamp)), wiring.problems(lamp)

@pytest.fixture
def busy(design):                   # a sensor on the line, a driver with a signal wire, and wires that share a power pin
    design['parts']['pump'] = dict(supply=[3.0, 5.5], ma=[1, 5])
    design['wire'] += [{'from': '17', 'to': 'pump.VCC', 'does': 'power'}, {'from': '14', 'to': 'pump.GND', 'does': 'ground'}, {'from': '16', 'to': 'pump.IN', 'does': 'on and off'}]
    return design

@pytest.mark.parametrize('change, says', [
    (lambda d: d['wire'].pop(), 'pump has no signal wire'),
    (lambda d: d['bus'].clear(), 'on no [[bus]]'),
    (lambda d: d['bus'][0].update(port={'8': {}}), 'ports 0 to 7'),
    (lambda d: d['parts'].update(two=dict(d['parts']['sensor'])) or d['bus'][0]['devices'].update(two=0x49), 'no sda and scl wires'),
    (lambda d: [d['parts'].update({k: dict(d['parts']['sensor'], plugs_into=u)}) for k, u in (('a', 'sensor'), ('b', 'a'))] and d['bus'][0].update(port={'1': {'a': 0x36}, '2': {'b': 0x37}}), 'another line or hub port'),
    (lambda d: d['wire'].append({'from': '17', 'to': 'sensor.VIN2', 'does': 'power'}), 'has two wires')])
def test_things_left_out(busy, change, says):
    assert wiring.problems(busy) == []; change(busy); assert any(says in b for b in wiring.problems(busy)), wiring.problems(busy)

def test_another_controller(design, tmp_path, monkeypatch):
    import copy
    (tmp_path / 'esp.toml').write_text('name = "ESP32"\nsignal_max = 3.3\n[pins]\n3V3 = 3.3\nG = "GND"\n21 = "GPIO21"\n22 = "GPIO22"\n12 = "GPIO12"\n[can_give]\n"3.3" = 500\n[avoid]\nGPIO12 = "must be low while it starts"\n[i2c.i2c1]\nsda = "GPIO21"\nscl = "GPIO22"\n')
    monkeypatch.setattr(wiring, 'BOARDS', tmp_path); d = design; d['controller']['board'] = 'esp'; d['parts']['two'] = dict(d['parts']['sensor']); d['bus'][0].update(sda='21', scl='22'); d['bus'][0]['devices']['two'] = 0x49
    d['wire'] = [{'from': f, 'to': f'{k}.{pin}', 'does': does} for k in ('sensor', 'two') for f, pin, does in (('3V3', 'VIN', 'power'), ('G', 'GND', 'ground'), ('21', 'SDA', 'sda'), ('22', 'SCL', 'scl'))]
    assert wiring.problems(d) == []                    # wires may share pins here
    e = copy.deepcopy(d); e['parts']['two']['ma'] = [100, 900]; assert 'can give 500 mA' in wiring.problems(e)[0]
    e = copy.deepcopy(d); e['parts']['button'] = dict(passive=True); e['wire'] += [{'from': '12', 'to': 'button.a', 'does': 'button'}, {'from': 'G', 'to': 'button.b', 'does': 'ground'}]; assert 'must be low while it starts' in wiring.problems(e)[0]
    e['wire'][-2]['ok'] = 'pressed is low'; assert wiring.problems(e) == []

def test_shopping_list(design):
    design['kind'] = {'b': dict(buy='Buttons, pack of 10', pack=10, passive=True)}; design['parts']['sensor']['buy'] = 'Sensor'; design['parts'].update({f'b{i}': dict(kind='b') for i in range(11)})
    assert wiring.bought(design) == {'Sensor': 1, 'Buttons, pack of 10': 2}

def test_line_strength_counts_every_part(design):
    design['parts']['two'] = dict(design['parts']['sensor'], plugs_into='sensor'); del design['parts']['two']['kind' if 'kind' in design['parts']['two'] else 'pullups']; u = design['bus'][0]
    one = wiring.lines(design, u)['sensors']['ohms']; design['parts']['two']['pullups'] = [10000]; u['devices']['two'] = 0x49
    assert one == pytest.approx(10000) and wiring.lines(design, u)['sensors']['ohms'] == pytest.approx(5000) and wiring.problems(design) == []

def test_hub_ports_are_separate(design):
    u = design['bus'][0]; design['parts'].update({k: dict(design['parts']['sensor'], plugs_into='sensor') for k in 'abc'}); u['port'] = {'0': {'a': 0x36}, '1': {'b': 0x36, 'c': 0x37}}
    assert wiring.problems(design) == []
    u['port']['1']['c'] = 0x48                       # the same number as a part in front of the hub
    assert any('hub port 1' in b for b in wiring.problems(design))


# ---- pretend I2C bus
def test_bus():
    from kit import simbus as sim
    c = sim.Clock(); b = sim.Bus(c, 100); h = sim.Hub(); b.add(0x70, h); s = h.add(2, 0x36, sim.Seesaw(c, encoder=True)); s.position = -5
    b.try_lock(); assert b.scan() == [0x70]
    b.writeto(0x70, bytes([4])); assert b.scan() == [0x36, 0x70]
    b.writeto(0x36, bytes([0x11, 0x30])); r = bytearray(4); b.readfrom_into(0x36, r); assert int.from_bytes(r, 'big', signed=True) == -5
    with pytest.raises(OSError):
        b.writeto(0x37, b'')
    b.unlock()
    with pytest.raises(RuntimeError, match='without locking'):
        b.writeto(0x70, b'\0')

def test_bus_time():
    from kit import simbus as sim
    c = sim.Clock(); b = sim.Bus(c, 100); b.add(9, sim.Plain()); b.try_lock(); b.writeto(9, bytes(9))
    assert c.now == pytest.approx(.00093, rel=.01)      # 10 bytes of 9 bits, plus start and stop, at 100 kHz

def test_two_boards_with_one_number_blend():
    from kit import simbus as sim
    c = sim.Clock(); b = sim.Bus(c)
    for n in (0b1100, 0b1010):
        b.add(9, sim.Seesaw(c, encoder=True)).position = n
    b.try_lock(); b.writeto(9, bytes([0x11, 0x30])); r = bytearray(4); b.readfrom_into(9, r); assert r[3] == 0b1000

def test_each_run_gets_its_own_clock():
    pytest.importorskip('adafruit_neotrellis'); from kit import simbus as sim; ends = []
    for _ in range(2):
        c = sim.Clock(); b = sim.Bus(c); s = b.add(0x2E, sim.Seesaw(c, keys=True, pixels=16)); seen = []
        with sim.world(c, {1: b}):
            from adafruit_neotrellis.neotrellis import NeoTrellis
            t = NeoTrellis(b); t.activate_key(5, NeoTrellis.EDGE_RISING); t.callbacks[5] = lambda e: seen.append(e.number); s.press(1, 1); t.sync()
        assert seen == [5]; ends.append(c.now)
    assert ends[0] == pytest.approx(ends[1]) and ends[0] > .5

def test_keys_need_to_be_turned_on():
    from kit import simbus as sim
    s = sim.Seesaw(sim.Clock(), keys=True); s.press(1, 2); assert not s.fifo
    s.write(bytes([0x10, 1, 10, 1 << 4 | 1])); s.press(1, 2); s.press(1, 2, False); assert s.fifo == [10 << 2 | 3]


# ---- shapes and prints
def test_overlaps():
    cq = pytest.importorskip('cadquery'); from kit import shapes
    a, b, c = cq.Workplane().box(10, 10, 10), cq.Workplane().box(10, 10, 10).translate((9, 0, 0)), cq.Workplane().box(1, 1, 1).translate((50, 0, 0))
    n, bad, fine, err = shapes.clashes(dict(a=a, b=b, c=c)); assert n == 3 and len(bad) == 1 and 'share 100.00' in bad[0] and not err
    known = {('a', 'b'): (101, 'glued')}
    assert shapes.clashes(dict(a=a), dict(b=b), known=known)[1:3] == ([], [bad[0]])
    known = {('a', 'b'): (99, 'glued')}                 # it grew past what was agreed
    assert len(shapes.clashes(dict(a=a), dict(b=b), known=known)[1]) == 1
    with pytest.raises(ValueError):
        shapes.clashes(dict(a=a, empty=cq.Workplane()))

def test_farthest():
    from kit import shapes
    assert shapes.farthest([(0, 0), (3, 4)], [(0, 0)]) == ((3, 4), 5)

def test_mesh(tmp_path):
    trimesh = pytest.importorskip('trimesh'); from kit import prints
    m = trimesh.creation.box((10, 10, 10)); m.export(tmp_path / 'a.stl'); q = prints.mesh(tmp_path / 'a.stl'); assert q['closed'] and q['cm3'] == pytest.approx(1) and q['overhang_mm2'] == 0
    t = trimesh.creation.box((30, 10, 2)); t.apply_translation((0, 0, 10)); trimesh.util.concatenate([m, t]).export(tmp_path / 'b.stl'); assert prints.mesh(tmp_path / 'b.stl')['overhang_mm2'] >= 200
    m.update_faces([True] * 11 + [False]); m.export(tmp_path / 'c.stl'); assert not prints.mesh(tmp_path / 'c.stl')['closed']


# ---- checks and checklist
@pytest.fixture
def proj(tmp_path):
    shutil.copytree(KIT / 'starter', tmp_path / 'p'); f = tmp_path / 'p/project.toml'
    f.write_text(f.read_text().replace('root = "../.."', 'root = ".."').replace('CHANGE-ME', 'p/design.toml'))
    return tmp_path / 'p'

def state(folder):
    p = Project(folder); c = runner.load(p); return p, c, checklist.judge(p, c)

def test_a_check_goes_stale_and_can_fail(proj):
    (proj / 'answers.toml').write_text('[wiring]\npins = { checks = ["wiring-pins"] }\n')
    assert state(proj)[2]['wiring.pins']['state'] == 'stale'
    p, c, _ = state(proj); assert runner.run(p, c) == 0
    r = state(proj)[2]['wiring.pins']; assert (r['state'], r['level'], r['ready']) == ('ok', 2, True)
    f = proj / 'design.toml'; f.write_text(f.read_text().replace('from = "1"', 'from = "2"'))
    r = state(proj)[2]['wiring.pins']; assert (r['state'], r['level'], r['ready']) == ('stale', 1, False)
    p, c, _ = state(proj); assert runner.run(p, c) == 1
    r = state(proj)[2]['wiring.pins']; assert (r['state'], r['level']) == ('fail', 0)
    assert 'gets 5.0 V' in checklist.write(p, c) + (proj / 'CHECKLIST.md').read_text()

@pytest.mark.parametrize('text, says', [
    ('pins = { level = 4 }', 'needs  tried'), ('pins = { level = 3, checks = ["wiring-pins"] }', 'higher than its checks'), ('pins = { level = 1, sure = true }', 'unknown words'),
    ('pins = { checks = ["nope"] }', 'does not exist'), ('nope = { level = 1 }', 'without a question'), ('pins = { note = "fine" }', 'needs a level'), ('pins = { level = "3", note = "x" }', 'plain number'), ('pins = { level = 2 }', 'with a note'), ('pins = { level = 3, note = "x" }', 'needs watch'), ('pins = { checks = "wiring-pins" }', 'as lists'),
    ('pins = { level = 5, tried = { date = 2099-01-01, by = "x", what = "x" } }', 'in the future'), ('pins = { level = 1, note = "x", link = "notes/x.md" }', 'does not exist')])
def test_answers_can_not_cheat(proj, text, says):
    (proj / 'answers.toml').write_text('[wiring]\n' + text)
    with pytest.raises(Problem, match=says):
        state(proj)

def test_signing(proj):
    (proj / 'answers.toml').write_text('[power]\nfault = { level = 2, note = "x", watch = ["design"] }\n')
    p, _, r = state(proj); assert r['power.fault']['state'] == 'stale'
    checklist.sign(p, ['power.fault']); assert state(proj)[2]['power.fault']['ready']
    (proj / 'design.toml').write_text((proj / 'design.toml').read_text() + '\n'); assert not state(proj)[2]['power.fault']['ready']

def test_a_concern_blocks_until_accepted(proj):
    (proj / 'checks_x.py').write_text("from kit.runner import check\n@check('tight', level=2)\ndef f(t):\n    t.concern(True, 'only just')\n")
    (proj / 'answers.toml').write_text('[power]\nbudget = { checks = ["tight"] }\n'); p, c, _ = state(proj); runner.run(p, c, ['tight'])
    assert not state(proj)[2]['power.budget']['ready']
    (proj / 'answers.toml').write_text('[power]\nbudget = { checks = ["tight"], accepted = [{ concern = "only just", why = "fine for now" }] }\n'); assert state(proj)[2]['power.budget']['ready']
    f = proj / 'checks_x.py'; f.write_text(f.read_text() + "    t.concern(True, 'something new')\n"); p, c, _ = state(proj); runner.run(p, c, ['tight']); assert not state(proj)[2]['power.budget']['ready']     # a new concern is not covered

def test_a_standing_failure_still_counts(proj):
    d = proj / 'design.toml'; d.write_text(d.read_text().replace('from = "1"', 'from = "2"')); p, c, _ = state(proj); assert runner.run(p, c) == 1 and runner.run(p, c) == 1

def test_a_changed_maker_file_is_not_used(proj):
    (proj / 'makers').mkdir(); (proj / 'makers/a.step').write_text('new'); f = proj / 'project.toml'; f.write_text(f.read_text() + '\n[[maker]]\nfile = "a.step"\nurl = ""\nsha256 = "0"\n'); assert Project(proj).missing(['a.step'])

def test_the_kit_is_part_of_the_fingerprint(proj):
    c = state(proj)[1]['wiring-pins']; assert {'runner.py', 'wiring.py', 'simbus.py', 'pi5.toml', 'checks_basic.py'} <= {Path(q).name for q in c.code} and 'numpy ' in runner.versions()

def test_empty_and_missing_checks_never_pass(proj):
    (proj / 'checks_x.py').write_text("from kit.runner import check\n@check('nothing', level=2)\ndef f(t):\n    pass\n@check('model', level=3, needs=['x.step'])\ndef g(t):\n    t.expect(True, '')\n")
    p, c, _ = state(proj); runner.run(p, c); r = p.load('results.json'); assert r['nothing']['status'] == 'fail' and r['model']['status'] == 'not run'

def test_level_4_is_not_for_computers():
    with pytest.raises(Problem):
        runner.check('x', level=4)

def test_every_stage_is_well_made(tmp_path):
    names = sorted(q.stem for q in checklist.STAGES.glob('*.toml'))
    (tmp_path / 'project.toml').write_text(f'[project]\nname = "x"\nstages = {names}'); q = checklist.questions(Project(tmp_path))
    assert len(q) > 40 and all(v['ask'].endswith('?') and v['how'] for v in q.values())

def test_prove_plants_mistakes_in_a_copy(proj, capsys):
    from kit import prove
    f = proj / 'project.toml'; before = (proj / 'design.toml').read_bytes(); m = '\n[[mistake]]\nwhat = "{}"\nfile = "design"\nfind = \'from = "1"\'\nput = \'from = "{}"\'\ncheck = "wiring-pins"\nsays = "5.0 V"\n'
    f.write_text(f.read_text() + m.format('5 V', 2)); p = Project(proj); assert prove.prove(p, runner.load(p)) == 0
    f.write_text(f.read_text() + m.format('harmless', 17)); p = Project(proj); assert prove.prove(p, runner.load(p)) == 1       # a check that misses one is reported
    assert 'MISSED  harmless' in capsys.readouterr().out and (proj / 'design.toml').read_bytes() == before

def test_a_check_that_always_complains_proves_nothing(proj, capsys):
    from kit import prove
    d = proj / 'design.toml'; d.write_text(d.read_text().replace('from = "1"', 'from = "2"')); f = proj / 'project.toml'
    f.write_text(f.read_text() + '\n[[mistake]]\nwhat = "only a comment"\nfile = "design"\nfind = "This example is"\nput = "Example:"\ncheck = "wiring-pins"\nsays = "gets 5.0 V"\n'); p = Project(proj)
    assert prove.prove(p, runner.load(p)) == 1 and 'already says this' in capsys.readouterr().out

def test_typing_mistakes_are_explained(proj):
    (proj / 'answers.toml').write_text('[wiring\n')
    with pytest.raises(Problem, match='answers.toml has a typing mistake'):
        state(proj)

def test_new_project_from_the_command_line(tmp_path):
    f = str(tmp_path / 'lamp'); cmd = [sys.executable, str(KIT.parent / 'check.py')]
    assert subprocess.run([*cmd, 'new', f]).returncode == 0
    r = subprocess.run([*cmd, 'report', '-p', f], capture_output=True, text=True); assert r.returncode == 0 and '0 of' in r.stdout, r.stderr
    r = subprocess.run([*cmd, 'run', '-p', f], capture_output=True, text=True); assert r.returncode == 0 and '1 run, 0 failed' in r.stdout, r.stdout + r.stderr       # a new project works before anything is changed
    assert subprocess.run([*cmd, 'new', f], capture_output=True).returncode != 0


def test_out_of_date_names_the_file(proj):
    (proj / 'answers.toml').write_text('[wiring]\npins = { checks = ["wiring-pins"] }\n'); p, c, _ = state(proj); runner.run(p, c); d = proj / 'design.toml'; d.write_text(d.read_text() + '# new\n'); assert any('design changed' in w for w in state(proj)[2]['wiring.pins']['why'])
