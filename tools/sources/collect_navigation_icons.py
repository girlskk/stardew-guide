"""Collect the six explicit native module icons without changing game assets.

Maintenance layer only. Inputs are the installed game's vanilla textures plus
the declared public native assets. Captures merge by native identity into the
public image catalogue; ordinary builds only read that evidence. No game or
save is started.
"""

from __future__ import annotations

import argparse
import sys
from datetime import datetime, timezone
from pathlib import Path

from collect_cooking_icons import XnbTextures, data_url, texture_name

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))

from public_icon_collection import merge_ui_capture
from stardew_guide.data.public_assets import asset_path, asset_reference, read_asset

WORK = Path(__file__).resolve().parents[2]

ASSETS_ROOT = WORK / "data_sources/assets"
OBJECT_ICONS = {"crops": "400", "fish": "163", "cooking": "204"}
ANIMAL_ID = "White Chicken"


def capture(
    game_root: Path,
    objects_path: Path,
    animals_path: Path,
    game_version: str,
    weapons_path: Path,
) -> dict:
    """Resolve native identities first, then use their explicit texture fields."""
    if objects_path.resolve() != asset_path(ASSETS_ROOT, "Data/Objects"):
        raise ValueError("Objects input must be the declared public game assets")
    if animals_path.resolve() != asset_path(ASSETS_ROOT, "Data/FarmAnimals"):
        raise ValueError("FarmAnimals input must be the declared public game assets")
    if weapons_path.resolve() != asset_path(ASSETS_ROOT, "Data/Weapons"):
        raise ValueError("Weapons input must be the declared public game assets")
    objects = read_asset(ASSETS_ROOT, "Data/Objects")
    animals = read_asset(ASSETS_ROOT, "Data/FarmAnimals")
    specifications = {}
    for module_id, native_id in OBJECT_ICONS.items():
        record = objects[native_id]
        index = record["SpriteIndex"]
        if isinstance(index, bool) or not isinstance(index, int) or index < 0:
            raise ValueError("Invalid native object sprite index: " + native_id)
        specifications[module_id] = dict(
            entityKind="object",
            nativeId="(O)" + native_id,
            sourceAsset=texture_name(record.get("Texture")),
            spriteIndex=index,
            spriteWidth=16,
            spriteHeight=16,
            sourceRefs=[asset_reference(ASSETS_ROOT, "Data/Objects") + "#" + native_id],
        )
    animal = animals[ANIMAL_ID]
    width, height = animal["SpriteWidth"], animal["SpriteHeight"]
    if any(
        isinstance(value, bool) or not isinstance(value, int) or value <= 0
        for value in (width, height)
    ):
        raise ValueError("Invalid native animal sprite dimensions")
    specifications["animals"] = dict(
        entityKind="farm-animal",
        nativeId=ANIMAL_ID,
        variantId="adult",
        sourceAsset=animal["Texture"].replace("\\", "/"),
        spriteIndex=0,
        spriteWidth=width,
        spriteHeight=height,
        sourceRefs=[asset_reference(ASSETS_ROOT, "Data/FarmAnimals") + "#" + ANIMAL_ID],
    )
    keg = read_asset(ASSETS_ROOT, "Data/BigCraftables")["12"]
    specifications["processing"] = dict(
        entityKind="big-craftable",
        nativeId="(BC)12",
        sourceAsset=keg["Texture"] or "TileSheets/Craftables",
        spriteIndex=keg["SpriteIndex"],
        spriteWidth=16,
        spriteHeight=32,
        sourceRefs=[asset_reference(ASSETS_ROOT, "Data/BigCraftables") + "#12"],
    )
    weapon = read_asset(ASSETS_ROOT, "Data/Weapons")["65"]
    specifications["combat"] = dict(
        entityKind="weapon",
        nativeId="(W)65",
        sourceAsset=weapon.get("Texture") or "TileSheets/weapons",
        spriteIndex=weapon["SpriteIndex"],
        spriteWidth=16,
        spriteHeight=16,
        sourceRefs=[asset_reference(ASSETS_ROOT, "Data/Weapons") + "#65"],
    )
    textures = XnbTextures(game_root)
    loaded, modules = {}, {}
    for module_id in ("crops", "processing", "fish", "animals", "cooking", "combat"):
        spec = specifications[module_id]
        asset = spec["sourceAsset"]
        if asset not in loaded:
            loaded[asset] = textures.read(asset)
        image, path = loaded[asset]
        width, height, index = (
            spec["spriteWidth"],
            spec["spriteHeight"],
            spec["spriteIndex"],
        )
        left = index * width % image.width
        top = index * width // image.width * height
        if left + width > image.width or top + height > image.height:
            raise ValueError("Native sprite exceeds its texture: " + module_id)
        icon = image.crop((left, top, left + width, top + height))
        if icon.getbbox() is None:
            raise ValueError("Native module icon is empty: " + module_id)
        modules[module_id] = dict(
            **spec,
            sourceRect=[left, top, width, height],
            sourceTextureSize=list(image.size),
            capturedFrom=str(path),
            dataUrl=data_url(icon),
        )
    return dict(
        schemaVersion=3,
        sourceId="navigation-icons",
        gameVersion=game_version,
        capturedAt=datetime.now(timezone.utc).isoformat(),
        purpose="Native icons for the six handbook module entry points",
        consumer="shell_page.render_shell: module navigation and home cards",
        sourceInputs=dict(
            objects=str(objects_path),
            farmAnimals=str(animals_path),
            bigCraftables=str(asset_path(ASSETS_ROOT, "Data/BigCraftables")),
            weapons=str(weapons_path),
        ),
        modules=modules,
    )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--game-root", type=Path, required=True)
    parser.add_argument("--objects", type=Path, required=True)
    parser.add_argument("--farm-animals", type=Path, required=True)
    parser.add_argument("--weapons", type=Path, required=True)
    parser.add_argument("--game-version", required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    output = args.output.resolve()
    if output != (WORK / "data_sources/icons/manifest.json").resolve():
        parser.error("--output must be data_sources/icons/manifest.json")
    if not args.game_version.strip():
        parser.error("--game-version must identify the verified installed game")
    try:
        result = capture(
            args.game_root.resolve(),
            args.objects.resolve(),
            args.farm_animals.resolve(),
            args.game_version,
            args.weapons.resolve(),
        )
        merge_ui_capture(
            output,
            result["modules"],
            group="navigation",
            captured_at=result["capturedAt"],
        )
        print("Collected six native navigation icons:", output)
        return 0
    except Exception as error:
        print("Navigation icon collection failed:", error)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
