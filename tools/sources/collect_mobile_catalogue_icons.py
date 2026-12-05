"""Capture seventeen explicit native sprites for cold-start mobile navigation.

Fourteen sprites reuse declared captures, including the native Starfruit Wine
color variant. Milk, a fishing bobber and the first Mummy frame are finite
native captures from the matched installation. Normal builds read only this evidence.
"""

from __future__ import annotations

import argparse
import copy
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(
    0, str(Path(__file__).resolve().parents[2] / ".build/dependencies/pylibs")
)
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))

from collect_cooking_icons import XnbTextures, data_url, texture_name
from public_icon_collection import merge_ui_capture
from stardew_guide.data.public_assets import asset_reference, read_asset
from stardew_guide.data.public_icons import image, read_catalogue, ui_images

WORK = Path(__file__).resolve().parents[2]

VERSION = "1.6.15.24356"
OUTPUT = WORK / "data_sources/icons/manifest.json"
ASSETS_ROOT = WORK / "data_sources/assets"
COPIED = {
    "seeds": "(O)472",
    "crops": "(O)24",
    "flowers": "(O)591",
    "honey": "(O)340",
    "trees": "(O)628",
    "shrubs": "(O)251",
    "fish": "(O)900",
    "forage": "(O)18",
    "artisan-goods": "(O)348",
    "equipment": "(W)65",
    "trinkets": "(TR)FairyBox",
}
STARFRUIT_WINE = json.dumps(
    ["(O)348", "game-flavor", "wine", "(O)268", 0], separators=(",", ":")
)
NAVIGATION = {"animals": "animals", "devices": "processing", "cooking": "cooking"}
CATEGORY_IDS = (
    "seeds",
    "crops",
    "flowers",
    "honey",
    "trees",
    "shrubs",
    "fish",
    "animals",
    "animal-products",
    "forage",
    "cooking",
    "artisan-goods",
    "devices",
    "sites",
    "equipment",
    "trinkets",
    "monsters",
)


def native_sprite_defaults(game):
    """Retain the constructor chain that owns the default monster frame width."""
    import clr

    clr.AddReference(str(game / "smapi-internal/Mono.Cecil.dll"))
    from Mono.Cecil import AssemblyDefinition

    assembly = AssemblyDefinition.ReadAssembly(str(game / "Stardew Valley.dll"))
    try:
        if str(assembly.Name.Version) != VERSION:
            raise ValueError("Matched game assembly version required")
        owner = next(
            t
            for t in assembly.MainModule.Types
            if str(t.FullName) == "StardewValley.AnimatedSprite"
        )
        signatures = (
            "System.Void StardewValley.AnimatedSprite::.ctor()",
            "System.Void StardewValley.AnimatedSprite::.ctor(System.String)",
            "System.Void "
            "StardewValley.AnimatedSprite::.ctor(Microsoft.Xna.Framework.Content.ContentManager,System.String)",
        )
        methods = []
        width = height = None
        for signature in signatures:
            method = next(m for m in owner.Methods if str(m.FullName) == signature)
            instructions = list(method.Body.Instructions)
            methods.append(
                dict(
                    signature=signature,
                    instructions=[
                        dict(
                            offset=int(i.Offset),
                            opcode=str(i.OpCode),
                            operand=str(i.Operand) if i.Operand is not None else None,
                        )
                        for i in instructions
                    ],
                )
            )
            if signature == signatures[0]:
                for index, instruction in enumerate(instructions):
                    if str(instruction.OpCode) != "stfld":
                        continue
                    target = str(instruction.Operand)
                    if target in (
                        "Netcode.NetInt StardewValley.AnimatedSprite::spriteWidth",
                        "Netcode.NetInt StardewValley.AnimatedSprite::spriteHeight",
                    ):
                        load, constructor = instructions[index - 2 : index]
                        if (
                            str(load.OpCode) != "ldc.i4.s"
                            or str(constructor.OpCode) != "newobj"
                            or str(constructor.Operand)
                            != "System.Void Netcode.NetInt::.ctor(System.Int32)"
                        ):
                            raise ValueError(
                                "Native sprite dimensions initializer changed"
                            )
                        if target.endswith("::spriteWidth"):
                            width = int(load.Operand)
                        else:
                            height = int(load.Operand)
        if (width, height) != (16, 24):
            raise ValueError("Default native sprite dimensions changed")
        return width, methods
    finally:
        assembly.Dispose()


