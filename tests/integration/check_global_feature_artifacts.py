"""Check retired features and retained interfaces in actual generated artifacts.

Inputs are the selected handbook, its two base sets of independent reports, and
explicit current source files. Current plaintext handbook pages are reconstructed before
checking their full markup and scripts. No DOM/source override is used.
"""

from __future__ import annotations

import argparse
import html
import json
import re
import sys
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
# Disable bytecode writes before importing local modules in standalone checks.
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT / "pipeline/src"))
sys.path.insert(0, str(ROOT / "tests/helpers"))
from handbook_content import (  # noqa: E402
    compare_handbooks,
    decode_handbook,
    normalize_page,
    read_bound_handbook,
)
from processing_records import expand_route_rows, route_bodies  # noqa: E402
from stardew_guide.build.inputs import PC_FORMAL_ROOT  # noqa: E402

SCENARIOS = ("vanilla", "modded")
KINDS = ("planting", "processing", "fish", "animals")
PAGE_KINDS = (*KINDS, "cooking", "combat")
REPORTS = {
    "planting": "星露谷Mod收益全表.html",
    "processing": "星露谷四季加工优先级.html",
    "fish": "星露谷Mod鱼类价格.html",
}
COMMON_SCRIPTS = (
    ".build/pc/browser-runtime/professions.js",
    "web/pc/contracts/global-conditions.js",
    "web/pc/shell/conditions-runtime.js",
)
PANEL_SCRIPT = "web/pc/shell/conditions-panel.js"
RETIRED_FILES = (
    "fish_pond_ui.py",
    "woody-acquisition.js",
    "woody-acquisition.css",
    "planting_details_lazy.py",
    "planting-details-lazy.js",
    "test_planting_details_lazy.py",
    "check-recipe-batching.cjs",
    "planting-comparison.js",
    "check-independent-machines.cjs",
    "current_report.py",
    "fish-events.js",
    "web/pc/shell/settings-transfer.js",
    "pipeline/src/stardew_guide/render/templates/settings-migration.html",
    "tools/export_settings_migration.py",
    "tests/integration/test_settings_migration_export.py",
    "tests/integration/check-settings-transfer.cjs",
    "tests/browser/p0-settings-transfer.cjs",
)
RETIRED_MARKERS = (
    "woody-acquisition-data",
    "woody-acquisition-dialog",
    "woody-acquisition-link",
    "planting-detail-payload",
    "data-planting-detail-template",
    "planting-details-lazy.js",
    "planting_details_lazy",
    "GuideSettingsTransfer",
    "settings-transfer.js",
    "settings-migration.html",
    "export_settings_migration",
    "stardew-guide-settings",
    "season-top-default",
    "app-settings-open",
    "app-settings-dialog",
    "getFishCoalCost",
    "stardew-fish-domain-coal-v2",
    "plant-acquisition-notes",
    "plant-acquisition-note",
    "plant-acquisition-context-note",
    "resetNotes",
)
RETIRED_IDS = {
    "planting": {"detail", "itemSearch", "openVisible", "planting-detail-payload"},
    "processing": set(),
    "fish": {
        "profession",
        "rivera-secret",
        "smoke-profession",
        "smoke-artisan",
        "smoke-rivera",
        "pond-cracker",
        "pond-artisan",
        "pond-material-cracker",
        "site-profession",
        "site-artisan",
        "site-rivera",
        "site-events",
        "pond-kind",
        "pond-material-owned",
        "current",
        "smoke-current",
        "smoke-coal",
        "smoke-coal-custom",
        "smoke-coal-custom-wrap",
        "smoke-coal-error",
    },
    "animals": {
        "artisan",
        "rancher",
        "coopmaster",
        "shepherd",
        "gatherer",
        "botanist",
        "artifact",
        "cracker",
        "gemologist",
        "coal",
        "hayPrice",
        "luck",
    },
}
RETIRED_PRESENTATION_IDS = {
    "app-counts",
    "season-guide",
    "count",
    "smoke-count",
    "pond-count",
    "pond-material-count",
    "pond-save",
    "site-count",
    "site-conditions-summary",
    "animal-count",
    "product-count",
    "habitat-count",
    "fish-detail-dialog",
    "fish-detail-title",
    "fish-detail-prices-body",
    "fish-detail-habitats-body",
    "fish-detail-pond-body",
    "fish-detail-habitats-empty",
}
RETIRED_PRESENTATION_CLASSES = {
    "guide-help-entry",
    "guide-help-count",
    "planting-row-count",
    "priority-count",
    "processing-comparison-count",
    "table-toolbar-count",
    "pond-card",
    "pond-purpose",
}
HELP_TOPICS = {
    "planting": {
        "environment",
        "events",
        "planting",
        "processing",
        "acquisition",
        "time",
        "transition",
        "woody",
        "year",
        "honey",
        "aging",
        "controls",
    },
    "processing": {
        "processing",
        "time",
        "controls",
        "products",
        "fish-processing",
        "smoking",
        "environment",
        "events",
    },
    "fish": {"environment", "events", "prices", "sites", "smoking", "ponds"},
    "animals": {"environment", "events", "farming", "products", "slime"},
}
HIDDEN_PURPOSES = {
    "guide-data-info": "数据说明由帮助路由激活",
    "empty": "鱼类筛选没有结果时显示",
    "smoke-empty": "熏鱼筛选没有结果时显示",
    "pond-empty": "鱼塘经济筛选没有结果时显示",
    "pond-material-empty": "鱼塘材料筛选没有结果时显示",
    "pond-material-item-popup": "ui/search-choice.js管理鱼塘目标材料的实时匹配单选候选面板，点击输入框展开、关闭选择后隐藏",
    "pond-material-item-empty": "ui/search-choice.js在鱼塘目标材料的当前输入没有匹配候选时显示提示",
    "animal-empty": "动物饲养筛选没有结果时显示",
    "product-empty": "动物产物筛选没有结果时显示",
    "habitat-empty": "鱼类详情没有符合季节等条件的钓点时显示",
    "site-detail-empty": "features/fish/sites-view.js按全部季节地点捕获事实的详情搜索结果显示空状态；与主表经济查询分离",
    "site-status": "钓点时间范围非法或筛选无结果时显示有效状态",
    "pond-materials-panel": "鱼塘经济与材料视图互相切换",
    "fishing-sites": "钓点路由激活后显示",
    "animal-products": "动物产物加工路由激活后显示",
    "animal-catalogue": "features/animals/view.js的show(view)在catalogue路由显示独立加工图鉴，沿同一动物页面生命周期刷新和停用",
    "equipment-empty": "features/processing/equipment-view.js在设备来源与搜索无结果时显示空状态",
    "product-controls": "features/animals/view.js的show(view)仅在products路由显示产物加工搜索；属于共享animal-toolbar的子视图控件",
    "products-source-picker": "features/animals/view.js先以完整原料来源目录创建并replaceWith来源多选，再由show(view)仅在products路由显示",
    "product-quality-label": "features/animals/view.js的show(view)仅在products路由显示原料品质条件",
    "slime-empty": "features/animals/view.js的slime(s)在来源和简单搜索筛选史莱姆蛋后无结果时显示",
    "animal-slime": "史莱姆养殖路由激活后显示",
    "animal-info": "动物说明路由激活后显示",
    "app-mod-pending": "游戏环境内容有待应用的变更时显示",
    "app-storage-status": "存储不可写时提示当前条件未保存",
    "app-load-retry": "页面装载失败时提供重试",
}
VOID = {
    "area",
    "base",
    "br",
    "col",
    "embed",
    "hr",
    "img",
    "input",
    "link",
    "meta",
    "param",
    "source",
    "track",
    "wbr",
}


