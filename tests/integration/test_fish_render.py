"""现役鱼类纯渲染器检查，覆盖显式片段、数据、布局和资源顺序。"""

import json
import re
import sys
import unittest
from copy import deepcopy
from html.parser import HTMLParser
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from pipeline.render.fish_page import fragments, render_page

WORK = Path(__file__).resolve().parents[2]


class View(HTMLParser):
    def __init__(self, page):
        super().__init__()
        self.in_main = False
        self.table = None
        self.columns = {}
        self.dialogs = []
        self.tables = []
        self.current_table = None
        self.in_heading = False
        self.feed(page)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "main":
            self.in_main = True
        if tag == "table":
            self.table = attrs.get("id")
            self.columns[self.table] = []
            self.current_table = {"id": self.table, "headings": [], "bodies": []}
            self.tables.append(self.current_table)
        if tag == "th" and self.current_table is not None:
            self.in_heading = True
            self.current_table["headings"].append("")
        if tag == "th" and self.table:
            self.columns[self.table].append(attrs.get("data-column-id"))
        if tag == "tbody" and self.current_table is not None:
            self.current_table["bodies"].append(attrs.get("id"))
        if tag == "dialog":
            self.dialogs.append((attrs["id"], self.in_main))

    def handle_endtag(self, tag):
        if tag == "main":
            self.in_main = False
        if tag == "table":
            self.table = None
            self.current_table = None
        if tag == "th":
            self.in_heading = False

    def handle_data(self, data):
        if self.in_heading and self.current_table is not None:
            self.current_table["headings"][-1] += data


