"""Capture six explicitly evidenced native detail UI sprites, without a game run.

This maintenance command reads the current 1.6.15.24356 game assembly and two
vanilla XNB textures. Normal mobile builds consume only the resulting evidence.
The finite source rectangles come from Item.DrawMenuIcons and the energy,
health and default-currency branches of IClickableMenu.drawHoverText.
"""

from __future__ import annotations

import argparse
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(
    0, str(Path(__file__).resolve().parents[2] / ".build/dependencies/pylibs")
)

from collect_cooking_icons import XnbTextures, data_url
from public_icon_collection import merge_ui_capture

WORK = Path(__file__).resolve().parents[2]

VERSION = "1.6.15.24356"
SOURCE_ID = "native-icons"
OUTPUT = WORK / "data_sources/icons/manifest.json"


def capture(game_root):
    from pythonnet import load

    load("coreclr")
    import clr

    clr.AddReference(str(game_root / "smapi-internal/Mono.Cecil.dll"))
    from Mono.Cecil import AssemblyDefinition

    assembly = AssemblyDefinition.ReadAssembly(str(game_root / "Stardew Valley.dll"))
    try:
        if str(assembly.Name.Version) != VERSION:
            raise ValueError(
                "Only the explicitly verified game version may supply these sprites"
            )
        types = {str(row.FullName): row for row in assembly.MainModule.Types}
        item = next(
            method
            for method in types["StardewValley.Item"].Methods
            if str(method.Name) == "DrawMenuIcons"
        )
        hover = next(
            method
            for method in types["StardewValley.Menus.IClickableMenu"].Methods
            if str(method.Name) == "drawHoverText"
            and "System.Text.StringBuilder" in str(method.FullName)
        )
        loader_type = next(
            row
            for row in types["StardewValley.Game1"].NestedTypes
            if str(row.Name) == "<GetLoadContentEnumerator>d__630"
        )
        loader = next(
            method for method in loader_type.Methods if str(method.Name) == "MoveNext"
        )

        def excerpt(method, start, end):
            return dict(
                signature=str(method.FullName),
                instructions=[
                    str(row)
                    for row in method.Body.Instructions
                    if start <= row.Offset <= end
                ],
            )

        rules = {
            "quality": excerpt(item, 0, 0xFFFF),
            "restoration": excerpt(hover, 0x1087, 0x1248),
            "currency": excerpt(hover, 0x1600, 0x1723),
            "cursor-texture": excerpt(loader, 0x08AE, 0x08BD),
            "currency-texture": excerpt(loader, 0x0B42, 0x0B51),
        }
        text = {key: "\n".join(rule["instructions"]) for key, rule in rules.items()}
        required = {
            "quality": [
                "ldc.i4 338",
                "ldc.i4 400",
                "ldc.i4 346",
                "ldc.i4 392",
                "Game1::mouseCursors",
            ],
            "restoration": [
                "Item::staminaRecoveredOnConsumption()",
                "Item::healthRecoveredOnConsumption()",
                "ldc.i4 428",
                "ldc.i4 438",
                "ItemHover_Energy",
                "ItemHover_Health",
            ],
            "currency": [
                "Game1::debrisSpriteSheet",
                "ldc.i4.8",
                "Game1::getSourceRectForStandardTileSheet",
            ],
            "cursor-texture": ["LooseSprites\\Cursors", "Game1::mouseCursors"],
            "currency-texture": ["TileSheets\\debris", "Game1::debrisSpriteSheet"],
        }
        for rule, tokens in required.items():
            if not all(token in text[rule] for token in tokens):
                raise ValueError("Current native UI semantic capture differs: " + rule)
    finally:
        assembly.Dispose()

    textures = XnbTextures(game_root)
    cursors, cursor_path = textures.read("LooseSprites/Cursors")
    debris, debris_path = textures.read("TileSheets/debris")
    coin_x, coin_y = 8 * 16 % debris.width, 8 * 16 // debris.width * 16
    specs = {
        "silver": ("LooseSprites/Cursors", (338, 400, 8, 8), "quality"),
        "gold": ("LooseSprites/Cursors", (346, 400, 8, 8), "quality"),
        "iridium": ("LooseSprites/Cursors", (346, 392, 8, 8), "quality"),
        "coin": ("TileSheets/debris", (coin_x, coin_y, 16, 16), "currency"),
        "energy": ("LooseSprites/Cursors", (0, 428, 10, 10), "restoration"),
        "health": ("LooseSprites/Cursors", (0, 438, 10, 10), "restoration"),
    }
    loaded = {
        "LooseSprites/Cursors": (cursors, cursor_path),
        "TileSheets/debris": (debris, debris_path),
    }
    icons = {}
    for identity, (asset, rectangle, rule) in specs.items():
        image, captured = loaded[asset]
        x, y, width, height = rectangle
        if x < 0 or y < 0 or x + width > image.width or y + height > image.height:
            raise ValueError("Native UI source rectangle exceeds texture: " + identity)
        sprite = image.crop((x, y, x + width, y + height))
        if sprite.getbbox() is None:
            raise ValueError("Native UI sprite is empty: " + identity)
        icons[identity] = dict(
            icon="ui/detail/" + identity + ".png",
            sourceAsset=asset,
            sourceRect=list(rectangle),
            sourceTextureSize=list(image.size),
            sourceRefs=[
                SOURCE_ID + ":rules/detail/" + rule,
                "texture:vanilla:" + asset,
            ],
            capturedFrom=str(captured),
            dataUrl=data_url(sprite),
        )
    return dict(
        schemaVersion=1,
        sourceId=SOURCE_ID,
        gameVersion=VERSION,
        capturedAt=datetime.now(timezone.utc).isoformat(),
        consumer="tools/mobile.mjs: shared fish and crop quality and restoration icons",
        icons=icons,
        rules=rules,
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--game-root", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if args.output.resolve() != OUTPUT.resolve():
        parser.error(
            "Output must be the current explicit mobile detail icon evidence path"
        )
    payload = capture(args.game_root.resolve())
    merge_ui_capture(
        OUTPUT,
        payload["icons"],
        group="detail",
        captured_at=payload["capturedAt"],
        rules={"detail": payload["rules"]},
    )
    print("Captured six native mobile detail icons:", OUTPUT)


if __name__ == "__main__":
    main()
