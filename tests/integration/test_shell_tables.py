"""Pure shell slots and table contracts reject implicit display-derived data."""

import json
import sys
import tempfile
import unittest
from html.parser import HTMLParser
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.build.handbook_payload import pack_profiles, render_template_groups
from stardew_guide.build.validation import validate
from stardew_guide.render.crop_layout import controls as crop_controls
from stardew_guide.render.crop_layout import production_days
from stardew_guide.render.page_assembly import PageAssembly
from stardew_guide.render.shell_page import render_shell
from stardew_guide.render.tables import table

WORK = Path(__file__).resolve().parents[2]


class ProductionDaysTests(unittest.TestCase):
    def test_exact_calendar_display_without_changing_input(self):
        cases = [
            (list(range(1, 29)), "每日"),
            (list(range(22, 29)), "每月22–28日"),
            (list(range(1, 29, 3)), "每月从1日起，每3天产出"),
            (list(range(2, 29, 2)), "每月从2日起，每2天产出"),
            (list(range(1, 29, 4)), "每月从1日起，每4天产出"),
            (list(range(1, 29, 5)), "每月从1日起，每5天产出"),
            (list(range(5, 29, 5)), "每月从5日起，每5天产出"),
            (list(range(3, 29, 3)), "每月从3日起，每3天产出"),
            ([1, 4, 7], "每月1、4、7日"),
            ([1, 2, 4, 5, 7], "每月1–2、4–5、7日"),
            ([28], "每月28日"),
            ([27, 28], "每月27–28日"),
            ([], "无产出日"),
            ([28, 3, 3], "28、3、3日"),
            ([1, 1, 2], "1、1、2日"),
        ]
        for dates, expected in cases:
            before = list(dates)
            with self.subTest(dates=dates):
                self.assertEqual(production_days(dates), expected)
                self.assertEqual(dates, before)
        for invalid in (None, (), [0], [29], [True], [1.5], ["1"]):
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                production_days(invalid)

    def test_explanation_belongs_to_each_relevant_table(self):
        for role in ("woody",):
            markup = crop_controls(role)
            self.assertEqual(markup.count("产出日按月内日期显示。"), 1)
            self.assertNotIn("n≥0", markup)
            self.assertNotIn("28", markup)
            self.assertIn('</div><p class="crop-production-note">', markup)
        self.assertNotIn("crop-production-note", crop_controls("seasonal"))


