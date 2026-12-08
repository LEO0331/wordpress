#!/usr/bin/env python3
"""Require optimized marked homepage images and an offline fallback."""
from pathlib import Path
import sys

from check_reading_discovery import require, target
from optimize_book_covers import MarkedImages, PROFILES

root = Path(sys.argv[1]).resolve()
base = sys.argv[2] if len(sys.argv) > 2 else ""
prefix = "/" + base.strip("/") if base.strip("/") else ""
images = MarkedImages((root / "index.html").read_text(encoding="utf-8")).images
profiles = set()
for _, _, attrs, profile in images:
    if profile == "book":
        continue
    data = dict(attrs)
    directory, _, budget = PROFILES[profile]
    url = data.get("src", "")
    require(url.startswith(prefix + "/assets/images/" + directory + "/"), f"Unoptimized {profile}: {url}")
    path = target(root, url, base)
    require(path.suffix == ".webp" and path.stat().st_size <= budget, f"Invalid {profile}: {url}")
    profiles.add(profile)
require("hero" in profiles and "card" in profiles, "Missing optimized homepage images")
require((root / "offline/index.html").is_file(), "Missing offline fallback")
print("Homepage display images and offline fallback verified.")
