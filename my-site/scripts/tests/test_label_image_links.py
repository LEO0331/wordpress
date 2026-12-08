from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from label_image_links import label_links


class LabelImageLinksTests(unittest.TestCase):
    def test_names_original_image_links_in_both_base_paths(self):
        for base in ("", "/wordpress"):
            with self.subTest(base=base):
                url = base + "/assets/images/2026/08/book.png"
                html = (f'<figure><a href="{url}" rel="noopener noreferrer"><img src="{url}" alt=""></a></figure>\n'
                        f'<a href="{url}"><img alt="" src="{url}" /></a>')
                result, count = label_links(html, 'A & "B"', base)
                self.assertEqual(count, 2)
                self.assertIn('aria-label="查看原始圖片：A &amp; &quot;B&quot;（第 1 張）"', result)
                self.assertIn('（第 2 張）', result)
                self.assertIn('rel="noopener noreferrer"', result)
                self.assertIn(f'<img src="{url}" alt="">', result)
                self.assertEqual(label_links(result, 'A & "B"', base), (result, 0))

    def test_preserves_described_and_unrelated_links(self):
        url = "/assets/images/a.png"
        examples = [
            f'<a href="{url}"><img src="{url}" alt="Book cover"></a>',
            f'<a href="{url}" aria-label="Original"><img src="{url}" alt=""></a>',
            f'<a href="{url}"><img src="{url}" alt="">Open image</a>',
            f'<a href="/other/"><img src="{url}" alt=""></a>',
            f'<a href="{url}"><img src="/assets/images/b.png" alt=""></a>',
            f'<a href="https://example.test{url}"><img src="{url}" alt=""></a>',
            f'<a href="{url}"><span><img src="{url}" alt=""></span></a>',
            f'<!-- <a href="{url}"><img src="{url}" alt=""></a> -->',
        ]
        for html in examples:
            with self.subTest(html=html):
                self.assertEqual(label_links(html, "Book"), (html, 0))

    def test_empty_link_label_is_replaced_without_duplicate_attribute(self):
        html = '<a aria-label="" href="/assets/images/a.png"><img src="/assets/images/a.png"></a>'
        output, count = label_links(html, "Book")
        self.assertEqual(count, 1)
        self.assertEqual(output.count("aria-label="), 1)


if __name__ == "__main__":
    unittest.main()
