import html
import json

from stardew_guide.data.processing_planting_conditions import (
    conditions as planting_conditions,
)
from stardew_guide.domain.crops import planting_methods as method_rules
from stardew_guide.domain.crops import processing_work, season_calendar
from stardew_guide.domain.crops.returns import require_kind_id
from stardew_guide.render.acquisition_cells import (
    cell as acquisition_cell,
)
from stardew_guide.render.acquisition_cells import (
    text as acquisition_text,
)
from stardew_guide.render.crop_inputs import column_options
from stardew_guide.render.crop_layout import (
    bind_tables,
    controls,
    production_days,
    table_variants,
)
from stardew_guide.render.crop_layout import (
    season as render_season,
)
from stardew_guide.render.tables import format_device_days

TOTAL_TIME_NOTE = (
    "金额下方为所选季节每格收获物的累计加工时长；"
    "全部季节按适生季数平均，最多1位小数；1600游戏分钟折算1设备天。"
    "按各步实际投入与产出数量累计设备工时，"
    "不等同于并行设备下的日历等待天数；直接出售或本季无收获为0天。"
    "含磨坊等隔夜批量加工时，总时长取决于批量安排，不按件数累加。"
    "晾晒架按室外无雨计算。"
)


def build(
    plants,
    f,
    label,
    besttext,
    times,
    table,
    mdtable,
    profession_value=None,
    descriptions=None,
    *,
    data,
    comparison_devices,
    sort_value,
    visible_ids,
    source,
    memberships=None,
    assemblies=None,
    structured_only=False,
):
    for plant in plants:
        require_kind_id(plant)

    def amount(plant, selections, value):
        if value is None:
            return f(value)
        work = processing_work.harvest_work(selections, data["routes"])
        bulk = plant["harvests"] > 0 and any(
            machine["bulk"] for machine in work["workPerHarvest"].values()
        )
        total = (
            "总时长：取决于批量安排"
            if bulk
            else (
                "季均加工："
                if plant["_seasonCalendar"]["season"] == "all"
                else "总加工："
            )
            + format_device_days(plant["harvests"] * work["daysPerHarvest"])
        )
        return f(value) + "（" + total + "）"

    def esc(x):
        return html.escape(str(x))

    pv = profession_value or (lambda p, getter, formatter=str: formatter(getter(p)))
    if descriptions is None:
        raise ValueError("Seasonal report requires verified acquisition descriptions")

    def description(p):
        return descriptions[p["seed"]]

    def acquisition(p):
        return acquisition_text(description(p))

    def source_rows(rows, plants):
        output = [[esc(x) for x in row] for row in rows]
        for row, p in zip(output, plants):
            row[-1] = acquisition_cell(p["seed"], description(p))
        return output

    def location(p):
        return description(p)

    season_names = {
        "spring": "春季",
        "summer": "夏季",
        "fall": "秋季",
        "winter": "冬季",
    }
    regular_seasons = set(season_names)
    season_names["all"] = "全部季节"
    headers = [
        "作物",
        "初熟/复收天",
        "收获次数/季",
        "期望产量/次",
        "利润种苗成本g",
        "直卖季净利g",
        "所选设备最优季净利g",
        "所选设备最优日均g/格",
        "所选设备最优方式",
        "所选设备最优加工时间/各步",
        "种苗获取与备注",
    ]
    common = (
        "室外种植提供每季新种和跨季连续种植两种方式。"
        "静态参考采用跨季连续种植、首季1日：每段连续适生区间首季正常新种，"
        "后续复收季按已成熟植株估算，收获次数为28除以复收间隔向下取整，"
        "不追踪前季成熟进度或末次收获日；非复收作物及间断后的首季正常新种。"
        "冬至春相邻，四季作物以春季为有限首年起点。"
        "单季显示本季净利，全部按适生季数求季均收获、净利及加工量；"
        "单独查看承接季时可按计算起始日的剩余天数估算。"
        "每季新种模式中，各适生季分别在所选日期新种；"
        "全部季节的日期用于各季。"
        "跨季模式的全部季节日期只用于区间首季，后季固定完整28天。"
        "新种扣实际初种及补种成本，初种无法成熟仍扣一次，"
        "下一批不能在当季成熟则不补种；成熟复收估算不重复扣首次种子费。"
        "扣种苗和加工辅料，不扣机器、肥料、人工与支援田。"
        "无金币购买途径按已获得种苗计0g；报价未知只使实际新种期间利润留空。"
        "日均为净利除以实际经营天数，包含起始日。收获物可在季后加工。"
        "获取说明提供公共途径和限制，不判断个人存档。"
    )
    output = {"standalone": "", "embedded": ""}
    md = (
        "# 星露谷 Mod：四季分别统计\n\n"
        + common
        + "\n\n静态参考数值的煤炭辅料采用快照直接售价15g/个；"
        "交互HTML报告按顶部全局单价（默认250g/个）重新计算及选择路线。\n\n"
    )
    meta = {}

    def key(p):
        return (p["seasonBestNet"] is not None, p["seasonBestNet"] or 0)

    def planned(plant, season):
        calendar = season_calendar.evaluate(
            {
                "days": plant["growth"],
                "regrow": plant["regrow"],
                "seedCost": plant["seedCost"],
            },
            plant["seasons"],
            season=season,
            start_day=1,
            mode="continuous-regrowth",
        )
        return {
            **plant,
            "harvests": calendar["harvests"],
            "_seasonCalendar": calendar,
            "seasonRawNet": season_calendar.net(calendar, plant["perHarvestDirect"]),
            "seasonBestNet": season_calendar.net(calendar, plant["perHarvestBest"]),
        }

    def restriction(p):
        return not location(p)["outdoorSeasonal"]

    for season, name in season_names.items():
        # One native planting per view. Income is allocated by the pure finite
        # calendar; the all view shows the per-applicable-season mean.
        seasonal_plants = [
            p
            for p in plants
            if (
                regular_seasons.intersection(p["seasons"])
                if season == "all"
                else season in p["seasons"]
            )
        ]
        allcrop = [p for p in seasonal_plants if require_kind_id(p) == "crop"]
        crops = sorted(
            [planned(p, season) for p in allcrop if not restriction(p)],
            key=key,
            reverse=True,
        )
        special = [p for p in allcrop if restriction(p)]
        woody = sorted(
            [p for p in seasonal_plants if require_kind_id(p) != "crop"],
            key=lambda p: p["seasonBestGross"],
            reverse=True,
        )
        meta[season] = {
            "cropCount": len(crops),
            "restrictedCount": len(special),
            "woodyCount": len(woody),
        }
        if memberships is not None:
            memberships.setdefault("seasonal", {})[season] = [p["seed"] for p in crops]
            memberships.setdefault("comparison", {})[season] = [
                p["seed"] for p in crops
            ]
            memberships.setdefault("woody", {})[season] = [p["seed"] for p in woody]
        if structured_only:
            continue
        rows = []
        sort_rows = []
        for p in crops:
            rows.append(
                [
                    label(p),
                    str(p["growth"])
                    + "/"
                    + (str(p["regrow"]) if p["regrow"] > 0 else "单收"),
                    f(p["harvests"], 3),
                    f(p["yield"], 3),
                    f(p["seedCost"]),
                    f(p["seasonRawNet"]),
                    f(p["seasonBestNet"]),
                    f(
                        p["seasonBestNet"] / p["_seasonCalendar"]["activeDays"]
                        if p["seasonBestNet"] is not None
                        else None
                    ),
                    besttext(p),
                    times(p["best"]),
                    acquisition(p),
                ]
            )
            sort_rows.append(
                [
                    label(p),
                    p["growth"],
                    p["harvests"],
                    p["yield"],
                    p["seedCost"],
                    p["seasonRawNet"],
                    p["seasonBestNet"],
                    p["seasonBestNet"] / p["_seasonCalendar"]["activeDays"]
                    if p["seasonBestNet"] is not None
                    else None,
                    besttext(p),
                    times(p["best"]),
                    acquisition(p),
                ]
            )
        sid = "season-" + season
        all_tables = table_variants(
            table,
            headers,
            source_rows(rows, crops),
            visible_ids=visible_ids,
            plant_ids=[p["seed"] for p in crops],
            planting_role="seasonal",
            sort_values=sort_rows,
            assemblies=assemblies,
            identity="view:planting:" + season + ":seasonal:table",
            **column_options("seasonal"),
        )
        all_search = (
            '<input class="filter" data-target="'
            + sid
            + '-all" placeholder="搜索该季作物、解锁条件或加工路线" aria-label="搜索'
            + name
            + '作物">'
        )
        devices = [device for device in comparison_devices if device["id"] != "raw"]
        machine_ids = [device["id"] for device in devices]
        mh = (
            ["作物", "直卖季净利g"]
            + [device["name"] + "季净利g" for device in devices]
            + ["全部方式最优季净利g", "种苗获取与备注"]
        )
        html_comparison_headers = [*mh[:-2], "所选方式最优季净利g", mh[-1]]
        mr = []
        machine_sorts = []
        for p in crops:
            vals = []
            numeric = []
            raw_sales = method_rules.seasonal_raw_sales(p, data["objects"])
            for device in devices:
                selections = processing_work.select_routes(
                    p["yields"],
                    data["routes"],
                    raw_sales,
                    mode="chain",
                    machines=device["machines"],
                )
                if selections is None:
                    value = None
                else:
                    per_harvest = 0
                    for selection in selections:
                        per_harvest += selection["amount"] * selection["unitNet"]
                    value = season_calendar.net(p["_seasonCalendar"], per_harvest)
                vals.append(amount(p, selections, value))
                numeric.append(value)
            raw_selection = processing_work.select_routes(
                p["yields"], data["routes"], raw_sales, mode="raw"
            )
            best_selection = processing_work.select_routes(
                p["yields"], data["routes"], raw_sales, mode="best"
            )
            mr.append(
                [
                    label(p),
                    amount(p, raw_selection, p["seasonRawNet"]),
                    *vals,
                    amount(p, best_selection, p["seasonBestNet"]),
                    acquisition(p),
                ]
            )
            machine_sorts.append(
                [
                    label(p),
                    p["seasonRawNet"],
                    *numeric,
                    p["seasonBestNet"],
                    acquisition(p),
                ]
            )
        machine_tables = table_variants(
            table,
            html_comparison_headers,
            source_rows(mr, crops),
            visible_ids=visible_ids,
            plant_ids=[p["seed"] for p in crops],
            planting_role="comparison",
            sort_values=machine_sorts,
            **column_options("comparison", machine_ids),
        )
        machine_tables = {
            mode: markup.replace(
                "<table ",
                '<table data-machine-ids="'
                + html.escape(json.dumps(["raw"] + machine_ids + ["best"]), quote=True)
                + '" ',
                1,
            )
            for mode, markup in machine_tables.items()
        }
        machine_tables = bind_tables(
            machine_tables, assemblies, "view:planting:" + season + ":comparison:table"
        )
        machine_search = (
            '<input class="filter" data-target="'
            + sid
            + '-machines" placeholder="搜索该季作物或解锁状态" aria-label="筛选'
            + name
            + '加工收益对比">'
        )
        # Processing time explanations are centralized in the data guide.
        md += (
            "## "
            + name
            + "加工收益对比\n\n"
            + ("每格季均净利润" if season == "all" else "每格本季净利润")
            + "，已扣种子与辅料；"
            "完整列出单步设备与多步加工方式，不适用的方式显示“—”。\n\n"
            + TOTAL_TIME_NOTE
            + "\n\n"
            + mdtable(mh, mr)
            + "\n"
        )
        md += (
            "## "
            + name
            + "\n\n"
            + (
                "每种种植方案只列一次；"
                "先按所选种植方式计算各适生季，再除以适生季数，显示季均值。"
                "\n\n### 季均收益总览\n\n"
                if season == "all"
                else "### 本季收益总览\n\n"
            )
            + mdtable(headers, rows)
            + "\n"
        )
        wr = [
            [
                label(p),
                p["kind"],
                p["growth"],
                (
                    "每天"
                    if require_kind_id(p) == "fruit-tree"
                    else production_days(p["dates"])
                ),
                f(p["yield"], 3),
                f(p["cost"]),
                pv(p, besttext),
                pv(p, lambda x: x["seasonBestGross"], f),
                pv(p, lambda x: x["seasonBestGross"] / 28, f),
                acquisition(p),
            ]
            for p in woody
        ]
        wh = [
            "果树/灌木",
            "类型",
            "成熟天",
            "产出日",
            "期望产量/次",
            "初次种苗成本g",
            "推荐加工",
            "成熟整季净回款g/株",
            "产季日均净回款g/株",
            "种苗获取与备注",
        ]
        woody_rows = source_rows(wr, woody)
        woody_sorts = [
            [
                label(p),
                p["kind"],
                p["growth"],
                (
                    "每天"
                    if require_kind_id(p) == "fruit-tree"
                    else "每月" + ",".join(map(str, p["dates"])) + "日"
                ),
                p["yield"],
                p["cost"],
                sort_value(p, besttext),
                sort_value(p, lambda x: x["seasonBestGross"]),
                sort_value(p, lambda x: x["seasonBestGross"] / 28),
                acquisition(p),
            ]
            for p in woody
        ]
        woody_tables = table_variants(
            table,
            wh,
            woody_rows,
            visible_ids=visible_ids,
            plant_ids=[p["seed"] for p in woody],
            planting_role="woody",
            sort_values=woody_sorts,
            assemblies=assemblies,
            identity="view:planting:" + season + ":woody:table",
            **column_options("woody"),
        )
        md += (
            "### 已成熟果树与灌木（本季产出）\n\n已扣辅料，未扣首次种苗；"
            "按每株，不能视为每格农田。产出日按月内日期显示。\n\n"
            + mdtable(wh, wr)
            + "\n"
        )
        fragments = {
            "season": season,
            "season_label": name,
            "all_table": all_tables,
            "comparison_table": machine_tables,
            "woody_table": woody_tables,
            "all_search": all_search,
            "comparison_search": machine_search,
        }
        for mode in output:
            output[mode] += render_season(
                fragments, embedded=mode == "embedded", source=source
            )
    year_candidates = [
        p for p in plants if require_kind_id(p) == "crop" and p["seed"] != "890"
    ]
    long = sorted(
        [p for p in year_candidates if location(p)["yearRoundLocations"]],
        key=lambda p: (p["stableNet"] is not None, p["stableNet"] or 0),
        reverse=True,
    )
    if memberships is not None:
        memberships["year-round"] = [p["seed"] for p in long]
    if structured_only:
        return output, md, meta
    excluded = [p for p in year_candidates if not location(p)["yearRoundLocations"]]
    excluded_text = (
        "不列入此榜："
        + "；".join(
            label(p) + "：" + "；".join(planting_conditions(p)["notes"])
            for p in excluded
        )
        if excluded
        else ""
    )
    lr = [
        [
            label(p),
            str(p["growth"]) + "/" + (str(p["regrow"]) if p["regrow"] > 0 else "单收"),
            f(p["seedCost"]),
            pv(p, besttext),
            pv(p, lambda x: x["stableNet"], f),
            acquisition(p),
        ]
        for p in long
    ]
    lr_html = source_rows(lr, long)
    lh = [
        "全年环境作物",
        "初熟/复收天",
        "利润种苗成本g",
        "推荐加工",
        "长期经营日收益g/格",
        "种苗获取与备注",
    ]
    long_sorts = [
        [
            label(p),
            p["growth"],
            p["seedCost"],
            sort_value(p, besttext),
            sort_value(p, lambda x: x["stableNet"]),
            acquisition(p),
        ]
        for p in long
    ]
    long_tables = table_variants(
        table,
        lh,
        lr_html,
        visible_ids=visible_ids,
        plant_ids=[p["seed"] for p in long],
        planting_role="year-round",
        applicable_seasons=[p["seasons"] for p in long],
        sort_values=long_sorts,
        assemblies=assemblies,
        identity="view:planting:year-round:table",
        **column_options("year-round"),
    )
    for mode in output:
        output[mode] += (
            '<section id="year-round" aria-label="温室与姜岛">'
            + controls("year-round")
            + long_tables[mode]
            + "</section>"
        )
    md += (
        "## 温室／姜岛全年种植\n\n复收作物为成熟后收益，"
        "未摊销首次种苗和等待期；一次收获作物扣每轮种子。"
        "不能直接替代四季的新播首季榜。\n\n"
        + (excluded_text + "\n\n" if excluded_text else "")
        + mdtable(lh, lr)
    )
    return output, md, meta