class FishRenderTests(unittest.TestCase):
    def setUp(self):
        self.rows = [
            {
                "id": "explicit-fish",
                "contentPack": "V",
                "pack": "原版",
                "name": "来源 ↕ __PROFILE__ 2026-09-28 </script>",
                "prices": [[0, 1, 2, 3]],
            }
        ]
        self.ponds = {"fish": [], "label": "__COVERAGE__"}
        self.sites = {"sites": [], "label": "来源 ↕ ${profile}"}
        self.processing = {
            "profile": "modded",
            "inputs": [],
            "devices": [],
            "objects": {},
            "priceEvents": {},
            "equipmentIds": [],
            "machines": {},
            "scope": "Explicit empty fish processing fixture",
        }
        self.meta = {
            "checkedAt": "2026-10-02T12:00:00Z",
            "environmentLabel": "${profile} <明确场景>",
            "gameVersion": "1.6.15",
            "scenario": "explicit-fixture",
            "profile": "modded",
            "limitations": [],
            "mods": [],
        }
        self.sources = [
            {
                "name": "原文 <数据>",
                "version": "v1",
                "file": "来源 ↕ __PROFILE__ 2026-09-28",
            }
        ]

    @staticmethod
    def source(relative):
        if relative.endswith(".html"):
            return (WORK / relative).read_text("utf8")
        return "/* explicit resource: " + relative + " */"

    def render(self, profile="modded", embedded=False, source=None):
        return render_page(
            rows=self.rows,
            ponds=self.ponds,
            sites=self.sites,
            processing={**self.processing, "profile": profile},
            profile=profile,
            catalogue=[],
            pack_choices=[
                {"id": "V", "label": "同名来源"},
                {"id": "SVE", "label": "同名来源"},
                {"id": "RSV", "label": '来源 <&" ${profile}'},
            ],
            source=source or self.source,
            embedded=embedded,
            global_assets="<script>/* declared conditions */</script>",
            global_controls="<div data-test-global-controls></div>",
        )

    def test_explicit_columns_dialogs_and_layout(self):
        standalone, embedded = self.render(), self.render(embedded=True)
        expected = {
            "raw-fish-table": [
                "name",
                "pack",
                "habitatSeasonText",
                "habitatTimeText",
                "habitatLocationText",
                "price-normal",
                "price-silver",
                "price-gold",
                "price-iridium",
                "legendary",
            ],
            "smoking-table": [
                "name",
                "quality",
                "pack",
                "habitatSeasonText",
                "habitatTimeText",
                "habitatLocationText",
                "raw",
                "smoked",
                "gain",
            ],
        }
        for rendered in (standalone, embedded):
            parsed = View(rendered["page"])
            for table, columns in expected.items():
                self.assertEqual(parsed.columns[table], columns)
            self.assertEqual(
                parsed.dialogs,
                [
                    ("site-dialog", False),
                    ("pond-dialog", False),
                    ("habitat-dialog", False),
                ],
            )
            self.assertIn('id="season"', rendered["page"])
            self.assertIn('id="smoke-season"', rendered["page"])
            for retired in (
                "fish-detail-dialog",
                "fish-detail-title",
                "fish-detail-prices-body",
                "fish-detail-habitats-body",
                "fish-detail-pond-body",
                "fish-detail-habitats-empty",
                "fish-detail-smoking-title",
                "fish-detail-smoking-note",
                "fish-detail-smoking-body",
            ):
                self.assertNotIn('id="' + retired + '"', rendered["page"])
            for resource in (
                "web/pc/features/items/model.js",
                "web/pc/features/items/view.js",
                "web/pc/features/items/detail.css",
                "web/pc/features/items/client.js",
            ):
                self.assertEqual(
                    rendered["page"].count(self.source(resource)),
                    1,
                    "The shared item detail host is declared exactly once",
                )
            site = next(
                table for table in parsed.tables if table["id"] == "site-detail-table"
            )
            self.assertEqual(
                site["headings"],
                ["鱼类", "季节", "时间", "天气", "获取方式", "附加条件"],
            )
            self.assertEqual(site["bodies"], ["site-detail-body"])
            self.assertEqual(parsed.columns["site-detail-table"], [None] * 6)
            self.assertIn(
                'id="site-detail-empty" role="status" hidden', rendered["page"]
            )
        self.assertIn('id="guide-data-info"', standalone["page"])
        self.assertIn('class="page-links"', standalone["page"])
        self.assertNotIn('id="app-fish-info"', embedded["page"])
        self.assertNotIn('class="page-links"', embedded["page"])
        self.assertNotIn("<header>", embedded["page"])
        self.assertNotIn("data-test-global-controls", embedded["page"])
        self.assertEqual(set(standalone), {"page"})
        self.assertEqual(set(embedded), {"page"})
        for rendered in (standalone, embedded):
            for role in (
                "habitat-source-metadata",
                "source-metadata",
                "pond-source-metadata",
            ):
                self.assertNotIn('data-role="' + role + '"', rendered["page"])
        self.assertIn('id="guide-data-info" data-role="guide-help"', standalone["page"])
        self.assertIn(
            'id="guide-data-info" hidden data-role="guide-help" data-guide-help-domain="fish"',
            embedded["page"],
        )
        for name, value in fragments(self.source).items():
            self.assertTrue(
                value.startswith("<dialog" if name.endswith("Dialog") else "<section")
            )
            self.assertNotIn("${", value)

    def test_payload_text_is_not_a_template_or_business_lookup(self):
        before = deepcopy((self.rows, self.ponds, self.sites, self.meta, self.sources))
        rendered = self.render()["page"]
        for identifier, expected in [
            ("fish-data", self.rows),
            ("pond-data", self.ponds),
            ("fishing-sites-data", self.sites),
        ]:
            payload = re.search(
                r'<script id="'
                + identifier
                + r'" type="application/json">([\s\S]*?)</script>',
                rendered,
            )[1]
            self.assertEqual(json.loads(payload), expected)
            self.assertNotIn("</script>", payload)
        self.assertIn("<title>星露谷鱼类指南 · Mod</title>", rendered)
        self.assertNotIn("source-metadata", rendered)
        self.assertEqual(
            (self.rows, self.ponds, self.sites, self.meta, self.sources), before
        )

    def test_source_catalogue_uses_explicit_ids_with_independent_labels(self):
        page = self.render()["page"]
        catalogue = json.loads(
            re.search(
                r'<script id="fish-source-data" type="application/json">([\s\S]*?)</script>',
                page,
            )[1]
        )
        self.assertEqual(
            catalogue,
            [
                {"id": "V", "label": "同名来源"},
                {"id": "SVE", "label": "同名来源"},
                {"id": "RSV", "label": '来源 <&" ${profile}'},
            ],
        )
        for identifier in (
            "pack",
            "smoke-pack",
            "pond-pack",
            "pond-material-pack",
            "site-pack",
        ):
            self.assertIn('<div id="' + identifier + '"></div>', page)
        for retired in (
            "smoke-profit",
            "pond-material-state",
            "habitat-sources",
            "本机数据出处",
        ):
            self.assertNotIn(retired, page)

    def test_heading_changes_preserve_declared_columns(self):
        def renamed(relative):
            text = self.source(relative)
            return (
                text.replace("来源 ↕", "任意显示标题")
                if relative.endswith(".html")
                else text
            )

        value = self.render(source=renamed)
        self.assertEqual(
            View(value["page"]).columns["raw-fish-table"],
            View(self.render()["page"]).columns["raw-fish-table"],
        )
        self.assertEqual(
            View(value["page"]).columns["smoking-table"],
            View(self.render()["page"]).columns["smoking-table"],
        )

    def test_declared_resource_order_and_profile(self):
        page = self.render()["page"]
        ordered = [
            ".build/pc/browser-runtime/fish-prices.js",
            "ui/device-picker.js",
            "semantic-columns.js",
            "page-lifecycle.js",
            "ui/column-order.js",
            "features/processing/atlas-query.js",
            "ui/processing-atlas-state.js",
            "features/fish/state.js",
            "features/fish/storage.js",
            ".build/pc/browser-runtime/fish-smoking.js",
            ".build/pc/browser-runtime/item-sale-price.js",
            ".build/pc/browser-runtime/fish-pond.js",
            "features/fish/processing-model.js",
            "features/fish/season-query.js",
            ".build/pc/browser-runtime/fish-sites.js",
            "features/fish/sites-presenter.js",
            "features/fish/content-model.js",
            "features/fish/application.js",
            "features/fish/runtime.js",
            "features/fish/content-view.js",
            "web/pc/features/fish/habitats.js",
            "features/fish/details.js",
            "features/fish/prices.js",
            "features/fish/smoking.js",
            "features/fish/ponds.js",
            "web/pc/features/fish/sites-view.js",
            "web/pc/features/fish/columns.js",
            "ui/processing-atlas-view.js",
            "features/fish/processing-view.js",
        ]
        positions = [page.index(path + " */") for path in ordered]
        self.assertEqual(positions, sorted(positions))
        for resource in ordered:
            self.assertEqual(
                page.count(resource + " */"),
                1,
                resource + " must have one declared execution slot",
            )
        self.assertEqual(page.count("features/fish/details.css */"), 1)
        self.assertIn("公牛鳟鱼", self.render()["page"])
        self.assertNotIn("公牛鳟鱼", self.render(profile="vanilla")["page"])
        self.assertNotIn("模组地点表来自", self.render(profile="vanilla")["page"])
        with self.assertRaisesRegex(ValueError, "profile"):
            self.render(profile="obsolete")


if __name__ == "__main__":
    unittest.main()
