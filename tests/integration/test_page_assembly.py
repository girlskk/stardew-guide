"""Lossless explicit fragments, without interpreting completed HTML source."""

import json
import sys
import unittest
from copy import deepcopy
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.render.page_assembly import (
    TOKEN_START,
    PageAssembly,
    expand_assembly,
)
from stardew_guide.render.page_assets import json_script
from stardew_guide.render.processing_rows import ProcessingRows

WORK = Path(__file__).resolve().parents[2]


class PageAssemblyContracts(unittest.TestCase):
    def test_compound_resource_hosts_preserve_every_character_and_order(self):
        sources = {
            "web/pc/ui/a.js": 'window.A = "${data}";\n',
            "web/pc/ui/b.js": "window.B = 2;\n",
            "web/pc/ui/a.css": ':root { --sample: "${theme}"; }',
            "template.html": "<html><script>${source}</script></html>",
        }
        assembly = PageAssembly(sources.__getitem__)
        self.assertEqual(assembly.source("template.html"), sources["template.html"])
        markup = (
            "<html><style>"
            + assembly.source("web/pc/ui/a.css")
            + "</style><script>"
            + assembly.source("web/pc/ui/a.js")
            + "\n"
            + assembly.source("web/pc/ui/b.js")
            + "</script></html>"
        )
        result = assembly.finish(markup)
        expected = (
            "<html><style>"
            + sources["web/pc/ui/a.css"]
            + "</style><script>"
            + sources["web/pc/ui/a.js"]
            + "\n"
            + sources["web/pc/ui/b.js"]
            + "</script></html>"
        )
        self.assertEqual(result["html"], expected)
        self.assertEqual(expand_assembly(result["assembly"]), expected)
        self.assertEqual(
            [
                part.get("ref")
                for part in result["assembly"]["definition"]["parts"]
                if "ref" in part
            ],
            ["f0", "f1", "f2"],
        )
        self.assertEqual(
            result["assembly"]["definition"]["fragments"]["f1"],
            {
                "identity": "resource:web/pc/ui/a.js",
                "kind": "script",
                "text": sources["web/pc/ui/a.js"],
            },
        )

    def test_repeated_same_resource_references_one_explicit_fragment(self):
        assembly = PageAssembly(lambda path: "/* identical declared source */")
        first = assembly.source("web/pc/ui/same.js")
        second = assembly.source("web/pc/ui/same.js")
        self.assertEqual(first, second)
        result = assembly.finish(
            "<script>" + first + "</script><script>" + second + "</script>"
        )
        self.assertEqual(len(result["assembly"]["definition"]["fragments"]), 1)
        self.assertEqual(result["html"].count("/* identical declared source */"), 2)

    def test_declared_json_serialization_is_not_a_second_template_program(self):
        data = {
            "itemId": "(O)303",
            "text": "${source} </script> <html>",
            "value": 1.25,
            "empty": None,
        }
        assembly = PageAssembly(lambda path: "")
        markup = json_script("explicit-data", data, assembly=assembly)
        result = assembly.finish("<html>" + markup + "</html>")
        self.assertEqual(
            result["html"], "<html>" + json_script("explicit-data", data) + "</html>"
        )
        fragment = result["assembly"]["inputs"]["data:explicit-data"]
        self.assertEqual(fragment["kind"], "data")
        self.assertEqual(json.loads(fragment["text"]), data)
        self.assertNotIn("</script>", fragment["text"])

    def test_processing_json_and_row_sources_are_declared_at_their_producer(self):
        rows = ProcessingRows()
        record = rows.register({"itemId": "303", "machine": "(BC)12", "value": 1})
        for season in ("spring", "summer", "fall", "winter", "all"):
            selected = (
                [[record, "只用于展示", "不反查ID"]] if season == "spring" else []
            )
            rows.defer(
                "priority-" + season,
                selected,
                ["<tr>原生记录</tr>"] if selected else [],
            )
        original = rows.scripts()
        assembly = PageAssembly(lambda path: "")
        result = assembly.finish(rows.scripts(assembly=assembly))
        self.assertEqual(result["html"], original)
        fragments = result["assembly"]["inputs"]
        self.assertEqual(
            fragments["view:priority-row-sources"]["text"], "<tr>原生记录</tr>"
        )
        self.assertEqual(fragments["data:priority-record-data"]["kind"], "data")
        self.assertEqual(
            json.loads(fragments["data:priority-record-data"]["text"]),
            [{"itemId": "303", "machine": "(BC)12", "value": 1}],
        )

    def test_same_text_with_distinct_declared_identity_does_not_alias(self):
        assembly = PageAssembly(lambda path: "")
        one = assembly.parameter("data:first", "{}", kind="data")
        two = assembly.parameter("data:second", "{}", kind="data")
        result = assembly.finish(one + two)
        self.assertEqual(len(result["assembly"]["inputs"]), 2)
        self.assertEqual(result["html"], "{}{}")

    def test_conflicting_identity_and_reserved_input_fail_at_declaration(self):
        assembly = PageAssembly(lambda path: TOKEN_START + "input")
        assembly.parameter("data:current", "{}", kind="data")
        for text, kind in (("[]", "data"),):
            with (
                self.subTest(text=text, kind=kind),
                self.assertRaisesRegex(ValueError, "Conflicting"),
            ):
                assembly.parameter("data:current", text, kind=kind)
        with self.assertRaises(ValueError):
            assembly.parameter("data:current", "{}", kind="markup")
        with self.assertRaisesRegex(ValueError, "reserved"):
            assembly.source("web/pc/ui/invalid.js")
        with self.assertRaisesRegex(ValueError, "reserved"):
            assembly.parameter("data:other", TOKEN_START, kind="data")

    def test_unused_unknown_and_foreign_tokens_fail_without_fallback(self):
        assembly = PageAssembly(lambda path: "")
        token = assembly.parameter("data:current", "{}", kind="data")
        with self.assertRaisesRegex(ValueError, "Unused"):
            assembly.finish("<html>not used</html>")
        with self.assertRaisesRegex(ValueError, "Unknown"):
            assembly.finish(token.replace("data:current", "data:missing"))
        other = PageAssembly(lambda path: "")
        foreign = other.parameter("data:foreign", "[]", kind="data")
        with self.assertRaisesRegex(ValueError, "Unknown"):
            assembly.finish(foreign)
        with self.assertRaisesRegex(ValueError, "reserved"):
            assembly.finish(TOKEN_START + "malformed")

    def test_sole_current_schema_and_all_references_are_strict(self):
        assembly = PageAssembly(lambda path: "")
        base = assembly.finish(
            "prefix"
            + assembly.source("module.js")
            + assembly.parameter("data:current", "{}", kind="data")
        )["assembly"]
        mutations = [
            lambda item: item.update(unexpected=True),
            lambda item: item.update(old=True),
            lambda item: item["definition"].update(old=True),
            lambda item: item["definition"].update(parts=[]),
            lambda item: item["definition"]["parts"].append({"ref": "missing"}),
            lambda item: item["definition"]["parts"].append({"input": "data:missing"}),
            lambda item: item["definition"]["parts"].append(
                {"literal": "x", "ref": "f0"}
            ),
            lambda item: item["definition"]["fragments"]["f0"].update(old=True),
            lambda item: item["definition"]["fragments"]["f0"].update(kind="data"),
            lambda item: item["definition"]["fragments"]["f0"].update(
                identity="data:module"
            ),
            lambda item: item["definition"]["fragments"]["f0"].update(text=TOKEN_START),
            lambda item: item["definition"]["fragments"].update(
                f1=dict(item["definition"]["fragments"]["f0"])
            ),
            lambda item: item["inputs"]["data:current"].update(old=True),
            lambda item: item["inputs"]["data:current"].update(kind="markup"),
            lambda item: item["inputs"]["data:current"].update(text=TOKEN_START),
            lambda item: item["inputs"].update(
                {"data:unused": {"kind": "data", "text": "[]"}}
            ),
            lambda item: item["inputs"].pop("data:current"),
        ]
        for mutate in mutations:
            changed = deepcopy(base)
            mutate(changed)
            with self.subTest(changed=changed), self.assertRaises(ValueError):
                expand_assembly(changed)
        self.assertEqual(expand_assembly(base), "prefix{}")

    def test_finish_closes_the_one_rendering_operation(self):
        assembly = PageAssembly(lambda path: "")
        self.assertEqual(
            assembly.finish("<html>literal only</html>")["html"],
            "<html>literal only</html>",
        )
        with self.assertRaisesRegex(ValueError, "finished"):
            assembly.parameter("data:late", "{}", kind="data")
        with self.assertRaisesRegex(ValueError, "finished"):
            assembly.finish("<html>again</html>")

    def test_environments_bind_one_definition_without_copying_the_page_program(self):
        assemblies = []
        for profile, item_id in (("vanilla", "(O)398"), ("modded", "(O)303")):
            assembly = PageAssembly(lambda path: "window.Model={};")
            page = (
                '<html data-guide-profile="'
                + assembly.parameter("text:profile", profile, kind="text")
                + '"><script>'
                + assembly.source("model.js")
                + "</script>"
                + json_script("native-facts", {"id": item_id}, assembly=assembly)
                + "<main>"
                + assembly.parameter(
                    "view:table", "<table><tbody></tbody></table>", kind="markup"
                )
                + "</main></html>"
            )
            assemblies.append(assembly.finish(page)["assembly"])
        self.assertEqual(assemblies[0]["definition"], assemblies[1]["definition"])
        self.assertNotEqual(assemblies[0]["inputs"], assemblies[1]["inputs"])
        self.assertEqual(
            set(assemblies[0]["inputs"]),
            {"text:profile", "data:native-facts", "view:table"},
        )
        self.assertNotIn("vanilla", repr(assemblies[0]["definition"]))
        self.assertIn("(O)398", expand_assembly(assemblies[0]))
        self.assertIn("(O)303", expand_assembly(assemblies[1]))

    def test_public_resources_cannot_hide_environment_inputs(self):
        assembly = PageAssembly(lambda path: "")
        for identity, kind in (
            ("data:facts", "data"),
            ("view:rows", "markup"),
            ("resource:rules.js", "style"),
            ("other:rules.js", "script"),
        ):
            with self.subTest(identity=identity), self.assertRaises(ValueError):
                assembly.declare(identity, "[]", kind=kind)
        for identity, kind in (
            ("data:facts", "markup"),
            ("view:rows", "script"),
            ("text:", "text"),
            ("text:UpperCase", "text"),
        ):
            with self.subTest(identity=identity), self.assertRaises(ValueError):
                assembly.parameter(identity, "", kind=kind)


if __name__ == "__main__":
    unittest.main()
