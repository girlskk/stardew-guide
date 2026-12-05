"""Compose crop reports from prepared rows, explicit inputs and resource slots.

Layer: rendering. Inputs are same-scenario rendered sections, crop page records,
source metadata and an injected resource reader. This module performs no I/O,
domain calculations, or inspection of a previously completed report.
"""

from html import escape
from string import Template

from stardew_guide.render.crop_inputs import validate_inputs
from stardew_guide.render.crop_layout import controls
from stardew_guide.render.guide_help import crop_help, render_help
from stardew_guide.render.page_assets import (
    STANDALONE_HEAD,
    crop_content,
    embedded_assets,
    json_script,
    tags,
)

CROP_EARLY_CONTROLLERS = (
    "web/pc/ui/semantic-columns.js",
    "web/pc/platform/page-lifecycle.js",
    "web/pc/ui/column-order.js",
    "web/pc/features/crops/columns.js",
    "web/pc/features/crops/planting-state.js",
    "web/pc/features/crops/storage.js",
    ".build/pc/browser-runtime/processing-costs.js",
    ".build/pc/browser-runtime/season-calendar.js",
    ".build/pc/browser-runtime/planting-model.js",
    "web/pc/features/crops/application.js",
)
CROP_TAIL_CONTROLLERS = (
    "web/pc/ui/device-picker.js",
    "web/pc/features/crops/runtime.js",
    "web/pc/features/crops/detail-view.js",
    "web/pc/features/crops/details.js",
    "web/pc/features/crops/controls.js",
    "web/pc/features/crops/season-filters.js",
)
CROP_EMBEDDED_PANELS = (
    "web/pc/features/crops/transition.js",
    "web/pc/features/crops/panels.js",
)


def render_page(
    *,
    seasonal,
    honey,
    aging,
    crop_inputs,
    profile,
    environment_label,
    embedded,
    global_assets,
    global_controls,
    source,
    assembly=None,
):
    """Render one complete layout without reparsing or editing its final HTML."""
    if profile not in ("vanilla", "modded"):
        raise ValueError("Unknown crop render profile")
    validate_inputs(crop_inputs)
    template = source(
        "pipeline/src/stardew_guide/render/templates/crop-page.html"
    ).removesuffix("\n")
    before, opening, remainder = template.partition("<!--if:standalone-->")
    chrome, closing, after = remainder.partition("<!--endif:standalone-->")
    if not opening or not closing or "<!--if:" in chrome or "<!--if:" in after:
        raise ValueError("Invalid explicit crop layout template")
    template = before + ("" if embedded else chrome) + after
    if "<!--if:" in template or "<!--endif:" in template:
        raise ValueError("Unknown crop layout condition")
    slots = (
        embedded_assets("planting", source)
        if embedded
        else {
            "head": tags((*STANDALONE_HEAD, "web/pc/ui/dialog-dismiss.js"), source),
            "after_main": "",
            "body_end": "",
        }
    )
    title = "星露谷 " + escape(environment_label) + " 作物收益与加工全表"
    help_markup = (
        render_help("crops", profile, source, assembly=assembly)
        if embedded
        else "<!--standalone-crop-help-start-->"
        '<section id="crop-data-info" aria-label="数据说明">'
        + crop_help(source, profile, assembly=assembly)
        + "</section><!--standalone-crop-help-end-->"
    )
    inputs = (
        (
            json_script(
                "planting-unlock-data",
                crop_inputs["unlocks"],
                method=True,
                assembly=assembly,
            ),
            json_script(
                "planting-method-data",
                crop_inputs["methods"],
                method=True,
                assembly=assembly,
            ),
        )
        if embedded
        else ()
    )
    return Template(template).substitute(
        {
            "profile": assembly.parameter("text:profile", escape(profile), kind="text")
            if assembly is not None
            else escape(profile),
            "app_kind": ' data-app-kind="planting"',
            "title": assembly.parameter("text:title", title, kind="text")
            if assembly is not None
            else title,
            "theme_style": source("web/pc/ui/tokens.css"),
            "embedded_head": slots["head"],
            "transition": json_script(
                "season-transition-data",
                crop_inputs["transition"],
                compact=True,
                assembly=assembly,
            )
            if embedded
            else "",
            "view_data": json_script(
                "crop-view-data", crop_inputs["views"], assembly=assembly
            ),
            "global_assets": global_assets,
            "global_controls": ""
            if embedded
            else '<div class="guide-global-standalone">' + global_controls + "</div>",
            "report_style": source("web/pc/ui/report.css"),
            "table_style": source("web/pc/ui/report-table.css"),
            "view_tabs_style": source("web/pc/ui/view-tabs.css"),
            "crop_style": source("web/pc/features/crops/report.css")
            + source("web/pc/features/crops/details.css"),
            "device_picker_style": source("web/pc/ui/device-picker.css"),
            "acquisition_style": source("web/pc/ui/plant-acquisition.css"),
            "early_controllers": tags(CROP_EARLY_CONTROLLERS, source),
            "acquisition_data": json_script(
                "plant-acquisition-data", crop_inputs["acquisitions"], assembly=assembly
            ),
            "acquisition_controller": source("web/pc/features/crops/acquisition.js"),
            "seasonal": seasonal,
            "honey_controls": controls("honey"),
            "honey": honey,
            "aging_controls": controls(
                "aging",
                '<input class="filter" data-target="aging" '
                'placeholder="搜索陈酿作物" aria-label="筛选陈酿表">',
            ),
            "aging": aging,
            "help": help_markup,
            "details_dialog": source(
                "pipeline/src/stardew_guide/render/templates/crop-detail-dialog.html"
            ),
            "content_inputs": crop_content(
                crop_inputs["content"], source, inputs=inputs, assembly=assembly
            )
            if embedded
            else "",
            "after_main": slots["after_main"],
            "table_sort_controller": source("web/pc/ui/table-sort.js"),
            "unlock_input": ""
            if embedded
            else "".join(
                (
                    json_script(
                        "planting-unlock-data",
                        crop_inputs["unlocks"],
                        method=True,
                        assembly=assembly,
                    ),
                    json_script(
                        "planting-method-data",
                        crop_inputs["methods"],
                        method=True,
                        assembly=assembly,
                    ),
                )
            )
            + crop_content(crop_inputs["content"], source, assembly=assembly),
            "tail_controllers": tags(
                (
                    *CROP_TAIL_CONTROLLERS[:4],
                    *(CROP_EMBEDDED_PANELS if embedded else ()),
                    *CROP_TAIL_CONTROLLERS[4:],
                ),
                source,
            ),
            "body_end": slots["body_end"],
        }
    )
