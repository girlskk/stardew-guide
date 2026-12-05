"""Current page layouts consume explicit slots, data and resource declarations."""

import json
import re
import sys
import unittest
from copy import deepcopy
from html.parser import HTMLParser
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.render.acquisition_cells import (
    cell as acquisition_cell,
)
from stardew_guide.render.acquisition_cells import (
    text as acquisition_text,
)
from stardew_guide.render.combat_page import render_page as render_combat_page
from stardew_guide.render.cooking_page import render_page as render_cooking_page
from stardew_guide.render.crop_page import render_page as render_crop_page
from stardew_guide.render.embedded_pages import render as render_embedded
from stardew_guide.render.fish_page import render_page as render_fish_page
from stardew_guide.render.global_controls import (
    SCRIPTS,
    context_script,
)
from stardew_guide.render.global_controls import assets as global_assets
from stardew_guide.render.global_controls import (
    script_source as global_script_source,
)
from stardew_guide.render.guide_help import (
    crop_help,
    domain_help,
    processing_help,
    profile_help,
)
from stardew_guide.render.page_assembly import PageAssembly, expand_assembly
from stardew_guide.render.page_assets import (
    SEARCH_TEXT,
    STANDALONE_HEAD,
    TABLE_TOOLS,
    crop_content,
    embedded_assets,
    json_script,
    tags,
)
from stardew_guide.render.processing_page import render_page
from stardew_guide.render.tables import format_device_days, format_number

WORK = Path(__file__).resolve().parents[2]


def metadata(profile="modded"):
    return {
        "profile": profile,
        "environmentLabel": "明确环境 ${head}",
        "scenario": "explicit-fixture",
        "gameVersion": "1.6.15",
        "checkedAt": "2026-10-02T12:00:00Z",
        "limitations": [],
        "mods": [],
    }


class AcquisitionCells(unittest.TestCase):
    def test_only_source_action_is_rendered_while_sort_and_text_keep_notes(self):
        entry = {
            "summary": "来源 <&>",
            "inlineNotes": ["条件 <甲>", "条件 <甲>", "条件乙", ""],
        }
        before = deepcopy(entry)
        markup = acquisition_cell("game:seed", entry)
        self.assertEqual(
            str(markup),
            (
                '<div class="plant-acquisition-cell"><button type="button" '
                'class="plant-acquisition-link" data-seed="game:seed" '
                'title="查看完整获取条件和种植说明">来源 &lt;&amp;&gt;</button></div>'
            ),
        )
        self.assertEqual(markup.sort_text, "来源 <&>  条件 <甲>  条件乙")
        self.assertEqual(acquisition_text(entry), "来源 <&> 条件 <甲> 条件乙")
        self.assertEqual(entry, before)


class NumberPresentation(unittest.TestCase):
    def test_explicit_units_round_display_without_changing_numbers(self):
        value = 1234.6
        self.assertEqual(format_number(value, "g/item"), "1,235")
        self.assertEqual(format_number(value), "1,234.6")
        self.assertEqual(format_number(-1.5, "g"), "-2")
        self.assertEqual(format_number(1.26), "1.3")
        self.assertEqual(format_number(-0.001, "g"), "0")
        self.assertEqual(value, 1234.6)
        self.assertEqual(format_device_days(6000 / 1600), "3.8 天")
        self.assertEqual(format_device_days(3000 / 1600), "1.9 天")
        self.assertEqual(format_device_days(50 / 1600), "<0.1 天")


class ProcessingDeviceChoices(unittest.TestCase):
    def test_generated_device_choices_keep_no_route_evidence_out_of_the_picker(self):
        from stardew_guide.render.priority_report import build
        from stardew_guide.render.tables import table

        # Native wheat/mill/flour inputs exercise real record preparation and
        # both render paths. Fiber has no enabled route in this explicit input.
        step = {
            "machine": "Mill",
            "rule": "Wheat",
            "output": "246",
            "input": 1,
            "count": 1,
            "price": 100,
            "minutes": 1600,
            "preserve": None,
            "flavorKind": None,
            "requirements": [],
        }
        route = {
            "item": "262",
            "machines": ["Mill"],
            "disabled": False,
            "conditionStatus": "unconditional",
            "requirements": [],
            "steps": [step],
            "net": 100,
            "gross": 100,
            "workload": 1,
            "rawCount": 1,
            "outputCount": 1,
            "path": "Mill:Wheat",
        }
        data = {
            "profile": "vanilla",
            "plants": [
                {
                    "seed": "483",
                    "pack": "V",
                    "seasons": ["summer", "fall"],
                    "seedPurchaseAvailable": True,
                    "yields": ["262"],
                    "kind": "crop",
                },
                {
                    "seed": "885",
                    "pack": "V",
                    "seasons": ["spring", "summer", "fall", "winter"],
                    "seedPurchaseAvailable": False,
                    "yields": ["771"],
                    "kind": "crop",
                },
            ],
            "objects": {
                "262": {"name": "小麦", "price": 25, "category": -75},
                "246": {"name": "大麦粉", "price": 100, "category": -7},
                "771": {"name": "纤维", "price": 1, "category": -81},
            },
            "routes": {"262": [route], "771": [{"disabled": True}]},
            "machines": {"Mill": ["磨坊"]},
        }
        section_devices = {}
        # Replace only external evidence loading; domain records, templates,
        # semantic table rendering and deferred row serialization are real.
        with (
            patch("stardew_guide.data.cooking_sources.load", return_value={}),
            patch(
                "stardew_guide.render.priority_report.build_device_acquisition",
                return_value={"Mill": {"summary": "建造磨坊"}},
            ),
            patch("stardew_guide.render.priority_report.route_packs", return_value=[]),
        ):
            standalone, embedded, standalone_registry, embedded_registry, counts = (
                build(
                    data,
                    lambda value, *_: format_number(value),
                    table,
                    plant_sources={
                        "885": {"summary": "纤维种子"},
                        "483": {"summary": "小麦种子"},
                    },
                    source_catalogue=[{"id": "V", "label": "原版"}],
                    section_devices=section_devices,
                )
            )

        expected = {
            "priority-" + season: (
                ["Mill"] if season in ("summer", "fall", "all") else []
            )
            for season in ("spring", "summer", "fall", "winter", "all")
        }
        self.assertEqual(section_devices, expected)
        self.assertEqual(
            counts, {"spring": 1, "summer": 2, "fall": 2, "winter": 1, "all": 2}
        )
        for body, registry in (
            (standalone, standalone_registry),
            (embedded, embedded_registry),
        ):
            with self.subTest(
                layout="standalone" if body is standalone else "embedded"
            ):
                sections = re.findall(
                    (
                        '<section\\b[^>]*id="(priority-(?:spring|summer|fall|winter|'
                        'all))"[^>]*>(.*?)</section>'
                    ),
                    body,
                    re.S,
                )
                self.assertEqual(len(sections), 5)
                for section_id, markup in sections:
                    choices = re.findall(
                        r'<input\b[^>]*data-device-picker-option[^>]*value="([^"]+)"',
                        markup,
                    )
                    self.assertEqual(choices, expected[section_id])
                    self.assertNotIn("none", choices)
                records = json.loads(
                    re.search(
                        (
                            '<script id="priority-record-data" type="application/json">(.*?)</'
                            "script>"
                        ),
                        registry,
                        re.S,
                    )[1]
                )
                self.assertEqual(len(records), 2)
                no_route = next(
                    record for record in records if record["itemId"] == "771"
                )
                self.assertEqual(json.loads(no_route["id"]), ["885", "771", None])
                self.assertTrue(no_route["none"])
                self.assertEqual(no_route["selectionId"], "none")
                self.assertEqual(no_route["machineIds"], [])
                self.assertEqual(
                    no_route["rawPrices"],
                    dict.fromkeys(("none", "nonartisan", "artisan", "rancher"), 1),
                )
                self.assertEqual(
                    no_route["salePrices"], dict.fromkeys(no_route["rawPrices"], None)
                )
                self.assertEqual(
                    no_route["professionValues"],
                    {mode: [1, None, None, None] for mode in no_route["rawPrices"]},
                )
                self.assertIn("没有适用设备配方", body + registry)