class Markup(HTMLParser):
    def __init__(self, source):
        super().__init__(convert_charrefs=True)
        self.source = source
        self.line_offsets = [0]
        for line in source.splitlines(keepends=True):
            self.line_offsets.append(self.line_offsets[-1] + len(line))
        self.nodes, self.stack, self.summaries, self.tables = [], [], [], []
        self.feed(source)
        self.close()

    def absolute_offset(self):
        line, column = self.getpos()
        return self.line_offsets[line - 1] + column

    def handle_starttag(self, tag, attrs):
        node = {
            "tag": tag,
            "attrs": dict(attrs),
            "parent": self.stack[-1]["tag"] if self.stack else None,
            "parentId": self.stack[-1]["attrs"].get("id") if self.stack else None,
            "parentHelpTopic": self.stack[-1]["attrs"].get("data-help-topic")
            if self.stack
            else None,
            "parentClasses": self.stack[-1]["attrs"].get("class", "").split()
            if self.stack
            else [],
            "ancestorTags": [parent["tag"] for parent in self.stack],
            "position": self.getpos(),
            "offset": self.absolute_offset(),
            "text": [],
        }
        self.nodes.append(node)
        if tag not in VOID:
            self.stack.append(node)

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VOID:
            self.handle_endtag(tag)

    def handle_data(self, value):
        for node in self.stack:
            if node["tag"] == "summary":
                node["text"].append(value)

    def handle_endtag(self, tag):
        index = next(
            (
                n
                for n in range(len(self.stack) - 1, -1, -1)
                if self.stack[n]["tag"] == tag
            ),
            None,
        )
        if index is None:
            return
        node = self.stack[index]
        if tag == "summary":
            self.summaries.append("".join(node["text"]).strip())
        if tag == "table":
            end = self.source.find(">", self.absolute_offset()) + 1
            self.tables.append(
                {
                    "offset": node["offset"],
                    "id": node["attrs"].get("id"),
                    "html": self.source[node["offset"] : end],
                }
            )
        self.stack[index:] = []


def presentation_failures(parsed):
    """Retired displays must be absent, including currently inactive sections."""
    failures = []
    for node in parsed.nodes:
        attrs = node["attrs"]
        if attrs.get("id") in RETIRED_PRESENTATION_IDS:
            failures.append("retired presentation element remains: " + attrs["id"])
        for name in RETIRED_PRESENTATION_CLASSES & set(attrs.get("class", "").split()):
            failures.append("retired presentation class remains: " + name)
        if "data-help-target" in attrs or "data-help-domain" in attrs:
            failures.append("retired per-page help entry attributes remain")
        if (
            node["tag"] == "h2"
            and node["parent"] == "section"
            and "main" in node["ancestorTags"]
        ):
            failures.append(
                "redundant section heading remains: " + str(node["parentId"])
            )
        if node["tag"] == "h3" and "season-transition" in node["parentClasses"]:
            failures.append("redundant season transition heading remains")
    return failures


def project_processing_net_column(source):
    """Only the explicitly changed processing column; all other cells stay exact."""
    if not isinstance(source, str) or not (
        "priority-record" in source or re.search(r"加工(?:售价|净回款)g/原料", source)
    ):
        return source

    def row(match):
        cells = list(re.finditer(r"<(?:th|td)\b[^>]*>.*?</(?:th|td)>", match[0], re.S))
        if len(cells) != 12:
            return match[0]
        cell = cells[3]
        return (
            match[0][: cell.start()]
            + '<cell data-declared-change="processing-net-return"></cell>'
            + match[0][cell.end() :]
        )

    return re.sub(r"<tr\b[^>]*>.*?</tr>", row, source, flags=re.S)


def project_b7(value):
    """Only newly declared structured fields and explicit binding attributes."""
    if isinstance(value, dict):
        return {
            key: project_b7(item)
            for key, item in value.items()
            if key
            not in {
                "coalUnits",
                "coalReferencePrice",
                "plantingMetadata",
                "applyDailyLuck",
            }
        }
    if isinstance(value, (list, tuple)):
        return [project_b7(item) for item in value]
    if isinstance(value, str):
        return project_processing_net_column(
            re.sub(r' data-coal-(?:units|reference-price)="[^"]*"', "", value)
        )
    return value


def project_b7_block(value):
    return project_b7(json.loads(value)) if value is not None else None


