"""This project's checks. Add more files named checks_something.py when this one gets long."""
from kit import wiring
from kit.runner import check


@check('wiring-pins', level=2, watch=['design'])
def pins(t):
    "Every wire goes to a pin that can do its job, and no two parts share a number."
    d = t.project.toml('design'); bad = wiring.problems(d)
    t.expect(not bad, '; '.join(bad))
    t.note(f'{len(d["wire"])} wires')
