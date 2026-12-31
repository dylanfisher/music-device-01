"""A pretend I2C bus with pretend boards, so the real program and the makers' real libraries can run without hardware.

    from kit import simbus as sim
    clock = sim.Clock(); bus = sim.Bus(clock, khz=100)
    pad = bus.add(0x2E, sim.Seesaw(clock, keys=True, pixels=16))
    with sim.world(clock, buses={2: bus}):
        ...import and run the program...

Time is pretend too: each byte on the bus and each sleep moves the clock, so you can read off how long a loop really takes.
What it can't show: noise, weak solder joints, and bugs in the boards' own firmware."""
import contextlib, struct, sys, types


class Clock:
    def __init__(self):
        self.now = 0.0
        self.stop_at = None
        self.plan = []

    def at(self, when, do):
        """Do something at a moment in pretend time, such as pressing a key."""
        self.plan.append((when, len(self.plan), do)); self.plan.sort()

    def sleep(self, s=0):
        self.now += max(s, 0) + 2e-6
        while self.plan and self.plan[0][0] <= self.now:
            self.plan.pop(0)[2]()
        if self.stop_at is not None and self.now > self.stop_at:
            raise Done

    def time(self):
        return self.now


class Done(BaseException):
    """Ends a program that loops forever. Not an Exception, so a program's own error handling can't swallow it."""


class Bus:
    """Behaves like busio.I2C. Several boards may share a number: then all of them hear a write, and replies blend, as on real wires."""
    def __init__(self, clock, khz=100):
        self.clock, self.khz, self.boards, self.locked, self.stuck, self.bytes, self.log = clock, khz, [], False, False, 0, []

    def add(self, address, dev):
        self.boards.append((address, dev)); return dev

    def remove(self, dev):
        self.boards = [(a, d) for a, d in self.boards if d is not dev]

    def reach(self, address):
        out = []
        for a, d in self.boards:
            if a == address:
                out.append(d)
            if isinstance(d, Hub):
                out += d.reach(address)
        return out

    def _spend(self, n):
        self.bytes += n; self.clock.sleep((9 * n + 3) / (self.khz * 1000))

    def try_lock(self):
        if self.locked:
            return False
        self.locked = True; return True

    def unlock(self):
        self.locked = False

    def _need(self, address):
        if not self.locked:
            raise RuntimeError('the program used the bus without locking it')
        if self.stuck:
            self.clock.sleep(1); raise TimeoutError(110, 'Connection timed out')
        d = self.reach(address)
        if not d:
            self._spend(1); raise OSError(121, 'Remote I/O error')
        return d

    def writeto(self, address, buf, *, start=0, end=None, stop=True):
        ds = self._need(address); b = bytes(buf)[start:end]; self._spend(1 + len(b))
        for d in ds:
            d.write(b)

    def readfrom_into(self, address, buf, *, start=0, end=None):
        ds = self._need(address); end = len(buf) if end is None else end; got = [d.read(end - start) for d in ds]; self._spend(1 + end - start)
        for i in range(end - start):
            v = 0xFF
            for g in got:
                v &= g[i]          # a low bit wins on the wire
            buf[start + i] = v

    def writeto_then_readfrom(self, address, out, into, *, out_start=0, out_end=None, in_start=0, in_end=None, stop=False):
        self.writeto(address, out, start=out_start, end=out_end); self.readfrom_into(address, into, start=in_start, end=in_end)

    def scan(self):
        if self.stuck:
            return []
        self._spend(112); return [a for a in range(0x08, 0x78) if self.reach(a)]


class Hub:
    """PCA9548 / TCA9548A: eight ports, opened by one byte."""
    def __init__(self):
        self.open, self.ports = 0, {i: [] for i in range(8)}

    def add(self, port, address, dev):
        self.ports[port].append((address, dev)); return dev

    def reach(self, address):
        return [d for i in range(8) if self.open >> i & 1 for a, d in self.ports[i] if a == address]

    def write(self, b):
        if b:
            self.open = b[-1]

    def read(self, n):
        return bytes([self.open] * n)


class Plain:
    """A board that answers but has no behaviour, enough for a scan. Keeps what was written."""
    def __init__(self):
        self.got = []

    def write(self, b):
        self.got.append(b)

    def read(self, n):
        return bytes(n)


class SSD1306(Plain):
    """Small screen. lit is how many dots are on in the last picture sent, or 0 while the screen is switched off."""
    dots, on = 0, False

    @property
    def lit(self):
        return self.dots if self.on else 0

    def write(self, b):
        super().write(b)
        if len(b) == 2 and b[0] in (0x00, 0x80) and b[1] in (0xAE, 0xAF):
            self.on = b[1] == 0xAF
        if len(b) > 100 and b[0] == 0x40:
            self.dots = sum(bin(x).count('1') for x in b[1:])


