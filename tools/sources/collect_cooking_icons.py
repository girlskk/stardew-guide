"""将采集的原生料理精灵图合并到公开图像目录。

输入为显式图鉴与 Objects 快照、原版 XNB 纹理及 Content Patcher 最终纹理导出。
原生身份与派生规则身份合并到同一份现役公开目录。游戏安装目录只读。
"""

from __future__ import annotations

import argparse
import base64
import io
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from native_textures import (
    TILE,
    XnbTextures,
    collect_object_sprites,
    data_url,
    exported_texture,
    object_sprite_specs,
)
from public_icon_collection import merge_capture

from pipeline.data.public_icons import cooking_icons, read_catalogue

WORK = Path(__file__).resolve().parents[2]
ICON_CATALOGUE = (WORK / "data_sources/icons/manifest.json").resolve()


def read_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8-sig"))


class DyeColors:
    """执行已安装游戏的标签颜色方法，无需启动游戏。"""

    def __init__(self, game_root: Path):
        sys.path.insert(0, str(WORK / ".build/dependencies/pylibs"))
        from pythonnet import load

        load("coreclr")
        import clr

        sys.path.append(str(game_root))
        for assembly in (
            "MonoGame.Framework",
            "StardewValley.GameData",
            "Stardew Valley",
        ):
            clr.AddReference(str(game_root / (assembly + ".dll")))
        from StardewValley import Item, ItemContextTagManager
        from StardewValley import Object as GameObject
        from System import String
        from System.Collections.Generic import HashSet
        from System.Reflection import BindingFlags
        from System.Runtime.Serialization import FormatterServices

        self.item_type = clr.GetClrType(GameObject)
        self.tags_field = clr.GetClrType(Item).GetField(
            "_contextTags", BindingFlags.Instance | BindingFlags.NonPublic
        )
        self.allocate = FormatterServices.GetUninitializedObject
        self.color_from_tags = ItemContextTagManager.GetColorFromTags
        self.tag_set_type = HashSet[String]

    def color(
        self, item_id: str, objects: dict, default=(255, 255, 255, 255)
    ) -> tuple[int, int, int, int]:
        # TailoringMenu.GetDyeColor 在检查标签前会对这一原生物品做特殊处理。
        if item_id == "(O)74":
            return 255, 255, 255, 255
        source = objects[item_id.removeprefix("(O)")]
        item, tags = self.allocate(self.item_type), self.tag_set_type()
        for tag in source.get("ContextTags") or []:
            tags.Add(tag)
        # _contextTagsDirty 为假时，GetContextTags 返回这个非空缓存。
        # 此路径无需调用物品构造函数、注册表、存档或资产运行时。
        self.tags_field.SetValue(item, tags)
        color = self.color_from_tags(item)
        # GetDyeColor 返回 null 时，由产出规则提供默认颜色。
        # EMC 使用 White，原生调味果酒使用 Purple，原生调味果汁使用 Green。
        return (
            (int(color.R), int(color.G), int(color.B), int(color.A))
            if color is not None
            else default
        )