class GlobalContextCompositionTests(unittest.TestCase):
    def test_resource_only_default_and_explicit_shell_owner(self):
        calls = []

        def reader(relative):
            calls.append(relative)
            return "/* resource " + relative + " */"

        expected = "\n".join("/* resource " + relative + " */" for relative in SCRIPTS)
        default = global_script_source(reader)
        self.assertEqual(default, expected)
        self.assertEqual(calls, list(SCRIPTS))
        self.assertNotIn("window.GUIDE_CONDITION_CONTEXT=", default)
        shell = global_script_source(reader, shell=True)
        self.assertEqual(shell.count("window.GUIDE_CONDITION_CONTEXT="), 1)
        self.assertTrue(shell.endswith("\n" + expected))
        self.assertTrue(
            shell.startswith(
                'window.GUIDE_CONDITION_CONTEXT={mode:"shell",profile:"vanilla",'
            )
        )
        self.assertIn(
            'readOnly:new URL(location.href).searchParams.get("item-detail-provider")==="1"',
            shell,
        )

    def test_explicit_embedded_and_standalone_environments_survive_resource_composition(
        self,
    ):
        def reader(relative):
            return "/* resource " + relative + " */"

        for embedded in (True, False):
            for profile in ("vanilla", "modded"):
                with self.subTest(embedded=embedded, profile=profile):
                    expected = {
                        "mode": "embedded" if embedded else "standalone",
                        "profile": profile,
                    }
                    context = context_script(embedded=embedded, profile=profile)
                    # Processing composes its explicit context and the default resource source.
                    processing = (
                        context
                        + "<script>"
                        + global_script_source(reader)
                        + "</script>"
                    )
                    assets = global_assets(
                        embedded=embedded, profile=profile, source=reader
                    )
                    for markup in (processing, assets):
                        contexts = re.findall(
                            r"window\.GUIDE_CONDITION_CONTEXT=(\{[^;]*\});", markup
                        )
                        self.assertEqual(len(contexts), 1)
                        self.assertEqual(json.loads(contexts[0]), expected)
                        self.assertNotIn('mode:"shell"', markup)
                        self.assertNotIn("item-detail-provider", markup)
                        positions = [
                            markup.index("/* resource " + relative + " */")
                            for relative in SCRIPTS
                        ]
                        self.assertEqual(positions, sorted(positions))


class SeasonalComparisonHeaders(unittest.TestCase):
    def test_static_markdown_and_interactive_html_name_their_actual_best_scope(self):
        from stardew_guide.render.seasonal_report import build
        from stardew_guide.render.tables import table

        def source(relative):
            return (WORK / relative).read_text(encoding="utf-8")

        rendered, markdown, _ = build(
            [],
            str,
            lambda plant: "",
            lambda plant: "",
            lambda value: "",
            table,
            lambda headers, rows: "|" + "|".join(headers) + "|",
            descriptions={},
            data={"objects": {}, "routes": {}},
            comparison_devices=[{"id": "12", "name": "酒桶"}],
            sort_value=lambda plant, getter: "",
            visible_ids=set(),
            source=source,
        )
        for markup in rendered.values():
            self.assertEqual(markup.count("所选方式最优季净利g"), 5)
            self.assertNotIn("全部方式最优季净利g", markup)
        self.assertEqual(markdown.count("全部方式最优季净利g"), 5)
        self.assertNotIn("所选方式最优季净利g", markdown)


