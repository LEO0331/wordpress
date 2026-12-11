import json
from pathlib import Path
import tempfile
import unittest

import release_smoke as smoke


class ReleaseSmokeTests(unittest.TestCase):
    REF = "a" * 40

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.responses = {}
        for name, (relative, media) in smoke.FILES.items():
            file = self.root / name
            file.parent.mkdir(parents=True, exist_ok=True)
            body = name.encode()
            file.write_bytes(body)
            self.responses[relative] = (media, body)
        smoke.stamp(self.root, self.REF)
        self.responses["release.json"] = ("application/json", (self.root / "release.json").read_bytes())

    def read(self, relative, ref, media):
        self.assertEqual(ref, self.REF)
        expected, body = self.responses[relative]
        self.assertEqual(media, expected)
        return body

    def test_exact_release(self):
        smoke.verify_once(self.REF, self.read)

    def test_old_release(self):
        manifest = json.loads(self.responses["release.json"][1])
        manifest["commit"] = "b" * 40
        self.responses["release.json"] = ("application/json", json.dumps(manifest).encode())
        with self.assertRaisesRegex(ValueError, "expected commit"):
            smoke.verify_once(self.REF, self.read)

    def test_mixed_release(self):
        self.responses["search-index.json"] = ("application/json", b"stale")
        with self.assertRaisesRegex(ValueError, "search-index.json"):
            smoke.verify_once(self.REF, self.read)

    def test_unexpected_file_inventory(self):
        manifest = json.loads(self.responses["release.json"][1])
        manifest["files"]["../outside"] = "a" * 64
        self.responses["release.json"] = ("application/json", json.dumps(manifest).encode())
        with self.assertRaisesRegex(ValueError, "inventory"):
            smoke.verify_once(self.REF, self.read)

    def test_invalid_ref(self):
        with self.assertRaises(ValueError):
            smoke.stamp(self.root, "main")


if __name__ == "__main__":
    unittest.main()
