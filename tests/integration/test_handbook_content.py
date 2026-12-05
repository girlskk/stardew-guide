"""Verify that content normalization cannot hide business or page changes."""

import base64
import copy
import gzip
import json
import sys
import unittest
from pathlib import Path

# Disable bytecode writes before importing local modules in standalone checks.
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "helpers"))
from cooking_payload import decode_cooking_payload  # noqa: E402
from handbook_content import compare_profiles, normalize_page  # noqa: E402
from json_payload import (  # noqa: E402
    decode_combat_payload,
    decode_json_payload,
    strict_json,  # noqa: E402
)


def fixture(records=None, events=None, label="完整页面", metadata=1):
    records = (
        records
        if records is not None
        else [{"id": "a", "price": 10}, {"id": "b", "price": 20}]
    )
    events = events if events is not None else ["event-b", "event-a"]
    page = "<div>" + label + "</div>"
    for identity, data in [
        ("processing-record-data", records),
        ("fishing-sites-data", {"sites": [{"entries": [{"events": events}]}]}),
    ]:
        page += (
            '<script id="'
            + identity
            + '" type="application/json">'
            + json.dumps(data)
            + "</script>"
        )
    return {"vanilla": {"metadata": metadata, "pages": {"processing": page}}}


class ContentComparisonTests(unittest.TestCase):
    def test_object_key_and_event_order_do_not_change_content(self):
        changed = fixture(
            records=[{"price": 10, "id": "a"}, {"price": 20, "id": "b"}],
            events=["event-a", "event-b"],
        )
        self.assertTrue(compare_profiles(fixture(), changed)["passed"])

    def test_processing_record_order_remains_significant(self):
        changed = fixture(records=[{"id": "b", "price": 20}, {"id": "a", "price": 10}])
        self.assertFalse(compare_profiles(fixture(), changed)["passed"])

    def test_values_and_event_membership_remain_significant(self):
        self.assertFalse(
            compare_profiles(fixture(), fixture(records=[{"id": "a", "price": 11}]))[
                "passed"
            ]
        )
        self.assertFalse(
            compare_profiles(fixture(), fixture(events=["event-a"]))["passed"]
        )

    def test_complete_page_markup_remains_significant(self):
        self.assertFalse(
            compare_profiles(fixture(), fixture(label="页面缺失一部分"))["passed"]
        )

    def test_metadata_and_missing_pages_remain_significant(self):
        self.assertFalse(compare_profiles(fixture(), fixture(metadata=2))["passed"])
        changed = copy.deepcopy(fixture())
        changed["vanilla"]["pages"].clear()
        self.assertFalse(compare_profiles(fixture(), changed)["passed"])


def cooking_wrapper(value, *, mtime=0):
    body = (
        value
        if isinstance(value, bytes)
        else json.dumps(value, ensure_ascii=False, separators=(",", ":"))
        .replace("<", "\\u003c")
        .encode("utf-8")
    )
    return {
        "format": "stardew-cooking-data-gzip",
        "bytes": len(body),
        "data": base64.b64encode(gzip.compress(body, mtime=mtime)).decode("ascii"),
    }


