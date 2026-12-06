"""生成供 PC 页面和手机导出共同读取的料理与战斗事实。"""

import json
from pathlib import Path

from pipeline.data import cooking_inputs
from pipeline.data.combat_sources import load as load_combat_sources
from pipeline.data.content_packs import catalogue, validate_content_pack_owners
from pipeline.data.cooking_catalogue import build_catalogue
from pipeline.data.cooking_ingredient_sources import (
    build as build_ingredient_sources,
)
from pipeline.data.cooking_sources import load as load_cooking_sources
from pipeline.data.guide_context import PROFILE, SOURCE_W


def main():
    work = Path.cwd()

    def read_json(relative):
        return json.loads((work / relative).read_text("utf8"))

    crops = read_json("planting-facts.json")
    animals = read_json("animal-data.json")
    fish = read_json("fish-prices.json")
    validate_content_pack_owners(crops["visiblePlants"], fish, animals["animals"])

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
    (work / "cooking-data.json").write_text(
        json.dumps(cooking, ensure_ascii=False), "utf8"
    )
    combat = load_combat_sources(SOURCE_W, PROFILE, catalogue())
    (work / "combat-data.json").write_text(
        json.dumps(combat, ensure_ascii=False), "utf8"
    )


if __name__ == "__main__":
    main()
