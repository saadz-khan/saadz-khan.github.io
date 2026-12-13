# saadz-khan.github.io

Source of [saadz-khan.github.io](https://saadz-khan.github.io/), the portfolio of Saad Zafar Khan, software engineer (backend and applied AI) in Calgary.

| Page | What it is for |
|---|---|
| [`/`](https://saadz-khan.github.io/) | The 30-second version: selected engineering and research, experience in three groups, contact |
| [`/engineering/`](https://saadz-khan.github.io/engineering/) | Production systems: the problem, what I owned, how it works, how I know it works |
| [`/research/`](https://saadz-khan.github.io/research/) | Research questions, full citations, positions, teaching and open artifacts |
| [`/resume/`](https://saadz-khan.github.io/resume/) | The full history, plus the résumé and research CV as PDFs |
| `/work/…` | Two long-form case studies (ICSE-SEET 2026; solar forecasting and Frontiers in Physics 2024) |
| `/notes/…` | Technical writing |

## How it is built

- Hand-written HTML and one stylesheet (`assets/site.css`); no framework, no build step, no tracking, no third-party requests.
- Type: Source Serif 4 and JetBrains Mono, both SIL OFL, self-hosted as Latin subsets.
- Each project figure plays the mechanism it describes, once, with a Replay button (`assets/motion.js`, no dependencies). With reduced motion, or without JavaScript, it shows the final frame.
- Every claim on the site traces to evidence: what is in production, published, a pilot or under review is labelled as such.

## Working on it

```bash
python3 tools/nav.py          # writes the site bar into every page from one definition
python3 tools/check_site.py   # metadata, links and anchors, image sizes, no third-party loads, sitemap, bar drift
python3 tools/og_cards.py engineering research   # re-renders named share cards (needs Chrome and Pillow)
```

`check_site.py` runs on every push (`.github/workflows/site-checks.yml`); external links are checked weekly.

The PDFs in `resume/` are generated from a private source that also produces tailored versions. The public copies leave out the phone number and anything under double-blind review.
