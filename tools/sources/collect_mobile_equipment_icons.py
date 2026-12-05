"""Capture qualified native equipment icons, preserving native sprite sizes.

Finite maintenance only: matched native XNB textures, final CP exports, and
explicit Load declarations from same-version supported content packs. Builds
consume the resulting evidence and never read the game installation.
"""

from __future__ import annotations

import argparse
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(
    0, str(Path(__file__).resolve().parents[2] / ".build/dependencies/pylibs")
)
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))

from collect_combat_equipment import PACK_ROOTS
from collect_cooking_icons import XnbTextures, data_url, exported_texture
from public_icon_collection import merge_capture
from stardew_guide.data.combat_equipment import build
from stardew_guide.data.mobile_equipment import native_definitions
from stardew_guide.data.source_json import read_source_json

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


def declared_textures(game, wanted):
    """Inspect exact target declarations, refusing unsupported image edits."""
    manifest = read_source_json(WORK / "data_sources/catalogues/equipment.json")
    loads, edits = {}, set()
    for relative in PACK_ROOTS.values():
        root = game / "Mods" / relative
        installed = read_source_json(root / "manifest.json")
        uid = installed["UniqueID"]
        if manifest["sourceVersions"][uid] != installed["Version"]:
            raise ValueError("Installed content version differs: " + uid)
        for path in root.rglob("*.json"):
            raw = path.read_bytes()
            text = raw.decode(
                "utf-16" if raw.startswith((b"\xff\xfe", b"\xfe\xff")) else "utf-8-sig"
            )
            if not re.search(
                r'["\']Action["\']\s*:\s*["\'](?:Load|EditImage)["\']', text
            ):
                continue
            # Only files with exact relevant target tokens enter the JSON reader.
            targets = re.findall(r'"Target"\s*:\s*"([^"\n]+)"', text)
            normalized = {
                value.strip().replace("\\\\", "/").replace("{{ModId}}", uid)
                for target in targets
                for value in target.split(",")
            }
            if not wanted.intersection(normalized):
                continue
            document = read_source_json(path)
            for patch in (
                document.get("Changes", []) if isinstance(document, dict) else []
            ):
                for target in str(patch.get("Target", "")).split(","):
                    target = target.strip().replace("\\", "/").replace("{{ModId}}", uid)
                    if target not in wanted:
                        continue
                    if patch.get("Action") == "EditImage":
                        edits.add(target)
                    elif patch.get("Action") == "Load":
                        relative = (
                            str(patch["FromFile"])
                            .replace("\\", "/")
                            .replace("{{ModId}}", uid)
                        )
                        relative = relative.replace(
                            "{{TargetWithoutPath}}", target.rsplit("/", 1)[-1]
                        )
                        if "{{" not in relative:
                            candidate = (root / relative).resolve()
                            if not candidate.is_relative_to(root.resolve()):
                                raise ValueError("Texture escapes content pack")
                            loads.setdefault(target, set()).add(candidate)
    return loads, edits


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