def acquisition_details_audit(source, registry, *, require_literal_cells=True):
    """Audit the current source-only cells and canonical complete note facts."""
    assert registry and all(isinstance(seed, str) and seed for seed in registry)
    counts = {
        "entries": len(registry),
        "cells": 0,
        "noteFacts": 0,
        "inlineOnlyFacts": 0,
    }
    for seed, entry in registry.items():
        assert isinstance(entry, dict) and isinstance(entry.get("summary"), str), (
            seed,
            "missing source summary",
        )
        for field in ("notes", "plantingNotes", "inlineNotes"):
            assert isinstance(entry.get(field), list) and all(
                isinstance(note, str) for note in entry[field]
            ), (seed, field)
        full = set(entry["notes"] + entry["plantingNotes"])
        counts["noteFacts"] += len(
            set(entry["notes"] + entry["plantingNotes"] + entry["inlineNotes"])
        )
        counts["inlineOnlyFacts"] += len(set(entry["inlineNotes"]) - full)
    for body in re.findall(
        r'<div class="plant-acquisition-cell">(.*?)</div>', source, re.S
    ):
        nodes = Markup(body).nodes
        assert len(nodes) == 1 and nodes[0]["tag"] == "button", (
            "Acquisition cell must contain only its source button"
        )
        attrs = nodes[0]["attrs"]
        seed = attrs.get("data-seed")
        assert seed in registry, (
            "Acquisition source needs a native registry identity: " + str(seed)
        )
        assert (
            attrs.get("type") == "button"
            and attrs.get("class") == "plant-acquisition-link"
        ), seed
        button = re.fullmatch(r"<button\b[^>]*>(.*?)</button>", body, re.S)
        assert button and html.unescape(button[1]) == registry[seed]["summary"], (
            seed,
            "source summary changed",
        )
        counts["cells"] += 1
    if require_literal_cells:
        assert counts["cells"] > 0, "Retained source acquisition cells missing"
    return counts


def processing_matrix_acquisition_audit(source, registry, data_blocks):
    """Routes retire acquisition cells; the matrix retains its actual input/wiring."""
    counts = acquisition_details_audit(source, registry, require_literal_cells=False)
    assert counts["cells"] == 0, (
        "Processing routes must not retain literal acquisition cells"
    )
    sections = re.findall(
        r'<section\b[^>]*id="(priority-(?:spring|summer|fall|winter|all))"[^>]*>(.*?)</section>',
        source,
        re.S,
    )
    assert {identity for identity, _ in sections} == {
        "priority-" + season for season in ("spring", "summer", "fall", "winter", "all")
    } and len(sections) == 5
    for identity, markup in sections:
        cells = [node for node in Markup(markup).nodes if node["tag"] in {"th", "td"}]
        assert cells and not any(
            node["attrs"].get("data-column-id") == "acquisition" for node in cells
        ), identity + ": retired route acquisition column remains"
        assert any(
            node["tag"] == "th" and node["attrs"].get("data-column-id") == "source"
            for node in cells
        ), identity + ": explicit source column missing"
    records = json.loads(data_blocks["priority-record-data"])
    seeds = {record["plantingId"] for record in records}
    assert records and seeds <= registry.keys(), (
        "Dynamic matrix acquisition needs complete ID-linked input facts"
    )
    code = "\n".join(re.findall(r"<script\b[^>]*>(.*?)</script>", source, re.S))
    assert re.search(
        r"""acquisitions:\s*read\(\s*["']plant-acquisition-data["']\s*\)""",
        code,
    ), "Acquisition carrier has no current effective-input consumer"
    assert re.search(
        r"const acquisition\s*=\s*plantAcquisition\[data\.plantingId\];\s*group\s*=",
        code,
    ) and re.search(
        r"acquisition,\s*sourceText:\s*\[\s*acquisition\.summary,\s*"
        r"\.\.\.acquisition\.inlineNotes,?\s*\]",
        code,
    ), "Matrix groups must retain native planting-linked acquisition facts"
    matrix = re.search(
        r"function matrixColumns\(data\)\s*\{(.*?)function normalize\(", code, re.S
    )
    assert matrix and re.search(
        r"""\{\s*id:\s*["']acquisition["'][^{}]*"""
        r"getValue:\s*\(row\)\s*=>\s*row\.sourceText",
        matrix[1],
    ), "Dynamic matrix acquisition column/getter missing"
    route_fields = re.search(r"const routeFields\s*=\s*(.*?);", code, re.S)
    assert route_fields and not re.search(
        r"""\[\s*['"]acquisition['"]\s*,""", route_fields[1]
    ), "Retired route acquisition remains in the settings schema"
    assert re.search(
        r"""else if\s*\(definition\.id\s*===\s*["']acquisition["']\).*?"""
        r"GuidePlantAcquisition\.createCell\(\s*group\.plantingId,\s*group\.acquisition,",
        code,
        re.S,
    ), "Dynamic matrix acquisition has no real source-cell rendering branch"
    assert (
        re.search(r"window\.GuidePlantAcquisition\s*=\s*Object\.freeze", code)
        and "facts.acquisitions" in code
        and "button.dataset.seed" in code
    ), "Shared acquisition details provider/identity connection missing"
    counts["matrixDynamicAcquisition"] = {
        "routeSectionsWithoutAcquisition": len(sections),
        "nativeInputRecords": len(records),
        "nativePlantingIds": len(seeds),
        "completeRegistry": True,
        "columnGetterAndControllerWiring": True,
    }
    return counts


