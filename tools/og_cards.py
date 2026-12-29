"""Render the 1200x630 share cards (og:image) in the site's own type, one per page that gets shared.

Run from the repository root:  python3 tools/og_cards.py
Needs Google Chrome (headless) and Pillow. Writes assets/og/<slug>.png. Every number on a card is
also on its page; change them together.
"""
import subprocess
import tempfile
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
FONTS = (ROOT / "assets" / "fonts").as_uri()
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

CHIP = {"prod": ("#E3F2EA", "#0B5D3F"), "pub": ("#E4ECFA", "#1F4E9C"), "plain": ("#ECEAE4", "#3F3E39")}

CARDS = {
    "home": dict(kicker="software engineer · Calgary, Canada", title="Saad Zafar Khan", size=104,
                 line="Backend services, data pipelines and AI features that have to be right.",
                 chips=[("prod", "in production"), ("pub", "ICSE-SEET 2026"), ("plain", "MSc · UCalgary")]),
    "traceiq": dict(kicker="case study · live demo", title="TraceIQ finds the service that broke", size=88,
                    stats=[("94%", "right first, 887 recorded failures"), ("36%", "a published method")]),
    "will-i-make-my-bus": dict(kicker="case study · open source", title="Will I make my bus?", size=100,
                               stats=[("97.5%", "on time when it said 95% sure"), ("60,000/s", "requests, 0 failed, in load tests")]),
    "beyond-answer-engines": dict(kicker="case study · ICSE-SEET 2026 · first author", size=60,
                                  title="LLMs look flawless on familiar coding problems. On new ones, they solve 34–70%.",
                                  stats=[("≥97.5%", "well-known problems solved"), ("34–70%", "after training cutoffs")]),
    "solar-forecasting": dict(kicker="case study · Frontiers in Physics 2024", size=64,
                              title="Solar forecasting, from sensor nodes to a quantum-LSTM paper",
                              stats=[("2 kW", "solar array, instrumented"), ("weekly", "retraining on GitHub Actions")]),
    "engineering": dict(kicker="engineering · Saad Zafar Khan", size=68,
                        title="Systems: the problem, what I owned, what I chose, how I know it works",
                        stats=[("3.1×", "faster, same answers"), ("0 of 6", "attacks past the safest design")]),
    "research": dict(kicker="research · Saad Zafar Khan", size=62,
                     title="Does the score measure what it claims, and can the system run on the hardware people have?",
                     stats=[("2", "first-author papers"), ("34–70%", "LLM success on post-cutoff problems")]),
    "ai-burnout-is-a-queue": dict(kicker="essay · code review", title="AI burnout is a queueing problem", size=88, stats=[('6×', 'the wait, for 1.8× the work'), ('100%', 'where a queue never settles')]),
    "ai-is-taking-the-practice-problems": dict(kicker="essay · learning", title="AI is taking the practice problems", size=88, stats=[('≥97.5%', 'of well-known problems solved'), ('34–70%', 'of new ones')]),
    "the-takeover-will-be-polite": dict(kicker="essay · agent permissions", title="The takeover will be polite", size=88, stats=[('93%', 'of agent requests approved'), ('1 in 3', 'dangerous ones missed, in a game')]),
    "how-sure-is-47-out-of-100": dict(kicker="guide · statistics", title="How sure is 47 out of 100?", size=92,
                                      stats=[("38–57%", "the 95% interval"), ("3×", "fewer problems, when you compare in pairs")]),
    "read-only-is-not-a-safety-plan": dict(kicker="guide · LLM security", title="Read-only is not a safety plan", size=88,
                                           stats=[("5 of 6", "attacks past a read-only login"), ("0 of 6", "past a checked form")]),
    "before-you-trust-an-eval-score": dict(kicker="guide · LLM evaluation", title="Before you trust an eval score", size=88,
                                           stats=[("6", "checks, with code to copy"), ("69 → 62", "after removing a leak")]),
}

