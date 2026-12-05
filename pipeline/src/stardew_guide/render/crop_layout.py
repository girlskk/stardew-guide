"""Render crop hosts from explicit same-source table views and layout options.

Layer: rendering. Inputs are ordered rendered tables, search markup, visible
planting IDs and an injected template reader. No assets, pricing, HTML parsing,
browser state or source mutation; standalone and embedded share table records.
"""

from html import escape
from string import Template

TEMPLATES = "pipeline/src/stardew_guide/render/templates/"


def production_days(dates):
    """Compact the supplied month-day facts without changing their calendar."""
    if not isinstance(dates, list) or any(
        type(day) is not int or not 1 <= day <= 28 for day in dates
    ):
        raise ValueError("Production display requires explicit month-day integers")
    if not dates:
        return "无产出日"
    if dates == list(range(1, 29)):
        return "每日"
    if any(right <= left for left, right in zip(dates, dates[1:])):
        return "、".join(map(str, dates)) + "日"
    if len(dates) >= 3:
        step = dates[1] - dates[0]
        if step > 1 and dates == list(range(dates[0], 29, step)):
            return "每月从" + str(dates[0]) + "日起，每" + str(step) + "天产出"
    ranges = []
    start = end = dates[0]
    for day in dates[1:]:
        if day == end + 1:
            end = day
        else:
            ranges.append(str(start) if start == end else str(start) + "–" + str(end))
            start = end = day
    ranges.append(str(start) if start == end else str(start) + "–" + str(end))
    return "每月" + "、".join(ranges) + "日"


def controls(role, search=""):
    if not search:
        search = (
            '<input type="search" class="planting-search" aria-label="搜索表格" '
            'placeholder="搜索名称、获取方式">'
        )
    search_host = '<span data-role="planting-search-host">' + search + "</span>"
    return (
        '<div class="planting-controls" data-role="planting-controls" '
        'data-table-role="'
        + escape(role, quote=True)
        + '">'
        + search_host
        + "</div>"
        + (
            '<p class="crop-production-note">产出日按月内日期显示。</p>'
            if role == "woody"
            else ""
        )
    )


def bind_tables(views, assemblies, identity):
    """Bind an explicitly prepared table per layout; hosts remain common."""
    if assemblies is None:
        return views
    if not isinstance(identity, str) or not identity:
        raise ValueError("Crop table inputs require a declared view identity")
    return {
        mode: assemblies[mode == "embedded"].parameter(identity, markup, kind="markup")
        for mode, markup in views.items()
    }


def table_variants(
    render_table,
    headers,
    rows,
    *,
    visible_ids,
    assemblies=None,
    identity=None,
    **options,
):
    identities = options.get("plant_ids", options.get("source_plant_ids"))
    if identities is None or len(identities) != len(rows):
        raise ValueError("Crop table layout requires explicit row identities")
    standalone = render_table(headers, rows, **options)
    indices = [
        index for index, identity in enumerate(identities) if identity in visible_ids
    ]
    if len(indices) == len(rows):
        embedded = standalone
    else:
        row_fields = {
            "plant_ids",
            "row_packs",
            "source_plant_ids",
            "applicable_seasons",
            "sort_values",
            "entity_ids",
        }
        projected = {
            key: [value[index] for index in indices]
            if key in row_fields and value is not None
            else value
            for key, value in options.items()
        }
        embedded = render_table(
            headers, [rows[index] for index in indices], **projected
        )
    views = {"standalone": standalone, "embedded": embedded}
    return bind_tables(views, assemblies, identity)


def season(fragments, *, embedded, source):
    """Render one explicit layout without rebuilding any table business values."""
    mode = "embedded" if embedded else "standalone"
    values = {
        key: escape(fragments[key], quote=True) for key in ("season", "season_label")
    }
    values.update(
        {
            key: fragments[key][mode]
            for key in ("all_table", "comparison_table", "woody_table")
        }
    )
    values["all_controls"] = controls("seasonal", fragments["all_search"])
    values["comparison_controls"] = controls(
        "comparison", fragments["comparison_search"]
    )
    values["woody_controls"] = controls("woody")
    result = Template(source(TEMPLATES + "crop-season-" + mode + ".html")).substitute(
        values
    )
    if embedded:
        result += Template(source(TEMPLATES + "crop-woody-embedded.html")).substitute(
            values
        )
    return result