def compare_seed_value_tables(baseline, baseline_build_root, candidate):
    """Compare every unchanged cell; separately check declared merged sources.

    Changed seed expenses and their profit cells are validated by the independent
    seed-value artifact check. This projection never discards whole tables or
    admits changes to buyable crops, growth, yields, routes, or woody returns.
    """
    sys.path.insert(0, str(ROOT / "pipeline/src"))
    from processing_records import expand_route_rows

    old_source, before = read_bound_handbook(baseline, baseline_build_root)
    after = decode_handbook(candidate)
    failures, pages = [], []
    allowed_blocks = {
        "plant-acquisition-data",
        "woody-acquisition-data",
        "planting-method-data",
        "planting-unlock-data",
        "crop-content-data",
        "season-transition-data",
        "priority-record-data",
        "priority-route-priority-spring",
        "priority-route-priority-summer",
        "priority-route-priority-fall",
        "priority-route-priority-winter",
        "priority-route-priority-all",
    }

    def plain(value):
        return html.unescape(re.sub("<[^>]+>", "", value)).strip().rstrip("↕").strip()

    def source_entry(cell, seed, registry):
        parsed = Markup(cell)
        buttons = [n for n in parsed.nodes if n["tag"] == "button"]
        assert len(buttons) == 1 and buttons[0]["attrs"].get("data-seed") == seed
        assert "plant-acquisition-link" in buttons[0]["attrs"].get("class", "").split()
        button = re.search(r"<button\b[^>]*>(.*?)</button>", cell, re.S)
        assert button and plain(button[1]) == registry[seed]["summary"]
        notes = [
            plain(n) for n in re.findall(r"<small\b[^>]*>(.*?)</small>", cell, re.S)
        ]
        expected = list(dict.fromkeys(n for n in registry[seed]["inlineNotes"] if n))
        assert notes == expected and len(notes) == len(set(notes))

    for scenario in SCENARIOS:
        old, new = before[scenario], after[scenario]
        assert {k: v for k, v in old.items() if k != "pages"} == {
            k: v for k, v in new.items() if k != "pages"
        }
        assert old["pages"].keys() == new["pages"].keys()
        for kind in KINDS:
            old_page, new_page = old["pages"][kind], new["pages"][kind]
            _, old_blocks = normalize_page(old_page)
            _, new_blocks = normalize_page(new_page)
            changed = {
                key
                for key in old_blocks.keys() | new_blocks.keys()
                if old_blocks.get(key) != new_blocks.get(key)
            }
            assert changed <= allowed_blocks, (scenario, kind, changed - allowed_blocks)
            registry = (
                json.loads(new_blocks["plant-acquisition-data"])
                if kind in {"planting", "processing"}
                else {}
            )
            metadata = (
                json.loads(new_blocks["crop-content-data"])["plants"]
                if kind == "planting"
                else {}
            )
            old_tables = Markup(
                expand_route_rows(old_page) if kind == "processing" else old_page
            ).tables
            new_tables = Markup(
                expand_route_rows(new_page) if kind == "processing" else new_page
            ).tables
            assert len(old_tables) == len(new_tables), (scenario, kind, "table count")
            checked_cells = merged_cells = declared_numeric_cells = 0
            for index, (old_table, new_table) in enumerate(zip(old_tables, new_tables)):
                left, right = old_table["html"], new_table["html"]
                lh = [
                    plain(s) for s in re.findall(r"<th\b[^>]*>(.*?)</th>", left, re.S)
                ]
                rh = [
                    plain(s) for s in re.findall(r"<th\b[^>]*>(.*?)</th>", right, re.S)
                ]
                if not registry or not rh or rh[-1] != "种苗获取与备注":
                    if kind == "fish" and any(
                        'data-key="recommend"' in h
                        for h in re.findall(r"<th\b[^>]*>.*?</th>", left, re.S)
                    ):
                        left = re.sub(
                            r'<th\b[^>]*>\s*<button data-key="recommend">.*?</button>\s*</th>',
                            "",
                            left,
                            flags=re.S,
                        )
                    assert left == right, (
                        scenario,
                        kind,
                        index,
                        "unchanged complete table",
                    )
                    continue
                seasonal = lh[0] == "排名"
                growth = lh[:2] == ["作物", "类型"]
                comparison = lh[:2] == ["作物", "直卖季净利g"]
                year = lh[0] == "全年环境作物"
                note_columns = 2 if seasonal else 3 if growth else 1
                assert lh[:-note_columns] == [
                    (
                        "种苗单价g"
                        if h == "利润种苗成本g" and seasonal
                        else "种苗成本g"
                        if h in {"种苗参考成本g", "利润种苗成本g"} and (growth or year)
                        else h
                    )
                    for h in rh[:-1]
                ], (scenario, kind, index, "undeclared column change")
                lrows = re.findall(r"<tr\b[^>]*>.*?</tr>", left, re.S)[1:]
                rrows = re.findall(r"<tr\b[^>]*>.*?</tr>", right, re.S)[1:]
                assert len(lrows) == len(rrows)
                keyed = kind == "planting"

                def key(row):
                    match = re.search(r'data-plant-id="([^"]+)"', row)
                    assert match, (scenario, index, "missing stable planting identity")
                    return html.unescape(match[1])

                if keyed:
                    assert len({key(row) for row in rrows}) == len(rrows)
                    assert {key(row) for row in lrows} == {key(row) for row in rrows}
                    # Seasonal rankings and annual order intentionally respond to
                    # changed profit. Other ordered table rows remain strict.
                    if seasonal or comparison or year:
                        lrows, rrows = sorted(lrows, key=key), sorted(rrows, key=key)
                    else:
                        assert [key(row) for row in lrows] == [
                            key(row) for row in rrows
                        ]
                for lrow, rrow in zip(lrows, rrows):
                    lc = re.findall(r"<td\b[^>]*>.*?</td>", lrow, re.S)
                    rc = re.findall(r"<td\b[^>]*>.*?</td>", rrow, re.S)
                    assert len(lc) == len(lh) and len(rc) == len(rh)
                    seed = (
                        key(rrow)
                        if keyed
                        else re.search(r'data-seed="([^"]+)"', rc[-1])[1]
                    )
                    source_entry(rc[-1], seed, registry)
                    merged_cells += 1
                    changed_cost = (
                        keyed
                        and metadata[seed]["kindId"] == "crop"
                        and not metadata[seed]["seedPurchaseAvailable"]
                    )
                    skip = {0} if seasonal else set()
                    if changed_cost:
                        skip |= (
                            {5, 6, 7, 8}
                            if seasonal
                            else set(range(1, len(rc) - 1))
                            if comparison
                            else {2, 4}
                            if year
                            else set()
                        )
                    for column, (a, b) in enumerate(zip(lc[:-note_columns], rc[:-1])):
                        if column in skip:
                            declared_numeric_cells += 1
                        else:
                            assert a == b, (
                                scenario,
                                kind,
                                index,
                                seed,
                                column,
                                "unchanged cell",
                            )
                            checked_cells += 1
            pages.append(
                {
                    "profile": scenario,
                    "kind": kind,
                    "tableCount": len(new_tables),
                    "strictUnchangedCells": checked_cells,
                    "validatedMergedSourceCells": merged_cells,
                    "declaredCostAndRankCells": declared_numeric_cells,
                    "changedBlockIds": sorted(changed),
                    "structuredChangeCheck": (
                        "Current independent seed/model rules and explicit full declared "
                        "architecture-semantic acceptance"
                    ),
                }
            )
    return {
        "baseline": str(baseline.resolve()),
        "baselineBuildRoot": str(baseline_build_root.resolve()),
        "passed": not failures,
        "failures": failures,
        "originalCompleteComparison": compare_handbooks(old_source, candidate),
        "pages": pages,
        "scope": (
            "strict unchanged metadata/JSON blocks/complete tables/cells; "
            "explicit cost, rank, source-column changes only; independent "
            "data check required"
        ),
        "wholePageEqualityClaimed": False,
        "declaredChangeMode": "seed-values-notes",
    }


