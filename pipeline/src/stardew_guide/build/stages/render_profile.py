"""Render complete embedded views from explicit adjacent model outputs.

Build adapter: reads same-scenario prepared crop views/models, fish report and
animal data, checks their source catalogue, then calls the public renderer.
Packaging receives the result and never reconstructs domain inputs from HTML.
"""

import json
import sys
from pathlib import Path

from stardew_guide.build.json_payload import encode_json_payload
from stardew_guide.data import cooking_inputs
from stardew_guide.data.combat_sources import load as load_combat_sources
from stardew_guide.data.content_packs import catalogue, validate_sources
from stardew_guide.data.cooking_sources import load as load_cooking_sources
from stardew_guide.data.guide_context import PROFILE, SOURCE_W, provenance
from stardew_guide.render.combat_page import render_page as render_combat_page
from stardew_guide.render.cooking_ingredient_sources import (
    build as build_ingredient_sources,
)
from stardew_guide.render.cooking_model import build_catalogue
from stardew_guide.render.cooking_page import render_page as render_cooking_page
from stardew_guide.render.embedded_pages import render
from stardew_guide.render.global_controls import assets as global_assets
from stardew_guide.render.page_assembly import PageAssembly

W = Path.cwd()


def main(*, structured_only=False):
    def read_json(relative):
        return json.loads((W / relative).read_text("utf8"))

    def source(relative):
        return (W / relative).read_text("utf8")

    crops = read_json("crop-page-model.json")
    animals = read_json("animal-data.json")
    fish = read_json("fish-prices.json")
    validate_sources(crops["visiblePlants"], fish, animals["animals"])
    meta, packs = provenance(), catalogue()
    if not structured_only:
        animal_assembly = PageAssembly(source)
        rendered = render(
            read_json("rendered-crop-view.json"),
            read_json("rendered-fish-view.json"),
            source("pipeline/src/stardew_guide/render/templates/animals.html"),
            animals,
            PROFILE,
            animal_assembly.source,
            assembly=animal_assembly,
        )
        pages, assemblies = rendered["pages"], rendered["assemblies"]
    cooking_scenario = PROFILE
    cooking_sources = load_cooking_sources(SOURCE_W, cooking_scenario)
    machine_input_states = cooking_inputs.build_input_states(
        cooking_sources,
        crops=crops,
        fish=fish,
        animals=animals,
        ponds=read_json("fish-ponds.json"),
    )
    cooking = build_catalogue(
        cooking_sources,
        cooking_scenario,
        animals=animals,
        machine_input_states=machine_input_states,
    )
    cooking["ingredientSources"] = build_ingredient_sources(
        cooking,
        crops=crops,
        fish=fish,
        animals=animals,
        sources=cooking_sources,
        processing_routes=read_json("results.json")["routes"],
        machine_input_states=machine_input_states,
    )
    cooking["ingredientSourcePacks"] = sorted(
        {
            "V",
            *(
                pack
                for rows in cooking["ingredientSources"].values()
                for fact in rows
                for pack in fact["contentPacks"]
            ),
        }
    )
    (W / "cooking-data.json").write_text(
        json.dumps(cooking, ensure_ascii=False), "utf8"
    )
    if not structured_only:
        cooking_assembly = PageAssembly(source)
        cooking_markup = render_cooking_page(
            data=cooking,
            source=cooking_assembly.source,
            encoded_payload=encode_json_payload(
                cooking, format="stardew-cooking-data-gzip"
            ),
            global_assets=global_assets(
                embedded=True,
                profile=PROFILE,
                source=cooking_assembly.source,
                assembly=cooking_assembly,
            ),
            assembly=cooking_assembly,
        )
        cooking_rendered = cooking_assembly.finish(cooking_markup)
        pages["cooking"], assemblies["cooking"] = (
            cooking_rendered["html"],
            cooking_rendered["assembly"],
        )
    combat = load_combat_sources(SOURCE_W, PROFILE, packs)
    (W / "combat-data.json").write_text(json.dumps(combat, ensure_ascii=False), "utf8")
    if structured_only:
        return
    combat_assembly = PageAssembly(source)
    combat_markup = render_combat_page(
        combat,
        combat_assembly.source,
        encoded_payload=encode_json_payload(combat, format="stardew-combat-data-gzip"),
        global_assets=global_assets(
            embedded=True,
            profile=PROFILE,
            source=combat_assembly.source,
            assembly=combat_assembly,
        ),
        assembly=combat_assembly,
    )
    combat_rendered = combat_assembly.finish(combat_markup)
    pages["combat"], assemblies["combat"] = (
        combat_rendered["html"],
        combat_rendered["assembly"],
    )
    output = {
        "provenance": meta,
        "contentPacks": packs,
        "pages": pages,
        "assemblies": assemblies,
    }
    (W / "rendered-profile.json").write_text(
        json.dumps(output, ensure_ascii=False), "utf8"
    )
    print("Profile rendered:", meta["environmentLabel"], meta["scenario"])


if __name__ == "__main__":
    main(structured_only=sys.argv[1:] == ["--structured-only"])
