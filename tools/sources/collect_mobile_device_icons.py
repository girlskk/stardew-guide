"""采集已声明的生产设备精灵图，保留原生矩形。"""

from __future__ import annotations

import argparse
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(
    0, str(Path(__file__).resolve().parents[2] / ".build/dependencies/pylibs")
)
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))

from collect_cooking_icons import XnbTextures, data_url, exported_texture
from collect_mobile_equipment_icons import declared_textures
from public_icon_collection import merge_capture
from stardew_guide.data.processing_equipment import catalogue_domains
from stardew_guide.data.public_assets import asset_reference, read_asset

WORK = Path(__file__).resolve().parents[2]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--game-root", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    from PIL import Image

    game = args.game_root.resolve()
    native = XnbTextures(game)
    profiles = {}
    specs = {}
    for profile in ("vanilla", "modded"):
        source = WORK / "data_sources/assets"

        def asset(name):
            return read_asset(source, name, content=profile != "vanilla")

        craftables = asset("Data/BigCraftables")
        devices = catalogue_domains(
            profile=profile,
            machines=asset("Data/Machines"),
            big_craftables=craftables,
            route_domains={"Mill": ["crops"]},
        )
        rows = {}
        for mid in devices:
            if mid == "Mill":
                building = asset("Data/Buildings")["Mill"]
                rect = building["SourceRect"]
                rows[mid] = dict(
                    sourceTexture=building["Texture"].replace("\\", "/"),
                    sourceRect=[rect[key] for key in ("X", "Y", "Width", "Height")],
                )
            else:
                definition = craftables[mid]
                rows["(BC)" + mid] = dict(
                    sourceTexture=(
                        definition.get("Texture") or "TileSheets/Craftables"
                    ).replace("\\", "/"),
                    spriteIndex=definition["SpriteIndex"],
                )
        specs[profile] = rows
    # 内容资产名不区分大小写。此定义及其 Load 声明使用同一资产的两种已记录拼写。
    declaration_names = {
        "Mods/FlashShifter.StardewValleyExpandedCP/Statue Of Treasure": "Mods/FlashShifter.StardewValleyExpandedCP/Statue of Treasure",
    }
    wanted = {row["sourceTexture"] for row in specs["modded"].values()}
    loads, edits = declared_textures(game, wanted | set(declaration_names.values()))
    for texture, declared in declaration_names.items():
        if declared in loads:
            loads[texture] = loads[declared]
    for profile, rows in specs.items():
        items = {}
        for qid, spec in rows.items():
            texture = spec["sourceTexture"]
            if profile == "vanilla":
                image, path = native.read(texture)
            else:
                if qid in specs["vanilla"] and spec == specs["vanilla"][qid]:
                    # 原生设备保留游戏初始图标，可选换肤仍使用同一设备身份。
                    image, path = native.read(texture)
                else:
                    image = None
                try:
                    if image is None:
                        path = exported_texture(game / "patch export", texture)
                except FileNotFoundError:
                    candidates = {
                        path for path in loads.get(texture, set()) if path.is_file()
                    }
                    if len(candidates) != 1 or texture in edits:
                        raise ValueError("Missing current device texture: " + texture)
                    path = next(iter(candidates))
                if image is None:
                    with Image.open(path) as original:
                        image = original.convert("RGBA")
            rect = spec.get("sourceRect")
            if rect is None:
                index = spec["spriteIndex"]
                rect = [
                    index * 16 % image.width,
                    index * 16 // image.width * 32,
                    16,
                    32,
                ]
            x, y, width, height = rect
            if min(x, y) < 0 or x + width > image.width or y + height > image.height:
                raise ValueError("Device rectangle outside texture: " + qid)
            sprite = image.crop((x, y, x + width, y + height))
            if sprite.getbbox() is None:
                raise ValueError("Empty device sprite: " + qid)
            items[qid] = dict(
                sourceTexture=texture,
                sourceRect=rect,
                sourceTextureSize=list(image.size),
                capturedFrom=str(path),
                sourceRefs=[
                    asset_reference(
                        source,
                        "Data/Buildings" if qid == "Mill" else "Data/BigCraftables",
                        content=profile != "vanilla",
                    )
                    + ("#Mill" if qid == "Mill" else "#" + qid[4:])
                ],
                dataUrl=data_url(sprite),
            )
        profiles[profile] = dict(items=items)
    # 原生解码器初始化匹配的 MonoGame 运行时。
    from System.Diagnostics import FileVersionInfo

    version = str(
        FileVersionInfo.GetVersionInfo(str(game / "Stardew Valley.dll")).FileVersion
    )
    if version != "1.6.15.24356":
        raise ValueError("Device capture version differs from maintained facts")
    merge_capture(
        args.output,
        {"game": profiles["vanilla"], "content": profiles["modded"]},
        collection_name="device",
        captured_at=datetime.now(timezone.utc).isoformat(),
    )
    print({profile: len(value["items"]) for profile, value in profiles.items()})


if __name__ == "__main__":
    main()