def compare_presentation_baseline(
    baseline, baseline_build_root, candidate, changes="presentation"
):
    """Keep complete differences while requiring all business inputs/tables equal.

    Only the two retired display-count metadata fields are projected out.
    JSON strings containing delayed processing HTML remain fully significant.
    Table subtrees include complete markup, attributes and ordered rows; this
    comparison does not discard page HTML or claim the entire pages are equal.
    """
    baseline_source, before = read_bound_handbook(baseline, baseline_build_root)
    after = decode_handbook(candidate)
    original = compare_handbooks(baseline_source, candidate)
    failures, pages, metadata = [], [], []
    if set(before) != set(after):
        failures.append("baseline scenario names changed")
    for scenario in sorted(set(before) & set(after)):
        old, new = before[scenario], after[scenario]
        retired = {key: old[key] for key in ("counts", "contentCounts") if key in old}
        old_metadata = {
            key: value
            for key, value in old.items()
            if key not in {"pages", "counts", "contentCounts"}
        }
        new_metadata = {key: value for key, value in new.items() if key != "pages"}
        same = old_metadata == new_metadata
        metadata.append(
            {
                "profile": scenario,
                "equalExceptRetiredCountFields": same,
                "retiredCountFields": sorted(retired),
                "candidateContainsRetiredCountFields": any(
                    key in new for key in ("counts", "contentCounts")
                ),
            }
        )
        if not same:
            failures.append(
                scenario
                + ": non-presentation metadata changed or retired count fields remain"
            )
        if set(old["pages"]) != set(new["pages"]):
            failures.append(scenario + ": domain page names changed")
        for kind in sorted(set(old["pages"]) & set(new["pages"])):
            old_page, new_page = old["pages"][kind], new["pages"][kind]
            _, old_blocks = normalize_page(old_page)
            _, new_blocks = normalize_page(new_page)
            changed_blocks = sorted(
                key
                for key in old_blocks.keys() | new_blocks.keys()
                if (
                    project_b7_block(old_blocks.get(key))
                    != project_b7_block(new_blocks.get(key))
                    if changes == "global-assumptions"
                    else old_blocks.get(key) != new_blocks.get(key)
                )
            )
            old_tables = sorted(
                Markup(old_page).tables, key=lambda item: item["offset"]
            )
            new_tables = sorted(
                Markup(new_page).tables, key=lambda item: item["offset"]
            )
            old_values = [(table["id"], table["html"]) for table in old_tables]
            new_values = [(table["id"], table["html"]) for table in new_tables]
            equal_tables = (
                project_b7(old_values) == project_b7(new_values)
                if changes == "global-assumptions"
                else old_values == new_values
            )
            if changed_blocks:
                failures.append(
                    scenario
                    + "/"
                    + kind
                    + ": JSON business block changed: "
                    + ", ".join(changed_blocks)
                )
            if not equal_tables:
                failures.append(
                    scenario
                    + "/"
                    + kind
                    + ": complete business table markup/order changed"
                )
            pages.append(
                {
                    "profile": scenario,
                    "kind": kind,
                    "jsonBlockCount": len(old_blocks),
                    "jsonBlockIds": sorted(old_blocks),
                    "allJsonBlocksEqual": not changed_blocks,
                    "changedBlockIds": changed_blocks,
                    "tablesBefore": len(old_tables),
                    "tablesAfter": len(new_tables),
                    "completeOrderedTableMarkupEqual": equal_tables,
                }
            )
    return {
        "baseline": str(baseline.resolve()),
        "baselineBuildRoot": str(baseline_build_root.resolve()),
        "sameBaselineBundleContent": True,
        "passed": not failures,
        "failures": failures,
        "metadata": metadata,
        "pages": pages,
        "originalCompleteComparison": original,
        "declaredChangeMode": changes,
        "declaredNewFields": [
            "coalUnits",
            "coalReferencePrice",
            "plantingMetadata",
            "applyDailyLuck",
        ]
        if changes == "global-assumptions"
        else [],
        "declaredNewTableAttributes": ["data-coal-units", "data-coal-reference-price"]
        if changes == "global-assumptions"
        else [],
        "declaredChangedColumn": (
            "Processing column 3 now net return; independent artifact "
            "assertions verify each new numeric cell against the unchanged "
            "explicit route record"
        )
        if changes == "global-assumptions"
        else None,
        "intentionalPresentationChanges": {
            "scope": (
                "Redundant section headings, non-actionable row/record summaries, "
                "and per-page help links removed; help stays in the data-info "
                "navigation module."
            ),
            "retiredMetadataFields": ["counts", "contentCounts"],
            "wholePageEqualityClaimed": False,
            "preserved": (
                "All remaining profile metadata, all JSON blocks including "
                "deferred processing HTML, and complete ordered table subtrees. "
                "Original whole-page/shell differences remain recorded."
            ),
        },
    }


