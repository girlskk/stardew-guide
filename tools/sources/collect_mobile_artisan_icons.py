"""采集原生分类 -26 下所有工匠物品的精灵图。

读取当前按 ID 选出的物品、匹配的原生 XNB 资源及已声明的内容包最终纹理。
本命令的采集范围仅限图像。
"""

from __future__ import annotations

import argparse
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(
    0, str(Path(__file__).resolve().parents[2] / ".build/dependencies/pylibs")
)
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from capture_content_packs import declared_textures
from native_textures import (
    XnbTextures,
    collect_object_sprites,
    exported_texture,
    object_sprite_specs,
)
from public_icon_collection import merge_capture

from pipeline.data.cooking_sources import load
from pipeline.data.native_content import source_ref

WORK = Path(__file__).resolve().parents[2]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--game-root", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    from PIL import Image

    game = args.game_root.resolve()
    sources = {profile: load(WORK, profile) for profile in ("vanilla", "modded")}
    specs = {}
    for profile, source in sources.items():
        objects = source["assets"]["Data/Objects"]
        specs[profile] = object_sprite_specs(
            dict(
                items=[
                    dict(id="(O)" + native)
                    for native, row in objects.items()
                    if row.get("Category") == -26
                ]
            ),
            objects,
        )
    loads, edits = declared_textures(
        game, {row["sourceTexture"] for row in specs["modded"].values()}
    )
    native = XnbTextures(game)

    def runtime(asset):
        try:
            path = exported_texture(game / "patch export", asset)
        except FileNotFoundError:
            candidates = {path for path in loads.get(asset, set()) if path.is_file()}
            if len(candidates) != 1 or asset in edits:
                raise ValueError("Missing/ambiguous final artisan texture: " + asset)
            path = next(iter(candidates))
        with Image.open(path) as image:
            return image.convert("RGBA"), path

    profiles = {}
    for profile in ("vanilla", "modded"):
        profiles[profile] = collect_object_sprites(
            profile, specs[profile], native.read if profile == "vanilla" else runtime
        )
        for item_id, entry in profiles[profile]["items"].items():
            entry["sourceRefs"].append(
                source_ref(sources[profile], "Data/Objects", item_id[3:])
            )
        print(
            profile, len(profiles[profile]["items"]), "native artisan icons", flush=True
        )
    from System.Diagnostics import FileVersionInfo

    version = str(
        FileVersionInfo.GetVersionInfo(str(game / "Stardew Valley.dll")).FileVersion
    )
    if version != "1.6.15.24356":
        raise ValueError("Installed game must match maintained native sources")
    merge_capture(
        args.output,
        {"game": profiles["vanilla"], "content": profiles["modded"]},
        collection_name="artisan",
        captured_at=datetime.now(timezone.utc).isoformat(),
    )


if __name__ == "__main__":
    main()
