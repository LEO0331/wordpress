"""Validate the distinction between rendered URLs and root-relative index URLs."""
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from check_reading_discovery import target


class BuildPathTests(unittest.TestCase):
    def test_root_and_production_paths(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp).resolve()
            page = root / "閱讀.html"
            page.write_text("test", encoding="utf-8")
            self.assertEqual(target(root, "/%E9%96%B1%E8%AE%80.html"), page)
            self.assertEqual(target(root, "/wordpress/%E9%96%B1%E8%AE%80.html", "/wordpress"), page)
            self.assertEqual(target(root, "/wordpress/閱讀.html", "wordpress/"), page)

    def test_missing_base_path_or_traversal_rejected(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp).resolve()
            (root / "post.html").write_text("test", encoding="utf-8")
            for url in ("/post.html", "/wordpress-other/post.html",
                        "https://example.invalid/wordpress/post.html",
                        "/wordpress/../post.html"):
                with self.subTest(url=url), self.assertRaises(SystemExit):
                    target(root, url, "/wordpress")


if __name__ == "__main__":
    unittest.main()
