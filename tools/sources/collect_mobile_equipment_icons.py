"""采集带限定身份的原生装备图标，保留精灵图原生尺寸。

仅供定点维护。输入为匹配的原生 XNB 纹理、CP 最终导出和受支持的同版本内容包中明确的 Load 声明。
构建直接消费生成的证据，无需读取游戏安装目录。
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
from native_textures import XnbTextures, data_url, exported_texture
from public_icon_collection import merge_capture

from pipeline.data.combat_equipment import build
from pipeline.data.mobile_equipment import native_definitions

WORK = Path(__file__).resolve().parents[2]

DEFAULTS = dict(
    W="TileSheets/weapons",
    O="Maps/springobjects",
    B="Maps/springobjects",
    H="Characters/Farmer/hats",
    S="Characters/Farmer/shirts",
    P="Characters/Farmer/pants",
    TR="TileSheets/Objects_2",
    T="TileSheets/tools",
)


def specification(qid, definition):
    qualifier, native = qid[1:].split(")", 1)
    if isinstance(definition, str):
        fields = definition.split("/")
        index_field, texture_field = (8, 9) if qualifier == "B" else (6, 7)
        index = (
            int(fields[index_field])
            if len(fields) > index_field and fields[index_field]
            else -1
        )
        if index < 0:
            index = int(native) if native.isdecimal() else -1
        texture = (
            fields[texture_field]
            if len(fields) > texture_field and fields[texture_field]
            else DEFAULTS[qualifier]
        )
    else:
        index = definition["SheetIndex" if qualifier == "TR" else "SpriteIndex"]
        if qualifier in {"W", "TR", "T"} and not definition.get("Texture"):
            raise ValueError("Native item definition has no texture: " + qid)
        texture = definition.get("Texture") or DEFAULTS[qualifier]
    if not isinstance(index, int) or index < 0 or "{{" in texture:
        raise ValueError("Unresolved native sprite definition: " + qid)
    return dict(
        sourceTexture=texture.replace("\\", "/"),
        spriteIndex=index,
        nativeType=qualifier,
    )


def rectangle(kind, index, width):
    if kind == "H":
        return [index * 20 % width, index * 20 // width * 80, 20, 20]
    if kind == "S":
        half = width // 2
        return [index * 8 % half, index * 8 // half * 32, 8, 8]
    if kind == "P":
        columns = width // 192
        return [192 * (index % columns), 688 * (index // columns) + 672, 16, 16]
    return [index * 16 % width, index * 16 // width * 16, 16, 16]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--game-root", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    from PIL import Image

    game = args.game_root.resolve()
    root = WORK / "data_sources"
    specs, definitions = {}, {}
    for profile in ("vanilla", "modded"):
        facts = build(root, profile)
        definitions[profile] = native_definitions(root, profile, facts["equipment"])
        specs[profile] = {
            qid: specification(qid, entry["data"])
            for qid, entry in definitions[profile].items()
        }
    wanted = {spec["sourceTexture"] for spec in specs["modded"].values()}
    loads, edits = declared_textures(game, wanted)
    native = XnbTextures(game)
    profiles = {}
    for profile in ("vanilla", "modded"):
        textures, items = {}, {}
        for qid, spec in specs[profile].items():
            asset = spec["sourceTexture"]
            if asset not in textures:
                if profile == "vanilla":
                    textures[asset] = native.read(asset)
                else:
                    try:
                        path = exported_texture(game / "patch export", asset)
                    except FileNotFoundError:
                        candidates = {
                            path for path in loads.get(asset, set()) if path.is_file()
                        }
                        if len(candidates) == 1 and asset not in edits:
                            path = next(iter(candidates))
                        elif (
                            not candidates
                            and asset in DEFAULTS.values()
                            and asset not in edits
                        ):
                            textures[asset] = native.read(asset)
                            path = None
                        else:
                            raise ValueError(
                                "Missing/ambiguous final equipment texture: " + asset
                            )
                    if path is not None:
                        with Image.open(path) as image:
                            textures[asset] = image.convert("RGBA"), path
            texture, path = textures[asset]
            rect = rectangle(spec["nativeType"], spec["spriteIndex"], texture.width)
            x, y, width, height = rect
            if (
                x < 0
                or y < 0
                or x + width > texture.width
                or y + height > texture.height
            ):
                raise ValueError(
                    "Equipment sprite outside actual texture: " + qid + " " + str(rect)
                )
            items[qid] = dict(
                **spec,
                sourceRect=rect,
                sourceTextureSize=list(texture.size),
                dataUrl=data_url(texture.crop((x, y, x + width, y + height))),
                sourceRefs=[
                    definitions[profile][qid]["sourceRef"],
                    "texture:"
                    + ("game" if profile == "vanilla" else "captured-modification")
                    + ":"
                    + asset,
                    "evidence:equipment.native#"
                    + spec["nativeType"]
                    + ".GetSourceRect",
                ],
                capturedFrom=str(path),
            )
        profiles[profile] = dict(items=items)
        print(profile, len(items), "native equipment sprites", flush=True)
    from System.Diagnostics import FileVersionInfo

    version = str(
        FileVersionInfo.GetVersionInfo(str(game / "Stardew Valley.dll")).FileVersion
    )
    if version != "1.6.15.24356":
        raise ValueError("Installed game must match captured sources")
    merge_capture(
        args.output,
        {"game": profiles["vanilla"], "content": profiles["modded"]},
        collection_name="equipment",
        captured_at=datetime.now(timezone.utc).isoformat(),
    )


if __name__ == "__main__":
    main()
