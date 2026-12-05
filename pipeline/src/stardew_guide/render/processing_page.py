"""Compose processing reports from explicit prepared views and resource inputs.

Layer: rendering. The caller selects the eager or deferred body and registry,
supplies the current global context, and provides the resource reader. This
module performs no I/O, calculations, or parsing of a completed report.
"""

from html import escape
from string import Template

from stardew_guide.render.page_assets import (
    FRAME_HELP,
    STANDALONE_HEAD,
    crop_content,
    embedded_assets,
    json_script,
    tags,
)

PROCESSING_EARLY_CONTROLLERS = (
    "web/pc/ui/semantic-columns.js",
    "web/pc/platform/page-lifecycle.js",
    ".build/pc/browser-runtime/processing-costs.js",
    "web/pc/features/processing/model.js",
    "web/pc/features/processing/state.js",
    "web/pc/features/processing/application.js",
    "web/pc/features/processing/storage.js",
    "web/pc/ui/column-order.js",
)


def render_page(
    *,
    body,
    registry,
    catalogue,
    equipment,
    profile,
    embedded,
    global_context,
    global_controller,
    global_controls,
    cropmeta,
    source,
    assembly=None,
):
    """Render an explicit standalone or embedded processing page.

    ``body`` and ``registry`` must belong to the same selected layout. All
    structured business data is serialized intact; the layout only controls
    standalone navigation, the shared condition panel, and its declared kind.
    """
    if profile not in ("vanilla", "modded"):
        raise ValueError("Unknown processing render profile")
    template = source(
        "pipeline/src/stardew_guide/render/templates/processing-page.html"
    ).removesuffix("\n")
    before, opening, remainder = template.partition("<!--if:standalone-->")
    chrome, closing, after = remainder.partition("<!--endif:standalone-->")
    if not opening or not closing or "<!--if:" in chrome or "<!--if:" in after:
        raise ValueError("Invalid explicit processing layout template")
    template = before + ("" if embedded else chrome) + after
    if "<!--if:" in template or "<!--endif:" in template:
        raise ValueError("Unknown processing layout condition")

    def script(relative):
        return "<script>" + source(relative) + "</script>"

    assets = (
        embedded_assets("processing", source)
        if embedded
        else {
            "head": tags(STANDALONE_HEAD, source),
            "after_main": "",
            "body_end": tags(FRAME_HELP, source),
        }
    )
    return Template(template).substitute(
        {
            "profile": assembly.parameter("text:profile", escape(profile), kind="text")
            if assembly is not None
            else escape(profile),
            "theme_style": source("web/pc/ui/tokens.css"),
            "app_kind": ' data-app-kind="processing"',
            "head_assets": assets["head"],
            "body_end": assets["body_end"],
            "after_main": crop_content(cropmeta, source, assembly=assembly),
            "global_style": source("web/pc/shell/conditions-panel.css")
            + source("web/pc/ui/presentation.css")
            + source("web/pc/ui/dialog-chrome.css"),
            "registry": registry,
            "global_context": global_context,
            "global_controller": global_controller,
            "report_style": source("web/pc/ui/report.css"),
            "table_style": source("web/pc/ui/report-table.css"),
            "processing_style": source("web/pc/features/processing/report.css")
            + source("web/pc/ui/processing-atlas.css"),
            "device_picker_style": source("web/pc/ui/device-picker.css"),
            "view_tabs_style": source("web/pc/ui/view-tabs.css"),
            "device_acquisition_style": source(
                "web/pc/features/processing/device-acquisition.css"
            ),
            "plant_acquisition_style": source("web/pc/ui/plant-acquisition.css"),
            "global_controls": ""
            if embedded
            else '<div class="guide-global-standalone">' + global_controls + "</div>",
            "catalogue_script": json_script(
                "processing-catalogue-data", catalogue, assembly=assembly
            ),
            "equipment_script": json_script(
                "processing-equipment-data", equipment, assembly=assembly
            ),
            "equipment_section": source(
                "pipeline/src/stardew_guide/render/templates/processing-equipment.html"
            ),
            "equipment_controller": source(
                "web/pc/features/processing/equipment-view.js"
            ),
            "early_controllers": "".join(
                script(relative) for relative in PROCESSING_EARLY_CONTROLLERS
            ),
            "plant_acquisition_controller": source(
                "web/pc/features/crops/acquisition.js"
            ),
            "body": body,
            "table_sort_controller": source("web/pc/ui/table-sort.js"),
            "device_picker_controller": source("web/pc/ui/device-picker.js"),
            "processing_detail_controller": source(
                "web/pc/ui/processing-atlas-view.js"
            ),
            "comparison_controller": source("web/pc/features/processing/comparison.js"),
            "priority_controller": source("web/pc/features/processing/controls.js"),
            "device_acquisition_controller": source(
                "web/pc/features/processing/device-acquisition.js"
            ),
        }
    )
