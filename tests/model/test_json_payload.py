"""Independent value and byte expectations for the explicit JSON transport encoder."""

import base64
import gzip
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.build.json_payload import encode_json_payload as encode_explicit

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tests" / "helpers"))
from cooking_payload import decode_cooking_payload
from json_payload import decode_combat_payload

WORK = Path(__file__).resolve().parents[2]


def encode_json_payload(data):
    return encode_explicit(data, format="stardew-cooking-data-gzip")


class CookingJsonPayloadTests(unittest.TestCase):
    def test_independent_cooking_transport_preserves_the_facts_object(self):
        value = {
            "ingredientItems": [{"id": "(O)176", "description": ""}],
        }
        self.assertEqual(decode_cooking_payload(encode_json_payload(value)), value)
        wrong_format = encode_explicit(value, format="stardew-combat-data-gzip")
        with self.assertRaisesRegex(ValueError, "format"):
            decode_cooking_payload(wrong_format)

    def test_current_combat_reader_requires_the_complete_facts_object(self):
        value = {
            "profile": "vanilla",
            "sources": [],
            "evidence": {},
            "items": [],
            "equipment": [],
            "monsters": [],
            "locations": [],
            "spawns": [],
            "drops": [],
            "operations": [{"id": "native:operation", "reforge": None}],
            "skills": [],
            "slayerRewards": [],
            "coverage": {},
        }

        def encode(data):
            return encode_explicit(data, format="stardew-combat-data-gzip")

        self.assertEqual(decode_combat_payload(encode(value)), value)
        for key in value:
            with self.subTest(key=key), self.assertRaises(ValueError):
                partial = {name: field for name, field in value.items() if name != key}
                decode_combat_payload(encode(partial))

    def test_complete_unicode_and_script_safe_text(self):
        data = {
            "id": "(O)料理",
            "text": "</script><汤>🍲",
            "values": [None, False, 0, -0.5],
            "nested": {"id": "同名"},
        }
        expected = (
            '{"id":"(O)料理","text":"\\u003c/script>\\u003c汤>🍲",'
            '"values":[null,false,0,-0.5],"nested":{"id":"同名"}}'
        )
        output = encode_json_payload(data)
        wrapper = json.loads(output)
        self.assertEqual(list(wrapper), ["format", "bytes", "data"])
        self.assertEqual(wrapper["format"], "stardew-cooking-data-gzip")
        self.assertNotIn("<", output)
        compressed = base64.b64decode(wrapper["data"], validate=True)
        self.assertEqual(compressed[4:8], b"\x00\x00\x00\x00")
        self.assertEqual(base64.b64encode(compressed).decode("ascii"), wrapper["data"])
        self.assertEqual(gzip.decompress(compressed), expected.encode("utf-8"))
        self.assertEqual(wrapper["bytes"], len(expected.encode("utf-8")))
        self.assertEqual(json.loads(gzip.decompress(compressed)), data)
        self.assertEqual(data["text"], "</script><汤>🍲")

    def test_deterministic_complete_payload_without_schema_projection(self):
        data = {
            "unrecognizedButPreserved": {
                "sourceRefs": ["native-rule"],
                "unknown": None,
            },
            "items": [],
        }
        first = encode_json_payload(data)
        self.assertEqual(first, encode_json_payload(data))
        self.assertEqual(
            json.loads(gzip.decompress(base64.b64decode(json.loads(first)["data"]))),
            data,
        )

    def test_empty_object_is_not_empty_text(self):
        wrapper = json.loads(encode_json_payload({}))
        self.assertEqual(wrapper["bytes"], 2)
        self.assertEqual(gzip.decompress(base64.b64decode(wrapper["data"])), b"{}")

    def test_each_current_caller_owns_its_explicit_format(self):
        for identity in [
            "stardew-cooking-data-gzip",
            "stardew-combat-data-gzip",
        ]:
            data = {"items": [{"id": "(W)65"}]}
            wrapper = json.loads(encode_explicit(data, format=identity))
            self.assertEqual(wrapper["format"], identity)
            self.assertEqual(
                json.loads(gzip.decompress(base64.b64decode(wrapper["data"]))), data
            )
        with self.assertRaises(TypeError):
            encode_explicit({})
        for identity in [None, "", " format ", 1]:
            with self.subTest(identity=identity), self.assertRaises(ValueError):
                encode_explicit({}, format=identity)

    def test_reject_non_object_or_non_json_values(self):
        for value in [None, [], "raw JSON", 1]:
            with self.subTest(value=value), self.assertRaises(TypeError):
                encode_json_payload(value)
        for value in [float("nan"), float("inf"), -float("inf")]:
            with self.subTest(value=value), self.assertRaises(ValueError):
                encode_json_payload({"value": value})
        with self.assertRaises(TypeError):
            encode_json_payload({"value": object()})
        with self.assertRaises(UnicodeEncodeError):
            encode_json_payload({"value": "\ud800"})


if __name__ == "__main__":
    unittest.main()
