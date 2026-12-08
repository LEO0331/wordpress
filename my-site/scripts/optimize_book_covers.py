#!/usr/bin/env python3
"""Generate bounded display copies of marked images in the built Jekyll site."""
import argparse
from hashlib import sha256
from html import escape
from html.parser import HTMLParser
from pathlib import Path
import re
from urllib.parse import unquote, urlsplit

from PIL import Image, ImageOps

# Preserve these public constants for existing cover tests/checkers.
COVER = re.compile(r'(<img data-book-cover src=")([^"]+)(")')
SIZE = (320, 426)
MAX_BYTES = 45_000
PROFILES = {
    "book": ("book-covers", SIZE, MAX_BYTES),
    "hero": ("display", (960, 720), 100_000),
    "mini": ("display", (184, 144), 18_000),
    "card": ("display", (600, 390), 55_000),
}


class MarkedImages(HTMLParser):
    """Record exact source spans; tolerate Kramdown attribute reordering."""
    def __init__(self, html):
        super().__init__(convert_charrefs=True)
        self.offsets = [0]
        for line in html.splitlines(keepends=True):
            self.offsets.append(self.offsets[-1] + len(line))
        self.images = []
        self.feed(html)
        self.close()

    def handle_starttag(self, tag, attrs):
        if tag != "img":
            return
        data = dict(attrs)
        profile = "book" if "data-book-cover" in data else data.get("data-home-image")
        if profile not in PROFILES:
            return
        line, column = self.getpos()
        start = self.offsets[line - 1] + column
        raw = self.get_starttag_text()
        self.images.append((start, start + len(raw), attrs, profile))


def optimize(root, base_path=""):
    root = root.resolve()
    base = "/" + base_path.strip("/") if base_path.strip("/") else ""
    prefix = base + "/assets/images/"
    originals = (root / "assets/images").resolve()
    generated = {(originals / config[0]).resolve() for config in PROFILES.values()}
    cache = {}
    total_before = total_after = 0

    def replacement(attrs, profile):
        nonlocal total_before, total_after
        src = dict(attrs).get("src") or ""
        parts = urlsplit(src)
        if parts.scheme or parts.netloc or not parts.path.startswith(prefix):
            raise ValueError(f"Non-local marked image: {src}")
        relative = unquote(parts.path[len(prefix):])
        source = (originals / relative).resolve()
        if not source.is_relative_to(originals) or not source.is_file():
            raise ValueError(f"Invalid marked image path: {src}")
        if any(source.is_relative_to(directory) for directory in generated):
            return None
        key = (source, profile)
        if key not in cache:
            directory, size, limit = PROFILES[profile]
            output = originals / directory
            output.mkdir(parents=True, exist_ok=True)
            # Include content and profile in the name: changed source bytes
            # produce a new URL suitable for cache-first delivery.
            digest = sha256(source.read_bytes())
            digest.update(profile.encode("ascii"))
            digest.update(repr((size, limit, "webp-v1")).encode("ascii"))
            name = digest.hexdigest()[:32] + ".webp"
            destination = output / name
            with Image.open(source) as image:
                image = ImageOps.exif_transpose(image)
                image.thumbnail(size, Image.Resampling.LANCZOS)
                image = image.convert("RGBA" if "A" in image.getbands() or "transparency" in image.info else "RGB")
                for quality in (76, 66, 56, 46, 36):
                    image.save(destination, "WEBP", quality=quality, method=4)
                    if destination.stat().st_size <= limit:
                        break
                while destination.stat().st_size > limit and max(image.size) > 64:
                    image.thumbnail((max(1, image.width * 3 // 4),
                                     max(1, image.height * 3 // 4)), Image.Resampling.LANCZOS)
                    image.save(destination, "WEBP", quality=46, method=4)
                if destination.stat().st_size > limit:
                    raise ValueError(f"Image exceeds byte budget: {source}")
            cache[key] = prefix + directory + "/" + name
            total_before += source.stat().st_size
            total_after += destination.stat().st_size
        # Reconstruct only marked img tags. Preserve semantic attributes and
        # unmarked source markup. Existing display dimensions reserve space.
        values = [(name, cache[key] if name == "src" else value)
                  for name, value in attrs if name not in {"srcset", "sizes"}]
        return "<img" + "".join(" " + name if value is None else
                                f' {name}="{escape(value, quote=True)}"'
                                for name, value in values) + ">"

    for page in (root / "index.html", root / "books/index.html"):
        text = page.read_text(encoding="utf-8")
        changes = []
        for start, end, attrs, profile in MarkedImages(text).images:
            updated = replacement(attrs, profile)
            if updated is not None:
                changes.append((start, end, updated))
        for start, end, updated in reversed(changes):
            text = text[:start] + updated + text[end:]
        if changes:
            page.write_text(text, encoding="utf-8")
    print(f"Optimized {len(cache)} image variants: {total_before:,} → {total_after:,} bytes.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("site_dir", type=Path)
    parser.add_argument("--base-path", default="")
    args = parser.parse_args()
    optimize(args.site_dir, args.base_path)
