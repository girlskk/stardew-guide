"""Prepare explicit processing records and render their seasonal table views."""

import html
import math
from pathlib import Path
from string import Template

from stardew_guide.data.content_packs_crops import route_packs
from stardew_guide.data.device_acquisition import build as build_device_acquisition
from stardew_guide.data.plant_acquisition import build as build_plant_acquisition
from stardew_guide.domain.crops.unlock import classify
from stardew_guide.domain.processing import records as processing_records
from stardew_guide.render.guide_help import processing_help
from stardew_guide.render.page_assets import json_script
from stardew_guide.render.processing_rows import ProcessingRows
from stardew_guide.render.tables import format_device_days

TEMPLATES = "pipeline/src/stardew_guide/render/templates/"


def _step_time(step):
    duration = format_device_days(step.get("days") or step["minutes"] / 1600)
    if step.get("bulk"):
        duration += "（次晨批量完成，非每件一天）"
    elif step.get("days") == 1:
        duration += "（次晨，每批）"

    if step["machine"] == "Cornucopia_DryingRack":
        duration += "；室内翻倍；室外雨天停机"
    return duration


def condition_label(route, sources):
    """Display explicit native requirements using the existing scoped formatter."""
    if route is None or route["conditionStatus"] == "unconditional":
        return ""
    if route["conditionStatus"] == "unsupported":
        return "这条路线的附加条件尚未解读，暂不能提供可靠收益。"
    from stardew_guide.data.cooking_acquisition import condition_label as describe_query

    assets, localizer = sources["assets"], sources["localizer"]
    mail = (
        assets.get("Data/mail.zh-CN", assets.get("Data/mail", {}))
        if sources["profile"] == "vanilla"
        else assets.get("Data/mail", {})
    )
    titles = {
        key: localizer.resolve(value.split("[#]")[-1])
        for key, value in mail.items()
        if isinstance(value, str) and "[#]" in value
    }
    labels = []
    for requirement in route["requirements"]:
        if requirement["kind"] != "player-mail" or requirement["mailId"] not in titles:
            raise ValueError("Conditional route needs an explicit native mail title")
        query = requirement["query"]
        if not requirement["expected"]:
            query = query[1:] if query.startswith("!") else "!" + query
        text = describe_query(query, {}, titles, {})
        if requirement["mailId"] == "SigMansplainsHoney":
            text = "西格·熊：" + text
        if text not in labels:
            labels.append(text)
    return "；".join(labels)


def _section(templates, *, season, season_label, choices, table, assembly=None):
    """Render declared controls and a supplied table without reading its HTML."""
    options = "".join(
        templates["device-option"].substitute(
            device=html.escape(device, quote=True), name=html.escape(name)
        )
        for device, name in sorted(choices, key=lambda choice: choice[1])
    )
    if assembly is not None:
        options = assembly.parameter(
            "view:processing:" + season + ":device-options", options, kind="markup"
        )
        table = assembly.parameter(
            "view:processing:" + season + ":table", table, kind="markup"
        )
    picker = templates["device-picker"].substitute(options=options)
    return templates["section"].substitute(
        season=html.escape(season, quote=True),
        season_label=html.escape(season_label),
        device_picker=picker,
        table=table,
    )


