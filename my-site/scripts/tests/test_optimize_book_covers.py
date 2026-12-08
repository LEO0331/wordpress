"""Cover size, link, source preservation and repeated-build regression checks."""
from pathlib import Path
import sys
import tempfile
import unittest

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from optimize_book_covers import COVER, MAX_BYTES, SIZE, PROFILES, MarkedImages, optimize


class CoverTests(unittest.TestCase):
    def test_root_and_project_base_paths(self):
        for base in ("", "/wordpress"):
            with self.subTest(base=base), tempfile.TemporaryDirectory() as temp:
                root = Path(temp)
                originals = root / "assets/images"
                originals.mkdir(parents=True)
                (root / "books").mkdir()
                source = originals / "large cover.png"
                Image.new("RGB", (1200, 1600), "brown").save(source)
                original = source.read_bytes()
                html = f'<img data-book-cover src="{base}/assets/images/large%20cover.png" alt=""><img src="{base}/assets/images/large%20cover.png">'
                pages = [root / "index.html", root / "books/index.html"]
                for page in pages:
                    page.write_text(html, encoding="utf-8")
                optimize(root, base)
                result = pages[0].read_text(encoding="utf-8")
                self.assertEqual(result, pages[1].read_text(encoding="utf-8"))
                path = COVER.search(result)[2]
                self.assertTrue(path.startswith(base + "/assets/images/book-covers/"))
                thumbnail = root / path[len(base):].lstrip("/")
                self.assertLessEqual(thumbnail.stat().st_size, MAX_BYTES)
                with Image.open(thumbnail) as image:
                    self.assertEqual(image.format, "WEBP")
                    self.assertLessEqual(image.width, SIZE[0])
                    self.assertLessEqual(image.height, SIZE[1])
                self.assertIn(f'<img src="{base}/assets/images/large%20cover.png">', result)
                self.assertEqual(source.read_bytes(), original)
                optimize(root, base)
                self.assertEqual(pages[0].read_text(encoding="utf-8"), result)
                self.assertEqual(len(list((originals / "book-covers").glob("*.webp"))), 1)

    def test_reordered_attributes_and_home_profiles(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            originals = root / "assets/images"
            originals.mkdir(parents=True)
            (root / "books").mkdir()
            source = originals / "cover.png"
            Image.new("RGB", (1600, 1000), "blue").save(source)
            original = source.read_bytes()
            home = "\n".join(
                f'<img alt="a &amp; b" src="/wordpress/assets/images/cover.png" data-home-image="{profile}" loading="lazy" />'
                for profile in ("hero", "mini", "card")
            )
            book = '<img src="/wordpress/assets/images/cover.png" alt="" data-book-cover="" loading="lazy">'
            (root / "index.html").write_text(home, encoding="utf-8")
            (root / "books/index.html").write_text(book, encoding="utf-8")
            optimize(root, "/wordpress")
            for page in ("index.html", "books/index.html"):
                output = (root / page).read_text(encoding="utf-8")
                for _, _, attrs, profile in MarkedImages(output).images:
                    attrs = dict(attrs)
                    directory, dimensions, budget = PROFILES[profile]
                    self.assertIn("/" + directory + "/", attrs["src"])
                    thumbnail = root / attrs["src"].removeprefix("/wordpress/")
                    self.assertLessEqual(thumbnail.stat().st_size, budget)
                    with Image.open(thumbnail) as image:
                        self.assertEqual(image.format, "WEBP")
                        self.assertLessEqual(image.width, dimensions[0])
                        self.assertLessEqual(image.height, dimensions[1])
            self.assertEqual(source.read_bytes(), original)
            self.assertIn('alt="a &amp; b"', (root / "index.html").read_text())
            first = (root / "books/index.html").read_text()
            Image.new("RGB", (1600, 1000), "red").save(source)
            (root / "books/index.html").write_text(book, encoding="utf-8")
            optimize(root, "/wordpress")
            self.assertNotEqual((root / "books/index.html").read_text(), first)

    def test_reject_external_cover(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "books").mkdir()
            (root / "index.html").write_text('<img data-book-cover src="https://example.invalid/cover.png">', encoding="utf-8")
            (root / "books/index.html").write_text("", encoding="utf-8")
            with self.assertRaises(ValueError):
                optimize(root)


if __name__ == "__main__":
    unittest.main()
