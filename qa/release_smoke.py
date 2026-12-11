#!/usr/bin/env python3
"""Stamp and verify the public Pages release without credentials or telemetry."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import time
from urllib.parse import urlencode
from urllib.request import Request, urlopen

SITE = "https://leo0331.github.io/wordpress/"
FILES = {
    "index.html": ("", "text/html"),
    "archive/index.html": ("archive/", "text/html"),
    "search/index.html": ("search/", "text/html"),
    "books/index.html": ("books/", "text/html"),
    "collection/index.html": ("collection/", "text/html"),
    "stats/index.html": ("stats/", "text/html"),
    "search-index.json": ("search-index.json", "application/json"),
    "reading-catalog.json": ("reading-catalog.json", "application/json"),
    "assets/main.css": ("assets/main.css", "text/css"),
}
MAX_BYTES = 32 * 1024 * 1024


def check_ref(ref):
    if not re.fullmatch(r"[0-9a-f]{40}", ref):
        raise ValueError("Expected full release commit SHA")


def digest(data):
    return hashlib.sha256(data).hexdigest()


def stamp(root, ref):
    check_ref(ref)
    hashes = {}
    for name in FILES:
        content = (root / name).read_bytes()
        if not content or len(content) > MAX_BYTES:
            raise ValueError(f"Invalid release resource size: {name}")
        hashes[name] = digest(content)
    manifest = {"version": 1, "commit": ref, "files": hashes}
    (root / "release.json").write_text(json.dumps(manifest, sort_keys=True) + "\n", encoding="utf-8")
    print(f"Stamped {ref}: {len(hashes)} public resources")


def fetch(relative, ref, media):
    url = SITE + relative + "?" + urlencode({"release": ref})
    request = Request(url, headers={"User-Agent": "WordPress-Pages-Release-Smoke/1.0",
                                   "Cache-Control": "no-cache", "Accept-Encoding": "identity"})
    with urlopen(request, timeout=15) as response:
        if response.status != 200 or response.geturl() != url:
            raise ValueError(f"Unexpected response for {relative or '/'}")
        if response.headers.get_content_type() != media:
            raise ValueError(f"Unexpected content type for {relative or '/'}")
        body = response.read(MAX_BYTES + 1)
        if not body or len(body) > MAX_BYTES:
            raise ValueError(f"Invalid public resource size: {relative or '/'}")
        return body


def verify_once(ref, read=fetch):
    check_ref(ref)
    manifest = json.loads(read("release.json", ref, "application/json"))
    if not isinstance(manifest, dict) or manifest.get("version") != 1 or manifest.get("commit") != ref:
        raise ValueError("Live release is missing or does not match expected commit")
    hashes = manifest.get("files")
    if not isinstance(hashes, dict) or set(hashes) != set(FILES):
        raise ValueError("Invalid release file inventory")
    for name, (relative, media) in FILES.items():
        expected = hashes[name]
        if not isinstance(expected, str) or not re.fullmatch(r"[0-9a-f]{64}", expected):
            raise ValueError(f"Invalid manifest digest: {name}")
        if digest(read(relative, ref, media)) != expected:
            raise ValueError(f"Live resource differs from stamped release: {name}")


def verify(ref):
    check_ref(ref)
    for attempt in range(1, 7):
        try:
            verify_once(ref)
            print(f"Verified deployed release {ref} ({len(FILES)} public resources)")
            return
        except (OSError, ValueError) as error:
            print(f"Smoke attempt {attempt}/6: {error}", flush=True)
            if attempt == 6:
                raise SystemExit("Public release smoke check failed") from error
            time.sleep(10)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    build = commands.add_parser("stamp")
    build.add_argument("root", type=Path)
    build.add_argument("ref")
    live = commands.add_parser("verify")
    live.add_argument("ref")
    args = parser.parse_args()
    if args.command == "stamp":
        stamp(args.root, args.ref)
    else:
        verify(args.ref)


if __name__ == "__main__":
    main()