class CookingTransportComparisonTests(unittest.TestCase):
    def setUp(self):
        self.value = {
            "profile": "vanilla",
            "name": "料理🍓<标签>",
            "values": [None, True, False, 1, 1.25],
            "nested": {"sameId": "(O)395", "empty": []},
        }
        self.wrapper = cooking_wrapper(self.value)

    def body(self, wrapper=None):
        return json.dumps(
            self.wrapper if wrapper is None else wrapper, ensure_ascii=False
        )

    def host(self, body=None, identity="cooking-data", script_type="application/json"):
        return (
            '<script id="'
            + identity
            + '" type="'
            + script_type
            + '">'
            + (self.body() if body is None else body)
            + "</script>"
        )

    def test_independent_utf8_roundtrip_and_exact_values(self):
        self.assertEqual(decode_cooking_payload(self.body()), self.value)
        self.assertEqual(
            normalize_page(self.host())[1]["cooking-data"],
            json.dumps(
                self.value, ensure_ascii=False, sort_keys=True, separators=(",", ":")
            ),
        )
        # No gzip-container metadata becomes domain facts or comparison input.
        second = self.host(self.body(cooking_wrapper(self.value, mtime=10)))
        self.assertEqual(normalize_page(self.host()), normalize_page(second))

    def test_only_current_wrapper_with_exact_fields_and_types(self):
        cases = [
            self.value,
            [],
            dict(self.wrapper, format="forged"),
            dict(self.wrapper, extra=True),
            {key: value for key, value in self.wrapper.items() if key != "bytes"},
        ]
        cases += [
            dict(self.wrapper, bytes=value)
            for value in [
                "10",
                True,
                False,
                None,
                0,
                -1,
                1.5,
                9007199254740992,
                self.wrapper["bytes"] - 1,
            ]
        ]
        for wrapper in cases:
            with self.subTest(wrapper=wrapper):
                with self.assertRaises(ValueError):
                    decode_cooking_payload(self.body(wrapper))

    def test_base64_gzip_utf8_and_complete_json_are_strict(self):
        packed = base64.b64decode(self.wrapper["data"])
        cases = [
            dict(self.wrapper, data=value)
            for value in [
                None,
                [],
                "",
                "!!!!",
                "H4t=",
                self.wrapper["data"] + "\n",
                base64.b64encode(b"{}").decode("ascii"),
                base64.b64encode(packed[:-3]).decode("ascii"),
            ]
        ]
        cases += [
            cooking_wrapper(value)
            for value in [
                b'{"profile":"vanilla","bad":"\xff"}',
                b'\xef\xbb\xbf{"profile":"vanilla"}',
                b'{"profile":"vanilla"} trailing',
                b'{"profile":"vanilla","v":NaN}',
                b'{"profile":"vanilla","v":1e400}',
                b"null",
                b"[]",
            ]
        ]
        for wrapper in cases:
            with self.subTest(wrapper=wrapper):
                with self.assertRaises(ValueError):
                    decode_cooking_payload(self.body(wrapper))

    def test_duplicate_keys_rejected_inside_and_outside_wrapper(self):
        wrapper = self.body()[:-1] + ',"bytes":' + str(self.wrapper["bytes"]) + "}"
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            decode_cooking_payload(wrapper)
        for decoded in [
            b'{"profile":"vanilla","nested":{"id":1,"id":2}}',
            b'{"profile":"vanilla","nested":{"id":1,"\\u0069d":2}}',
        ]:
            with self.assertRaisesRegex(ValueError, "Duplicate"):
                decode_cooking_payload(self.body(cooking_wrapper(decoded)))
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            strict_json('{"array":[{"id":1,"id":2}]}')

    def test_wrong_host_type_duplicate_host_and_plain_payload_rejected(self):
        with self.assertRaises(ValueError):
            normalize_page(self.host(script_type="text/plain"))
        with self.assertRaises(ValueError):
            normalize_page(self.host() + self.host())
        with self.assertRaises(ValueError):
            normalize_page(self.host(json.dumps(self.value)))

    def test_ordinary_json_blocks_are_not_decoded(self):
        _, blocks = normalize_page(self.host(identity="ordinary-data"))
        self.assertEqual(json.loads(blocks["ordinary-data"]), self.wrapper)
        normal = (
            '<script id="ordinary-data" type="application/json">{"value":10}</script>'
        )
        self.assertEqual(
            json.loads(normalize_page(normal)[1]["ordinary-data"]), {"value": 10}
        )


