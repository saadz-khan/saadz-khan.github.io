"""Draw the step-by-step walkthroughs on the home and research pages, as inline SVG in the site's own colours.

Each has a wide and a tall drawing (phones get the tall one) and four steps. assets/walk.js moves between them;
without it, the page shows the finished drawing and all four sentences. An element marked data-on="2 3" is visible
in steps 2 and 3 (see "walkthroughs" in assets/site.css).
Run from the repository root:  python3 tools/walks.py
Replaces every block between <!-- walk:name --> and <!-- /walk -->.

Where the numbers come from: TraceIQ, tools/incident_figure.py. Bus app, its load tests of 25 December 2026.
Extraction, 17 real document packages before and after (CLAIMS.md); the values drawn in the form are made up.
"""
import math
import random
import re
from pathlib import Path

from incident_figure import MS, TALL, WIDE

ROOT = Path(__file__).resolve().parent.parent


def text(x, y, s, cls="", on=""):
    return f'<text x="{x:g}" y="{y:g}"' + (f' class="{cls}"' if cls else "") + (f' data-on="{on}"' if on else "") + f">{s}</text>"


def box(x, y, w, h, cls="", r=8):
    return f'<rect x="{x:g}" y="{y:g}" width="{w:g}" height="{h:g}" rx="{r}"' + (f' class="{cls}"' if cls else "") + "/>"


def svg(kind, size, body, alt, cls="", on=""):
    return (f'<svg class="w-{kind} {cls}" viewBox="0 0 {size[0]} {size[1]}" role="img" aria-label="{alt}"'
            + (f' data-on="{on}"' if on else "") + f">{''.join(body)}</svg>")


# ---------------------------------------------------------------- TraceIQ
def trace(kind, layout, h):
    w, top = layout["size"][0], 14
    out = [f'<defs><marker id="wt-{kind}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z"/></marker>'
           f'<marker id="wt-{kind}-hot" class="hot" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L8 4L0 8z"/></marker></defs>',
           f'<g transform="translate(0 {top})">']
    for hot, d in layout["edges"]:
        out.append(f'<path class="e{" hot" if hot else ""}" marker-end="url(#wt-{kind}{"-hot" if hot else ""})" d="{d}"/>')
    for name, (x, y, nw) in layout["nodes"].items():
        hurt, nh = name in MS, 44 if name in MS else 28
        cls = "root" if name == "stock-db" else "hurt" if hurt else "calm"
        g = [box(0, 0, nw, nh), text(nw / 2, 19 if hurt else 18, name)]
        if hurt:
            g.append(text(nw / 2, 35, "alarm", "ms", "1"))
            g.append(text(nw / 2, 35, MS[name] if "ms" in MS[name] else "slower", "ms", "2 4" if cls == "root" else "2"))
            g.append(text(nw / 2, 35, "not explained" if cls == "root" else "explained", "ms", "3" if cls == "root" else "3 4"))
        out.append(f'<g class="{cls}" transform="translate({x - nw / 2:g} {y - nh / 2:g})">{"".join(g)}</g>')
    if layout.get("note"):
        out.append(text(w / 2, layout["size"][1] - 4, layout["note"], "ms"))
    return svg(kind, (w, h), out + ["</g>"], "Nine services and the calls between them. Five raise an alarm. Four are explained by a slow dependency. "
               "stock-db, whose response time went from 7 to 164 milliseconds, is left as the cause.", "g-trace")


# ---------------------------------------------------------------- bus app under load
ALT_BUS = ("A crowd of riders sends 60,000 requests a second to a cache, which passes 51 a second to two servers. In a second test one server "
           "loses power, and none of 1,200,000 requests fails.")


def crowd(x, y, cols, rows, gap):
    return "".join(f'<circle cx="{x + c * gap:g}" cy="{y + r * gap:g}" r="3.4"/>' for r in range(rows) for c in range(cols))


def server(x, y, w, h, name, dies=False):
    out = [f'<g class="srv{" dies" if dies else ""}">', box(x, y, w, h), text(x + w / 2, y + 23, name)]
    if dies:
        out += [text(x + w / 2, y + 41, "running", "ms", "2 3"), text(x + w / 2, y + 41, "no power", "ms", "4")]
    else:
        out.append(text(x + w / 2, y + 41, "running", "ms"))
    return "".join(out) + "</g>"