def build(
    d,
    f,
    table,
    plant_sources=None,
    *,
    source_catalogue,
    section_devices=None,
    assemblies=None,
):
    P = d["plants"]
    objects_by_id = d["objects"]
    R = d["routes"]
    MN = d["machines"]
    from stardew_guide.data.cooking_sources import load as localized_sources
    from stardew_guide.data.guide_context import SOURCE_W

    condition_sources = localized_sources(SOURCE_W, d["profile"])
    season_names = {
        "spring": "春季",
        "summer": "夏季",
        "fall": "秋季",
        "winter": "冬季",
    }
    regular_seasons = set(season_names)
    season_names["all"] = "全部季节"
    source_labels = {entry["id"]: entry["label"] for entry in source_catalogue}
    if len(source_labels) != len(source_catalogue) or any(
        not isinstance(label, str) or not label.strip()
        for label in source_labels.values()
    ):
        raise ValueError("Processing requires explicit native content source labels")
    pack = {
        "V": "原版",
        "MC": "更多作物",
        "MF": "更多花卉",
        "SVE": "SVE",
        "RSV": "山脊村",
    }
    headers = [
        "原料",
        "产物",
        "来源",
        "设备",
        "直卖收益g/个",
        "加工后收益g/原料",
        "加工增值g/原料",
        "增值g/设备日",
        "产物明细",
        "每批主原料",
        "每批产量",
        "各步加工时间（天）",
        "设备获取",
    ]
    column_ids = [
        "name",
        "products",
        "source",
        "device",
        "raw",
        "sale",
        "gain",
        "efficiency",
        "recipe",
        "batch-input",
        "batch-output",
        "duration",
        "device-acquisition",
    ]
    column_units = [
        None,
        None,
        None,
        None,
        "g/item",
        "g/item",
        "g/item",
        "g/device-day",
        None,
        "item/batch",
        "item/batch",
        "game-minute",
        None,
    ]
    column_kinds = [
        "text",
        "text",
        "text",
        "text",
        "number",
        "number",
        "number",
        "number",
        "text",
        "number",
        "number",
        "number",
        "text",
    ]
    column_widths = [220, 240, 120, 200, 145, 145, 145, 145, 200, 200, 140, 300, 320]
    column_alignments = [
        "text",
        "text",
        "text",
        "text",
        "number",
        "number",
        "number",
        "number",
        "text",
        "text",
        "number",
        "text",
        "text",
    ]
    plant_sources = plant_sources or build_plant_acquisition(d)
    acquisition = {
        mid: {"name": MN[mid][0], **entry}
        for mid, entry in build_device_acquisition(d).items()
    }

    def source(relative):
        return (Path.cwd() / relative).read_text("utf8")

    templates = {
        name: Template(source(TEMPLATES + "processing-" + name + ".html"))
        for name in ("section", "device-picker", "device-option")
    }
    assemblies = assemblies if assemblies is not None else {False: None, True: None}

    def input_markup(assembly):
        return (
            json_script("plant-acquisition-data", plant_sources, assembly=assembly)
            + json_script("device-acquisition-data", acquisition, assembly=assembly)
            + '<section id="priority-help" data-role="guide-help" '
            'data-guide-help-domain="processing" aria-label="加工数据说明">'
            + processing_help(source, d["profile"], assembly=assembly)
            + "</section>"
        )

    output = input_markup(assemblies[False])
    embedded_output = input_markup(assemblies[True])
    registry = ProcessingRows()
    standalone_registry = ProcessingRows()
    counts = {}
    for season, seasonname in season_names.items():
        rows = []
        embedded_rows = []
        route_entries = []
        standalone_entries = []
        choices = set()
        sort_values = []
        embedded_sort_values = []
        for p in P:
            if not (
                regular_seasons.intersection(p["seasons"])
                if season == "all"
                else season in p["seasons"]
            ):
                continue
            unlock, _ = classify(p["seedPurchaseAvailable"])
            source_label = source_labels[p["pack"]]
            items = list(p["yields"])
            for item in items:
                routes = [r for r in R[item] if not r["disabled"]]
                title = (
                    objects_by_id[item]["name"]
                    + "（"
                    + pack.get(p["pack"], p["pack"])
                    + "）"
                )
                base = objects_by_id[item]["price"]
                tiller = objects_by_id[item]["category"] in [-75, -79, -80]
                future_raw = math.floor(base * (1.1 if tiller else 1) + 1e-8)
                for r in routes or [None]:
                    machines = list(r["machines"]) if r else []
                    machine = machines[0] if r else "none"
                    selection = (
                        machine if len(machines) < 2 else "chain:" + "|".join(machines)
                    )
                    name = (
                        " → ".join(MN[mid][0] for mid in machines)
                        if r
                        else "无加工路线"
                    )
                    if r is not None:
                        choices.add((selection, name))
                    state = (
                        " → ".join(
                            '<button type="button" class="device-acquisition-link" '
                            'data-device="'
                            + html.escape(mid, quote=True)
                            + '" title="查看获取条件、后续步骤与制作材料">'
                            + html.escape(acquisition[mid]["summary"])
                            + "</button>"
                            for mid in machines
                        )
                        if r
                        else "无需设备"
                    )
                    fnet = r["net"] if r else future_raw
                    work = r["workload"] if r else 0
                    fg = fnet - future_raw
                    data = {
                        "cropKey": p["seed"] + ":" + item,
                        "itemId": item,
                        "selectionId": selection,
                        "machineIds": machines,
                        "work": work,
                        "bulk": bool(r and r.get("bulk")),
                        "none": r is None,
                    }
                    data["rawPrices"] = {
                        "none": base,
                        "nonartisan": future_raw,
                        "artisan": future_raw,
                    }
                    data["unlock"] = unlock
                    data["conditionLabel"] = condition_label(r, condition_sources)
                    data["plantingId"] = p["seed"]
                    data["seasons"] = p["seasons"]
                    data["kind"] = p["kind"]
                    data = processing_records.prepare_record(
                        data, r, d, content_packs=route_packs(r) if r else []
                    )
                    fsale = data["salePrices"]["artisan"]
                    standalone_id = standalone_registry.register(data)
                    marker = standalone_registry.marker(standalone_id)
                    time = (
                        " → ".join(_step_time(step) for step in r["steps"])
                        if r
                        else "—"
                    )
                    desc = (
                        " → ".join(
                            [
                                data["timings"][0]["inputName"],
                                *(entry["outputName"] for entry in data["timings"]),
                            ]
                        )
                        if data["timings"]
                        else "没有适用设备配方"
                    )
                    if data["conditionLabel"]:
                        desc += "；适用前提：" + data["conditionLabel"]
                    products = "、".join(
                        html.escape(
                            product["label"]
                            + (
                                {1: "（银星）", 2: "（金星）", 4: "（铱星）"}.get(
                                    product["quality"], ""
                                )
                            )
                        )
                        + " × "
                        + f(product["count"], 1)
                        + ("（副产物）" if product["role"] == "coproduct" else "")
                        for product in data["products"]
                    )
                    product_names = "、".join(
                        product["label"] for product in data["products"]
                    )
                    rows.append(
                        [
                            marker + html.escape(title),
                            products or "—",
                            html.escape(source_label),
                            html.escape(name),
                            f(future_raw),
                            f(fsale) if r else "—",
                            f(fg),
                            f(fg / work) if work else "—",
                            html.escape(desc),
                            f(r["rawCount"], 1) if r else "—",
                            f(r["outputCount"], 1) if r else "—",
                            html.escape(time),
                            state,
                        ]
                    )
                    sort_values.append(
                        [
                            title,
                            product_names,
                            source_label,
                            name,
                            future_raw,
                            fsale if r else None,
                            fg if r else None,
                            fg / work if work and not r.get("bulk") else None,
                            desc,
                            r["rawCount"] if r else None,
                            r["outputCount"] if r else None,
                            data["batchMinutes"] if r else None,
                            " → ".join(acquisition[mid]["summary"] for mid in machines)
                            if r
                            else "无需设备",
                        ]
                    )
                    standalone_entries.append([standalone_id, title, desc])
                    if unlock != "disabled":
                        record_id = registry.register(data)
                        embedded_rows.append(
                            [
                                registry.marker(record_id) + html.escape(title),
                                *rows[-1][1:],
                            ]
                        )
                        embedded_sort_values.append(sort_values[-1])
                        route_entries.append([record_id, title, desc])
        counts[season] = len(rows)
        if section_devices is not None:
            section_devices["priority-" + season] = [
                mid
                for mid, _ in sorted(choices, key=lambda choice: choice[1])
                if mid != "none"
            ]
        output += _section(
            templates,
            season=season,
            season_label=seasonname,
            choices=choices,
            assembly=assemblies[False],
            table=table(
                headers,
                rows,
                column_ids=column_ids,
                column_units=column_units,
                fixed_column="name",
                sort_values=sort_values,
                column_kinds=column_kinds,
                column_widths=column_widths,
                column_alignments=column_alignments,
            ),
        )
        rendered_rows = []
        embedded_output += _section(
            templates,
            season=season,
            season_label=seasonname,
            choices=choices,
            assembly=assemblies[True],
            table=table(
                headers,
                embedded_rows,
                deferred_rows_sink=rendered_rows,
                column_ids=column_ids,
                column_units=column_units,
                fixed_column="name",
                sort_values=embedded_sort_values,
                column_kinds=column_kinds,
                column_widths=column_widths,
                column_alignments=column_alignments,
            ),
        )
        registry.defer("priority-" + season, route_entries, rendered_rows)
        standalone_registry.defer("priority-" + season, standalone_entries, None)
    return (
        output,
        embedded_output,
        standalone_registry.scripts(include_bodies=False, assembly=assemblies[False]),
        registry.scripts(assembly=assemblies[True]),
        counts,
    )
