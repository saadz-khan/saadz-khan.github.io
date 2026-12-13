# saadz-khan.github.io

Source of [saadz-khan.github.io](https://saadz-khan.github.io/), the portfolio of Saad Zafar Khan, software engineer (backend and applied AI) in Calgary.

| Page | What it is for |
|---|---|
| [`/`](https://saadz-khan.github.io/) | The 30-second version: selected engineering and research, experience in three groups, contact |
| [`/engineering/`](https://saadz-khan.github.io/engineering/) | Production systems: the problem, what I owned, how it works, how I know it works |
| [`/research/`](https://saadz-khan.github.io/research/) | Research questions, full citations, positions, teaching and open artifacts |
| [`/resume/`](https://saadz-khan.github.io/resume/) | The full history, plus the résumé and research CV as PDFs |
| `/work/…` | Two long-form case studies (ICSE-SEET 2026; solar forecasting and Frontiers in Physics 2024) |
| `/notes/…` | Essays (what I think) and technical notes (what I measured) |

## How it is built

- Hand-written HTML and one stylesheet (`assets/site.css`); no framework, no build step, no tracking, no third-party requests.
- Type: Source Serif 4 and JetBrains Mono, both SIL OFL, self-hosted as Latin subsets.
- Each project figure plays the mechanism it describes, once, with a Replay button (`assets/motion.js`, no dependencies). With reduced motion, or without JavaScript, it shows the final frame.
- Figures marked *Try it* run small demos of general techniques on made-up data (`labs/`), written for this site. They are not any employer's code or designs.
- Every claim on the site traces to evidence: what is in production, published, a pilot or under review is labelled as such.

## The labs

| File | What it shows | What its tests pin down |
|---|---|---|
| [`labs/extract.js`](labs/extract.js) | Read an invoice; cite, flag or refuse every field | 5,000 random edits never yield a value that isn't on the line it cites |
| [`labs/plan.js`](labs/plan.js) | A model returns a JSON plan; code validates it and writes the SQL | 20,000 random plans never put a word of their own into the SQL |
| [`labs/links.js`](labs/links.js) | A shared link as a key: hash, expiry, replacement, rate limits | Bad tokens all get the same answer, and write nothing |
| [`labs/grade.js`](labs/grade.js) | Two ways to grade a drafted letter | One passes a draft that is printed wrongly |
| [`labs/stats.js`](labs/stats.js) | Intervals for a score and for the gap between two | Matches the paper's table and Newcombe's worked example |
| [`labs/queue.js`](labs/queue.js) | One reviewer as a queue, for the essay on burnout | The formula agrees with a simulation within 5% |

## Working on it

```bash
python3 tools/nav.py          # writes the site bar into every page from one definition
python3 tools/check_site.py   # metadata, links and anchors, image sizes, no third-party loads, sitemap, bar drift
npm test                      # the labs' tests: Node 20 or later, no packages
python3 tools/og_cards.py engineering research   # re-renders named share cards (needs Chrome and Pillow)
```

`check_site.py` and `npm test` run on every push (`.github/workflows/site-checks.yml`); external links are checked weekly.

The PDFs in `resume/` are generated from a private source that also produces tailored versions. The public copies leave out the phone number and anything under double-blind review.
