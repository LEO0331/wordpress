#!/usr/bin/env python3
"""Give otherwise unnamed links to archived original images a functional name.

Only modify generated article HTML. WordPress-owned source posts stay intact.
Do not invent a visual description or override existing alternative text.
"""
import argparse
from html import escape
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from urllib.parse import unquote, urlsplit

from check_reading_discovery import target

IMAGE_EXTENSION = re.compile(r"\.(?:jpg|jpeg|png|gif|webp|avif|svg)$", re.I)


class ImageLinks(HTMLParser):
    def __init__(self, html, title, base_path):
        super().__init__(convert_charrefs=True)
        self.title = title
        self.prefix = ("/" + base_path.strip("/") if base_path.strip("/") else "") + "/assets/images/"
        self.offsets = [0]
        # HTMLParser counts only LF as a newline.
        for line in html.split("\n")[:-1]:
            self.offsets.append(self.offsets[-1] + len(line) + 1)
        self.anchor = None
        self.number = 0
        self.changes = []
        self.feed(html)
        self.close()

    def image_path(self, value):
        try:
            url = urlsplit(value or "")
            path = unquote(url.path)
        except ValueError:
            return None
        if (url.scheme or url.netloc or not path.startswith(self.prefix)
                or not IMAGE_EXTENSION.search(path)):
            return None
        return path

    def handle_starttag(self, tag, attrs):
        data = dict(attrs)
        if tag == "a":
            if self.anchor is not None:
                self.anchor["other"] = True
                return
            line, column = self.getpos()
            raw = self.get_starttag_text()
            self.anchor = {"attrs": attrs, "data": data,
                           "start": self.offsets[line - 1] + column,
                           "raw": raw, "images": [], "other": False}
        elif self.anchor is not None:
            if tag == "img":
                self.anchor["images"].append(data)
            else:
                # Conservatively leave links containing other markup untouched.
                self.anchor["other"] = True

    def handle_data(self, data):
        if self.anchor is not None and data.strip():
            self.anchor["other"] = True

    def handle_endtag(self, tag):
        if tag != "a" or self.anchor is None:
            return
        anchor, self.anchor = self.anchor, None
        attrs = anchor["data"]
        href = self.image_path(attrs.get("href"))
        if (not href or anchor["other"] or len(anchor["images"]) != 1
                or self.image_path(anchor["images"][0].get("src")) != href):
            return
        self.number += 1
        image = anchor["images"][0]
        if any((attrs.get(name) or "").strip()
               for name in ("aria-label", "aria-labelledby", "title")):
            return
        if any((image.get(name) or "").strip()
               for name in ("alt", "aria-label", "aria-labelledby", "title")):
            return
        # The image's function is to open its original, rather than an
        # inferred description of its visual contents.
        label = f"查看原始圖片：{self.title}（第 {self.number} 張）"
        values = [(key, value) for key, value in anchor["attrs"] if key != "aria-label"]
        values.append(("aria-label", label))
        updated = "<a" + "".join(" " + key if value is None else
                                  f' {key}="{escape(value, quote=True)}"'
                                  for key, value in values) + ">"
        start = anchor["start"]
        self.changes.append((start, start + len(anchor["raw"]), updated))


def label_links(html, title, base_path=""):
    parser = ImageLinks(html, title, base_path)
    for start, end, replacement in reversed(parser.changes):
        html = html[:start] + replacement + html[end:]
    return html, len(parser.changes)


def main(root, base_path=""):
    root = root.resolve()
    catalog = json.loads((root / "reading-catalog.json").read_text(encoding="utf-8"))
    count = 0
    for entry in catalog:
        page = target(root, entry["url"])
        original = page.read_text(encoding="utf-8")
        updated, changed = label_links(original, entry["title"], base_path)
        if changed:
            page.write_text(updated, encoding="utf-8")
            count += changed
    print(f"Added functional names to {count} otherwise unnamed original-image links.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("site_dir", type=Path)
    parser.add_argument("--base-path", default="")
    args = parser.parse_args()
    main(args.site_dir, args.base_path)
