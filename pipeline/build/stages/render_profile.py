"""从同目录下明确的模型产物渲染完整嵌入视图。

构建适配器读取同场景已准备好的作物视图和模型、鱼类报告及动物数据，
核对来源目录后调用公开渲染器。打包直接接收结果，领域输入来自原始模型。
"""

import json
from pathlib import Path

from pipeline.build.json_payload import encode_json_payload
from pipeline.data.content_packs import catalogue
from pipeline.data.guide_context import PROFILE, provenance
from pipeline.render.combat_page import render_page as render_combat_page
from pipeline.render.cooking_page import render_page as render_cooking_page
from pipeline.render.embedded_pages import render
from pipeline.render.global_controls import assets as global_assets
from pipeline.render.page_assembly import PageAssembly

W = Path.cwd()


def main():
    def read_json(relative):
        return json.loads((W / relative).read_text("utf8"))

    def source(relative):
        return (W / relative).read_text("utf8")

    animals = read_json("animal-data.json")
    meta, packs = provenance(), catalogue()
    cooking = read_json("cooking-data.json")
    combat = read_json("combat-data.json")

    animal_assembly = PageAssembly(source)
    rendered = render(
        read_json("rendered-crop-view.json"),
        read_json("rendered-fish-view.json"),
        source("pipeline/render/templates/animals.html"),
        animals,
        PROFILE,
        animal_assembly.source,
        assembly=animal_assembly,
    )
    pages, assemblies = rendered["pages"], rendered["assemblies"]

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
    main()