def flavor_icons(
    catalogue: dict,
    objects: dict,
    items: dict,
    colors: DyeColors,
    *,
    flavor_types: set[str] | None = None,
) -> dict:
    from PIL import Image, ImageChops

    def image(url):
        with Image.open(io.BytesIO(base64.b64decode(url.split(",", 1)[1]))) as source:
            return source.convert("RGBA")

    result, cache = {}, {}
    for item in catalogue["items"]:
        native = items[item["id"]]
        for variant in item["variants"]:
            ingredient = variant.get("preservedItemId")
            flavor_type = variant.get("flavorType")
            if (
                not ingredient
                or flavor_types is not None
                and flavor_type not in flavor_types
            ):
                continue
            default = {"wine": (128, 0, 128, 255), "juice": (0, 128, 0, 255)}.get(
                flavor_type, (255, 255, 255, 255)
            )
            color = colors.color(ingredient, objects, default)
            key = item["id"], color
            if key not in cache:
                base = image(native["dataUrl"])
                if native["colorOverlayFromNextIndex"]:
                    overlay = ImageChops.multiply(
                        image(native["overlayDataUrl"]),
                        Image.new("RGBA", (TILE, TILE), color),
                    )
                    rendered = Image.alpha_composite(base, overlay)
                else:
                    rendered = ImageChops.multiply(
                        base, Image.new("RGBA", (TILE, TILE), color)
                    )
                cache[key] = data_url(rendered)
            result[variant["id"]] = {
                "dataUrl": cache[key],
                "preservedItemId": ingredient,
                "color": list(color),
                "sourceRefs": [
                    *native["sourceRefs"],
                    *variant["sourceRefs"],
                    "game:TailoringMenu.GetDyeColor",
                    "game:ItemContextTagManager.GetColorFromTags",
                    "game:ColoredObject.drawInMenu",
                    "rules/native-flavors"
                    if flavor_type in {"wine", "juice"}
                    else "emc:applyCraftingChanges",
                ],
            }
    return result


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--game-root", type=Path, required=True)
    parser.add_argument("--runtime-textures", type=Path)
    parser.add_argument(
        "--native-flavors-only",
        action="store_true",
        help="Collect only native wine/juice variants against an existing base icon index.",
    )
    parser.add_argument(
        "--base-icons",
        type=Path,
        help="Declared base icon index, required with --native-flavors-only.",
    )
    for profile in ("vanilla", "modded"):
        parser.add_argument(f"--{profile}-catalogue", type=Path, required=True)
        parser.add_argument(f"--{profile}-objects", type=Path, required=True)
    parser.add_argument(
        "--output",
        type=Path,
        required=True,
        help="Maintained data_sources/icons/manifest.json; captures merge by native identity.",
    )
    args = parser.parse_args()
    output = args.output.resolve()
    if output != ICON_CATALOGUE:
        parser.error("--output must be data_sources/icons/manifest.json")
    if args.native_flavors_only and not args.base_icons:
        parser.error("--native-flavors-only requires --base-icons")
    if not args.native_flavors_only and not args.runtime_textures:
        parser.error("Full native sprite collection requires --runtime-textures")
    try:
        catalogues = {
            profile: read_json(getattr(args, profile + "_catalogue"))
            for profile in ("vanilla", "modded")
        }
        objects = {
            profile: read_json(getattr(args, profile + "_objects"))
            for profile in ("vanilla", "modded")
        }
        specs = {
            profile: object_sprite_specs(catalogues[profile], objects[profile])
            for profile in ("vanilla", "modded")
        }
        if args.native_flavors_only:
            base = cooking_icons(read_catalogue(args.base_icons))
            colors = DyeColors(args.game_root.resolve())
            payload = {
                "schemaVersion": 1,
                "profiles": {
                    profile: {
                        "variants": flavor_icons(
                            catalogues[profile],
                            objects[profile],
                            base["items"],
                            colors,
                            flavor_types={"wine", "juice"},
                        )
                    }
                    for profile in ("vanilla", "modded")
                },
            }
            merge_capture(
                output,
                {
                    "game": payload["profiles"]["vanilla"],
                    "content": payload["profiles"]["modded"],
                },
                collection_name="cooking",
            )
            for profile, value in payload["profiles"].items():
                print(f"{profile}: {len(value['variants'])} native wine/juice variants")
            print(output)
            return 0
        # 解码或创建产物前，验证完整纹理集合。
        runtime_paths, missing = {}, []
        for asset in sorted(
            {spec["sourceTexture"] for spec in specs["modded"].values()}
        ):
            try:
                runtime_paths[asset] = exported_texture(args.runtime_textures, asset)
            except FileNotFoundError as exc:
                missing.append(str(exc))
        if missing:
            raise FileNotFoundError(
                "Missing final runtime textures:\n" + "\n".join(missing)
            )
        for asset in {spec["sourceTexture"] for spec in specs["vanilla"].values()}:
            if not (args.game_root / "Content" / (asset + ".xnb")).is_file():
                raise FileNotFoundError(f"Missing vanilla texture: {asset}")
        from PIL import Image

        xnb = XnbTextures(args.game_root.resolve())

        def runtime(asset):
            path = runtime_paths[asset]
            with Image.open(path) as source:
                return source.convert("RGBA"), path

        payload = {
            "schemaVersion": 1,
            "profiles": {
                "vanilla": collect_object_sprites(
                    "vanilla", specs["vanilla"], xnb.read
                ),
                "modded": collect_object_sprites("modded", specs["modded"], runtime),
            },
        }
        colors = DyeColors(args.game_root.resolve())
        for profile, value in payload["profiles"].items():
            value["variants"] = flavor_icons(
                catalogues[profile], objects[profile], value["items"], colors
            )
        merge_capture(
            output,
            {
                "game": payload["profiles"]["vanilla"],
                "content": payload["profiles"]["modded"],
            },
            collection_name="cooking",
        )
        for profile, value in payload["profiles"].items():
            print(
                f"{profile}: {len(value['items'])} items, {len(value['textureAssets'])} textures, "
                f"{len(value['variants'])} flavored variants"
            )
        print(output)
        return 0
    except Exception as exc:
        print(f"Cooking icon collection failed: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
