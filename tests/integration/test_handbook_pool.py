"""Lossless current pooling, explicit ownership and malformed reference cases."""

import sys
import unittest
from copy import deepcopy
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from stardew_guide.build.handbook_payload import (
    pack_profiles,
    render_template_groups,
    render_templates,
    unpack_profiles,
)
from stardew_guide.render.page_assembly import PageAssembly

WORK = Path(__file__).resolve().parents[2]


def fixture():
    profiles = {}
    for profile in ("vanilla", "modded"):
        pages, assemblies = {}, {}
        for kind in ("planting", "processing", "fish", "animals", "cooking", "combat"):
            assembly = PageAssembly(lambda _: 'window.fixture="原生🌱 &amp;";')
            script = assembly.source("web/pc/fixture.js")
            data = assembly.parameter("data:fixture", profile + "/" + kind, kind="data")
            rendered = assembly.finish(
                "<!doctype html><html><head><script>"
                + script
                + "</script></head><body>"
                + data
                + "</body></html>"
            )
            pages[kind], assemblies[kind] = rendered["html"], rendered["assembly"]
        profiles[profile] = {
            "profile": profile,
            "pages": pages,
            "assemblies": assemblies,
        }
    return profiles


class HandbookPool(unittest.TestCase):
    def setUp(self):
        self.profiles = fixture()
        self.payload = pack_profiles(self.profiles)
        self.markup = render_templates(self.profiles)

    def test_all_complete_pages_roundtrip_exactly_and_common_resource_is_single(self):
        expected = {
            name: {key: value for key, value in value.items() if key != "assemblies"}
            for name, value in self.profiles.items()
        }
        self.assertEqual(unpack_profiles(self.payload, self.markup), expected)
        scripts = [
            item for item in self.payload["pieces"].values() if item["kind"] == "script"
        ]
        self.assertEqual(len(scripts), 1)
        self.assertEqual(scripts[0]["identity"], "resource:web/pc/fixture.js")
        self.assertEqual(self.markup.count('window.fixture="原生🌱 &amp;";'), 1)

    def test_initial_group_exactly_contains_default_page_dependencies(self):
        initial, remaining = render_template_groups(self.profiles)
        refs = {
            part["ref"]
            for part in self.payload["definitions"]["planting"]["parts"]
            if "ref" in part
        }
        refs.update(
            self.payload["profiles"]["vanilla"]["inputs"]["planting"]["values"].values()
        )
        for piece_id in self.payload["pieces"]:
            self.assertEqual(('id="' + piece_id + '"') in initial, piece_id in refs)
            self.assertEqual(
                ('id="' + piece_id + '"') in remaining, piece_id not in refs
            )

    def test_renderer_mismatch_and_missing_assembly_are_rejected(self):
        broken = deepcopy(self.profiles)
        broken["modded"]["pages"]["fish"] += "changed"
        with self.assertRaisesRegex(ValueError, "changed full source"):
            pack_profiles(broken)
        del broken["modded"]["assemblies"]["fish"]
        with self.assertRaisesRegex(ValueError, "assemblies"):
            pack_profiles(broken)

    def test_native_closing_carrier_token_is_rejected(self):
        for scenario in self.profiles.values():
            kind = "fish"
            scenario["pages"][kind] += "</NoScript>"
            scenario["assemblies"][kind]["definition"]["parts"].append(
                {"literal": "</NoScript>"}
            )
        with self.assertRaisesRegex(ValueError, "text carrier"):
            pack_profiles(self.profiles)

    def test_missing_duplicate_and_kind_mismatch_hosts_are_rejected(self):
        first = next(iter(self.payload["pieces"]))
        start, end = (
            self.markup.index("<template"),
            self.markup.index("</template>") + len("</template>"),
        )
        for markup in (
            self.markup[end:],
            self.markup + self.markup[start:end],
            self.markup.replace(
                'data-guide-piece="literal"', 'data-guide-piece="script"', 1
            ),
        ):
            with self.subTest(markup=markup[:100]), self.assertRaises(ValueError):
                unpack_profiles(self.payload, markup)
        self.assertTrue(first)

    def test_unknown_unused_malformed_reference_and_byte_counts_are_rejected(self):
        for mutate in (
            lambda p: p["definitions"]["fish"]["parts"].append(
                {"ref": "guide-piece-9999"}
            ),
            lambda p: p["definitions"]["fish"].update(parts=[]),
            lambda p: p["profiles"]["vanilla"]["inputs"]["fish"].update(bytes=1),
            lambda p: next(iter(p["pieces"].values())).update(bytes=-1),
            lambda p: next(iter(p["pieces"].values())).update(kind="future"),
            lambda p: p.update(unexpected=True),
        ):
            broken = deepcopy(self.payload)
            mutate(broken)
            with self.assertRaises(ValueError):
                unpack_profiles(broken, self.markup)
        broken = deepcopy(self.payload)
        unused = next(
            part["ref"]
            for part in broken["definitions"]["cooking"]["parts"]
            if "ref" in part
        )
        for definition in broken["definitions"].values():
            definition["parts"] = [
                part for part in definition["parts"] if part.get("ref") != unused
            ]
        with self.assertRaises(ValueError):
            unpack_profiles(broken, self.markup)

    def test_one_public_definition_and_exact_environment_slots(self):
        self.assertEqual(len(self.payload["definitions"]), 6)
        self.assertTrue(
            all("pages" not in profile for profile in self.payload["profiles"].values())
        )
        for mutate in (
            lambda p: p["profiles"]["modded"]["inputs"]["fish"]["values"].pop(
                "data:fixture"
            ),
            lambda p: p["profiles"]["modded"]["inputs"]["fish"]["values"].update(
                extra="guide-piece-0"
            ),
            lambda p: p["definitions"]["fish"]["parts"].append({"input": "missing"}),
            lambda p: p["definitions"]["fish"]["inputs"].update(unused="data"),
            lambda p: p["definitions"]["fish"]["inputs"].update(
                {"data:fixture": "markup"}
            ),
        ):
            broken = deepcopy(self.payload)
            mutate(broken)
            with self.assertRaises(ValueError):
                unpack_profiles(broken, self.markup)
        broken = deepcopy(self.profiles)
        broken["modded"]["assemblies"]["fish"]["definition"]["parts"][0]["literal"] += (
            "extra public behavior"
        )
        from stardew_guide.render.page_assembly import expand_assembly

        broken["modded"]["pages"]["fish"] = expand_assembly(
            broken["modded"]["assemblies"]["fish"]
        )
        with self.assertRaisesRegex(ValueError, "common page definition"):
            pack_profiles(broken)


if __name__ == "__main__":
    unittest.main()
