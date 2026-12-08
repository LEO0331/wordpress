#!/usr/bin/env python3
"""Optimize marked cover images in the generated Jekyll site, not source posts."""
import argparse
from hashlib import sha256
from html import escape, unescape
from pathlib import Path
import re
from urllib.parse import unquote, urlsplit

from PIL import Image, ImageOps

# Only match the explicit marker emitted by our two trusted templates.
COVER = re.compile(r'(<img data-book-cover src=")([^"]+)(")')
SIZE = (320, 426)
MAX_BYTES = 45_000


def optimize(root, base_path=""):
    root = root.resolve()
    base = "/" + base_path.strip("/") if base_path.strip("/") else ""
    prefix = base + "/assets/images/"
    output = root / "assets/images/book-covers"
    output.mkdir(parents=True, exist_ok=True)
    originals = (root / "assets/images").resolve()
    cache = {}
    total_before = total_after = 0

    def replace(match):
        nonlocal total_before, total_after
        src = unescape(match[2])
        parts = urlsplit(src)
        if parts.scheme or parts.netloc or not parts.path.startswith(prefix):
            raise ValueError(f"Non-local cover: {src}")
        relative = unquote(parts.path[len(prefix):])
        source = (originals / relative).resolve()
        if not source.is_relative_to(originals) or not source.is_file():
            raise ValueError(f"Invalid cover path: {src}")
        if source.is_relative_to(output.resolve()):
            return match[0]  # safe to run again on the same build
        if source not in cache:
            name = sha256(relative.encode("utf-8")).hexdigest()[:24] + ".webp"
            destination = output / name
            # Apply EXIF orientation, preserve transparency, and use only
            # the first frame of animated covers. Never upscale small covers.
            with Image.open(source) as image:
                image = ImageOps.exif_transpose(image)
                image.thumbnail(SIZE, Image.Resampling.LANCZOS)
                image = image.convert("RGBA" if "A" in image.getbands() or "transparency" in image.info else "RGB")
                for quality in (76, 66, 56, 46, 36):
                    image.save(destination, "WEBP", quality=quality, method=4)
                    if destination.stat().st_size <= MAX_BYTES:
                        break
                # Keep an upper bound even for unusually complex source art.
                while destination.stat().st_size > MAX_BYTES and max(image.size) > 100:
                    image.thumbnail((max(1, image.width * 3 // 4),
                                     max(1, image.height * 3 // 4)), Image.Resampling.LANCZOS)
                    image.save(destination, "WEBP", quality=46, method=4)
                if destination.stat().st_size > MAX_BYTES:
                    raise ValueError(f"Cover exceeds byte budget: {source}")
            cache[source] = prefix + "book-covers/" + name
            total_before += source.stat().st_size
            total_after += destination.stat().st_size
        return match[1] + escape(cache[source], quote=True) + match[3]

    for page in (root / "index.html", root / "books/index.html"):
        text = page.read_text(encoding="utf-8")
        updated = COVER.sub(replace, text)
        if updated != text:
            page.write_text(updated, encoding="utf-8")
    print(f"Optimized {len(cache)} unique covers: {total_before:,} → {total_after:,} bytes.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("site_dir", type=Path)
    parser.add_argument("--base-path", default="")
    args = parser.parse_args()
    optimize(args.site_dir, args.base_path)