class Seesaw:
    """Adafruit's seesaw chip, the parts used by NeoTrellis (keys=True, pixels=16) and the rotary encoder board (encoder=True)."""
    def __init__(self, clock, keys=False, pixels=0, encoder=False, chip=0x55, product=3954):
        self.clock, self.keys, self.n, self.encoder, self.chip, self.product = clock, keys, pixels, encoder, chip, product
        self.position, self.pushed = 0, False; self._reset(); self.shown = bytes(3 * pixels); self.peak = 0

    def _reset(self):
        self.reg, self.fifo, self.on, self.buf, self.pulls, self.high = (0, 0), [], {}, bytearray(3 * self.n), 0, 0

    def press(self, row, col, down=True):
        """Press or release one key, by the board's own row and column. Only reported if the program asked for that edge."""
        k, edge = row * 8 + col, 3 if down else 2
        if self.on.get(k, 0) >> edge & 1:
            self.fifo.append(k << 2 | edge)

    def write(self, b):
        if len(b) < 2:
            return
        self.reg = r = (b[0], b[1]); v = b[2:]
        if r == (0x00, 0x7F):
            self._reset(); self.shown = bytes(3 * self.n)
        elif r == (0x10, 0x01) and len(v) == 2:
            for e in range(4):
                if v[1] >> (e + 1) & 1:
                    self.on[v[0]] = self.on.get(v[0], 0) & ~(1 << e) | (v[1] & 1) << e
        elif r == (0x0E, 0x04) and v:
            at = struct.unpack('>H', v[:2])[0]; d = v[2:]; self.buf[at:at + len(d)] = d; del self.buf[3 * self.n:]
        elif r == (0x0E, 0x05):
            self.shown = bytes(self.buf); self.peak = max(self.peak, sum(self.shown))
        elif r[0] == 0x01 and len(v) == 4:             # pins. With its pull resistor on, the output bit says which way it pulls
            m = struct.unpack('>I', v)[0]
            self.pulls = self.pulls | m if r[1] == 0x0B else self.pulls & ~m if r[1] == 0x0C else self.pulls
            self.high = self.high | m if r[1] == 0x05 else self.high & ~m if r[1] == 0x06 else self.high
        elif r == (0x11, 0x30) and len(v) == 4:
            self.position = struct.unpack('>i', v)[0]

    def read(self, n):
        r = self.reg
        if r == (0x00, 0x01):
            d = bytes([self.chip])
        elif r == (0x00, 0x02):
            d = struct.pack('>I', self.product << 16)
        elif r == (0x10, 0x04):
            d = bytes([len(self.fifo)])
        elif r == (0x10, 0x10):
            d = bytes(self.fifo[:n]); del self.fifo[:n]; return d + b'\xff' * (n - len(d))
        elif r == (0x11, 0x30):
            d = struct.pack('>i', self.position)
        elif r == (0x01, 0x04):
            up = self.pulls & self.high & ~(1 << 24 if self.pushed else 0); d = struct.pack('>I', up)
        else:
            d = b''
        return (d + bytes(n))[:n]


FAKED = ('board', 'busio', 'digitalio', 'micropython', 'adafruit_extended_bus', 'gpiozero')


def forget(libraries):
    """Libraries keep hold of the clock they first saw (from time import sleep), so each run needs fresh copies."""
    for n in [n for n in sys.modules if n.startswith(libraries)]:
        del sys.modules[n]


@contextlib.contextmanager
def world(clock, buses, buttons=None, libraries=('adafruit',)):
    """Swap the hardware modules for pretend ones while a program runs. buttons: {gpio number: is it pressed}.
    libraries: how the names of the hardware libraries begin. They are loaded fresh each time."""
    import time
    forget(libraries)
    keep = {n: sys.modules.get(n) for n in FAKED}; old = time.sleep, time.time, time.monotonic
    def mod(n, **k):
        m = types.ModuleType(n); m.__dict__.update(k); sys.modules[n] = m
    class ExtendedI2C:
        def __new__(cls, n, *a, **k):
            if n not in buses:
                raise ValueError(f'No Hardware I2C on (scl,sda)={n}')
            return buses[n]
    class Button:
        def __init__(self, pin, pull_up=True, bounce_time=None):
            self.pin, self.pull_up = pin, pull_up
        @property
        def is_pressed(self):          # the pretend buttons join the pin to ground, so without the Pi's pull-up they can't be read
            if not self.pull_up:
                raise RuntimeError(f'GPIO{self.pin} has no pull-up, so a button to ground can not be read')
            return bool((buttons or {}).get(self.pin))
    names = lambda *w: type('Names', (), {x: x for x in w})
    mod('board'); mod('busio', I2C=Bus, SPI=object); mod('micropython', const=lambda x: x); mod('adafruit_extended_bus', ExtendedI2C=ExtendedI2C); mod('gpiozero', Button=Button)
    mod('digitalio', DigitalInOut=object, DriveMode=names('PUSH_PULL', 'OPEN_DRAIN'), Direction=names('INPUT', 'OUTPUT'), Pull=names('UP', 'DOWN'))
    time.sleep, time.time, time.monotonic = clock.sleep, clock.time, clock.time
    try:
        yield
    finally:
        time.sleep, time.time, time.monotonic = old
        forget(libraries)
        for n, m in keep.items():
            if m is None:
                sys.modules.pop(n, None)
            else:
                sys.modules[n] = m


def light_ma(seesaws, full_ma=20.0):
    """Current for the brightest picture each board has shown, from the actual bytes sent. full_ma is one color at full strength."""
    return sum(s.peak / 255 * full_ma for s in seesaws)
