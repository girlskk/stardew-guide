"""将明确缺失的料理资源添加到尚未验收的来源批次。

已有证据条目保留原样。此命令只在维护时明确调用。
资料被产品采用之前须记录输入与消费者。
"""

import argparse
import json
import shutil
from datetime import datetime, timezone
from pathlib import Path

from unpack_assets import collect_assets


def icon_texture_source(scope, asset, game_root, runtime_textures):
    if (
        not isinstance(asset, str)
        or any(character in asset for character in ("\\", ":"))
        or any(part in ("", ".", "..") for part in asset.split("/"))
    ):
        raise ValueError(f"Invalid sourceTexture asset ID: {asset!r}")
    if scope == "vanilla":
        directory = game_root / "Content"
        source = directory / (asset + ".xnb")
        if not source.is_file():
            raise FileNotFoundError(f"Missing vanilla texture: {source}")
    else:
        if runtime_textures is None:
            raise ValueError(
                "--icons-index with modded items requires --runtime-textures"
            )
        from native_textures import exported_texture

        directory = runtime_textures
        try:
            source = exported_texture(directory, asset)
        except FileNotFoundError as error:
            raise FileNotFoundError(
                f"Missing exported texture {asset!r} under {directory}"
            ) from error
    if not source.resolve().is_relative_to(directory.resolve()):
        raise ValueError(
            f"Texture {asset!r} points outside its declared root: {directory}"
        )
    return source


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--game-root", type=Path, required=True)
    parser.add_argument("--package", type=Path, required=True)
    parser.add_argument("--staging", type=Path, required=True)
    parser.add_argument("--vanilla-asset", action="append", default=[])
    parser.add_argument("--runtime-asset", action="append", default=[])
    parser.add_argument("--mod-file", action="append", default=[])
    parser.add_argument("--icons-index", type=Path)
    parser.add_argument(
        "--runtime-textures",
        type=Path,
        help="Directory of Content Patcher PNG exports for modded items in --icons-index.",
    )
    parser.add_argument("--icon-semantics", type=Path)
    parser.add_argument(
        "--semantic-file", action="append", default=[], metavar="ID=PATH"
    )
    parser.add_argument("--native-flavor-icons", type=Path)
    args = parser.parse_args()
    work = Path(__file__).resolve().parents[2]
    package, staging = args.package.resolve(), args.staging.resolve()
    if not package.is_relative_to(
        (work / ".build/source-capture").resolve()
    ) or not staging.is_relative_to((work / ".build").resolve()):
        parser.error("Evidence/staging must be within the declared workspace roots")
    manifest_path = package / "manifest.json"
    manifest = json.loads(manifest_path.read_text("utf8"))
    occupied = {row["path"] for row in manifest["entries"]}
    requests = []
    for scope, assets in [
        ("vanilla", args.vanilla_asset),
        ("modded", args.runtime_asset),
    ]:
        for asset in assets:
            filename = asset.replace("/", "_") + ".json"
            relative = ("vanilla" if scope == "vanilla" else "runtime") + "/" + filename
            source = (
                staging / filename
                if scope == "vanilla"
                else args.game_root / "patch export" / filename
            )
            requests.append((source, relative, asset, scope))
    for relative in args.mod_file:
        requests.append(
            (
                args.game_root / "Mods" / relative,
                "mods/" + relative,
                "mod:" + relative,
                "modded",
            )
        )
    for request in args.semantic_file:
        asset, separator, filename = request.partition("=")
        if not separator or not asset.startswith("rules/") or "/" in asset[6:]:
            parser.error("Semantic request must be rules/ID=PATH")
        requests.append(
            (Path(filename), "semantics/" + asset[6:] + ".json", asset, "vanilla")
        )
    if args.native_flavor_icons:
        requests.append(
            (
                args.native_flavor_icons,
                "icons/native-flavor-icons.json",
                "cooking/native-flavor-icons",
                "modded",
            )
        )
    if args.icons_index:
        if not args.icon_semantics:
            parser.error("--icons-index requires --icon-semantics")
        icon_data = json.loads(args.icons_index.read_text("utf8"))
        if icon_data.get("schemaVersion") != 1:
            parser.error("Unsupported icon index")
        requests.append(
            (args.icon_semantics, "semantics/icon-rules.json", "rules/icons", "vanilla")
        )
        textures = {}
        for scope, data in icon_data["profiles"].items():
            if scope not in ("vanilla", "modded"):
                parser.error(f"Unsupported icon profile: {scope}")
            for item in data["items"].values():
                asset = item["sourceTexture"]
                try:
                    source = icon_texture_source(
                        scope, asset, args.game_root, args.runtime_textures
                    )
                except (ValueError, FileNotFoundError) as error:
                    parser.error(str(error))
                relative = (
                    "textures/"
                    + scope
                    + "/"
                    + asset.replace("/", "_")
                    + source.suffix.lower()
                )
                textures[(scope, asset)] = (source, relative, "texture/" + asset, scope)
                item["sourceRefs"] = ["public-data:" + scope + ":texture/" + asset]
            for variant in data["variants"].values():
                variant["sourceRefs"] = [
                    (
                        "public-data:"
                        + scope
                        + ":texture/"
                        + ref[len("texture:" + scope + ":") :]
                        if ref.startswith("texture:" + scope + ":")
                        else "public-data:vanilla:rules/icons#" + ref[5:]
                        if ref.startswith("game:")
                        else "public-data:vanilla:rules/consumption#ExtraMachineConfig.applyCraftingChanges"
                        if ref == "emc:applyCraftingChanges"
                        else ref
                    )
                    for ref in variant["sourceRefs"]
                ]
        requests.extend(textures.values())
        icon_target = package / "icons/item-icons.json"
        if icon_target.exists():
            parser.error("Existing icon evidence cannot be replaced")
    for source, relative, _, _ in requests:
        if relative in occupied or (package / relative).exists():
            parser.error("Existing evidence cannot be replaced: " + relative)
    if args.vanilla_asset:
        collect_assets(args.game_root.resolve(), staging, tuple(args.vanilla_asset))
    for source, relative, asset, scope in requests:
        if not source.is_file():
            parser.error("Missing explicit evidence source: " + str(source))
        target = package / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        if asset == "cooking/native-flavor-icons":
            index = json.loads(source.read_text("utf8"))
            if index.get("schemaVersion") != 1:
                parser.error("Unsupported native flavor icon index")
            for profile in index["profiles"].values():
                for variant in profile["variants"].values():
                    variant["sourceRefs"] = [
                        (
                            "public-data:vanilla:rules/icons#" + ref[5:]
                            if ref.startswith("game:")
                            else "public-data:vanilla:rules/native-flavors"
                            if ref == "rules/native-flavors"
                            else ref
                        )
                        for ref in variant["sourceRefs"]
                    ]
            target.write_text(
                json.dumps(index, ensure_ascii=False, separators=(",", ":")), "utf8"
            )
        else:
            shutil.copyfile(source, target)
        manifest["entries"].append(
            dict(
                id=asset,
                path=relative,
                profile=scope,
                purpose="Recipe ingredient tags, processing/flavor and output acquisition facts",
                consumer=(
                    "pipeline.data.cooking_sources.load and "
                    "pipeline.data.cooking_catalogue.build_catalogue"
                ),
                capturedFrom=str(source.resolve()),
                recordedAt=datetime.now(timezone.utc).isoformat(),
                sourceFileModifiedAt=datetime.fromtimestamp(
                    source.stat().st_mtime, timezone.utc
                ).isoformat(),
                format=source.suffix.lower().lstrip("."),
            )
        )
    if args.icons_index:
        icon_target.parent.mkdir(parents=True, exist_ok=True)
        icon_target.write_text(
            json.dumps(icon_data, ensure_ascii=False, separators=(",", ":")), "utf8"
        )
        manifest["entries"].append(
            dict(
                id="cooking/icons",
                path="icons/item-icons.json",
                profile="modded",
                format="json",
                purpose="Profile-specific native item sprites and actual EMC preserved-ingredient tints",
                consumer=(
                    "pipeline.data.cooking_sources.load chooses profile; "
                    "pipeline.data.cooking_catalogue supplies item/variant iconDataUrl"
                ),
                capturedFrom=str(args.icons_index.resolve()),
                recordedAt=datetime.now(timezone.utc).isoformat(),
            )
        )
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), "utf8")
    print("Added explicitly requested cooking evidence:", len(requests))


if __name__ == "__main__":
    main()
