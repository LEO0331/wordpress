#!/usr/bin/env python3
"""Check the generated static search index and library controls."""
import json
import sys
from pathlib import Path
from check_reading_discovery import read, require, target

root = Path(sys.argv[1]).resolve()
index = json.loads((root / "search-index.json").read_text(encoding="utf-8"))
require(isinstance(index, list) and len(index) > 0, "Search index is empty")
urls = set()
for entry in index:
    require(all(isinstance(entry.get(key), str) for key in ("title", "url", "date", "body")), "Invalid search record")
    require(isinstance(entry.get("categories"), list) and isinstance(entry.get("tags"), list), "Missing search taxonomy")
    require(entry["url"] not in urls, "Duplicate search entry")
    urls.add(entry["url"])
    target(root, entry["url"])
archive = read(root / "books" / "index.html")["book-archive-list"]
require(set(archive["links"]) <= urls, "Book archive not indexed")
require(any("投資" in entry["body"] for entry in index), "Chinese article content missing")
require(any("ETF" in entry["body"] for entry in index), "English article content missing")
search_html = (root / "search" / "index.html").read_text(encoding="utf-8")
books_html = (root / "books" / "index.html").read_text(encoding="utf-8")
for token in ("site-search-input", "site-search-results", "/search-index.json", "/assets/js/site-search.js"):
    require(token in search_html, f"Missing search control: {token}")
for token in ("book-query", "book-category", "book-year", "book-sort", "/assets/js/book-library.js"):
    require(token in books_html, f"Missing library control: {token}")
print(f"Verified {len(index)} searchable posts and {len(archive['links'])} library entries.")