def check_page(source, kind, identity, standalone, scripts):
    parsed = Markup(source)
    # Reconstruct every seasonal body from the explicit current source pool.
    # An unmounted tbody still has its full source and receives the same checks.
    deferred_sources = list(route_bodies(source).values())
    deferred = [Markup(body) for body in deferred_sources]
    nodes = parsed.nodes + [node for template in deferred for node in template.nodes]
    ids = Counter(node["attrs"]["id"] for node in nodes if node["attrs"].get("id"))
    classes = Counter(
        value for node in nodes for value in node["attrs"].get("class", "").split()
    )
    failures = []

    def require(condition, message):
        if not condition:
            failures.append(message)

    failures.extend(presentation_failures(parsed))
    for template in deferred:
        failures.extend(presentation_failures(template))
    for name in RETIRED_PRESENTATION_CLASSES:
        require(
            name not in source, "retired presentation producer/style remains: " + name
        )
    require(
        "data-help-target" not in source and "data-help-domain" not in source,
        "retired per-page help producer remains",
    )
    require(
        not any(
            node["tag"] == "p" and node["parent"] == "header" for node in parsed.nodes
        ),
        "retired standalone header summary remains",
    )
    topics = {
        node["attrs"]["data-help-topic"]
        for node in parsed.nodes
        if "data-help-topic" in node["attrs"]
    }
    expected_topics = (
        HELP_TOPICS["fish"]
        if kind == "fish" and standalone
        else {
            "planting",
            "processing",
            "acquisition",
            "time",
            "transition",
            "woody",
            "year",
            "honey",
            "aging",
            "controls",
        }
        if kind == "planting" and standalone
        else HELP_TOPICS[kind]
    )
    require(
        expected_topics <= topics,
        "retained unified data-info topics missing: "
        + ", ".join(sorted(expected_topics - topics)),
    )
    if kind in ("planting", "fish", "animals") and (not standalone or kind == "fish"):
        help_roots = [
            node
            for node in parsed.nodes
            if node["attrs"].get("id") == "guide-data-info"
        ]
        require(len(help_roots) == 1, "final help root must have one rendered source")
        if len(help_roots) == 1:
            root = help_roots[0]
            require(
                root["attrs"].get("data-role") == "guide-help"
                and root["attrs"].get("data-guide-help-domain") == kind,
                "final help root must declare its current domain",
            )
            require(
                root["parentId"] == "animal-info"
                if kind == "animals"
                else root["parent"] == "main",
                "final help root must already occupy its declared owner",
            )
        require("__HELP__" not in source, "animal help render token remains unresolved")
    for retired in (
        "app-fish-info",
        "fish-source-metadata",
        "animal-snapshot",
        "animal-sources",
        "guide-content-catalogue",
    ):
        require(
            retired not in ids, "retired provenance presentation remains: " + retired
        )
    require("sources" not in topics, "retired provenance help topic remains")

    for marker in RETIRED_MARKERS:
        require(marker not in source, "retired feature marker remains: " + marker)
    charset = re.search(r"<meta\b[^>]*\bcharset\s*=[^>]*>", source, re.I)
    require(
        bool(charset and len(source[: charset.end()].encode("utf8")) <= 1024),
        "UTF-8 declaration must remain in the first 1024 bytes",
    )
    require(
        len(re.findall(r"window\.GUIDE_CONDITION_CONTEXT\s*=", source)) == 1,
        "condition transport context must be declared once",
    )
    require(
        len(re.findall(r"\.guide-global-controls\s*\{", source)) == 1,
        "shared control CSS must be included once",
    )
    if kind == "processing":
        require(
            re.search(
                r"\btable\s*\{\s*border-collapse:\s*collapse;\s*min-width:\s*100%;",
                source,
            ),
            "processing report must retain its declared base table styles",
        )
    for identity_id in RETIRED_IDS[kind]:
        require(
            identity_id not in ids, "retired control/section remains: " + identity_id
        )
    require(
        not any("data-planting-detail-template" in node["attrs"] for node in nodes),
        "retired recipe template remains",
    )
    require(
        not any(
            node["tag"] == "details"
            and "item" in node["attrs"].get("class", "").split()
            for node in nodes
        ),
        "retired individual recipe card remains",
    )
    require(
        not any(
            "地点受限" in value or "配置隐藏" in value for value in parsed.summaries
        ),
        "retired restricted/disabled display summary remains",
    )
    for name in COMMON_SCRIPTS:
        require(
            scripts[name] in source, "current global interface source missing: " + name
        )
    panels = [
        node
        for node in parsed.nodes
        if node["attrs"].get("data-guide-global-controls") == "1"
    ]
    require(
        len(panels) == (1 if standalone else 0),
        "standalone/embedded global panel ownership differs",
    )
    if standalone:
        require(
            scripts[PANEL_SCRIPT] in source, "shared maintenance panel script missing"
        )
        main = next((node for node in parsed.nodes if node["tag"] == "main"), None)
        require(
            bool(main and panels and panels[0]["position"] < main["position"]),
            "global conditions are not above standalone domain content",
        )
    else:
        require(
            not any(
                node["parent"] == "body" and node["tag"] in {"header", "nav"}
                for node in parsed.nodes
            ),
            "retired embedded report header/navigation still produced",
        )
        require(
            "page-links" not in classes,
            "retired embedded report file links still produced",
        )
        require(
            "window.reportVisibility" in source,
            "retained page visibility lifecycle missing",
        )
    required = {
        "planting": (
            "aging",
            "planting-method-data",
            "planting-unlock-data",
            "plant-acquisition-data",
        ),
        "processing": (
            "priority-spring",
            "plant-acquisition-data",
            "device-acquisition-data",
            "processing-devices",
            "processing-equipment-data",
        ),
        "fish": (
            "raw-fish-table",
            "smoking",
            "ponds",
            "fish-data",
            "pond-data",
            "habitat-dialog",
            "pond-dialog",
            "fish-processing",
            "fish-processing-data",
        ),
        "animals": (
            "animal-farming",
            "animal-products",
            "animal-catalogue",
            "animal-slime",
            "animal-info",
            "animal-data",
            "house",
            "days",
            "friendship",
            "quality",
            "hayDays",
            "pigForageDaysPerSeason",
        ),
    }
    for identity_id in required[kind]:
        require(identity_id in ids, "retained feature is missing: " + identity_id)
    if kind == "animals":
        require(
            "season" not in ids and "pigDays" not in ids,
            "Retired pig season and period-day controls must not return",
        )
    if kind == "planting":
        require(
            "growth" not in ids and "cultivation" not in ids,
            "Retired growth page must not return; growth rules remain canonical method inputs",
        )
    if kind in {"planting", "processing"}:
        require(
            "priority-mode" not in classes,
            "retired local profession/assumed future artisan selector remains",
        )
    if kind == "processing":
        require(
            "device-acquisition-link" in classes,
            "retained processing device details trigger missing",
        )
    if kind == "planting":
        require("filter" in classes, "retained crop filter missing")
        require("season-spring" in ids, "retained seasonal planning missing")
        require(
            not any(node["attrs"].get("data-column-id") == "rank" for node in nodes),
            "retired crop seasonal rank column remains",
        )
    if kind == "processing":
        require(
            "priority-search" in classes and "machine-picker" in classes,
            "retained processing search/device selection missing",
        )
    if kind == "fish" and not standalone:
        require(
            "fishing-sites" in ids
            and "site-dialog" in ids
            and "fishing-sites-data" in ids,
            "retained fishing site model/details missing",
        )
        require(
            not any(
                node["attrs"].get("id")
                in {"pond-dialog", "habitat-dialog", "site-dialog"}
                and node["parent"] == "main"
                for node in parsed.nodes
            ),
            "fish dialogs must be outside main route containers",
        )
    if kind == "fish":
        require(
            'data-key="recommend"' not in source
            and not re.search(r"""\bkey\s*===\s*['"]recommend['"]""", source),
            "retired smoking recommendation column remains",
        )
        require(
            "计算范围" not in source and "计算状态" not in source,
            "retired fishing coverage/status column remains",
        )
        require(
            "完整时间范围" not in source and "计入所选时间范围" not in source,
            "redundant normal fishing state remains",
        )
    hidden = []
    for node in nodes:
        attrs = node["attrs"]
        if "hidden" not in attrs and "display:none" not in attrs.get(
            "style", ""
        ).replace(" ", ""):
            continue
        reason = HIDDEN_PURPOSES.get(attrs.get("id"))
        if (
            kind == "planting"
            and not standalone
            and attrs.get("data-role") == "planting-panel"
        ):
            season, panel = attrs.get("data-season"), attrs.get("data-panel")
            require(
                season in {"spring", "summer", "fall", "winter", "all"}
                and panel in {"machines", "transition"},
                "Hidden planting panel must name one current season/view",
            )
            identifier = "season-" + season + "-panel-" + panel
            require(
                attrs.get("id") == identifier
                and attrs.get("role") == "tabpanel"
                and attrs.get("aria-labelledby") == identifier + "-tab",
                "Explicit hidden planting panel identity/ARIA",
            )
            buttons = [
                item
                for item in nodes
                if item["tag"] == "button"
                and item["attrs"].get("id") == identifier + "-tab"
            ]
            require(
                len(buttons) == 1
                and buttons[0]["attrs"].get("data-panel") == panel
                and buttons[0]["attrs"].get("aria-controls") == identifier,
                "Hidden panel has one actual current tab consumer",
            )
            reason = (
                "unified-frame按当前panel偏好切换；预建子表初始停用，点击对应标签后显示"
            )
        if attrs.get("type") == "hidden":
            reason = "非交互表单数据，不是隐藏的历史页面"
        if any(key.startswith("data-guide-") and "status" in key for key in attrs):
            reason = "公共条件组件按保存/校验结果显示状态"
        if "data-condition-save-status" in attrs:
            reason = "conditions-panel 消费 isUnsaved，在全局条件保存失败时显示"
        hidden.append(
            {
                "tag": node["tag"],
                "id": attrs.get("id"),
                "attributes": attrs,
                "purpose": reason,
                "needsReview": reason is None,
            }
        )
    require(
        not any(node["needsReview"] for node in hidden),
        "static hidden content has no verified current consumer",
    )
    acquisition_check = None
    if kind in {"planting", "processing"}:
        _, data_blocks = normalize_page(source)
        registry = json.loads(data_blocks["plant-acquisition-data"])
        complete = expand_route_rows(source) if kind == "processing" else source
        acquisition_check = (
            processing_matrix_acquisition_audit(complete, registry, data_blocks)
            if kind == "processing"
            else acquisition_details_audit(complete, registry)
        )
    return {
        "identity": identity,
        "kind": kind,
        "standalone": standalone,
        "bytes": len(source.encode("utf8")),
        "elementCount": len(parsed.nodes),
        "deferredRouteTemplates": len(deferred),
        "deferredRouteElements": len(nodes) - len(parsed.nodes),
        "globalPanelCount": len(panels),
        "helpTopics": sorted(topics),
        "hiddenInventory": hidden,
        "acquisitionDetails": acquisition_check,
        "passed": not failures,
        "failures": failures,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--candidate", type=Path, default=ROOT / "index.html")
    parser.add_argument("--build-root", type=Path, default=ROOT / PC_FORMAL_ROOT)
    parser.add_argument("--source-root", type=Path, default=ROOT)
    parser.add_argument(
        "--baseline",
        type=Path,
        help=(
            "Compare unchanged business metadata, all JSON blocks and "
            "complete table markup against this baseline index.html; retain "
            "whole-page differences"
        ),
    )
    parser.add_argument(
        "--baseline-build-root",
        type=Path,
        help="Same-batch build root for the declared baseline index",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=ROOT / ".build/pc/validation/artifact-validation.json",
    )
    parser.add_argument(
        "--changes",
        choices=(
            "presentation",
            "global-assumptions",
            "seed-values-notes",
            "acquisition-details",
        ),
        default="presentation",
        help=(
            "Only registered additions may be projected out; complete "
            "differences remain recorded"
        ),
    )
    args = parser.parse_args()
    if args.baseline_build_root and not args.baseline:
        parser.error("--baseline-build-root requires --baseline")
    report = {
        "candidate": str(args.candidate.resolve()),
        "buildRoot": str(args.build_root.resolve()),
        "sourceRoot": str(args.source_root.resolve()),
        "mode": "actual generated artifacts; no source override",
        "scope": (
            "retired features/displays, complete decompressed pages, shared "
            "condition interfaces, retained help/controls and hidden-purpose "
            "inventory"
        ),
        "pages": [],
        "sourceFailures": [],
        "failures": [],
        "passed": False,
    }
    try:
        scripts = {
            name: (args.source_root / name).read_text("utf8")
            for name in (*COMMON_SCRIPTS, PANEL_SCRIPT)
        }
        for name in RETIRED_FILES:
            if (args.source_root / name).exists():
                report["sourceFailures"].append(
                    "retired implementation remains: " + name
                )
        sources = [
            path
            for path in args.source_root.iterdir()
            if path.is_file()
            and path.suffix in {".py", ".js", ".html", ".css"}
            and not path.name.startswith(("check_", "check-", "test_", "test-"))
        ]
        sources.extend(
            path
            for path in (args.source_root / "pipeline/src").rglob("*")
            if path.is_file() and path.suffix in {".py", ".js", ".html", ".css"}
        )
        for path in sources:
            source = path.read_text("utf8")
            for marker in RETIRED_MARKERS:
                if marker in source:
                    report["sourceFailures"].append(
                        str(path.relative_to(args.source_root)) + ": " + marker
                    )
            for marker in RETIRED_PRESENTATION_CLASSES | {
                "data-help-target",
                "data-help-domain",
            }:
                if marker in source:
                    report["sourceFailures"].append(
                        str(path.relative_to(args.source_root))
                        + ": retired presentation producer/style "
                        + marker
                    )
            for identity_id in RETIRED_PRESENTATION_IDS:
                pattern = (
                    r'(?:getElementById|querySelector|\$)\(\s*["\']#?'
                    + re.escape(identity_id)
                    + r'["\']\s*\)'
                )
                if re.search(pattern, source):
                    report["sourceFailures"].append(
                        str(path.relative_to(args.source_root))
                        + ": retired presentation consumer "
                        + identity_id
                    )
        outer = args.candidate.read_text("utf8")
        for marker in RETIRED_MARKERS:
            if marker in outer:
                report["failures"].append(
                    "outer shell: retired marker remains: " + marker
                )
        shell = Markup(outer)
        report["failures"].extend(
            "outer shell: " + failure for failure in presentation_failures(shell)
        )
        for name in RETIRED_PRESENTATION_CLASSES:
            if name in outer:
                report["failures"].append(
                    "outer shell: retired presentation producer/style remains: " + name
                )
        ids = {
            node["attrs"]["id"]: node for node in shell.nodes if node["attrs"].get("id")
        }
        for identity_id in (
            "app-profession-picker",
            "app-event-picker",
            "app-assumption-picker",
        ):
            if (
                identity_id not in ids
                or "app-content" not in ids
                or ids[identity_id]["position"] >= ids["app-content"]["position"]
            ):
                report["failures"].append(
                    "global maintenance control is not above all domains: "
                    + identity_id
                )
        for name in (*COMMON_SCRIPTS, PANEL_SCRIPT):
            if scripts[name] not in outer:
                report["failures"].append(
                    "outer shell: current shared source missing: " + name
                )
        profiles = decode_handbook(outer)
        for scenario, profile in profiles.items():
            for name in ("counts", "contentCounts"):
                if name in profile:
                    report["failures"].append(
                        scenario + ": retired display-count metadata remains: " + name
                    )
        if set(profiles) != set(SCENARIOS):
            report["failures"].append("expected exactly two base scenarios")
        for scenario in SCENARIOS:
            pages = profiles.get(scenario, {}).get("pages", {})
            if set(pages) != set(PAGE_KINDS):
                report["failures"].append(scenario + ": expected all six domain pages")
            # Cooking and combat have their own actual-artifact gates. This check
            # owns the retained features of the four established domains.
            for kind in KINDS:
                if kind in pages:
                    report["pages"].append(
                        check_page(
                            pages[kind], kind, scenario + "/" + kind, False, scripts
                        )
                    )
            for kind, filename in REPORTS.items():
                target = args.build_root / scenario / "outputs" / filename
                report["pages"].append(
                    check_page(
                        target.read_text("utf8"),
                        kind,
                        str(target.resolve()),
                        True,
                        scripts,
                    )
                )
        if args.baseline:
            if args.candidate.samefile(args.baseline):
                raise ValueError(
                    "Candidate and baseline must be distinct handbook files"
                )
            baseline_build_root = args.baseline_build_root or ROOT / PC_FORMAL_ROOT
            report["presentationBaselineComparison"] = (
                compare_seed_value_tables(args.baseline, baseline_build_root, outer)
                if args.changes == "seed-values-notes"
                else compare_presentation_baseline(
                    args.baseline, baseline_build_root, outer, args.changes
                )
            )
            report["failures"].extend(
                report["presentationBaselineComparison"]["failures"]
            )
        report["passed"] = (
            not report["sourceFailures"]
            and not report["failures"]
            and all(page["passed"] for page in report["pages"])
        )
    except (OSError, ValueError, KeyError, AssertionError) as error:
        report["failures"].append(type(error).__name__ + ": " + str(error))
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n", "utf8"
    )
    failed = (
        len(report["sourceFailures"])
        + len(report["failures"])
        + sum(len(page["failures"]) for page in report["pages"])
    )
    print(
        ("PASS" if report["passed"] else "FAIL")
        + ": "
        + str(len(report["pages"]))
        + " generated pages checked; "
        + str(failed)
        + " failures"
    )
    print("Report: " + str(args.output.resolve()))
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