class View(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.html = {}
        self.topics = []
        self.priority_topics = []
        self.feed(source)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "html":
            self.html = attrs
        if "data-help-topic" in attrs:
            self.topics.append(attrs["data-help-topic"])
        if "data-guide-help-overview-topic" in attrs:
            self.priority_topics.append(attrs["data-guide-help-overview-topic"])


class PageAssetsTests(unittest.TestCase):
    @staticmethod
    def source(relative):
        return "/* explicit " + relative + " ${head} </main> */"

    def test_named_slots_use_declared_resources_once_in_order(self):
        expected = {
            "planting": {
                "head": [
                    "web/pc/contracts/page-context.js",
                    "web/pc/shell/page-startup.js",
                    "web/pc/shell/page-bootstrap.js",
                    "web/pc/ui/dialog-dismiss.js",
                    "web/pc/platform/report-visibility.js",
                    "web/pc/ui/table-toolbar.css",
                    "web/pc/ui/table-toolbar.js",
                    "web/pc/ui/table-pagination.js",
                ],
                "after_main": ["web/pc/features/crops/workload-columns.js"],
                "body_end": [
                    "web/pc/ui/embedded-report.css",
                    "web/pc/ui/crop-processing.css",
                    "web/pc/features/crops/embedded.css",
                    "web/pc/ui/guide-help.css",
                    "web/pc/ui/guide-help.js",
                    "web/pc/shell/embedded-page.js",
                    "web/pc/features/crops/row-highlight.js",
                    "web/pc/ui/table-autowidth.css",
                    "web/pc/ui/table-autowidth.js",
                ],
            },
            "processing": {
                "head": [
                    "web/pc/contracts/page-context.js",
                    "web/pc/shell/page-startup.js",
                    "web/pc/shell/page-bootstrap.js",
                    "web/pc/ui/dialog-dismiss.js",
                    "web/pc/platform/report-visibility.js",
                    "web/pc/ui/table-toolbar.css",
                    "web/pc/ui/table-toolbar.js",
                    "web/pc/ui/table-pagination.js",
                ],
                "after_main": [],
                "body_end": [
                    "web/pc/ui/embedded-report.css",
                    "web/pc/ui/crop-processing.css",
                    "web/pc/features/processing/embedded.css",
                    "web/pc/ui/guide-help.css",
                    "web/pc/ui/guide-help.js",
                    "web/pc/shell/embedded-page.js",
                    "web/pc/features/crops/season-filters.js",
                    "web/pc/features/crops/row-highlight.js",
                    "web/pc/ui/table-autowidth.css",
                    "web/pc/ui/table-autowidth.js",
                ],
            },
            "fish": {
                "head": [
                    "web/pc/contracts/page-context.js",
                    "web/pc/shell/page-startup.js",
                    "web/pc/shell/page-bootstrap.js",
                    "web/pc/ui/dialog-dismiss.js",
                    "web/pc/platform/report-visibility.js",
                    "web/pc/ui/table-toolbar.css",
                    "web/pc/ui/table-toolbar.js",
                    "web/pc/ui/table-pagination.js",
                ],
                "after_main": [],
                "body_end": [
                    "web/pc/ui/embedded-report.css",
                    "web/pc/features/fish/embedded.css",
                    "web/pc/ui/guide-help.css",
                    "web/pc/ui/guide-help.js",
                    "web/pc/shell/embedded-page.js",
                    "web/pc/ui/table-autowidth.css",
                    "web/pc/ui/table-autowidth.js",
                ],
            },
            "animals": {
                "head": [
                    "web/pc/contracts/page-context.js",
                    "web/pc/shell/page-startup.js",
                    "web/pc/shell/page-bootstrap.js",
                    "web/pc/ui/device-picker.css",
                    "web/pc/ui/device-picker.js",
                    "web/pc/ui/dialog-dismiss.js",
                    "web/pc/platform/report-visibility.js",
                    "web/pc/ui/table-toolbar.css",
                    "web/pc/ui/table-toolbar.js",
                    "web/pc/ui/table-pagination.js",
                ],
                "after_main": [],
                "body_end": [
                    "web/pc/ui/table-autowidth.css",
                    "web/pc/ui/table-autowidth.js",
                    "web/pc/ui/guide-help.css",
                    "web/pc/ui/guide-help.js",
                ],
            },
        }
        for slots in expected.values():
            slots["head"].insert(3, "web/pc/contracts/effective-input.js")
            slots["head"][4:4] = list(SEARCH_TEXT)
            slots["head"][6:6] = [
                "web/pc/features/items/model.js",
                "web/pc/features/items/descriptor.js",
                "web/pc/features/professions/model.js",
                "web/pc/features/items/view.js",
                "web/pc/features/items/detail.css",
                "web/pc/features/items/client.js",
            ]
        for kind, slots in expected.items():
            with self.subTest(kind=kind):
                reads = []

                def source(relative):
                    reads.append(relative)
                    return self.source(relative)

                actual = embedded_assets(kind, source)
                self.assertEqual(set(actual), {"head", "after_main", "body_end"})
                self.assertEqual(
                    reads, [path for paths in slots.values() for path in paths]
                )
                self.assertEqual(len(reads), len(set(reads)))
                for slot, paths in slots.items():
                    fragments = re.findall(
                        r"<(?:script|style)>(.*?)</(?:script|style)>",
                        actual[slot],
                        re.S,
                    )
                    self.assertEqual(fragments, [self.source(path) for path in paths])

    def test_resource_identity_does_not_depend_on_content(self):
        # Identical source bodies still represent two declared modules. A body
        # or local header is never searched to infer which dependency is owned.
        self.assertEqual(
            tags(("first.js", "second.js"), lambda _: "same body"),
            "<script>same body</script><script>same body</script>",
        )
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            tags(("first.js", "first.js"), self.source)
        with self.assertRaisesRegex(ValueError, "resource"):
            tags(("unregistered.html",), self.source)
        with self.assertRaisesRegex(ValueError, "kind"):
            embedded_assets("retired", self.source)

    def test_standalone_head_declares_shared_table_tools_once_in_order(self):
        expected = (
            "web/pc/contracts/page-context.js",
            "web/pc/shell/page-startup.js",
            "web/pc/contracts/effective-input.js",
            "web/pc/ui/table-toolbar.css",
            "web/pc/ui/table-toolbar.js",
            "web/pc/ui/table-pagination.js",
            "web/pc/ui/search-text.css",
            "web/pc/ui/search-text.js",
            "web/pc/features/items/model.js",
            "web/pc/features/items/descriptor.js",
            "web/pc/features/professions/model.js",
            "web/pc/features/items/view.js",
            "web/pc/features/items/detail.css",
            "web/pc/features/items/client.js",
        )
        self.assertEqual(TABLE_TOOLS, expected[3:6])
        self.assertEqual(STANDALONE_HEAD, expected)
        reads = []
        head = tags(
            STANDALONE_HEAD,
            lambda relative: reads.append(relative) or self.source(relative),
        )
        self.assertEqual(reads, list(expected))
        self.assertEqual(
            head,
            "".join(
                ("<style>" + self.source(relative) + "</style>")
                if index in (3, 6, 12)
                else ("<script>" + self.source(relative) + "</script>")
                for index, relative in enumerate(expected)
            ),
        )

    def test_explicit_json_and_crop_inputs_are_not_parsed_or_replaced(self):
        data = {
            "label": "${head} __MODEL__ </script> <机器>",
            "zero": 0,
            "enabled": False,
            "unknown": None,
            "amount": 1.5,
        }
        supplied = (
            '<script type="application/json" id="explicit-input">not parsed '
            "${body}</script>"
        )
        output = crop_content(data, self.source, (supplied,))
        self.assertTrue(output.startswith(supplied))
        self.assertEqual(output.count(supplied), 1)
        payload = re.search(
            r'<script id="crop-content-data" type="application/json">(.*?)</script>',
            output,
            re.S,
        )[1]
        self.assertEqual(json.loads(payload), data)
        self.assertNotIn("</script>", payload)
        self.assertTrue(
            output.endswith(
                "<script>"
                + self.source("web/pc/features/crops/content-view.js")
                + "</script>"
            )
        )
        self.assertEqual(
            output.count(self.source("web/pc/features/crops/content-model.js")), 1
        )
        self.assertLess(
            output.index(self.source("web/pc/features/crops/content-model.js")),
            output.index(self.source("web/pc/features/crops/content-view.js")),
        )
        for compact in (False, True):
            for method in (False, True):
                fragment = json_script(
                    "explicit-data", data, compact=compact, method=method
                )
                self.assertEqual(
                    json.loads(re.search(r">(.*?)</script>", fragment, re.S)[1]), data
                )
        with self.assertRaisesRegex(ValueError, "inputs"):
            crop_content(data, self.source, (None,))


class ProcessingRenderTests(unittest.TestCase):
    def setUp(self):
        self.body = (
            '<section id="explicit-view"><header>局部机器 ${profile}</header><nav>'
            "局部导航</nav><p>明确正文</p></section>"
        )
        self.registry = (
            '<script id="priority-record-data" type="application/json">'
            '[{"name":"机器 ${profile}"}]</script>'
        )

        self.equipment = {"profile": "modded", "devices": []}
        self.catalogue = {
            "devices": [{"id": "设备:stable", "name": "普通机器 ${body}"}]
        }

    @staticmethod
    def source(relative):
        if relative.endswith(".html"):
            return (WORK / relative).read_text("utf8")
        return "/* resource: " + relative + " */"

    def render(self, *, embedded=False, profile="modded", source=None):
        reader = source or self.source
        return render_page(
            body=self.body,
            registry=self.registry,
            catalogue=self.catalogue,
            equipment={**self.equipment, "profile": profile},
            profile=profile,
            embedded=embedded,
            global_context=context_script(embedded=embedded, profile=profile),
            global_controller="\n".join(reader(relative) for relative in SCRIPTS),
            global_controls='<div id="explicit-global-controls"></div>',
            cropmeta={"plants": {}, "items": {}, "machines": {}},
            source=reader,
        )

    def test_explicit_modes_preserve_local_content(self):
        for profile in ("vanilla", "modded"):
            for embedded in (False, True):
                with self.subTest(profile=profile, embedded=embedded):
                    page = self.render(profile=profile, embedded=embedded)
                    parsed = View(page)
                    self.assertEqual(parsed.html.get("data-guide-profile"), profile)
                    self.assertEqual(parsed.html.get("data-app-kind"), "processing")
                    for relative in (
                        *TABLE_TOOLS,
                        "web/pc/ui/guide-help.css",
                        "web/pc/ui/guide-help.js",
                    ):
                        self.assertEqual(
                            page.count("/* resource: " + relative + " */"), 1
                        )
                    if not embedded:
                        head = tags(STANDALONE_HEAD, self.source)
                        self.assertEqual(
                            page.count(
                                "<style>"
                                + self.source("web/pc/ui/tokens.css")
                                + "</style>"
                                + head
                            ),
                            1,
                        )
                    self.assertEqual(
                        page.count(self.body),
                        1,
                        "Local headers and template-like text belong to the supplied view",
                    )
                    self.assertEqual(page.count(self.registry), 1)
                    self.assertEqual(
                        'id="explicit-global-controls"' in page, not embedded
                    )
                    self.assertEqual("<h1>加工图鉴</h1>" in page, not embedded)
                    self.assertEqual(
                        'href="星露谷Mod收益全表.html"' in page, not embedded
                    )
                    self.assertNotIn("<!--if:standalone-->", page)
                    self.assertNotIn("<!--endif:standalone-->", page)

    def test_business_payloads_are_safe_complete_and_unchanged(self):
        before = deepcopy((self.catalogue, self.equipment))
        page = self.render()
        for identifier, expected in [
            ("processing-catalogue-data", self.catalogue),
            ("processing-equipment-data", self.equipment),
        ]:
            blocks = re.findall(
                r'<script id="'
                + identifier
                + r'" type="application/json">(.*?)</script>',
                page,
                re.S,
            )
            self.assertEqual(len(blocks), 1)
            self.assertEqual(json.loads(blocks[0]), expected)
            self.assertNotIn("</script>", blocks[0])
        self.assertEqual((self.catalogue, self.equipment), before)

    def test_declared_resources_are_unique_and_precede_their_consumers(self):
        page = self.render()
        declared = (
            "web/pc/ui/report.css",
            "web/pc/ui/report-table.css",
            "web/pc/features/processing/report.css",
            "web/pc/ui/processing-atlas.css",
            "web/pc/ui/device-picker.css",
            "web/pc/ui/view-tabs.css",
            "web/pc/shell/conditions-panel.css",
            "web/pc/ui/plant-acquisition.css",
            "web/pc/features/processing/device-acquisition.css",
            *SCRIPTS,
            "web/pc/ui/semantic-columns.js",
            "web/pc/platform/page-lifecycle.js",
            ".build/pc/browser-runtime/processing-costs.js",
            "web/pc/features/processing/model.js",
            "web/pc/features/processing/state.js",
            "web/pc/features/processing/storage.js",
            "web/pc/ui/column-order.js",
            "web/pc/features/crops/acquisition.js",
            "web/pc/ui/table-sort.js",
            "web/pc/ui/device-picker.js",
            "web/pc/ui/processing-atlas-view.js",
            "web/pc/features/processing/comparison.js",
            "web/pc/features/processing/equipment-view.js",
            "web/pc/features/processing/controls.js",
            "web/pc/features/processing/device-acquisition.js",
        )
        for relative in declared:
            self.assertEqual(
                page.count("/* resource: " + relative + " */"), 1, relative
            )
        matrix_style_paths = (
            "web/pc/ui/report.css",
            "web/pc/ui/report-table.css",
            "web/pc/features/processing/report.css",
            "web/pc/ui/processing-atlas.css",
            "web/pc/ui/device-picker.css",
            "web/pc/ui/view-tabs.css",
            "web/pc/features/processing/device-acquisition.css",
            "web/pc/ui/plant-acquisition.css",
        )
        matrix_style_host = (
            "<style>"
            + "".join(self.source(relative) for relative in matrix_style_paths)
            + "</style>"
        )
        for current_page in (page, self.render(embedded=True)):
            self.assertEqual(
                current_page.count(matrix_style_host),
                1,
                (
                    "Standalone and embedded processing explicitly load one complete "
                    "shared matrix style host"
                ),
            )
        ordered = [
            "web/pc/shell/conditions-panel.css",
            ".build/pc/browser-runtime/professions.js",
            "web/pc/contracts/global-conditions.js",
            "web/pc/shell/conditions-runtime.js",
            "web/pc/shell/conditions-panel.js",
            "web/pc/ui/semantic-columns.js",
            "web/pc/platform/page-lifecycle.js",
            ".build/pc/browser-runtime/processing-costs.js",
            "web/pc/features/processing/model.js",
            "web/pc/features/processing/state.js",
            "web/pc/features/processing/storage.js",
            "web/pc/ui/column-order.js",
            "web/pc/features/crops/acquisition.js",
            "web/pc/ui/table-sort.js",
            "web/pc/ui/device-picker.js",
            "web/pc/ui/processing-atlas-view.js",
            "web/pc/features/processing/comparison.js",
            "web/pc/features/processing/equipment-view.js",
            "web/pc/features/processing/controls.js",
            "web/pc/features/processing/device-acquisition.js",
        ]
        positions = [
            page.index("/* resource: " + relative + " */") for relative in ordered
        ]
        self.assertEqual(positions, sorted(positions))
        self.assertLess(
            page.index(self.registry), page.index("window.GUIDE_CONDITION_CONTEXT=")
        )
        self.assertNotIn("processing-chain-data", page)
        for retired in (
            'id="crop-detail-dialog"',
            "web/pc/features/crops/detail-view.js",
            "web/pc/features/crops/details.css",
            "web/pc/features/processing/crop-details.js",
        ):
            self.assertNotIn(
                retired,
                page,
                "Processing uses common item details without the retired plant-details host",
            )
        self.assertLess(
            page.index("processing-catalogue-data"),
            page.index("/* resource: web/pc/ui/semantic-columns.js */"),
        )
        self.assertLess(
            page.index("/* resource: web/pc/features/crops/acquisition.js */"),
            page.index(self.body),
        )
        self.assertLess(
            page.index(self.body), page.index("/* resource: web/pc/ui/table-sort.js */")
        )

    def test_processing_help_combines_declared_topics_and_reuses_domain_fragments(self):
        for profile in ("vanilla", "modded"):
            processing = processing_help(self.source, profile)
            crop = crop_help(self.source, profile)
            topics = [
                "processing",
                "time",
                "controls",
                "products",
                "fish-processing",
                "smoking",
                "environment",
                "events",
            ]
            self.assertEqual(View(processing).topics, topics)
            self.assertEqual(len(set(View(processing).topics)), len(topics))
            self.assertEqual(
                View(processing).priority_topics,
                ["processing", "products", "fish-processing"],
            )
            self.assertLessEqual(set(View(processing).priority_topics), set(topics))
            for domain, filename in (
                ("animals", "guide-help-animal-products.html"),
                ("fish", "guide-help-fish-smoking.html"),
            ):
                fragment = profile_help(
                    self.source(
                        "pipeline/src/stardew_guide/render/templates/" + filename
                    ),
                    profile,
                )
                self.assertEqual(processing.count(fragment), 1)
                self.assertEqual(
                    domain_help(self.source, domain, profile).count(fragment), 1
                )
            for topic in ("processing", "time", "controls"):
                self.assertEqual(View(crop).topics.count(topic), 1)
            self.assertIn('data-help-topic="planting"', crop)
            self.assertIn("普通机器用1600游戏加工分钟折算1设备天", crop)
            self.assertIn("普通设备用1600游戏加工分钟折算1设备天", processing)
            self.assertIn("6000分钟显示3.8天、3000分钟显示1.9天", processing)
            self.assertIn(
                "作物的综合种植收益还取决于成熟时间、收获次数和种植成本", processing
            )
            self.assertIn("作物 → 种植收益规划", processing)
            self.assertIn("鱼饵制造机", processing)
            self.assertIn("鱼卵按来源鱼种分别列出", processing)
            self.assertNotIn("${", processing)
            self.assertNotIn("${", crop)
            self.assertNotIn("<!--guide-profile:", processing)
            self.assertEqual('class="modded-only"' in processing, profile == "modded")

    def test_unknown_profile_and_incomplete_template_fail(self):
        with self.assertRaisesRegex(ValueError, "profile"):
            self.render(profile="retired")
        for render_help in (crop_help, processing_help):
            with self.assertRaisesRegex(ValueError, "profile"):
                render_help(self.source, "retired")

        def incomplete(relative):
            source = self.source(relative)
            return (
                source.replace("<!--endif:standalone-->", "")
                if relative.endswith("processing-page.html")
                else source
            )

        with self.assertRaisesRegex(ValueError, "template"):
            self.render(source=incomplete)


class CropRenderTests(unittest.TestCase):
    source = staticmethod(ProcessingRenderTests.source)

    def render(self, *, embedded=False, source=None):
        fragment = (
            "<section><header>局部标题</header><nav>${profile} __HELP__</nav></section>"
        )
        inputs = {
            "unlocks": [],
            "methods": {},
            "acquisitions": {},
            "views": {
                "plants": {},
                "memberships": {},
                "honey": {},
                "aging": {},
            },
            "content": {"plants": {}, "items": {}, "machines": {}},
            "transition": {},
            "visiblePlants": [],
        }
        return render_crop_page(
            seasonal=fragment,
            honey='<table id="fixture-honey"></table>',
            aging='<table id="fixture-aging"></table>',
            crop_inputs=inputs,
            profile="modded",
            environment_label="明确环境 ${title}",
            embedded=embedded,
            global_assets="<script>/* global resources */</script>",
            global_controls='<div id="explicit-global-controls"></div>',
            source=source or self.source,
        ), fragment

    def test_layout_and_inert_inputs_have_their_final_hosts(self):
        for embedded in (False, True):
            with self.subTest(embedded=embedded):
                page, supplied = self.render(embedded=embedded)
                self.assertEqual(page.count(supplied), 1)
                self.assertIn("明确环境 ${title}", page)
                self.assertEqual('id="explicit-global-controls"' in page, not embedded)
                self.assertIn('data-app-kind="planting"', page)
                self.assertNotIn('id="growth"', page)
                self.assertNotIn('href="#growth"', page)
                for relative in TABLE_TOOLS:
                    self.assertEqual(page.count("/* resource: " + relative + " */"), 1)
                if not embedded:
                    head = tags(STANDALONE_HEAD, self.source)
                    self.assertEqual(
                        page.count(
                            "<style>"
                            + self.source("web/pc/ui/tokens.css")
                            + "</style>"
                            + head
                        ),
                        1,
                    )
                self.assertEqual('id="guide-data-info"' in page, embedded)
                self.assertEqual('id="crop-data-info"' in page, not embedded)
                unlock = page.index('id="planting-unlock-data"')
                main_end = page.index("</main>")
                if embedded:
                    self.assertGreater(unlock, main_end)
                    self.assertLess(unlock, page.index('id="crop-content-data"'))
                    self.assertEqual(page.count('id="planting-method-data"'), 1)
                    self.assertLess(
                        page.index('id="season-transition-data"'),
                        page.index("/* global resources */"),
                    )
                    self.assertLess(
                        page.index("web/pc/features/crops/workload-columns.js */"),
                        page.index("/* resource: web/pc/ui/table-sort.js */"),
                    )
                else:
                    self.assertGreater(
                        unlock, page.index("/* resource: web/pc/ui/table-sort.js */")
                    )
                    self.assertGreater(
                        page.index('id="crop-content-data"'),
                        page.index('id="planting-method-data"'),
                    )
                    self.assertNotIn('id="season-transition-data"', page)
                self.assertEqual(page.count('id="planting-method-data"'), 1)
                self.assertEqual(page.count('id="crop-content-data"'), 1)
                self.assertLess(
                    page.index('id="crop-content-data"'),
                    page.index("/* resource: web/pc/features/crops/inputs.js */"),
                )
                self.assertLess(
                    page.index(
                        "/* resource: web/pc/features/crops/content-model.js */"
                    ),
                    page.index("/* resource: web/pc/features/crops/inputs.js */"),
                )
                self.assertLess(
                    page.index("/* resource: web/pc/features/crops/inputs.js */"),
                    page.index("/* resource: web/pc/features/crops/content-view.js */"),
                )
                self.assertLess(
                    page.index('id="planting-method-data"'),
                    page.index("/* resource: web/pc/features/crops/runtime.js */"),
                )
                self.assertEqual(page.count('id="crop-view-data"'), 1)
                for relative in (
                    "web/pc/ui/report.css",
                    "web/pc/ui/report-table.css",
                    "web/pc/features/crops/report.css",
                    "web/pc/ui/semantic-columns.js",
                    "web/pc/platform/page-lifecycle.js",
                    ".build/pc/browser-runtime/season-calendar.js",
                    ".build/pc/browser-runtime/planting-model.js",
                    "web/pc/features/crops/runtime.js",
                    "web/pc/features/crops/detail-view.js",
                    "web/pc/features/crops/details.js",
                    "web/pc/features/crops/details.css",
                    "web/pc/features/crops/season-filters.js",
                ):
                    self.assertEqual(
                        page.count("/* resource: " + relative + " */"), 1, relative
                    )
                self.assertLess(
                    page.index(
                        "/* resource: .build/pc/browser-runtime/season-calendar.js */"
                    ),
                    page.index(
                        "/* resource: .build/pc/browser-runtime/planting-model.js */"
                    ),
                )
                self.assertNotIn(
                    "/* resource: web/pc/features/crops/farming-bindings.js */", page
                )
                ordered = (
                    [
                        "runtime.js",
                        "detail-view.js",
                        "details.js",
                        "transition.js",
                        "panels.js",
                        "controls.js",
                    ]
                    if embedded
                    else ["runtime.js", "detail-view.js", "details.js", "controls.js"]
                )
                positions = [
                    page.index("/* resource: web/pc/features/crops/" + name + " */")
                    for name in ordered
                ]
                self.assertEqual(positions, sorted(positions))
                dialog = self.source(
                    "pipeline/src/stardew_guide/render/templates/crop-detail-dialog.html"
                )
                self.assertEqual(
                    page.count(dialog),
                    1,
                    "Both crop layouts consume the one actual detail-dialog template",
                )
                self.assertLess(
                    page.index(dialog),
                    page.index("/* resource: web/pc/features/crops/details.js */"),
                )
                for name in ("transition.js", "panels.js"):
                    self.assertEqual(
                        page.count(
                            "/* resource: web/pc/features/crops/" + name + " */"
                        ),
                        int(embedded),
                    )

    def test_resource_and_body_template_text_are_consumed_once(self):
        def resource(relative):
            return (
                self.source(relative)
                if relative.endswith(".html")
                else "/* ${seasonal} __DATA__ </main> */"
            )

        page, supplied = self.render(source=resource)
        self.assertEqual(page.count(supplied), 1)
        self.assertIn("<script>/* ${seasonal} __DATA__ </main> */</script>", page)


class FishRenderTests(unittest.TestCase):
    source = staticmethod(ProcessingRenderTests.source)

    def test_fish_modes_share_toolbar_resources_and_standalone_head_slot(self):
        for embedded in (False, True):
            with self.subTest(embedded=embedded):
                page = render_fish_page(
                    rows=[],
                    ponds={},
                    sites={},
                    processing={},
                    profile="vanilla",
                    pack_choices=[],
                    catalogue=[],
                    source=self.source,
                    embedded=embedded,
                    global_assets="<script>/* explicit global assets */</script>",
                    global_controls="",
                )["page"]
                for relative in TABLE_TOOLS:
                    self.assertEqual(page.count("/* resource: " + relative + " */"), 1)
                self.assertLess(
                    page.index("/* resource: web/pc/ui/table-toolbar.js */"),
                    page.index("/* explicit global assets */"),
                )
                if not embedded:
                    self.assertEqual(
                        page.count(
                            "<style>"
                            + self.source("web/pc/ui/tokens.css")
                            + "</style>"
                            + tags(STANDALONE_HEAD, self.source)
                        ),
                        1,
                    )
                    self.assertNotIn(
                        "/* resource: web/pc/shell/page-bootstrap.js */", page
                    )


class EmbeddedViewTests(unittest.TestCase):
    source = staticmethod(ProcessingRenderTests.source)

    def render(self, crop=None, fish=None, *, source=None):
        reader = source or self.source
        crop = (
            crop
            if crop is not None
            else {
                "pages": {
                    "planting": (
                        "<html><header>supplied ${head} __DATA__</header><script "
                        'type="application/json">not parsed</script></html>'
                    ),
                    "processing": "<html>supplied processing ${profile}</html>",
                },
            }
        )
        if set(crop) == {"pages"} and all(crop["pages"].values()):
            crop = {
                **crop,
                "assemblies": {
                    kind: PageAssembly(reader).finish(page)["assembly"]
                    for kind, page in crop["pages"].items()
                },
            }
        fish = (
            fish if fish is not None else {"page": "<html>supplied fish ${help}</html>"}
        )
        if set(fish) == {"page"} and fish["page"]:
            fish = {
                **fish,
                "assembly": PageAssembly(reader).finish(fish["page"])["assembly"],
            }
        animals = {
            "provenance": metadata(),
            "sources": ["source ${model} __DATA__"],
            "label": "${ui} __MODEL__ </script>",
        }
        assembly = PageAssembly(reader)
        rendered = render_embedded(
            crop,
            fish,
            reader("pipeline/src/stardew_guide/render/templates/animals.html"),
            animals,
            "modded",
            assembly.source,
            assembly=assembly,
        )
        self.assertEqual(set(rendered), {"pages", "assemblies"})
        self.assertEqual(
            {
                kind: expand_assembly(value)
                for kind, value in rendered["assemblies"].items()
            },
            rendered["pages"],
        )
        return rendered["pages"]

    def test_completed_views_are_consumed_unchanged_and_animal_slots_once(self):
        result = self.render()
        self.assertEqual(set(result), {"planting", "processing", "fish", "animals"})
        self.assertEqual(
            result["planting"],
            (
                "<html><header>supplied ${head} __DATA__</header><script "
                'type="application/json">not parsed</script></html>'
            ),
        )
        self.assertEqual(
            result["processing"], "<html>supplied processing ${profile}</html>"
        )
        self.assertEqual(result["fish"], "<html>supplied fish ${help}</html>")
        page = result["animals"]
        self.assertIn('data-app-kind="animals" data-guide-profile="modded"', page)
        self.assertIn("source ${model} __DATA__", page)
        data = re.search(
            r'<script id="animal-data" type="application/json">(.*?)</script>',
            page,
            re.S,
        )[1]
        self.assertEqual(json.loads(data)["label"], "${ui} __MODEL__ </script>")
        self.assertEqual(page.count('data-role="guide-help"'), 1)
        for path in (
            "web/pc/ui/dialog-dismiss.js",
            "web/pc/platform/report-visibility.js",
            "web/pc/ui/table-toolbar.css",
            "web/pc/shell/conditions-panel.css",
            ".build/pc/browser-runtime/professions.js",
            "web/pc/contracts/global-conditions.js",
            "web/pc/shell/conditions-runtime.js",
            "web/pc/shell/conditions-panel.js",
            "web/pc/ui/device-picker.css",
            "web/pc/ui/device-picker.js",
            "web/pc/ui/semantic-columns.js",
            "web/pc/platform/page-lifecycle.js",
            "web/pc/features/animals/report.css",
            "web/pc/ui/view-tabs.css",
            "web/pc/features/animals/state.js",
            "web/pc/features/animals/storage.js",
            "web/pc/features/animals/view.js",
            "web/pc/ui/guide-help.js",
        ):
            self.assertEqual(page.count("/* resource: " + path + " */"), 1, path)
        self.assertLess(
            page.index("/* resource: web/pc/ui/device-picker.js */"),
            page.index("web/pc/features/animals/view.js */"),
        )
        self.assertEqual(page.count("/* resource: web/pc/shell/page-startup.js */"), 1)
        self.assertLess(
            page.index("/* resource: web/pc/shell/page-startup.js */"),
            page.index("/* resource: web/pc/features/animals/view.js */"),
        )
        self.assertNotIn('window.initGuideHelp("animals")', page)

    def test_animal_style_is_read_explicitly_once_at_its_final_head_slot(self):
        relative = "web/pc/features/animals/report.css"
        actual_style = (WORK / relative).read_text("utf8")
        reads = []

        def source(path):
            reads.append(path)
            return actual_style if path == relative else self.source(path)

        page = self.render(source=source)["animals"]
        self.assertEqual(reads.count(relative), 1)
        tabs_style = "web/pc/ui/view-tabs.css"
        atlas_style = "web/pc/ui/processing-atlas.css"
        self.assertEqual(reads.count(tabs_style), 1)
        self.assertEqual(reads.count(atlas_style), 1)
        host = (
            "<style>"
            + actual_style
            + self.source(tabs_style)
            + self.source(atlas_style)
            + "</style>"
        )
        self.assertEqual(page.count(host), 1)
        self.assertLess(
            page.index("/* resource: web/pc/shell/conditions-panel.js */"),
            page.index(host),
        )
        self.assertLess(page.index(host), page.index("</head>"))
        self.assertNotIn("${animal_style}", page)

    def test_old_or_incomplete_views_do_not_restore_through_a_fallback(self):
        for crop in (
            {"planting": "<html>", "processing": "<html>"},
            {
                "pages": {"planting": "<html>", "processing": "<html>"},
                "assemblies": [],
            },
            {"pages": {"planting": "<html>"}},
            {"pages": {"planting": "", "processing": "<html>"}},
            {
                "pages": {"planting": "<html>", "processing": "<html>"},
                "unexpected": True,
            },
        ):
            with (
                self.subTest(crop=crop),
                self.assertRaisesRegex(ValueError, "crop rendered view"),
            ):
                self.render(crop=crop)
        for fish in (
            {"page": "<html>", "helpSources": ["old"]},
            {"page": None, "assembly": {}},
            {"page": ""},
            {"page": "<html>", "helpSources": []},
        ):
            with (
                self.subTest(fish=fish),
                self.assertRaisesRegex(ValueError, "fish rendered view"),
            ):
                self.render(fish=fish)


class CommonPageDefinitions(unittest.TestCase):
    """Actual templates have one program when their environment facts differ."""

    source = staticmethod(ProcessingRenderTests.source)

    def render_all(self, profile):
        meta = metadata(profile)
        native = "398" if profile == "vanilla" else "303"
        packs = [] if profile == "vanilla" else [{"id": "SVE", "name": "扩展内容"}]
        result = {}
        crop_inputs = {
            "unlocks": [],
            "methods": {"id": native},
            "acquisitions": {},
            "views": {
                "plants": {},
                "memberships": {},
                "honey": {},
                "aging": {},
            },
            "content": {},
            "transition": {},
            "visiblePlants": [],
        }
        crop_assembly = PageAssembly(self.source)
        crop_source = crop_assembly.source
        crop_markup = render_crop_page(
            seasonal="<section>"
            + crop_assembly.parameter(
                "view:planting:spring:seasonal:table",
                '<table data-item="' + native + '"></table>',
                kind="markup",
            )
            + "</section>",
            honey=crop_assembly.parameter(
                "view:planting:honey:table", "<table></table>", kind="markup"
            ),
            aging=crop_assembly.parameter(
                "view:planting:aging:table", "<table></table>", kind="markup"
            ),
            crop_inputs=crop_inputs,
            profile=profile,
            environment_label=profile,
            embedded=True,
            global_assets=global_assets(
                embedded=True,
                profile=profile,
                source=crop_source,
                assembly=crop_assembly,
            ),
            global_controls="",
            source=crop_source,
            assembly=crop_assembly,
        )
        result["planting"] = crop_assembly.finish(crop_markup)

        processing_assembly = PageAssembly(self.source)
        processing_source = processing_assembly.source
        processing_markup = render_page(
            body="<section>"
            + processing_assembly.parameter(
                "view:processing:spring:table",
                '<table data-item="' + native + '"></table>',
                kind="markup",
            )
            + "</section>",
            registry=json_script(
                "priority-record-data", [{"id": native}], assembly=processing_assembly
            ),
            catalogue={},
            equipment={"profile": profile, "devices": []},
            profile=profile,
            embedded=True,
            global_context=context_script(
                embedded=True, profile=profile, assembly=processing_assembly
            ),
            global_controller="\n".join(processing_source(path) for path in SCRIPTS),
            global_controls="",
            cropmeta={},
            source=processing_source,
            assembly=processing_assembly,
        )
        result["processing"] = processing_assembly.finish(processing_markup)

        fish_assembly = PageAssembly(self.source)
        fish_source = fish_assembly.source
        fish_markup = render_fish_page(
            rows=[{"id": native}],
            ponds={},
            sites={},
            processing={
                "profile": profile,
                "inputs": [],
                "devices": [],
                "priceEvents": {},
                "objects": {},
                "equipmentIds": [],
                "machines": {},
                "scope": "Explicit empty fish processing fixture",
            },
            profile=profile,
            pack_choices=[],
            catalogue=packs,
            source=fish_source,
            embedded=True,
            global_assets=global_assets(
                embedded=True,
                profile=profile,
                source=fish_source,
                assembly=fish_assembly,
            ),
            global_controls="",
            assembly=fish_assembly,
        )["page"]
        result["fish"] = fish_assembly.finish(fish_markup)

        animal_assembly = PageAssembly(self.source)
        animal = render_embedded(
            {
                "pages": {
                    kind: result[kind]["html"] for kind in ("planting", "processing")
                },
                "assemblies": {
                    kind: result[kind]["assembly"]
                    for kind in ("planting", "processing")
                },
            },
            {
                "page": result["fish"]["html"],
                "assembly": result["fish"]["assembly"],
            },
            self.source("pipeline/src/stardew_guide/render/templates/animals.html"),
            {"provenance": meta, "sources": [profile], "animals": [{"id": native}]},
            profile,
            animal_assembly.source,
            assembly=animal_assembly,
        )
        result["animals"] = {
            "html": animal["pages"]["animals"],
            "assembly": animal["assemblies"]["animals"],
        }

        cooking_assembly = PageAssembly(self.source)
        cooking_source = cooking_assembly.source
        cooking_markup = render_cooking_page(
            {
                "profile": profile,
                "source": {"native": native},
                "issues": [],
            },
            cooking_source,
            encoded_payload=json.dumps({"id": native}),
            global_assets=global_assets(
                embedded=True,
                profile=profile,
                source=cooking_source,
                assembly=cooking_assembly,
            ),
            assembly=cooking_assembly,
        )
        result["cooking"] = cooking_assembly.finish(cooking_markup)
        combat_assembly = PageAssembly(self.source)
        combat_markup = render_combat_page(
            {
                "profile": profile,
                "sources": [],
                "coverage": {
                    "equipment": {
                        "summary": native,
                        "notes": [],
                        "deferred": [],
                        "notEnabled": [],
                    },
                    "rules": {
                        "summary": native,
                        "limitations": [],
                        "deferred": [],
                        "inactive": [],
                    },
                },
            },
            combat_assembly.source,
            encoded_payload=json.dumps({"id": native}),
            global_assets=global_assets(
                embedded=True,
                profile=profile,
                source=combat_assembly.source,
                assembly=combat_assembly,
            ),
            assembly=combat_assembly,
        )
        result["combat"] = combat_assembly.finish(combat_markup)
        return result

    def test_six_definitions_are_identical_across_distinct_native_environment_inputs(
        self,
    ):
        vanilla, modded = self.render_all("vanilla"), self.render_all("modded")
        self.assertEqual(
            set(vanilla),
            {"planting", "processing", "fish", "animals", "cooking", "combat"},
        )
        for kind in vanilla:
            with self.subTest(kind=kind):
                first, second = vanilla[kind], modded[kind]
                self.assertEqual(
                    first["assembly"]["definition"], second["assembly"]["definition"]
                )
                self.assertEqual(
                    set(first["assembly"]["inputs"]), set(second["assembly"]["inputs"])
                )
                self.assertNotEqual(
                    first["assembly"]["inputs"], second["assembly"]["inputs"]
                )
                self.assertEqual(expand_assembly(first["assembly"]), first["html"])
                self.assertEqual(expand_assembly(second["assembly"]), second["html"])
                self.assertEqual(
                    first["assembly"]["inputs"]["text:profile"]["text"], "vanilla"
                )
                self.assertEqual(
                    second["assembly"]["inputs"]["text:profile"]["text"], "modded"
                )
                self.assertTrue(
                    all(
                        value["kind"] in ("script", "style")
                        for value in first["assembly"]["definition"][
                            "fragments"
                        ].values()
                    )
                )


if __name__ == "__main__":
    unittest.main()