def crop_native(textures, *, native_id, asset, rect, source_refs):
    image, path = textures.read(asset)
    x, y, width, height = rect
    if (
        min(x, y) < 0
        or min(width, height) <= 0
        or x + width > image.width
        or y + height > image.height
    ):
        raise ValueError("Native catalogue sprite exceeds texture: " + native_id)
    sprite = image.crop((x, y, x + width, y + height))
    if sprite.getbbox() is None:
        raise ValueError("Empty native catalogue sprite: " + native_id)
    return dict(
        nativeId=native_id,
        sourceAsset=asset,
        sourceRect=rect,
        sourceTextureSize=list(image.size),
        capturedFrom=str(path),
        sourceRefs=source_refs,
        dataUrl=data_url(sprite),
    )


def capture(game):
    icons = {}
    catalogue = read_catalogue(OUTPUT)
    for category, native in COPIED.items():
        original = image(catalogue, native)
        icons[category] = dict(
            nativeId=native,
            sourceRect=list(original["sourceRect"]),
            sourceAsset=original.get("sourceTexture") or original.get("sourceAsset"),
            sourceRefs=copy.deepcopy(original["sourceRefs"]),
            dataUrl=original["dataUrl"],
        )
    icons["artisan-goods"]["derivedId"] = STARFRUIT_WINE
    navigation = ui_images(catalogue, "navigation")
    for category, key in NAVIGATION.items():
        original = navigation[key]
        icons[category] = dict(
            nativeId=original["nativeId"],
            sourceRect=list(original["sourceRect"]),
            sourceAsset=original["sourceAsset"],
            sourceRefs=copy.deepcopy(original["sourceRefs"]),
            dataUrl=original["dataUrl"],
        )
    textures = XnbTextures(game)
    objects = read_asset(ASSETS_ROOT, "Data/Objects")
    for category, native in (("animal-products", "184"), ("sites", "695")):
        original = objects[native]
        asset, index = texture_name(original.get("Texture")), original["SpriteIndex"]
        texture, _ = textures.read(asset)  # Initializes the existing CPU-only decoder.
        if type(index) is not int or index < 0:
            raise ValueError("Explicit native object sprite index required")
        rect = [index * 16 % texture.width, index * 16 // texture.width * 16, 16, 16]
        icons[category] = crop_native(
            textures,
            native_id="(O)" + native,
            asset=asset,
            rect=rect,
            source_refs=[asset_reference(ASSETS_ROOT, "Data/Objects") + "#" + native],
        )
    width, methods = native_sprite_defaults(game)
    monsters = read_asset(ASSETS_ROOT, "Data/Monsters")
    if "Mummy" not in monsters:
        raise ValueError("Declared native monster identity required")
    semantic = "data_sources/semantics/game/"
    mummy = (
        WORK / (semantic + "StardewValley.Monsters.Mummy.decompiled.cs")
    ).read_text("utf8")
    if (
        ': base("Mummy", position)' not in mummy
        or "Sprite.SpriteHeight = 32;" not in mummy
    ):
        raise ValueError("Declared Mummy constructor evidence changed")
    if 'new AnimatedSprite("Characters\\\\Monsters\\\\" + name)' not in (
        WORK / (semantic + "StardewValley.Monsters.Monster.decompiled.cs")
    ).read_text("utf8"):
        raise ValueError("Declared native monster texture naming changed")
    icons["monsters"] = crop_native(
        textures,
        native_id="Mummy",
        asset="Characters/Monsters/Mummy",
        rect=[0, 0, width, 32],
        source_refs=[
            asset_reference(ASSETS_ROOT, "Data/Monsters") + "#Mummy",
            "semantics:game/StardewValley.Monsters.Mummy.decompiled.cs",
            "semantics:game/StardewValley.Monsters.Monster.decompiled.cs",
            "native-icons:rules/sprite-defaults#System.Void StardewValley.AnimatedSprite::.ctor()",
        ],
    )
    if set(icons) != set(CATEGORY_IDS):
        raise ValueError(
            "All and only current seventeen categories must have native sprites"
        )
    return dict(
        schemaVersion=1,
        sourceId="mobile-catalogue-icons",
        gameVersion=VERSION,
        capturedAt=datetime.now(timezone.utc).isoformat(),
        purpose="Independent lightweight native sprites for all seventeen mobile catalogue categories",
        nativeSpriteMethods=methods,
        icons={key: icons[key] for key in CATEGORY_IDS},
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--game-root", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if args.output.resolve() != OUTPUT.resolve():
        raise ValueError("Catalogue sprite evidence has one explicit maintained output")
    result = capture(args.game_root.resolve())
    merge_ui_capture(
        OUTPUT,
        result["icons"],
        group="catalogue",
        captured_at=result["capturedAt"],
        rules={"sprite-defaults": result["nativeSpriteMethods"]},
    )
    print(
        json.dumps(
            dict(
                path=str(OUTPUT),
                icons=len(result["icons"]),
                gameVersion=result["gameVersion"],
            )
        )
    )


if __name__ == "__main__":
    main()
