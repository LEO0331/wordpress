#!/usr/bin/env python3
"""Smoke-check the rendered bookshelf, archive, and related article links."""
from html.parser import HTMLParser
from pathlib import Path
import sys
from urllib.parse import unquote, urlsplit

IDS = {"book-carousel-track", "book-archive-list", "related-reading-list"}


class Lists(HTMLParser):
    def __init__(self):
        super().__init__()
        self.items = {}
        self.active = None

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "ul" and attrs.get("id") in IDS:
            self.active = attrs["id"]
            self.items[self.active] = {"links": [], "images": []}
        if self.active:
            if tag == "a" and attrs.get("href"):
                self.items[self.active]["links"].append(attrs["href"])
            if tag == "img" and attrs.get("src"):
                self.items[self.active]["images"].append(attrs["src"])

    def handle_endtag(self, tag):
        if tag == "ul":
            self.active = None


def read(page):
    parser = Lists()
    parser.feed(page.read_text(encoding="utf-8"))
    return parser.items


def require(condition, message):
    if not condition:
        raise SystemExit(message)


def target(root, href):
    url = urlsplit(href)
    require(not url.scheme and not url.netloc and url.path.startswith("/"),
            f"Expected local root-relative link: {href}")
    path = (root / unquote(url.path).lstrip("/")).resolve()
    if path.is_dir():
        path = path / "index.html"
    require(path.is_relative_to(root) and path.is_file(), f"Missing target: {href}")
    return path


def main(root):
    root = root.resolve()
    home = read(root / "index.html").get("book-carousel-track")
    archive = read(root / "books" / "index.html").get("book-archive-list")
    require(home and 1 <= len(home["links"]) <= 12, "Invalid homepage bookshelf")
    require(archive and len(archive["links"]) >= len(home["links"]), "Missing book archive")
    archive_links = {target(root, link) for link in archive["links"]}
    require(len(archive_links) == len(archive["links"]), "Duplicate book archive links")
    shelf_links = [target(root, link) for link in home["links"]]
    require(len(set(shelf_links)) == len(shelf_links), "Duplicate shelf links")
    require(set(shelf_links) <= archive_links, "Shelf includes non-book links")
    require(home["images"], "No local book covers were rendered")
    require(archive["images"], "No local library covers were rendered")
    for image in home["images"] + archive["images"]:
        require(image.startswith("/assets/images/"), f"Non-local book cover: {image}")
        target(root, image)

    related_pages = 0
    for page in root.rglob("*.html"):
        related = read(page).get("related-reading-list")
        if not related:
            continue
        related_pages += 1
        links = [target(root, link) for link in related["links"]]
        require(1 <= len(links) <= 4, f"Invalid related count: {page}")
        require(page.resolve() not in links, f"Self recommendation: {page}")
        require(len(set(links)) == len(links), f"Duplicate recommendation: {page}")
    require(related_pages > 0, "No related-reading sections were rendered")
    print(f"Verified {len(shelf_links)} shelf entries, {len(archive_links)} book reviews, "
          f"and {related_pages} related-reading sections.")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
