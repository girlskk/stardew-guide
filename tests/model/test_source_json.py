"""The shared source parser preserves the two real adapters' input syntax."""

import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(
    0, str(Path(__file__).resolve().parents[2] / ".build/dependencies/pylibs")
)
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.data.source_json import read_source_json

WORK = Path(__file__).resolve().parents[2]


class SourceJSON(unittest.TestCase):
    def parse(self, raw):
        with patch.object(Path, "read_bytes", return_value=raw):
            return read_source_json("declared-evidence.json")

    def test_comments_strings_trailing_commas_and_newtonsoft_numeric_keys(self):
        self.assertEqual(
            self.parse(
                b'{/* comment */"Fields": {0: "388 20",}, // comment\n"url":"https://example.test/a//b",}'
            ),
            {"Fields": {"0": "388 20"}, "url": "https://example.test/a//b"},
        )

    def test_existing_utf16_and_utf8_bom(self):
        for raw in (
            '{"label":"木材"}'.encode("utf-16"),
            '{"label":"木材"}'.encode("utf-8-sig"),
        ):
            self.assertEqual(self.parse(raw), {"label": "木材"})

    def test_existing_json5_fallback_and_rejection(self):
        self.assertEqual(
            self.parse(b"{unquoted: 'native-id',}"), {"unquoted": "native-id"}
        )
        with self.assertRaisesRegex(ValueError, "declared-evidence.json"):
            self.parse(b"{invalid: ")


if __name__ == "__main__":
    unittest.main()
