#!/usr/bin/env python3
"""Independently reconcile rendered statistics against public archive indexes."""
from collections import Counter, defaultdict
from decimal import Decimal, ROUND_HALF_UP
from html.parser import HTMLParser
import json
from pathlib import Path
import sys

from check_reading_discovery import require


class Dashboard(HTMLParser):
    def __init__(self):
        super().__init__()
        self.values = {}
        self.current = None
        self.annual = {}
        self.categories = defaultdict(dict)
        self.interests = defaultdict(list)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if "data-stat" in attrs:
            self.current = (tag, attrs["data-stat"])
            self.values[self.current[1]] = ""
        if "data-stats-year" in attrs:
            year = int(attrs["data-stats-year"])
            require(year not in self.annual, "Duplicate annual row")
            self.annual[year] = (int(attrs["data-total"]), int(attrs["data-books"]))
        if "data-stats-category" in attrs:
            group = self.categories[attrs["data-stats-category"]]
            name = attrs["data-category"]
            require(name not in group, "Duplicate category row")
            group[name] = int(attrs["data-count"])
        if "data-interest-year" in attrs:
            self.interests[int(attrs["data-interest-year"])].append(
                (attrs["data-category"], int(attrs["data-count"]))
            )

    def handle_data(self, data):
        if self.current:
            self.values[self.current[1]] += data

    def handle_endtag(self, tag):
        if self.current and tag == self.current[0]:
            self.current = None


def main(root):
    search = json.loads((root / "search-index.json").read_text(encoding="utf-8"))
    catalog = json.loads((root / "reading-catalog.json").read_text(encoding="utf-8"))
    book_urls = {item["url"] for item in catalog if item["book"]}
    by_year, books_by_year = Counter(), Counter()
    all_categories, book_categories = Counter(), Counter()
    topics = defaultdict(Counter)
    dates = []
    for entry in search:
        date = entry["date"]
        year = int(date[:4])
        dates.append(date)
        by_year[year] += 1
        names = {str(name).strip() for name in entry["categories"] if str(name).strip()}
        all_categories.update(names)
        if entry["url"] in book_urls:
            books_by_year[year] += 1
            book_categories.update(names)
            topics[year].update(names)

    dashboard = Dashboard()
    dashboard.feed((root / "stats/index.html").read_text(encoding="utf-8"))
    expected = {
        "total": len(search),
        "books": len(book_urls),
        "other": len(search) - len(book_urls),
        "book-share": float((Decimal(100) * len(book_urls) / len(search)).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)) if search else 0.0,
        "category-count": len(all_categories),
        "active-years": len(by_year),
    }
    for key, value in expected.items():
        require(key in dashboard.values and float(dashboard.values[key]) == value, f"Incorrect KPI: {key}")
    if dates:
        require(dashboard.values.get("first-date") == min(dates), "Incorrect first date")
        require(dashboard.values.get("last-date") == max(dates), "Incorrect last date")
    years = range(min(by_year), max(by_year) + 1) if by_year else []
    require(dashboard.annual == {year: (by_year[year], books_by_year[year]) for year in years}, "Annual counts mismatch")
    require(dashboard.categories["all"] == all_categories, "Article categories mismatch")
    require(dashboard.categories["books"] == book_categories, "Book categories mismatch")
    expected_interests = {year: sorted(counts.items(), key=lambda item: (-item[1], item[0]))[:3]
                          for year, counts in topics.items() if counts}
    require(dict(dashboard.interests) == expected_interests, "Annual interests mismatch")
    print(f"Verified statistics for {len(search)} posts, {len(book_urls)} book reviews, "
          f"{len(by_year)} active years and {len(all_categories)} categories.")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
