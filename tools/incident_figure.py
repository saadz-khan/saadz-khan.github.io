"""Draw TraceIQ's answer for one incident as inline SVG in the site's own colours (light and dark).

The numbers are TraceIQ's real answer for INC-101, one of its simulated incidents, two minutes after the alert:
POST /v2/diagnose {"at": "2026-12-21T09:08:00Z"} in the lab workspace, run on 29 December 2026.
Run from the repository root:  python3 tools/incident_figure.py
Replaces the block between <!-- incident --> and <!-- /incident --> in every page that has one.
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ALT = ("Nine services and the calls between them. stock-db is marked as the cause: its response time went from 7 to 164 "
       "milliseconds. price-cache, reviews, recommendations and gateway call it, directly or through each other, and are "
       "marked as affected. media, fraud, cart and session-cache are normal.")
MS = {"gateway": "126 → 461 ms", "recommendations": "96 → 362 ms", "price-cache": "affected", "reviews": "affected", "stock-db": "7 → 164 ms"}
WIDE = dict(size=(540, 262), nodes={
    "gateway": (60, 120, 112), "recommendations": (206, 120, 132), "price-cache": (356, 66, 112), "reviews": (356, 178, 112),
    "stock-db": (482, 120, 108), "media": (356, 16, 84), "fraud": (206, 244, 84), "cart": (316, 244, 84), "session-cache": (432, 244, 108)},
    edges=[("hot", "M116,120 L138,120"), ("hot", "M70,142 C90,192 220,194 298,184"), ("hot", "M262,98 C282,84 284,70 298,68"),
           ("hot", "M262,142 C280,160 284,172 298,174"), ("hot", "M272,120 L426,120"), ("hot", "M412,70 C446,74 464,84 470,96"),
           ("hot", "M412,174 C446,170 464,158 470,144"), ("", "M222,98 C238,40 280,16 312,16"), ("", "M228,142 C246,218 356,212 396,229"),
           ("", "M300,192 C262,206 216,204 207,228"), ("", "M248,244 L272,244"), ("", "M358,244 L376,244"), ("", "M462,230 C484,208 488,176 486,144")])
TALL = dict(size=(320, 300), nodes={"gateway": (160, 24, 120), "recommendations": (160, 94, 140), "price-cache": (66, 170, 120),
                                  "reviews": (254, 170, 120), "stock-db": (160, 246, 120)},
            edges=[("hot", "M160,46 L160,70"), ("hot", "M220,30 C280,50 276,120 262,146"), ("hot", "M110,116 C90,126 78,136 72,146"),
                   ("hot", "M212,116 C226,126 234,136 240,146"), ("hot", "M160,116 L160,222"), ("hot", "M80,192 C90,216 100,230 98,238"),
                   ("hot", "M240,192 C232,216 224,230 222,238")], note="4 normal services not shown")


def svg(kind, layout):
    w, hh = layout["size"]
    out = [f'<svg class="inc inc-{kind}" viewBox="0 0 {w} {hh}" role="img" aria-label="{ALT}">',
           f'<defs><marker id="tip-{kind}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z"/></marker>'
           f'<marker id="tip-{kind}-hot" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path class="hot" d="M0 0L8 4L0 8z"/></marker></defs>']
    for hot, d in layout["edges"]:
        out.append(f'<path class="e{" hot" if hot else ""}" marker-end="url(#tip-{kind}{"-hot" if hot else ""})" d="{d}"/>')
    for name, (x, y, nw) in layout["nodes"].items():
        ms, h = MS.get(name), 44 if name in MS else 28
        cls = "cause" if name == "stock-db" else "hurt" if ms else "calm"
        out.append(f'<g class="{cls}" transform="translate({x - nw / 2:g} {y - h / 2:g})"><rect width="{nw}" height="{h}" rx="8"/>'
                   f'<text x="{nw / 2:g}" y="{19 if ms else 18}">{name}</text>' + (f'<text class="ms" x="{nw / 2:g}" y="35">{ms}</text>' if ms else "") + "</g>")
    if layout.get("note"):
        out.append(f'<text class="note" x="{w / 2:g}" y="{hh - 6}">{layout["note"]}</text>')
    return "".join(out) + "</svg>"


FIGURE = ('<!-- incident --><div class="incident"><p class="inc-say"><b>stock-db became slow and none of its dependencies explain it.</b>'
          f'<span>2 minutes after the alert</span></p>{svg("wide", WIDE)}{svg("tall", TALL)}</div><!-- /incident -->')

if __name__ == "__main__":
    block = re.compile(r"<!-- incident -->.*?<!-- /incident -->", re.S)
    for page in sorted(ROOT.rglob("*.html")):
        html = page.read_text(encoding="utf-8")
        if block.search(html):
            page.write_text(block.sub(lambda _: FIGURE, html), encoding="utf-8")
            print("incident ->", page.relative_to(ROOT))