def bus_wide():
    ys = [58, 82, 106, 130, 154, 178, 202]
    out = [f'<g class="crowd">{crowd(22, 44, 9, 13, 14)}</g>', text(78, 246, "riders", "ms")]
    out += [f'<path class="flow bad" data-on="2" d="M144,{y} C240,{y} 300,{t} 410,{t}"/>' for i, y in enumerate(ys) for t in ([84] if i < 4 else [184])]
    out += [f'<path class="flow good" data-on="3 4" d="M144,{y} C176,{y} 182,130 212,130"/>' for y in ys]
    out += ['<path class="flow thin" data-on="3 4" d="M338,122 C360,122 370,84 410,84"/>', '<path class="flow thin" data-on="3" d="M338,138 C360,138 370,184 410,184"/>']
    out += [f'<g class="cache" data-on="3 4">{box(212, 98, 126, 64)}{text(275, 126, "cache")}{text(275, 144, "hands out copies", "tiny")}</g>']
    out += [server(412, 56, 112, 56, "server A"), server(412, 156, 112, 56, "server B", True)]
    out += [text(275, 40, "60,000 / s", "big", "2"), text(200, 72, "60,000 / s", "mid", "3"), text(200, 72, "20,000 / s", "mid", "4"), text(366, 72, "51 / s", "mid", "3")]
    out += [text(270, 282, "every request lands on the servers", "foot", "2"), text(270, 282, "1 request in 1,176 reaches a server", "foot", "3"),
            text(270, 282, "1,200,000 asked, 0 failed", "foot win", "4")]
    return svg("wide", (540, 300), out, ALT_BUS, "g-bus", "2 3 4")


def bus_tall():
    xs = [58, 92, 126, 160, 194, 228, 262]
    out = [f'<g class="crowd">{crowd(48, 14, 17, 4, 14)}</g>']
    out += [f'<path class="flow bad" data-on="2" d="M{x},66 C{x},150 {t},150 {t},232"/>' for i, x in enumerate(xs) for t in ([84] if i < 4 else [236])]
    out += [f'<path class="flow good" data-on="3 4" d="M{x},66 C{x},96 160,90 160,116"/>' for x in xs]
    out += ['<path class="flow thin" data-on="3 4" d="M150,176 C150,206 84,204 84,232"/>', '<path class="flow thin" data-on="3" d="M170,176 C170,206 236,204 236,232"/>']
    out += [f'<g class="cache" data-on="3 4">{box(96, 116, 128, 60)}{text(160, 142, "cache")}{text(160, 160, "hands out copies", "tiny")}</g>']
    out += [server(28, 234, 112, 54, "server A"), server(180, 234, 112, 54, "server B", True)]
    out += [text(160, 168, "60,000 / s", "big", "2"), text(268, 104, "60,000 / s", "mid", "3"), text(268, 104, "20,000 / s", "mid", "4"), text(262, 206, "51 / s", "mid", "3")]
    out += [text(160, 320, "every request lands on the servers", "foot", "2"), text(160, 320, "1 request in 1,176 reaches a server", "foot", "3"),
            text(160, 320, "1,200,000 asked, 0 failed", "foot win", "4")]
    return svg("tall", (320, 332), out, ALT_BUS, "g-bus", "2 3 4")


# ---------------------------------------------------------------- extraction
FIELDS = [("Principal", "$412,500.00", 2), ("Interest rate", "4.79%", 6), ("First payment", "2027-02-01", 10), ("Adjustment date", "not in the file", None)]
LINES = [.62, .9, .74, .4, .84, .7, .5, .88, .6, .8, .66, .9, .46, .78]
ALT_X = ("A bank document on the left and a form on the right. Three values are tied to the line they came from. The fourth is not in the documents "
         "and is marked for a person. Reading 17 real packages fell from 95.0 to 30.6 seconds, and memory for one file from 301 to 83 megabytes.")


