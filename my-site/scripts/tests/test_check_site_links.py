import importlib.util
from pathlib import Path
import tempfile
import unittest

spec = importlib.util.spec_from_file_location("check_site_links", Path(__file__).parents[1] / "check_site_links.py")
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class SiteLinksTests(unittest.TestCase):
    def test_resolves_encoded_and_relative_paths_under_base_path(self):
        with tempfile.TemporaryDirectory() as directory:
            site = Path(directory)
            (site / "書評").mkdir()
            (site / "書評" / "index.html").write_text(
                '<img src="../cover%20photo.png?size=2" '
                'srcset="data:image/png;base64,AAAA 1x, /wordpress/cover%20photo.png 2x">',
                encoding="utf-8",
            )
            (site / "cover photo.png").touch()
            (site / "index.html").write_text(
                '<a href="/wordpress/%E6%9B%B8%E8%A9%95/#intro">Article</a>'
                '<a href="https://archive.invalid/other-project/">Other project</a>'
                '<a href="https://example.com/">External</a>',
                encoding="utf-8",
            )
            self.assertEqual(list(module.missing_references(site, "/wordpress", "https://archive.invalid")), [])

    def test_reports_missing_links_and_image_candidates(self):
        with tempfile.TemporaryDirectory() as directory:
            site = Path(directory)
            (site / "index.html").write_text(
                '<a href="/wordpress/missing/">Missing article</a>\n'
                '<img srcset="/wordpress/missing-small.png, /wordpress/missing-large.png 2x">\n'
                '<img src="/assets/unmounted.png">\n',
                encoding="utf-8",
            )
            self.assertEqual(
                list(module.missing_references(site, "/wordpress", "https://archive.invalid")),
                [
                    "index.html:1: missing href='/wordpress/missing/'",
                    "index.html:2: missing srcset='/wordpress/missing-small.png'",
                    "index.html:2: missing srcset='/wordpress/missing-large.png'",
                    "index.html:3: src='/assets/unmounted.png' points outside /wordpress/",
                ],
            )


if __name__ == "__main__":
    unittest.main()
