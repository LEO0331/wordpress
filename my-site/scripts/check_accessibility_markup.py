#!/usr/bin/env python3
"""Verify common navigation and accessibility landmarks in generated HTML."""
from html.parser import HTMLParser
import json
from pathlib import Path
import sys

from check_reading_discovery import require, target


class Structure(HTMLParser):
    def __init__(self):
        super().__init__()
        self.main = []
        self.skip = False
        self.nav = False
        self.links = set()
        self.ids = set()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if attrs.get("id"):
            self.ids.add(attrs["id"])
        if tag == "main":
            self.main.append(attrs)
        if tag == "a":
            self.links.add(attrs.get("href"))
            if attrs.get("href") == "#main-content" and "skip-link" in attrs.get("class", "").split():
                self.skip = True
        if tag == "nav" and attrs.get("aria-label") == "網站主導覽":
            self.nav = True


root = Path(sys.argv[1]).resolve()
base = sys.argv[2].rstrip("/") if len(sys.argv) > 2 else ""
index = json.loads((root / "reading-catalog.json").read_text(encoding="utf-8"))
pages = [root / "index.html"] + [root / name / "index.html" for name in
    ("books", "archive", "search", "collection", "stats", "about", "categories")]
pages += [target(root, entry["url"]) for entry in index]
for page in pages:
    parser = Structure()
    parser.feed(page.read_text(encoding="utf-8"))
    require(len(parser.main) == 1 and parser.main[0].get("id") == "main-content"
            and parser.main[0].get("tabindex") == "-1", f"Missing unique focusable main: {page}")
    require(parser.skip and parser.nav, f"Missing skip link or navigation: {page}")
    require(all(base + path in parser.links for path in ("/books/", "/search/", "/collection/", "/stats/", "/archive/")),
            f"Missing navigation destination: {page}")
print(f"Verified shared accessibility markup on {len(pages)} pages.")
