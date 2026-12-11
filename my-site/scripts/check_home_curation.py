#!/usr/bin/env python3
"""Check the rendered curation contract independently of the Ruby selector."""
import json
from html.parser import HTMLParser
from pathlib import Path
import sys

from check_reading_discovery import require, target


class Home(HTMLParser):
    def __init__(self):
        super().__init__()
        self.section = None
        self.heading = False
        self.links = {"lead": [], "headlines": [], "latest": []}
        self.items = {"headlines": [], "latest": []}
        self.batches = {}
        self.buttons = {}

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if tag == "section":
            self.section = attrs.get("id")
        if self.section not in self.links:
            return
        if tag in {"h2", "h4"}:
            self.heading = True
        if tag == "a" and attrs.get("href") and (self.heading or self.section == "headlines"):
            self.links[self.section].append(attrs["href"])
        if self.section in self.items:
            classes = (attrs.get("class") or "").split()
            if "paged-item" in classes:
                self.items[self.section].append("is-collapsed" in classes)
            if attrs.get("id") in {"home-headlines-list", "home-latest-list"}:
                self.batches[self.section] = int(attrs["data-batch"])
            if tag == "button" and "js-load-more" in classes:
                self.buttons.setdefault(self.section, []).append(attrs)

    def handle_endtag(self, tag):
        if tag in {"h2", "h4"}:
            self.heading = False
        if tag == "section":
            self.section = None
            self.heading = False


def main(root, base_path):
    root = root.resolve()
    home = Home()
    home.feed((root / "index.html").read_text(encoding="utf-8"))
    catalog = json.loads((root / "reading-catalog.json").read_text(encoding="utf-8"))
    published = {target(root, entry["url"]) for entry in catalog}
    selected = [target(root, href, base_path) for links in home.links.values() for href in links]
    require(len(selected) == len(set(selected)), "Duplicate main homepage curation article")
    require(set(selected) <= published, "Homepage curation includes a non-catalog article")
    require(len(home.links["lead"]) == min(6, len(published)), "Incorrect lead/editor count")
    for section in ("headlines", "latest"):
        items = home.items[section]
        require(len(items) == len(home.links[section]), f"Missing {section} article links")
        batch = home.batches.get(section, 0)
        require(batch > 0, f"Invalid {section} pagination batch")
        require(items == [i >= batch for i in range(len(items))], f"Invalid {section} collapsed items")
        buttons = home.buttons.get(section, [])
        require(len(buttons) == int(len(items) > batch), f"Incorrect {section} pagination control")
        if buttons:
            require(buttons[0].get("aria-controls") == f"home-{section}-list" and "hidden" in buttons[0],
                    f"Invalid {section} pagination target")
    print(f"Verified {len(selected)} distinct homepage curation links and pagination contracts.")


if __name__ == "__main__":
    main(Path(sys.argv[1]), sys.argv[2] if len(sys.argv) > 2 else "")
