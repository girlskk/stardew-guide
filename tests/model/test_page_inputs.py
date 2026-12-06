"""独立检查页面渲染和组合的显式输入契约。"""

import copy
import json
import re
import subprocess
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from pipeline.build.stages.bundle_profile import compose
from pipeline.data.native_localization import Localizer
from pipeline.data.planting_facts import native_item_metadata
from pipeline.data.planting_facts import prepare as prepare_facts
from pipeline.render.crop_inputs import (
    prepare,
    validate_views,
)
from pipeline.render.global_controls import context_script
from pipeline.render.page_assembly import PageAssembly
from pipeline.render.processing_rows import ProcessingRows

WORK = Path(__file__).resolve().parents[2]


class PageInputContracts(unittest.TestCase):
    def test_crop_rule_imports_do_not_load_scenario_or_read_data(self):
        # 新解释器尚未加载场景模块，可以避免导入副作用意外准备好该领域边界。
        script = r"""
import sys
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, sys.argv[1])


def reject(*args, **kwargs):
    raise AssertionError("Crop rule imports must not read application data")


with (
    patch("builtins.open", reject),
    patch.object(Path, "read_text", reject),
    patch.object(Path, "read_bytes", reject),
):
    from pipeline.domain.shared.object_prices import sale_price
    import pipeline.data.planting_fertilizer as planting_fertilizer
    from pipeline.domain.crops import fertilizer, processing_work, planting_methods

    assert callable(fertilizer.speed_phases)
    assert callable(processing_work.select_routes)
    assert callable(planting_methods.evaluate)
    assert sale_price("402", -80, 50, "artisan") == 55
    assert sale_price("176", -5, 50, "rancher") == 60
    assert sale_price("410", -79, 20, "artisan", bear=True) == 66
assert (
    not {
        "pipeline.data.guide_context",
        "pipeline.data.farming_professions",
        "priority_modes",
        "farming_prices",
    }
    & sys.modules.keys()
)
"""
        result = subprocess.run(
            [
                sys.executable,
                "-I",
                "-B",
                "-X",
                "utf8",
                "-c",
                script,
                str(WORK),
            ],
            capture_output=True,
            text=True,
            encoding="utf8",
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_scenario_identity_uses_current_provenance_without_fake_save(self):
        sys.path.insert(0, str(WORK / "tests/helpers"))
        from scenario_inputs import ScenarioInputs

        build = WORK / ".build/scenario-input-fixture"
        bundle = {"provenance": {"profile": "modded"}, "pages": {}}
        source = build / "modded/work"
        inputs = {
            source / "profile-bundle.json": bundle,
            source / "results.json": {"profile": "modded", "plants": []},
        }

        def read(path, *args, **kwargs):
            return json.dumps(inputs[path])

        with (
            patch.object(Path, "is_file", return_value=True),
            patch.object(Path, "read_text", read),
        ):
            scenario = ScenarioInputs("modded", build)
            self.assertEqual(
                scenario.read_json("results.json"), {"profile": "modded", "plants": []}
            )
            inputs[source / "results.json"] = {"profile": "vanilla"}
            with self.assertRaisesRegex(ValueError, "Wrong profile"):
                scenario.read_json("results.json")
            bundle["provenance"]["susanBonus"] = False
            with self.assertRaisesRegex(ValueError, "Wrong scenario"):
                ScenarioInputs("modded", build)
            with self.assertRaisesRegex(ValueError, "Unknown scenario"):
                ScenarioInputs("modded_susan", build)

    def setUp(self):
        self.plant = {
            "seed": "stable:seed",
            "nativeSeedId": "stable:seed",
            "harvestRuleId": "normal",
            "kind": "作物",
            "kindId": "crop",
            "cost": 0,
            "note": "",
            "status": "",
            "seasons": ["spring", "summer"],
        }
        self.crop = {
            "Seasons": ["spring", "summer"],
            "DaysInPhase": [2, 3],
            "RegrowDays": 4,
        }
        self.unlock = {
            "seed": "stable:seed",
            "kindId": "crop",
            "label": "只用于展示",
            "unlock": "unknown",
            "unlockLabel": "不可直接购买",
        }
        self.source = {
            "summary": "兑换来源",
            "inlineNotes": ["前置条件"],
            "outdoorSeasonal": True,
        }
        self.methods = {
            "selectionDevices": [
                {"id": "raw", "name": "直接出售", "chain": False, "machines": []}
            ],
            "plants": {"initial": "unused"},
            "selectionPlans": {"initial": []},
            "selectionRoutes": {"initial": []},
            "professions": {
                "none": {
                    "plants": {"seed": {"raw": {"net": 123}}},
                    "selectionPlans": {"seed": []},
                    "selectionRoutes": {},
                }
            },
            "bearProfessions": {"none": {"plants": {"seed": {"raw": {"net": 456}}}}},
        }

    def prepared(self, unlocks=None):
        if unlocks is None:
            unlocks = [self.unlock]
        seed_item = {
            "id": "(O)stable:seed",
            "name": "原生种苗",
            "description": "",
            "contentPack": "V",
        }
        facts = prepare_facts(
            {"plants": [self.plant]},
            {"stable:seed": self.crop},
            unlocks,
            self.methods,
            {"stable:seed": self.source},
            {"plants": {}},
            seed_items={"stable:seed": seed_item},
            honey={},
            aging={},
        )
        return prepare(
            facts,
            unlocks,
            {
                "plants": {
                    "stable:seed": {
                        "nativeSeedId": "stable:seed",
                        "harvestRuleId": "normal",
                        "kindLabel": "作物",
                        "seedItem": seed_item,
                    }
                },
                "memberships": {},
                "honey": {},
                "aging": {},
            },
        )

    def test_native_item_metadata_uses_explicit_objects_and_localized_asset_keys(self):
        objects = {
            "472": {
                "zh": "原生种子",
                "Description": "[LocalizedText Strings\\Objects:Seed_Description]",
                "_pack": "V",
            },
            "465": {"zh": "原生肥料", "Description": None, "_pack": "V"},
            "Cornucopia_MungBeans": {
                "zh": "原生绿豆",
                "Description": "实际说明",
                "_pack": "MC",
            },
        }
        strings = {"Strings/Objects": {"Seed_Description": "实际种植说明"}}
        before = copy.deepcopy((objects, strings))
        localize = Localizer(strings).resolve
        self.assertEqual(
            native_item_metadata("472", objects, localize),
            {
                "id": "(O)472",
                "name": "原生种子",
                "description": "实际种植说明",
                "contentPack": "V",
            },
        )
        self.assertEqual(
            native_item_metadata("465", objects, localize)["description"], ""
        )
        with self.assertRaises(KeyError):
            native_item_metadata("other__early", objects, localize)
        with self.assertRaisesRegex(ValueError, "Missing localized asset/key"):
            native_item_metadata("472", objects, Localizer({}).resolve)
        self.assertEqual((objects, strings), before)

    def test_view_schema_and_native_seed_metadata_are_current_only(self):
        views = self.prepared()["views"]
        for value in [
            {**views, "obsolete": {}},
            {**views, "memberships": []},
            {key: row for key, row in views.items() if key != "aging"},
        ]:
            with (
                self.subTest(value=value),
                self.assertRaisesRegex(ValueError, "current crop view"),
            ):
                validate_views(value)
        for change in [
            {"seedItem": None},
            {
                "seedItem": {
                    **views["plants"]["stable:seed"]["seedItem"],
                    "id": "(O)other",
                }
            },
        ]:
            with self.assertRaises(ValueError):
                validate_views({**views, "plants": {"stable:seed": change}})

    def test_native_display_name_overrides_extracted_name_hint(self):
        objects = {
            "native-rsv-sapling": {
                "DisplayName": "[LocalizedText Strings/Objects:sapling.name]",
                "Name": "Native Sapling",
                "zh": "过期名称提示",
                "Description": "原生说明",
                "_pack": "RSV",
            }
        }
        localizer = Localizer({"Strings/Objects": {"sapling.name": "权威树苗名称"}})
        self.assertEqual(
            native_item_metadata("native-rsv-sapling", objects, localizer.resolve)[
                "name"
            ],
            "权威树苗名称",
        )

    def test_transition_uses_explicit_identity_and_sources(self):
        value = self.prepared()
        self.assertNotIn("schemaVersion", value)
        spring = value["transition"]["spring"][0]
        self.assertEqual(
            (spring["seed"], spring["growth"], spring["regrow"], spring["cost"]),
            ("stable:seed", 5, 4, 0),
        )
        self.assertIs(spring["acquisition"], self.source)
        self.assertEqual(value["visiblePlants"], [self.plant])
        self.assertEqual(value["transition"]["summer"], [])

    def test_disabled_input_is_filtered_before_rendering(self):
        value = self.prepared([{**self.unlock, "unlock": "disabled"}])
        self.assertEqual(value["visiblePlants"], [])
        self.assertEqual(
            value["transition"],
            {season: [] for season in ("spring", "summer", "fall", "winter")},
        )

    def test_duplicate_or_missing_identity_fails(self):
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            self.prepared([self.unlock, dict(self.unlock)])
        with self.assertRaisesRegex(ValueError, "Missing"):
            prepare_facts(
                {"plants": [self.plant]},
                {"stable:seed": self.crop},
                [self.unlock],
                {},
                {},
                {},
                seed_items={},
                honey={},
                aging={},
            )

    def test_model_does_not_mutate_inputs(self):
        before = copy.deepcopy((self.plant, self.crop, self.unlock, self.source))
        self.prepared()
        self.assertEqual((self.plant, self.crop, self.unlock, self.source), before)

    def test_method_wire_contains_only_canonical_condition_inputs(self):
        before = copy.deepcopy(self.methods)
        value = self.prepared()["methods"]
        self.assertFalse({"plants", "selectionPlans", "selectionRoutes"} & value.keys())
        self.assertEqual(
            value["selectionDevices"],
            [{"id": "raw", "name": "直接出售", "chain": False, "machines": []}],
        )
        self.assertNotIn("options", value)
        self.assertEqual(
            value["professions"],
            {"none": {"selectionPlans": {"seed": []}, "selectionRoutes": {}}},
        )
        self.assertEqual(value["bearProfessions"], {"none": {}})
        self.assertEqual(
            self.methods, before, "Wire projection must not truncate the public model"
        )

    def test_complete_record_deduplication_preserves_numeric_types(self):
        rows = ProcessingRows()
        self.assertEqual(
            [
                rows.register(record)
                for record in (
                    {"a": True},
                    {"a": True},
                    {"a": 1},
                    {"a": 0},
                    {"a": False},
                )
            ],
            [0, 0, 1, 2, 3],
        )
        self.assertEqual(
            rows.marker(1), '<span class="priority-record" data-record-id="1"></span>'
        )
        with self.assertRaisesRegex(ValueError, "identity"):
            rows.marker(99)

    def test_explicit_route_index_has_no_column_or_label_lookup(self):
        rows = ProcessingRows()
        record_id = rows.register({"id": "stable:route", "amount": 1.5, "cost": None})
        label, description = "名字<&</script>", "说明与列位置无关"
        for season in ("spring", "summer", "fall", "winter", "all"):
            rows.defer(
                "priority-" + season,
                [[record_id, label, description]],
                ["<tr><td>display only</td></tr>"],
            )
        blocks = {
            name: json.loads(body)
            for name, body in re.findall(
                r'<script id="([^"]+)" type="application/json">(.*?)</script>',
                rows.scripts(),
                re.S,
            )
        }
        self.assertEqual(
            blocks["priority-route-index"]["priority-spring"], [[0, label, description]]
        )
        self.assertEqual(
            blocks["priority-record-data"],
            [{"id": "stable:route", "amount": 1.5, "cost": None}],
        )
        self.assertEqual(blocks["priority-route-priority-spring"], [0])
        self.assertEqual(
            blocks["priority-row-manifest"],
            {
                "sourceId": "priority-row-sources",
                "unit": "utf16-code-unit",
                "newline": "LF",
                "ranges": [[0, 30]],
            },
        )
        self.assertIn(
            'type="text/plain"><tr><td>display only</td></tr></script>', rows.scripts()
        )
        self.assertIn("\\u003c/script>", rows.scripts())

    def test_row_ranges_use_utf16_and_preserve_lf_source(self):
        rows = ProcessingRows()
        sources = ["<tr>春😀\n雪</tr>", "<tr>🪴</tr>"]
        ids = [rows.register({"id": identifier}) for identifier in ("a", "b")]
        for season in ("spring", "summer", "fall", "winter", "all"):
            selected = ids if season == "spring" else []
            rows.defer(
                "priority-" + season,
                [[identifier, "label", "text"] for identifier in selected],
                sources if selected else [],
            )
        blocks = {
            name: json.loads(body)
            for name, body in re.findall(
                r'<script id="([^"]+)" type="application/json">(.*?)</script>',
                rows.scripts(),
                re.S,
            )
        }
        self.assertEqual(blocks["priority-row-manifest"]["ranges"], [[0, 14], [15, 11]])
        self.assertEqual(blocks["priority-route-priority-winter"], [])
        self.assertIn(
            'type="text/plain">' + "\n".join(sources) + "</script>", rows.scripts()
        )

    def test_conflicting_missing_and_unsafe_row_sources_fail(self):
        for source, expected in [
            ("<tr>\r\n</tr>", "LF"),
            ("<tr></ScRiPt></tr>", "closing script"),
        ]:
            rows = ProcessingRows()
            record = rows.register({"id": "a"})
            with (
                self.subTest(source=source),
                self.assertRaisesRegex(ValueError, expected),
            ):
                rows.defer("priority-spring", [[record, "", ""]], [source])
        rows = ProcessingRows()
        record = rows.register({"id": "a"})
        rows.defer("priority-spring", [[record, "", ""]], ["<tr>A</tr>"])
        with self.assertRaisesRegex(ValueError, "Conflicting"):
            rows.defer("priority-summer", [[record, "", ""]], ["<tr>B</tr>"])
        with self.assertRaisesRegex(ValueError, "count"):
            rows.defer("priority-fall", [[record, "", ""]], [])
        with self.assertRaisesRegex(ValueError, "identity"):
            rows.defer("priority-fall", [[True, "", ""]], ["<tr>A</tr>"])
        for season in ("summer", "fall", "winter", "all"):
            rows.defer("priority-" + season, [], None)
        rows.register({"id": "missing-source"})
        with self.assertRaisesRegex(ValueError, "Missing"):
            rows.scripts()

    def test_empty_route_pool_has_no_unindexed_separator(self):
        rows = ProcessingRows()
        for season in ("spring", "summer", "fall", "winter", "all"):
            rows.defer("priority-" + season, [], [])
        rendered = rows.scripts()
        manifest = json.loads(
            re.search(
                r'id="priority-row-manifest" type="application/json">(.*?)</script>',
                rendered,
            )[1]
        )
        self.assertEqual(manifest["ranges"], [])
        self.assertIn('id="priority-row-sources" type="text/plain"></script>', rendered)

    def test_incomplete_or_duplicate_route_sections_fail(self):
        rows = ProcessingRows()
        with self.assertRaisesRegex(ValueError, "Missing"):
            rows.scripts()
        rows.defer("priority-spring", [], [])
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            rows.defer("priority-spring", [], [])

    def test_packaging_preserves_rendered_pages_and_metadata(self):
        # 保留无效但惰性的业务 JSON。页面组装无需从已渲染文档还原领域模型。
        page = '<html><script type="application/json">display &lt; not a model</script></html>'
        value = {
            "provenance": {"scenario": "fixture"},
            "contentPacks": [],
            "pages": {
                kind: page
                for kind in (
                    "planting",
                    "processing",
                    "fish",
                    "animals",
                    "cooking",
                    "combat",
                )
            },
        }
        value["assemblies"] = {
            kind: PageAssembly(lambda path: "").finish(page)["assembly"]
            for kind in value["pages"]
        }
        packaged = compose(value)
        self.assertEqual(packaged["pages"], value["pages"])
        self.assertIs(packaged["pages"], value["pages"])
        self.assertIs(packaged["assemblies"], value["assemblies"])
        self.assertNotIn("schemaVersion", packaged)

    def test_packaging_requires_complete_declared_views(self):
        metadata = {"provenance": {}, "contentPacks": [], "assemblies": {}}
        with self.assertRaisesRegex(ValueError, "fields"):
            compose({"unexpected": True})
        with self.assertRaisesRegex(ValueError, "six"):
            compose({**metadata, "pages": {"planting": "<html></html>"}})
        with self.assertRaisesRegex(ValueError, "incomplete"):
            compose(
                {
                    **metadata,
                    "pages": {
                        kind: "<html>"
                        for kind in (
                            "planting",
                            "processing",
                            "fish",
                            "animals",
                            "cooking",
                            "combat",
                        )
                    },
                }
            )

    def test_condition_context_is_generated_from_explicit_options(self):
        # 每个页面生产器声明自己的模式。
        # 条件场景直接取自结构化输入，独立于成品报告 HTML。
        for embedded in (False, True):
            for profile in ("vanilla", "modded"):
                rendered = context_script(embedded=embedded, profile=profile)
                value = json.loads(
                    rendered.removeprefix(
                        "<script>window.GUIDE_CONDITION_CONTEXT="
                    ).removesuffix(";</script>")
                )
                self.assertEqual(
                    value,
                    {
                        "mode": "embedded" if embedded else "standalone",
                        "profile": profile,
                    },
                )


if __name__ == "__main__":
    unittest.main()