def extract(kind, w, h, doc_w, fx, fw, label_w):
    out = ['<g data-on="1 2 3">', box(12, 12, doc_w, h - 24, "page"), text(24, 36, "bank PDF", "ms l")]
    inner, y0, step, fh = doc_w - 24, 56, (h - 92) / 13, 50
    gap = (h - 24 - 4 * fh) / 3
    for i, v in enumerate(LINES):
        src = next((k for k, f in enumerate(FIELDS) if f[2] == i), None)
        out.append(f'<rect class="wl{" from" if src is not None else ""}" x="24" y="{y0 + i * step - 3:g}" width="{inner * v:g}" height="6" rx="3"/>')
    for k, (name, value, src) in enumerate(FIELDS):
        y = 12 + k * (fh + gap)
        if src is not None:
            sy, ey, sx = y0 + src * step, y + fh / 2, 24 + inner * LINES[src] + 5
            out.append(f'<path class="thread" data-on="2 3" d="M{sx:g},{sy:g} C{(sx + fx) / 2:g},{sy:g} {(sx + fx) / 2:g},{ey:g} {fx - 3:g},{ey:g}"/>')
        out.append(f'<g class="field {"ok" if src is not None else "gap"}">{box(fx, y, fw, fh)}{text(fx + 12, y + 20, name, "ms l")}'
                   f'{text(fx + 12, y + 39, "typed by hand", "l faint", "1")}'
                   + (text(fx + 12, y + 39, value, "l val", "2 3") if src is not None else text(fx + 12, y + 39, "searching", "l faint", "2") + text(fx + 12, y + 39, value, "l val", "3")) + "</g>")
    out.append('</g><g data-on="4">')
    bx, bw, y = 12 + label_w, w - 24 - label_w - 74, 34
    for title, rows in (("17 real document packages", [("Before", 1, "95.0 s"), ("After", .322, "30.6 s")]), ("Memory for one file", [("Before", 1, "301 MB"), ("After", .276, "83 MB")])):
        out.append(text(12, y, title, "ms l"))
        for i, (lab, v, num) in enumerate(rows):
            yy = y + 16 + i * 40
            out.append(text(12, yy + 19, lab, "l") + f'<rect class="bar-{"new" if i else "old"}" x="{bx}" y="{yy}" width="{bw * v:g}" height="28" rx="4"/>' + text(w - 12, yy + 19, num, "r val"))
        y += 134 if h < 310 else 150
    return svg(kind, (w, h), out + ["</g>"], ALT_X, "g-extract")


PHONES = ('<div class="phones" data-on="1"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/img/bus-leave-by-dark.webp">'
          '<img src="assets/img/bus-leave-by-light.webp" width="560" height="1054" alt="The app in green: leave by 10:22 am, 19 in 20 chance you’re there by 11:17 am."></picture>'
          '<picture><source media="(prefers-color-scheme: dark)" srcset="assets/img/bus-not-certain-dark.webp">'
          '<img src="assets/img/bus-not-certain-light.webp" width="560" height="1054" alt="The same trip with an earlier deadline, in yellow: not certain, leave by 10:18 am, 15 in 20 chance you’re there by 11:00 am."></picture></div>')

# ---------------------------------------------------------------- topic model
ALT_T = ("Dots standing for 1,040 abstracts are sorted into ten groups by a statistical model. Claude drafts a label for each group. "
         "Of 21 checks written before the run, 20 passed. The comparison with a person's own labels is still to come.")


