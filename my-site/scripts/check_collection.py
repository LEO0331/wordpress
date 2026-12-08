#!/usr/bin/env python3
"""Verify public catalog, bookmark controls and collection links in built output."""
import json
from pathlib import Path
import sys
from html.parser import HTMLParser
from check_reading_discovery import require, target, read

class Controls(HTMLParser):
    def __init__(self):
        super().__init__()
        self.bookmarks = []
        self.ids = set()
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if attrs.get("id"):
            self.ids.add(attrs["id"])
        if tag == "button" and "data-bookmark-url" in attrs:
            self.bookmarks.append(attrs["data-bookmark-url"])

def parse(path):
    parser = Controls()
    parser.feed(path.read_text(encoding="utf-8"))
    return parser

root = Path(sys.argv[1]).resolve()
base_path = sys.argv[2] if len(sys.argv) > 2 else ""
catalog = json.loads((root / "reading-catalog.json").read_text(encoding="utf-8"))
index = json.loads((root / "search-index.json").read_text(encoding="utf-8"))
urls = {item["url"] for item in catalog}
require(len(urls) == len(catalog) == len(index) and urls == {item["url"] for item in index}, "Catalog coverage mismatch")
books = read(root / "books/index.html")["book-archive-list"]["links"]
require({target(root, item["url"]) for item in catalog if item["book"]} == {target(root, href, base_path) for href in books}, "Catalog book flags mismatch")
for entry in catalog:
    require(set(entry) == {"url","title","date","book"} and isinstance(entry["book"],bool), "Unexpected catalog payload")
    page = target(root, entry["url"])
    require(parse(page).bookmarks == [entry["url"]], f"Missing article bookmark: {page}")
library = parse(root / "books/index.html")
require({target(root, url) for url in library.bookmarks} == {target(root, url, base_path) for url in books}, "Library bookmarks missing")
require("rediscover-list" in parse(root / "index.html").ids, "Missing rediscovery section")
collection = parse(root / "collection/index.html")
require("collection-list" in collection.ids and "collection-import-file" in collection.ids, "Missing collection page or backup controls")
print(f"Verified {len(catalog)} catalog articles and {len(books)} library bookmark controls.")