class CombatTransportComparisonTests(unittest.TestCase):
    def setUp(self):
        self.value = {
            "profile": "modded",
            "sources": [],
            "evidence": {"condition": None, "values": [False, -1, 0.5]},
            "items": [{"id": "(W)65", "name": "猫咪剑🍓"}],
            "equipment": [],
            "monsters": [],
            "locations": [],
            "spawns": [],
            "drops": [],
            "operations": [],
            "skills": [],
            "slayerRewards": [],
            "coverage": {},
        }

    def body(self, value=None, *, mtime=0):
        value = self.value if value is None else value
        raw = (
            value
            if isinstance(value, bytes)
            else json.dumps(value, ensure_ascii=False).encode("utf8")
        )
        return json.dumps(
            {
                "format": "stardew-combat-data-gzip",
                "bytes": len(raw),
                "data": base64.b64encode(gzip.compress(raw, mtime=mtime)).decode(
                    "ascii"
                ),
            }
        )

    def host(self, body=None, script_type="application/json"):
        return (
            '<script id="combat-data" type="'
            + script_type
            + '">'
            + (self.body() if body is None else body)
            + "</script>"
        )

    def test_complete_combat_facts_and_independent_generic_reader(self):
        self.assertEqual(decode_combat_payload(self.body()), self.value)
        self.assertEqual(
            decode_json_payload(
                self.body(),
                expected_format="stardew-combat-data-gzip",
            ),
            self.value,
        )
        normalized, blocks = normalize_page(self.host())
        self.assertEqual(json.loads(blocks["combat-data"]), self.value)
        self.assertEqual(
            (normalized, blocks), normalize_page(self.host(self.body(mtime=10)))
        )

    def test_no_plain_or_other_domain_format_fallback(self):
        cooking_carrier = cooking_wrapper(self.value)
        for body in [
            json.dumps(self.value),
            json.dumps(cooking_carrier),
            "[]",
            "null",
        ]:
            with self.subTest(body=body), self.assertRaises(ValueError):
                decode_combat_payload(body)
        with self.assertRaises(ValueError):
            decode_cooking_payload(self.body())
        incomplete = self.value.copy()
        del incomplete["operations"]
        for value in (incomplete, dict(self.value, unexpected=True)):
            with self.subTest(value=value), self.assertRaises(ValueError):
                decode_combat_payload(self.body(value))

    def test_bytes_base64_gzip_utf8_and_json_are_strict(self):
        wrapper = json.loads(self.body())
        cases = [
            dict(wrapper, extra=True),
            {key: value for key, value in wrapper.items() if key != "bytes"},
        ]
        cases += [
            dict(wrapper, bytes=value)
            for value in [
                None,
                True,
                "10",
                0,
                -1,
                1.5,
                9007199254740992,
                wrapper["bytes"] - 1,
            ]
        ]
        cases += [
            dict(wrapper, data=value)
            for value in [
                "",
                None,
                "!!!!",
                wrapper["data"] + "\n",
                wrapper["data"][:-1],
                base64.b64encode(b"{}").decode("ascii"),
                base64.b64encode(base64.b64decode(wrapper["data"])[:-2]).decode(
                    "ascii"
                ),
            ]
        ]
        for value in cases:
            with self.subTest(wrapper=value), self.assertRaises(ValueError):
                decode_combat_payload(json.dumps(value))
        for raw in [
            b'{"profile":"modded","text":"\xff"}',
            b'\xef\xbb\xbf{"profile":"modded"}',
            b'{"profile":"modded"} trailing',
            b'{"profile":"modded","n":NaN}',
            b'{"profile":"modded","n":1e400}',
            b"[]",
        ]:
            with self.subTest(raw=raw), self.assertRaises(ValueError):
                decode_combat_payload(self.body(raw))

    def test_duplicate_fields_are_rejected_in_wrapper_and_nested_facts(self):
        body = self.body()
        for value in [
            body[:-1] + ',"bytes":1}',
            self.body(b'{"profile":"modded","nested":{"id":1,"\\u0069d":2}}'),
        ]:
            with self.assertRaisesRegex(ValueError, "Duplicate"):
                decode_combat_payload(value)

    def test_generic_contract_requires_explicit_format(self):
        for value in [None, "", " format ", 1]:
            with self.subTest(format=value), self.assertRaises(ValueError):
                decode_json_payload(self.body(), expected_format=value)
        with self.assertRaises(TypeError):
            decode_json_payload(self.body())

    def test_combat_host_type_and_identity_are_checked(self):
        for source in [
            self.host(script_type="text/plain"),
            self.host() + self.host(),
            self.host(json.dumps(self.value)),
        ]:
            with self.subTest(source=source), self.assertRaises(ValueError):
                normalize_page(source)


if __name__ == "__main__":
    unittest.main()
