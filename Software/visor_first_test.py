"""Visor first test. Run one part at a time, for example:
    python3 visor_first_test.py scan
    python3 visor_first_test.py pads      (press pads, they light up)
    python3 visor_first_test.py knobs     (turn and push the nine knobs)
    python3 visor_first_test.py screens   (names appear on the four small screens)
    python3 visor_first_test.py buttons   (press the four front buttons)
Stop any test with Ctrl+C."""
import sys, time

BRIGHT = 0.10                       # keep at 0.12 or lower: this protects the power supply
PADS = [[0x2E, 0x2F, 0x30, 0x31],   # back row, left to right, seen from above
        [0x32, 0x33, 0x34, 0x35]]   # front row
KNOBS = {5: (0x36, 0x37, 0x38, 0x3A),   # knobs 1 to 4 on hub port 5
         7: (0x36, 0x37, 0x38, 0x3A)}   # knobs 5 to 8 on hub port 7, same four numbers
FRONT = [26, 16, 25, 17]            # GPIO numbers of the front buttons, left to right
HUB = {0: 'screen 1', 1: 'screen 2', 2: 'screen 3', 3: 'screen 4',
       4: 'volume knob', 5: 'knobs 1 to 4', 6: 'analog + outside port', 7: 'knobs 5 to 8'}

def bus(n):
    from adafruit_extended_bus import ExtendedI2C
    return ExtendedI2C(n)

def hub():
    import adafruit_tca9548a
    return adafruit_tca9548a.TCA9548A(bus(3))   # the PCA9548 hub works with this library

def find(i2c):
    while not i2c.try_lock():
        time.sleep(0.01)
    try:
        return i2c.scan()
    finally:
        i2c.unlock()

def scan():
    got = find(bus(2))
    want = [a for row in PADS for a in row]
    print('Pad boards found:', [hex(a) for a in got if a in want], 'missing:', [hex(a) for a in want if a not in got])
    h = hub()
    for port, name in HUB.items():
        print('Hub port', port, f'({name}):', [hex(a) for a in find(h[port]) if a != 0x70] or 'nothing found')

def pads():
    from adafruit_neotrellis.neotrellis import NeoTrellis
    from adafruit_neotrellis.multitrellis import MultiTrellis
    i2c = bus(2)
    t = MultiTrellis([[NeoTrellis(i2c, False, addr=a, brightness=BRIGHT) for a in row] for row in PADS])
    for row in t._trelli:
        for b in row:
            b.pixels.brightness = BRIGHT
    def place(n):                   # each board sits turned half way round, so count its four pads backwards
        return n // 4 * 4 + 4 - n % 4
    def hit(x, y, edge):
        on = edge == NeoTrellis.EDGE_RISING
        t.color(x, y, (0, 160, 120) if on else (0, 0, 0))
        if on:
            print('pad', place(x), place(y))
    for y in range(8):
        for x in range(16):
            t.activate_key(x, y, NeoTrellis.EDGE_RISING)
            t.activate_key(x, y, NeoTrellis.EDGE_FALLING)
            t.set_callback(x, y, hit)
    print('Press pads. Column 1, row 1 is the back left corner.')
    while True:
        t.sync()
        time.sleep(0.02)

def knobs():
    from adafruit_seesaw import seesaw, rotaryio, digitalio
    h = hub()
    where = [(port, a) for port in KNOBS for a in KNOBS[port]]
    ks = [(f'knob {i + 1}', seesaw.Seesaw(h[port], addr=a)) for i, (port, a) in enumerate(where)]
    ks.append(('volume', seesaw.Seesaw(h[4], addr=0x36)))
    items = []
    for name, s in ks:
        s.pin_mode(24, s.INPUT_PULLUP)
        items.append([name, rotaryio.IncrementalEncoder(s), digitalio.DigitalIO(s, 24), None])
    print('Turn and push the knobs.')
    while True:
        for it in items:
            now = (it[1].position, not it[2].value)
            if now != it[3]:
                it[3] = now
                print(it[0], 'position', now[0], 'pushed' if now[1] else '')
        time.sleep(0.02)

def screens():
    import adafruit_ssd1306
    from PIL import Image, ImageDraw
    h = hub()
    for port, word in enumerate(('SHIFT', 'PLAY', 'RECORD', 'PATCH')):
        d = adafruit_ssd1306.SSD1306_I2C(128, 32, h[port], addr=0x3C)
        img = Image.new('1', (128, 32))
        ImageDraw.Draw(img).text((8, 10), f'{port + 1}  {word}', fill=255)
        d.image(img)
        d.show()
    print('Each small screen should now show a number and a word.')

def buttons():
    from gpiozero import Button
    bs = [Button(p, pull_up=True, bounce_time=0.02) for p in FRONT]
    print('Press the front buttons.')
    last = None
    while True:
        now = [i + 1 for i, b in enumerate(bs) if b.is_pressed]
        if now != last:
            last = now
            print('pressed:', now)
        time.sleep(0.02)

if __name__ == '__main__':
    tests = dict(scan=scan, pads=pads, knobs=knobs, screens=screens, buttons=buttons)
    if len(sys.argv) != 2 or sys.argv[1] not in tests:
        sys.exit(__doc__)
    try:
        tests[sys.argv[1]]()
    except KeyboardInterrupt:
        print()
