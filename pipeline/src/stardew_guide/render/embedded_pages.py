"""Combine complete current views and render the explicit animal template.

Rendering layer: crop/fish producers own their final layouts and resources.
This consumer checks only their explicit contracts, without inspecting HTML,
moving data blocks, searching resource text, or reconstructing business inputs.
"""

import json
from html import escape
from string import Template

from stardew_guide.render.global_controls import assets as global_assets
from stardew_guide.render.guide_help import render_help
from stardew_guide.render.page_assembly import expand_assembly
from stardew_guide.render.page_assets import embedded_assets

ANIMAL_MODEL_RESOURCES = (
    "web/pc/ui/semantic-columns.js",
    "web/pc/platform/page-lifecycle.js",
    "web/pc/ui/column-order.js",
    "web/pc/ui/processing-atlas-state.js",
    "web/pc/features/animals/content-model.js",
    "web/core/domains/animals/planning.js",
    "web/pc/features/animals/presenter.js",
    "web/pc/features/animals/processing-model.js",
    "web/pc/features/animals/state.js",
    "web/pc/features/animals/application.js",
    "web/pc/features/animals/storage.js",
    "web/pc/ui/processing-atlas-view.js",
)


def render(
    crop_view, fish_view, animal_template, animals, profile, source, *, assembly
):
    """Render four complete pages and their explicit same-scenario assemblies."""
    if (
        not isinstance(crop_view, dict)
        or set(crop_view) != {"pages", "assemblies"}
        or not isinstance(crop_view["pages"], dict)
        or set(crop_view["pages"]) != {"planting", "processing"}
        or not isinstance(crop_view["assemblies"], dict)
        or set(crop_view["assemblies"]) != set(crop_view["pages"])
        or any(
            not isinstance(page, str) or not page
            for page in crop_view["pages"].values()
        )
    ):
        raise ValueError("Unsupported explicit crop rendered view")
    if any(
        expand_assembly(crop_view["assemblies"][kind]) != page
        for kind, page in crop_view["pages"].items()
    ):
        raise ValueError("Explicit crop assembly differs from rendered view")
    if (
        not isinstance(fish_view, dict)
        or set(fish_view) != {"page", "assembly"}
        or not isinstance(fish_view["page"], str)
        or not fish_view["page"]
    ):
        raise ValueError("Unsupported explicit fish rendered view")
    if expand_assembly(fish_view["assembly"]) != fish_view["page"]:
        raise ValueError("Explicit fish assembly differs from rendered view")
    if profile not in ("vanilla", "modded"):
        raise ValueError("Unknown animal render profile")
    assets = embedded_assets("animals", source)
    # Template substitution is deliberately one pass: source data can contain
    # placeholder-looking text without being interpreted as another render slot.
    animal_page = Template(animal_template).substitute(
        {
            "profile": assembly.parameter(
                "text:profile", escape(profile, quote=True), kind="text"
            ),
            "theme_style": source("web/pc/ui/tokens.css"),
            "head_assets": assets["head"],
            "global_assets": global_assets(
                embedded=True, profile=profile, source=source, assembly=assembly
            ),
            "animal_style": source("web/pc/features/animals/report.css")
            + source("web/pc/ui/view-tabs.css")
            + source("web/pc/ui/processing-atlas.css"),
            "help": render_help(
                "animals", profile, source, hidden=False, assembly=assembly
            ),
            "data": assembly.parameter(
                "data:animal-data",
                json.dumps(animals, ensure_ascii=False).replace("<", "\\u003c"),
                kind="data",
            ),
            "model": "\n".join(source(path) for path in ANIMAL_MODEL_RESOURCES),
            "ui": source("web/pc/features/animals/view.js"),
            "body_end": assets["body_end"],
        }
    )
    finished = assembly.finish(animal_page)
    return {
        "pages": {
            "planting": crop_view["pages"]["planting"],
            "processing": crop_view["pages"]["processing"],
            "fish": fish_view["page"],
            "animals": finished["html"],
        },
        "assemblies": {
            **crop_view["assemblies"],
            "fish": fish_view["assembly"],
            "animals": finished["assembly"],
        },
    }
