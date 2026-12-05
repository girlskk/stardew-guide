"""Internal fish renderer; executed by unified/standalone orchestration in .build.

Consumes explicit adjacent outputs produced by upstream stages, prepares the
existing prices/Markdown, and delegates complete HTML to the pure fish renderer.
"""

import json
import os
import sys
from pathlib import Path

from stardew_guide.data.content_packs import catalogue
from stardew_guide.data.fish_processing import build as build_processing
from stardew_guide.data.fishing_sites import build as build_fishing_sites
from stardew_guide.data.guide_context import IS_VANILLA, PROFILE, provenance
from stardew_guide.domain.fish import prices as fish_prices
from stardew_guide.render.fish_habitat_ui import (
    content_counts,
    enrich,
)
from stardew_guide.render.fish_habitat_ui import (
    markdown as habitat_markdown,
)
from stardew_guide.render.fish_page import render_page
from stardew_guide.render.global_controls import (
    assets as global_assets,
)
from stardew_guide.render.global_controls import (
    controls as global_controls,
)
from stardew_guide.render.page_assembly import PageAssembly
from stardew_guide.render.page_assets import report_handbook_link

OUT = Path.cwd().parent / "outputs"
OUT.mkdir(parents=True, exist_ok=True)
W = Path.cwd()
REPORT_HANDBOOK_LINK = report_handbook_link(
    os.environ.get("STARDEW_GUIDE_REPORT_HANDBOOK")
)
evidence = provenance()
rows = json.loads((W / "all-fish-data.json").read_text("utf8"))
audit = json.loads((W / "all-fish-audit.json").read_text("utf8"))
assert not audit["errors"], audit["errors"]
assert len({r["id"] for r in rows}) == len(rows)
assert audit["counts"] == content_counts(rows)
pack_labels = {}
for row in rows:
    pack_labels.setdefault(row["contentPack"], row["pack"])
pack_order = dict.fromkeys(["V", "SVE", "RSV", "ES", "SNS", "BF", *pack_labels])
pack_choices = [
    {"id": owner, "label": pack_labels[owner]}
    for owner in pack_order
    if owner in pack_labels
]
PACKS = [(choice["id"], choice["label"]) for choice in pack_choices]
breakdown = "；".join(
    label + " " + str(audit["counts"][owner]) + " 种" for owner, label in PACKS
)
if not IS_VANILLA:
    assert (
        next(
            r
            for r in rows
            if r["id"] == "FlashShifter.StardewValleyExpandedCP_Turretfish"
        )["prices"][2][3]
        == 30000
    )

for r in rows:
    r.update(fish_prices.processing_prices(r["base"], rivera=r["contentPack"] == "RSV"))
enrich(rows, json.loads((W / "fish-habitats.json").read_text("utf8")))
if sys.argv[1:] == ["--structured-only"]:
    build_fishing_sites()
    (W / "fish-prices.json").write_text(
        json.dumps(rows, ensure_ascii=False, indent=2), "utf8"
    )
    sys.exit(0)
md = [
    "# " + evidence["environmentLabel"] + "鱼类售价",
    "",
    "售价单位：g/条；100%利润率，未含烟熏等加工。按游戏鱼类类别收录，因此包含青蛙、海绵、海星等。全部列出，不按当前解锁进度或库存筛选。",
    "",
    "品质倍率：普通1、银星1.25、金星1.5、铱星2。渔夫×1.25，垂钓者×1.5，两者不叠乘；先将品质价格向下取整，再乘职业倍率并向下取整。工匠不加成生鱼直售价。",
    "",
    "星级列表示该品质物品的售价，并非保证所有捕获途径都能获得该星级。传说标签按原版或模组数据定义，不代表可无限重复钓取。单价榜不等于每小时钓鱼收入榜。",
    "",
]
for owner, pack in PACKS:
    md += [
        "## " + pack,
        "",
        "| 鱼类 | 普通 | 银星 | 金星 | 铱星 | 垂钓者普通 | 垂钓者铱星 | 备注 |",
        "|---|---:|---:|---:|---:|---:|---:|---|",
    ]
    for r in rows:
        if r["contentPack"] != owner:
            continue
        md.append(
            "| "
            + " | ".join(
                map(
                    str,
                    [
                        r["name"],
                        *r["prices"][0],
                        r["prices"][2][0],
                        r["prices"][2][3],
                        "传说鱼" if r["legendary"] else "",
                    ],
                )
            )
            + " |"
        )
    md += [""]
md += [
    "## 熏鱼收益（煤炭250g）",
    "",
    (
        "原版熏鱼机：1条鱼＋1个煤→1条同品质熏鱼，50游戏分钟。"
        "下面按普通品质、无钓鱼职业加成、有工匠计算；其他组合可在HTML表切换。"
        "扣煤回款＝熏鱼售价－250；比直卖多赚＝扣煤回款－鱼的直接售价。"
    ),
    "",
    "| 鱼类 | 来源 | 直接售价 | 熏鱼售价 | 扣煤回款 | 比直卖多赚 |",
    "|---|---|---:|---:|---:|---:|",
]
for r in rows:
    smoke = r["smoked"][1][0][0]
    raw = r["prices"][0][0]
    md.append(
        "| "
        + " | ".join(
            map(str, [r["name"], r["pack"], raw, smoke, smoke - 250, smoke - 250 - raw])
        )
        + " |"
    )
if IS_VANILLA:
    md = [line.replace("包含青蛙、海绵、海星等", "包含蟹笼捕获的贝类等") for line in md]
(OUT / "星露谷Mod鱼类价格.md").write_text(
    "\n".join(md) + habitat_markdown(rows), "utf8"
)
# Data preparation is complete; both layouts consume exactly these same models.
ponds = json.loads((W / "fish-ponds.json").read_text("utf8"))
sites = build_fishing_sites()
processing = build_processing()


def source(relative):
    return (W / relative).read_text("utf8")


views = {}
for embedded in (False, True):
    assembly = PageAssembly(source)
    reader = assembly.source
    rendered = render_page(
        rows=rows,
        ponds=ponds,
        sites=sites,
        processing=processing,
        profile=PROFILE,
        pack_choices=pack_choices,
        catalogue=catalogue(),
        source=reader,
        embedded=embedded,
        global_assets=("" if embedded else REPORT_HANDBOOK_LINK)
        + global_assets(
            embedded=embedded, profile=PROFILE, source=reader, assembly=assembly
        ),
        global_controls='<div class="guide-global-standalone">'
        + global_controls()
        + "</div>"
        if not embedded
        else "",
        assembly=assembly,
    )
    finished = assembly.finish(rendered["page"])
    views[embedded] = {"page": finished["html"], "assembly": finished["assembly"]}
(OUT / "星露谷Mod鱼类价格.html").write_text(views[False]["page"], "utf8")
(W / "rendered-fish-view.json").write_text(
    json.dumps(views[True], ensure_ascii=False), "utf8"
)
(Path.cwd() / "fish-prices.json").write_text(
    json.dumps(rows, ensure_ascii=False, indent=2), "utf8"
)
print(
    f"Verified {len(rows)} fish, {len(rows) * 12} price values; two output reports written."
)
print(breakdown)
print(
    json.dumps(
        [{k: r[k] for k in ["name", "pack", "base", "legendary"]} for r in rows[:12]],
        ensure_ascii=False,
    )
)