class Cells(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.headers, self.cells, self.rows = [], [], []
        self.feed(source)

    def handle_starttag(self, tag, attrs):
        if tag == "th":
            self.headers.append(dict(attrs))
        elif tag == "td":
            self.cells.append(dict(attrs))
        elif tag == "tr" and dict(attrs):
            self.rows.append(dict(attrs))


class ShellTests(unittest.TestCase):
    @staticmethod
    def values():
        return dict(
            module_icons={
                key: "data:image/png;base64,Zml4dHVyZQ=="
                for key in (
                    "crops",
                    "processing",
                    "fish",
                    "animals",
                    "cooking",
                    "combat",
                )
            },
            manifest={
                "pieces": {"fixture": "${scripts} __SCRIPT__ <source>"},
                "definitions": {},
                "profiles": {},
            },
            catalogue={"profiles": {"vanilla": [], "modded": []}},
            initial_page_templates='<template id="first">${page_templates} __PAGE_TEMPLATES__</template>',
            page_templates='<template id="last">${initial_page_templates} __INITIAL_PAGE_TEMPLATES__</template>',
            global_controls='<input value="${payload} __PAYLOAD__">',
            theme_style=':root{--literal:"${base_style}"}',
            base_style='p::before{content:"${global_style} __GLOBAL_STYLE__"}',
            global_style='p::before{content:"${scripts} __SCRIPT__"}',
            layout_style='aside::after{content:"${base_style} ${layout_style}"}',
            scripts="const literal = `${global_controls} __GLOBAL_CONTROLS__`;",
        )

    def test_slots_are_filled_once_and_keep_literal_source(self):
        values = self.values()
        result = render_shell(
            template="${base_style}\n${global_style}\n${layout_style}\n${global_controls}\n${payload}\n"
            "${initial_page_templates}\n${scripts}\n${page_templates}",
            **values,
        )
        pieces = result.split("\n")
        self.assertEqual(
            pieces[:4],
            [
                values[name]
                for name in (
                    "base_style",
                    "global_style",
                    "layout_style",
                    "global_controls",
                )
            ],
        )
        self.assertEqual(json.loads(pieces[4]), values["manifest"])
        self.assertNotIn("<source>", pieces[4])
        self.assertIn("\\u003csource>", pieces[4])
        self.assertEqual(
            pieces[5:],
            [
                values["initial_page_templates"],
                values["scripts"],
                values["page_templates"],
            ],
        )

    def test_real_template_keeps_declared_host_and_controller_order(self):
        values = self.values()
        template = (
            WORK / "pipeline/src/stardew_guide/render/templates/unified-shell.html"
        ).read_text("utf8")
        result = render_shell(template=template, **values)
        self.assertLess(
            result.index(values["base_style"]), result.index(values["global_style"])
        )
        self.assertLess(
            result.index(values["global_style"]), result.index(values["layout_style"])
        )
        self.assertLess(
            result.index(values["initial_page_templates"]),
            result.index('<script id="app-script">'),
        )
        self.assertLess(
            result.index('<script id="app-script">'),
            result.index(values["page_templates"]),
        )
        self.assertLess(
            result.index(values["theme_style"]), result.index(values["base_style"])
        )
        for field in (
            "global_controls",
            "theme_style",
            "base_style",
            "global_style",
            "layout_style",
            "initial_page_templates",
            "page_templates",
            "scripts",
        ):
            self.assertEqual(result.count(values[field]), 1, field)

    def test_seven_entries_keep_six_native_pages_and_accessible_names(self):
        values = self.values()
        template = (
            WORK / "pipeline/src/stardew_guide/render/templates/unified-shell.html"
        ).read_text("utf8")
        result = render_shell(template=template, **values)

        class ModuleNodes(HTMLParser):
            def __init__(self, markup):
                super().__init__()
                self.navigation, self.cards = [], []
                self.feed(markup)

            def handle_starttag(self, tag, attrs):
                values = dict(attrs)
                if tag == "button" and "data-domain" in values:
                    self.navigation.append(values)
                if tag == "button" and "data-home-domain" in values:
                    self.cards.append(values)

        nodes = ModuleNodes(result)
        ids = [
            "catalogue",
            "crops",
            "processing",
            "fish",
            "animals",
            "cooking",
            "combat",
        ]
        names = ["综合图鉴", "作物", "加工", "鱼类", "动物", "料理", "战斗"]
        self.assertEqual([node["data-domain"] for node in nodes.navigation], ids)
        self.assertEqual([node["data-home-domain"] for node in nodes.cards], ids)
        self.assertEqual([node["aria-label"] for node in nodes.navigation], names)
        self.assertEqual([node["aria-label"] for node in nodes.cards], names)
        self.assertEqual(nodes.navigation[2]["title"], "加工 · 小桶")
        self.assertEqual(result.count("app-catalogue-icon"), 2)
        self.assertEqual(result.count('<img class="app-module-icon"'), 12)
        self.assertTrue(
            all(
                node["data-load-state"] == "waiting" and "disabled" not in node
                for node in nodes.cards
            )
        )
        self.assertIn("已就绪 0 / 7", result)

    def test_module_icons_require_exact_current_set(self):
        for change in ("missing", "unknown"):
            values = self.values()
            if change == "missing":
                values["module_icons"].pop("processing")
            else:
                values["module_icons"]["unregistered"] = (
                    "data:image/png;base64,Zml4dHVyZQ=="
                )
            with self.subTest(change=change), self.assertRaises(ValueError):
                render_shell(template="${module_navigation}${module_cards}", **values)

    def test_unknown_template_slot_is_an_error(self):
        with self.assertRaises(KeyError):
            render_shell(template="${unregistered_slot}", **self.values())

    def test_delivery_validation_accepts_literal_tokens_in_actual_page_carriers(self):
        literal = "__DATA__ __MODEL__ __UI__ __SCRIPT__ __PAYLOAD__ __GLOBAL_STYLE__ __GLOBAL_CONTROLS__ ${scripts}"
        catalogue = [{"id": "pack" + str(index)} for index in range(9)]
        profiles = {}
        for name, fish_count, animal_count in (
            ("vanilla", 71, 14),
            ("modded", 155, 21),
        ):
            pages, assemblies = {}, {}
            for kind in (
                "planting",
                "processing",
                "fish",
                "animals",
                "cooking",
                "combat",
            ):
                identifier, data = (
                    ("fish-data", [{"label": literal}] * fish_count)
                    if kind == "fish"
                    else (
                        (
                            "animal-data",
                            {"animals": [{"label": literal}] * animal_count},
                        )
                        if kind == "animals"
                        else ("explicit-data", {"literal": literal})
                    )
                )
                row_source = (
                    (
                        '<script id="priority-row-sources" type="text/plain"><tr><td>'
                        + literal
                        + "</td></tr></script>"
                    )
                    if kind == "processing"
                    else ""
                )
                assembly = PageAssembly(
                    lambda path: 'const current="stardew-ready ' + literal + '";'
                )
                script = assembly.source("web/pc/fixture.js")
                value = assembly.parameter(
                    "data:" + identifier, json.dumps(data), kind="data"
                )
                rendered = assembly.finish(
                    "<!doctype html><html><head><script>"
                    + script
                    + "</script></head><body><p>"
                    + literal
                    + '</p><script id="'
                    + identifier
                    + '" type="application/json">'
                    + value
                    + "</script>"
                    + row_source
                    + "</body></html>"
                )
                pages[kind], assemblies[kind] = rendered["html"], rendered["assembly"]
            profiles[name] = {
                "pages": pages,
                "assemblies": assemblies,
                "contentPacks": catalogue,
                "provenance": {"personalSaveRequired": False},
            }
        initial, remaining = render_template_groups(profiles)
        source = render_shell(
            module_icons=self.values()["module_icons"],
            template=(
                WORK / "pipeline/src/stardew_guide/render/templates/unified-shell.html"
            ).read_text("utf8"),
            manifest=pack_profiles(profiles),
            catalogue=self.values()["catalogue"],
            initial_page_templates=initial,
            page_templates=remaining,
            global_controls="<p>" + literal + "</p>",
            global_style="/* " + literal + " */",
            theme_style="/* theme " + literal + " */",
            base_style="/* base " + literal + " */",
            layout_style="/* layout " + literal + " */",
            scripts='const shellLiteral="' + literal + '";',
        )
        fixture_root = WORK / ".build/tests/shell-table"
        fixture_root.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(
            prefix="validation-", dir=fixture_root
        ) as temporary:
            with (
                patch(
                    "stardew_guide.build.validation.shutil.which",
                    return_value="node-fixture",
                ),
                patch(
                    "stardew_guide.build.validation.subprocess.run",
                    return_value=SimpleNamespace(returncode=0, stderr=""),
                ) as node,
            ):
                result = validate(
                    profiles, source, Path(temporary), self.values()["catalogue"]
                )
        self.assertEqual(result["pages"], 12)
        self.assertEqual(result["commonPageDefinitions"], 6)
        self.assertEqual(
            result["literalTemplates"], len(pack_profiles(profiles)["pieces"])
        )
        self.assertTrue(result["originalPageBytesPreserved"])
        self.assertEqual(result["literalProcessingRowSources"], 2)
        self.assertEqual(
            result["uniqueScripts"],
            2,
            "Raw row markup must not be checked as executable JavaScript",
        )
        self.assertGreater(node.call_count, 1)


class TableTests(unittest.TestCase):
    @staticmethod
    def options():
        return dict(
            column_ids=["name", "price"],
            column_kinds=["text", "number"],
            column_units=[None, "g/item"],
            column_widths=[220, 140],
            fixed_column="name",
            plant_ids=["stable:plant"],
            planting_role="explicit",
            default_sort=("price", "descending"),
            sort_values=[["raw identity", -12.5]],
        )

    def test_raw_values_override_all_visible_and_annotated_values(self):
        class Display(str):
            sort_text = "7777"

        result = table(
            ["原料", "收益"], [[Display("<b>9999</b>"), "9,999g"]], **self.options()
        )
        parsed = Cells(result)
        self.assertEqual(
            [cell["data-sort-value"] for cell in parsed.cells],
            ["raw identity", "-12.5"],
        )
        self.assertIn("<b>9999</b>", result)
        self.assertIn(">9,999g</td>", result)
        self.assertEqual(parsed.rows, [{"data-plant-id": "stable:plant"}])

    def test_semantic_kinds_follow_ids_and_explicit_contract_after_renaming(self):
        options = self.options()
        result = table(["99净利g", "作物"], [["<em>名字</em>", "—"]], **options)
        parsed = Cells(result)
        self.assertEqual(
            [header["data-sort-kind"] for header in parsed.headers], ["text", "number"]
        )
        self.assertEqual(
            [header["data-column-kind"] for header in parsed.headers],
            ["text", "number"],
        )
        self.assertEqual(
            [header["data-column-id"] for header in parsed.headers], ["name", "price"]
        )
        self.assertEqual(parsed.headers[0]["data-column-fixed"], "true")
        self.assertEqual(parsed.headers[1]["data-column-unit"], "g/item")

    def test_null_and_zero_are_distinct_and_text_is_escaped_without_parsing(self):
        result = table(
            ["A", "B", "C"],
            [["100", "—", "display"]],
            column_kinds=["number", "number", "text"],
            column_widths=[80, 80, 100],
            sort_values=[[None, 0, '<b>2 & "raw"</b>']],
        )
        self.assertEqual(
            [cell["data-sort-value"] for cell in Cells(result).cells],
            ["", "0", '<b>2 & "raw"</b>'],
        )

    def test_deferred_rows_retain_full_explicit_identity(self):
        body = []
        options = self.options()
        options.update(
            source_plant_ids=["stable:source"],
            applicable_seasons=[["spring", "fall"]],
            entity_ids=["stable:route"],
            deferred_rows_sink=body,
        )
        page = table(["A", "B"], [["原文", "格式化"]], **options)
        self.assertIn("<tbody></tbody>", page)
        self.assertEqual(len(body), 1)
        attrs = Cells(body[0]).rows[0]
        self.assertEqual(attrs["data-plant-id"], "stable:plant")
        self.assertEqual(attrs["data-source-planting-id"], "stable:source")
        self.assertEqual(
            json.loads(attrs["data-applicable-seasons"]), ["spring", "fall"]
        )
        self.assertEqual(attrs["data-entity-id"], "stable:route")
        self.assertEqual(
            [cell["data-sort-value"] for cell in Cells(body[0]).cells],
            ["raw identity", "-12.5"],
        )

    def test_deferred_sink_keeps_each_row_separate_and_markup_unchanged(self):
        rows = [["春😀", "1"], ["夏", "2"]]
        options = {
            "sort_values": [["spring", 1], ["summer", 2]],
            "column_kinds": ["text", "number"],
            "column_widths": [100, 100],
        }
        sources = []
        deferred = table(["名字", "金额"], rows, deferred_rows_sink=sources, **options)
        rendered = table(["名字", "金额"], rows, **options)
        self.assertEqual(len(sources), 2)
        self.assertTrue(
            all(
                source.startswith("<tr>") and source.count("<tr>") == 1
                for source in sources
            )
        )
        self.assertIn("<tbody></tbody>", deferred)
        self.assertEqual(
            deferred.replace(
                "<tbody></tbody>", "<tbody>" + "".join(sources) + "</tbody>"
            ),
            rendered,
        )

    def test_raw_and_kind_arguments_are_required_even_for_empty_tables(self):
        for options in (
            {},
            {"sort_values": []},
            {"column_kinds": ["text"]},
            {"sort_values": [], "column_kinds": ["text"]},
            {"sort_values": [], "column_widths": [100]},
            {"column_kinds": ["text"], "column_widths": [100]},
        ):
            with self.subTest(options=options), self.assertRaises(TypeError):
                table(["A"], [], **options)
        result = table(
            ["A"], [], sort_values=[], column_kinds=["text"], column_widths=[100]
        )
        self.assertIn("<tbody></tbody>", result)

    def test_invalid_explicit_shapes_cannot_fall_back_to_display(self):
        cases = [
            dict(sort_values=None),
            dict(sort_values=[]),
            dict(sort_values=[["missing"]]),
            dict(column_kinds=None),
            dict(column_kinds=["number"]),
            dict(column_kinds=["text", "currency"]),
            dict(column_ids=["same", "same"]),
            dict(column_widths=[220]),
            dict(column_widths=None),
            dict(column_widths=[True, 140]),
            dict(column_widths=[float("nan"), 140]),
            dict(column_widths=[float("inf"), 140]),
            dict(column_alignments=["text"]),
            dict(column_alignments=["text", "guess"]),
            dict(applicable_seasons=[["unknown-season"]]),
        ]
        for change in cases:
            options = {**self.options(), **change}
            with self.subTest(change=change), self.assertRaises(ValueError):
                table(["A", "B"], [["123", "<span>456</span>"]], **options)


if __name__ == "__main__":
    unittest.main()