def topics(kind, w, h, cw, x0, rows, r):
    """104 dots, one for every ten abstracts: loose in step 1, in ten groups from step 2. Group sizes are not results."""
    rnd, golden, out = random.Random(7), math.pi * (3 - math.sqrt(5)), []
    top, floor = 30, rows[1] + 54
    for i in range(104):
        g = i % 10
        k, cx, cy = i // 10, x0 + cw * (g % 5), rows[g // 5]
        d, a = r * 1.75 * math.sqrt(k + .35), k * golden + g
        ax, ay = 16 + rnd.random() * (w - 32), top + rnd.random() * (floor - top)
        out.append(f'<circle class="d{g % 2}" r="{r}" style="--ax:{ax:.0f}px;--ay:{ay:.0f}px;--bx:{cx + d * math.cos(a):.1f}px;--by:{cy + d * math.sin(a):.1f}px"/>')
    for g in range(10):
        cx, cy, bw = x0 + cw * (g % 5), rows[g // 5] + 32, cw * .74
        out.append(f'<g class="draft" data-on="3 4">{box(cx - bw / 2, cy, bw, 20, r=5)}<path d="M{cx - bw / 2 + 8:g},{cy + 10:g}h{bw * (.5 + .05 * (g * 3 % 5)):g}"/></g>')
    out.append(text(w / 2, 18, "1,040 abstracts", "ms", "1") + text(w / 2, 18, "ten groups, by word statistics alone", "ms", "2") + text(w / 2, 18, "a drafted label for each", "ms", "3"))
    out.append(text(w / 2, 18, "20 of 21 checks passed", "good", "4"))
    y = h - 44
    pitch = min(24, (w - 24) / 21)
    sx = (w - pitch * 21) / 2
    out.append('<g data-on="4">' + "".join(f'<rect class="{"cell" if i < 20 else "cell miss"}" x="{sx + i * pitch:.1f}" y="{y}" width="{pitch - 4:.1f}" height="{pitch - 4:.1f}" rx="3"/>' for i in range(21))
               + text(w / 2, h - 6, "next: a person’s own labels, made blind", "ms") + "</g>")
    return svg(kind, (w, h), out, ALT_T, "g-topics")


WALKS = {
    "topics": (4, topics("wide", 540, 300, 104, 62, (74, 172), 4.2) + topics("tall", 320, 332, 62, 36, (82, 188), 3.4), [
        ("Collect", "1,040 research abstracts, published from 2005 to 2025. Each dot stands for ten."),
        ("Group", "A topic model sorts them into ten groups from their words alone. Claude has no part in this."),
        ("Interpret", "Claude reads the evidence for each group, judges its quality, drafts a label and quotes the abstracts. That is work an analyst does by hand."),
        ("Check", "Planted cases, repeated questions and a search for every quote test the answers. Dr. Kanwal then labels the same groups without seeing Claude’s.")]),
    "bus": (1, PHONES + bus_wide() + bus_tall(), [
        ("Answer", "When to leave, and the odds of being on time. When it can’t promise, it says so."),
        ("Rush hour", "At five o’clock a whole city can ask at once. The load test sent 60,000 requests a second."),
        ("One copy", "Bus times are the same for everyone, so each answer is worked out once and copied. 51 requests a second reach the servers."),
        ("Power cut", "In a second test, one of two simulated servers lost power. None of 1,200,000 requests failed.")]),
    "extraction": (3, extract("wide", 540, 300, 190, 300, 228, 64) + extract("tall", 320, 332, 112, 150, 158, 56), [
        ("By hand", "Staff typed about 20 values per deal from bank PDFs into a land-title form."),
        ("Find it", "The service reads the documents and ties each value to the line it came from. The values here are made up."),
        ("Or say so", "A value that no document supports stays empty and is marked for a person."),
        ("Faster", "Profiling found work that was done more than once. Without it, the same values arrive 3.1 times faster.")]),
    "traceiq": (4, trace("wide", WIDE, 300) + trace("tall", TALL, 332), [
        ("Alarms", "A database slows down. Everything that waits on it raises an alarm too."),
        ("Compare", "Each service is measured against its own recent past."),
        ("Explain", "Trouble that comes from a slow dependency is taken off a service’s score."),
        ("Name it", "One service is left that nothing else explains. TraceIQ gave this answer two minutes after a simulated incident began to alert.")]),
}


def figure(name):
    rest, stage, steps = WALKS[name]
    items = "".join(f'<li{" class=on" if i == rest else ""}><button type="button"><span class="n">{i}</span>{t}</button><p>{p}</p></li>' for i, (t, p) in enumerate(steps, 1))
    return (f'<!-- walk:{name} --><figure class="walk" data-walk data-rest="{rest}"><div class="w-stage" data-step="{rest}">{stage}</div>'
            f'<ol class="w-steps">{items}</ol></figure><!-- /walk -->')


if __name__ == "__main__":
    block = re.compile(r"<!-- walk:(\w+) -->.*?<!-- /walk -->", re.S)
    for page in sorted(ROOT.rglob("*.html")):
        html = page.read_text(encoding="utf-8")
        if block.search(html):
            page.write_text(block.sub(lambda m: figure(m.group(1)), html), encoding="utf-8")
            print("walkthroughs ->", page.relative_to(ROOT))
