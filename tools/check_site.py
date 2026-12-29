"""Check the built site before it ships. Standard library only; runs in CI on every push.

Run from the repository root:  python3 tools/check_site.py
Exit status 1 lists every failure. What it checks, on every .html page:
  - head: lang, title, viewport; description, canonical (matching the file's URL) and share image (existing file)
    on every page that search engines index;
  - links: every internal href/src resolves to a file, and every #fragment to an id on the target page;
  - images: alt text present, width and height set (no layout shift);
  - privacy: no script, stylesheet, font or image loads from another host;
  - ids unique per page; the site bar matches tools/nav.py exactly;
and that sitemap.xml lists exactly the indexable pages.
"""
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit, unquote

ROOT = Path(__file__).resolve().parent.parent
SITE = "https://saadz-khan.github.io"
OTHER = (SITE + "/TraceIQ/",)   # separate GitHub Pages projects on the same host
sys.path.insert(0, str(ROOT / "tools"))
import nav  # noqa: E402


class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.ids, self.dup_ids, self.links, self.loads, self.imgs, self.meta = set(), set(), [], [], [], {}
        self.lang = self.title = None
        self._in_title = False

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        for key in ("id", "name") if tag == "a" else ("id",):
            if a.get(key):
                (self.dup_ids if a[key] in self.ids and key == "id" else self.ids).add(a[key])
        if tag == "html":
            self.lang = a.get("lang")
        elif tag == "title":
            self._in_title = True
        elif tag == "meta":
            k = a.get("name") or a.get("property")
            if k:
                self.meta[k] = a.get("content", "")
        elif tag == "link":
            rel = a.get("rel", "")
            if rel == "canonical":
                self.meta["canonical"] = a.get("href", "")
            elif a.get("href"):
                (self.loads if rel in ("stylesheet", "preload", "icon", "modulepreload") else self.links).append(a["href"])
        elif tag in ("script", "img", "source") and a.get("src"):
            self.loads.append(a["src"])
        if tag == "a" and a.get("href"):
            self.links.append(a["href"])
        if tag == "img":
            self.imgs.append(a)

    def handle_endtag(self, tag):
        if tag == "title":
            self._in_title = False

    def handle_data(self, data):
        if self._in_title:
            self.title = (self.title or "") + data


def url_of(path):
    rel = path.relative_to(ROOT).as_posix()
    return SITE + "/" + (rel[: -len("index.html")] if rel.endswith("index.html") else rel)


def resolve(page, ref):
    """Local file a reference points to, or None for external and non-file links."""
    parts = urlsplit(ref)
    if parts.scheme in ("mailto", "tel", "data", "javascript"):
        return None
    if parts.scheme in ("http", "https"):
        if not ref.startswith(SITE) or ref.startswith(OTHER):
            return None
        parts = urlsplit(ref[len(SITE):] or "/")
    path = unquote(parts.path)
    base = ROOT if path.startswith("/") else page.parent
    target = (base / path.lstrip("/")) if path else page
    if path.endswith("/") or target.is_dir():
        target = target / "index.html"
    return target.resolve(), parts.fragment


def main():
    pages = sorted(p for p in ROOT.rglob("*.html") if ".git" not in p.parts and "tools" not in p.parts)
    parsed = {}
    for p in pages:
        doc = Page()
        doc.feed(p.read_text(encoding="utf-8"))
        parsed[p.resolve()] = doc
    errors = []

    def err(p, msg):
        errors.append(f"{p.relative_to(ROOT)}: {msg}")

    indexable = []
    for p in pages:
        d = parsed[p.resolve()]
        html = p.read_text(encoding="utf-8")
        noindex = "noindex" in d.meta.get("robots", "")
        if not noindex:
            indexable.append(url_of(p))
        if not d.lang:
            err(p, "missing <html lang>")
        if not (d.title or "").strip():
            err(p, "missing <title>")
        if "viewport" not in d.meta:
            err(p, "missing viewport meta")
        if not noindex:
            for k in ("description", "og:title", "og:image"):
                if not d.meta.get(k):
                    err(p, f"missing {k}")
            if d.meta.get("canonical") != url_of(p):
                err(p, f"canonical {d.meta.get('canonical')!r} should be {url_of(p)!r}")
            og = d.meta.get("og:image", "")
            if og and not (ROOT / urlsplit(og).path.lstrip("/")).is_file():
                err(p, f"share image not found: {og}")
        for i in sorted(d.dup_ids):
            err(p, f"duplicate id {i!r}")
        for ref in d.loads:
            host = urlsplit(ref).netloc
            if host and not ref.startswith(SITE):
                err(p, f"loads from another host: {ref}")
        for ref in d.links + d.loads:
            r = resolve(p, ref)
            if r is None:
                continue
            target, frag = r
            if not target.is_file():
                err(p, f"broken link: {ref}")
            elif frag and target in parsed and frag not in parsed[target].ids:
                err(p, f"missing anchor: {ref}")
        for img in d.imgs:
            if "alt" not in img:
                err(p, f"image without alt: {img.get('src')}")
            if not (img.get("width") and img.get("height")):
                err(p, f"image without width/height: {img.get('src')}")
        rel = p.relative_to(ROOT).as_posix()
        if rel in nav.PAGES:
            m = re.search(r"<!-- site-nav.*?<!-- /site-nav -->", html, re.S)
            if not m or m.group(0) != nav.bar(rel):
                err(p, "site bar differs from tools/nav.py (run: python3 tools/nav.py)")
        elif not noindex:
            err(p, "page missing from tools/nav.py PAGES")

    sitemap = re.findall(r"<loc>(.*?)</loc>", (ROOT / "sitemap.xml").read_text(encoding="utf-8"))
    for u in sorted(set(indexable) - set(sitemap)):
        errors.append(f"sitemap.xml: missing {u}")
    for u in sorted(set(sitemap) - set(indexable)):
        errors.append(f"sitemap.xml: lists {u}, which is not an indexable page")

    if errors:
        print("\n".join(errors))
        print(f"\n{len(errors)} problem(s) in {len(pages)} pages")
        sys.exit(1)
    print(f"ok: {len(pages)} pages, {sum(len(d.links) + len(d.loads) for d in parsed.values())} links and loads checked")


if __name__ == "__main__":
    main()