PAGE = """<!doctype html><html><head><meta charset="utf-8"><style>
@font-face {{ font-family: S; src: url("{fonts}/source-serif-4-roman.woff2"); font-weight: 400 700; }}
@font-face {{ font-family: M; src: url("{fonts}/jetbrains-mono.woff2"); font-weight: 400 700; }}
html, body {{ margin: 0; width: 1200px; height: 630px; background: #FBFAF8; color: #1A1A17; }}
* {{ font-variant-ligatures: common-ligatures no-contextual; }}
.w {{ box-sizing: border-box; width: 1200px; height: 630px; padding: 76px 88px 64px; display: flex; flex-direction: column;
     justify-content: space-between; border-left: 14px solid #0B6E4F;
     background-image: radial-gradient(#E9E7E1 1.4px, transparent 1.5px); background-size: 22px 22px; background-position: 11px 11px; }}
.k {{ font: 500 25px/1.3 M; color: #5C5B55; letter-spacing: .01em; }}
h1 {{ font: 600 {size}px/1.06 S; letter-spacing: -0.022em; margin: 22px 0 0; max-width: 1010px; text-wrap: balance; }}
p {{ font: 400 36px/1.32 S; margin: 26px 0 0; max-width: 940px; color: #2B2A26; }}
.c {{ display: flex; gap: 14px; flex-wrap: wrap; }}
.c span {{ font: 500 23px/1 M; padding: 11px 18px; border-radius: 999px; }}
.s {{ display: flex; gap: 64px; align-items: flex-end; }}
.s div {{ display: flex; flex-direction: column; gap: 8px; }}
.s b {{ font: 600 64px/1 S; letter-spacing: -0.02em; color: #0B6E4F; font-variant-numeric: tabular-nums; }}
.s span {{ font: 400 22px/1.3 M; color: #5C5B55; }}
.f {{ display: flex; justify-content: space-between; align-items: flex-end; gap: 24px; }}
.u {{ font: 500 22px/1.3 M; color: #5C5B55; white-space: nowrap; }}
</style></head><body><div class="w">
<div><div class="k">{kicker}</div><h1>{title}</h1>{line}</div>
<div class="f">{bottom}<div class="u">{url}</div></div>
</div></body></html>"""


def render(slug, card):
    line = f"<p>{card['line']}</p>" if card.get("line") else ""
    if card.get("chips"):
        bottom = '<div class="c">' + "".join(
            f'<span style="background:{CHIP[k][0]};color:{CHIP[k][1]}">{t}</span>' for k, t in card["chips"]) + "</div>"
        url = ""
    else:
        bottom = '<div class="s">' + "".join(f"<div><b>{n}</b><span>{t}</span></div>" for n, t in card["stats"]) + "</div>"
        url = "Saad Zafar Khan"
    html = PAGE.format(fonts=FONTS, size=card["size"], kicker=card["kicker"], title=card["title"],
                       line=line, bottom=bottom, url=url or "saadz-khan.github.io")
    out = ROOT / "assets" / "og" / f"{slug}.png"
    out.parent.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        page = Path(tmp) / "card.html"
        page.write_text(html, encoding="utf-8")
        raw = Path(tmp) / "card.png"
        subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files",
                        "--window-size=1200,630", "--force-device-scale-factor=1", "--virtual-time-budget=3000",
                        f"--screenshot={raw}", page.as_uri()], check=True, capture_output=True)
        Image.open(raw).convert("RGB").quantize(colors=128, method=Image.Quantize.MEDIANCUT).save(out, optimize=True)
    print(f"{out.relative_to(ROOT)}  {out.stat().st_size // 1024} KB")


if __name__ == "__main__":
    import sys
    for slug in sys.argv[1:] or CARDS:   # name slugs to render only those; existing cards keep their bytes
        render(slug, CARDS[slug])
