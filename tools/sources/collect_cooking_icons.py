"""Merge captured native cooking sprites into the public image catalogue.

Inputs: explicit catalogues and Objects snapshots, vanilla XNB textures and final
Content Patcher texture exports. Native identities and derived rule identities
merge into one maintained public catalogue. The game installation is read only.
"""

from __future__ import annotations

import argparse
import base64
import io
import json
import struct
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))

from public_icon_collection import merge_capture
from stardew_guide.data.public_icons import cooking_icons, read_catalogue

WORK = Path(__file__).resolve().parents[2]
ICON_CATALOGUE = (WORK / "data_sources/icons/manifest.json").resolve()
TILE = 16


def read_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8-sig"))


def texture_name(value: str | None) -> str:
    return (value or "Maps/springobjects").replace("\\", "/")


def specifications(catalogue: dict, objects: dict) -> dict[str, dict]:
    result = {}
    for item in catalogue["items"]:
        item_id = item["id"]
        if not item_id.startswith("(O)") or item_id[3:] not in objects:
            raise ValueError(f"Cooking item has no Objects record: {item_id}")
        obj = objects[item_id[3:]]
        index = obj["SpriteIndex"]
        if isinstance(index, bool) or not isinstance(index, int) or index < 0:
            raise ValueError(f"Invalid SpriteIndex for {item_id}: {index!r}")
        result[item_id] = {
            "sourceTexture": texture_name(obj.get("Texture")),
            "spriteIndex": index,
            "colorOverlayFromNextIndex": bool(obj.get("ColorOverlayFromNextIndex")),
        }
    return result


def exported_texture(directory: Path, asset: str) -> Path:
    # CP exports flatten asset path separators. The nested form also permits an
    # explicitly maintained texture directory without fuzzy basename matching.
    options = [
        directory / (asset.replace("/", "_") + ".png"),
        directory.joinpath(*asset.split("/")).with_suffix(".png"),
    ]
    present = [path for path in options if path.is_file()]
    if len(present) > 1 and present[0].resolve() != present[1].resolve():
        raise ValueError(f"Ambiguous exported texture for {asset}: {present}")
    if not present:
        raise FileNotFoundError(f'patch export "{asset}"')
    return present[0]


class XnbTextures:
    """Read Texture2D payloads using the installed MonoGame LZX decoder, no GPU."""

    def __init__(self, game_root: Path):
        self.game_root = game_root
        self.runtime = None

    def _decompress(self, compressed: bytes, size: int) -> bytes:
        if self.runtime is None:
            sys.path.insert(0, str(WORK / ".build/dependencies/pylibs"))
            from pythonnet import load

            load("coreclr")
            import clr

            sys.path.append(str(self.game_root))
            clr.AddReference(str(self.game_root / "MonoGame.Framework.dll"))
            from Microsoft.Xna.Framework import Game
            from System import Array, Byte, Int32, Object, Type
            from System.IO import MemoryStream, Stream
            from System.Reflection import BindingFlags

            decoder = clr.GetClrType(Game).Assembly.GetType(
                "MonoGame.Framework.Utilities.LzxDecoderStream", True
            )
            constructor = decoder.GetConstructor(
                BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Instance,
                None,
                Array[Type](
                    [
                        clr.GetClrType(Stream),
                        clr.GetClrType(Int32),
                        clr.GetClrType(Int32),
                    ]
                ),
                None,
            )
            self.runtime = Array, Byte, Int32, Object, MemoryStream, constructor
        Array, Byte, Int32, Object, MemoryStream, constructor = self.runtime
        source = MemoryStream(Array[Byte](compressed))
        decoded = constructor.Invoke(
            Array[Object]([source, Int32(size), Int32(len(compressed))])
        )
        try:
            buffer = Array.CreateInstance(Byte, size)
            offset = 0
            while offset < size:
                count = decoded.Read(buffer, offset, size - offset)
                if count <= 0:
                    raise ValueError(f"Truncated XNB texture: {offset}/{size}")
                offset += count
            return bytes(buffer)
        finally:
            decoded.Dispose()
            source.Dispose()

    def read(self, asset: str):
        from PIL import Image

        path = self.game_root / "Content" / (asset + ".xnb")
        raw = path.read_bytes()
        if len(raw) < 10 or raw[:3] != b"XNB" or raw[4] != 5:
            raise ValueError(f"Unsupported XNB header: {path}")
        declared_size = struct.unpack_from("<I", raw, 6)[0]
        if declared_size != len(raw):
            raise ValueError(f"XNB size mismatch: {path}")
        flags = raw[5]
        if flags & 0x40:
            raise ValueError(f"LZ4 texture is not supported by this collector: {path}")
        if flags & 0x80:
            size = struct.unpack_from("<I", raw, 10)[0]
            payload = self._decompress(raw[14:], size)
        else:
            payload = raw[10:]
        stream = io.BytesIO(payload)

        def integer():
            data = stream.read(4)
            if len(data) != 4:
                raise ValueError(f"Truncated Texture2D: {path}")
            return struct.unpack("<i", data)[0]

        def seven_bit():
            value = 0
            for shift in range(0, 35, 7):
                byte = stream.read(1)
                if not byte:
                    raise ValueError(f"Truncated XNB integer: {path}")
                value |= (byte[0] & 0x7F) << shift
                if not byte[0] & 0x80:
                    return value
            raise ValueError(f"Invalid XNB integer: {path}")

        readers = []
        for _ in range(seven_bit()):
            readers.append(stream.read(seven_bit()).decode("utf8"))
            integer()  # reader version
        shared_count, reader_index = seven_bit(), seven_bit()
        if (
            shared_count
            or not (1 <= reader_index <= len(readers))
            or "Texture2DReader" not in readers[reader_index - 1]
        ):
            raise ValueError(f"Expected an ordinary Texture2D XNB: {path}")
        surface, width, height, mipmaps = integer(), integer(), integer(), integer()
        length = integer()
        pixels = stream.read(length)
        if (
            surface != 0
            or width <= 0
            or height <= 0
            or mipmaps < 1
            or length != width * height * 4
            or len(pixels) != length
        ):
            raise ValueError(f"Unsupported or incomplete Texture2D payload: {path}")
        # XNA content textures store premultiplied RGBA. PNG exports use straight
        # alpha; reverse the premultiplication before encoding the native pixels.
        pixels = bytearray(pixels)
        for offset in range(0, len(pixels), 4):
            alpha = pixels[offset + 3]
            if 0 < alpha < 255:
                for channel in range(3):
                    pixels[offset + channel] = min(
                        255, round(pixels[offset + channel] * 255 / alpha)
                    )
        return Image.frombytes("RGBA", (width, height), bytes(pixels)), path


def data_url(image) -> str:
    stream = io.BytesIO()
    image.save(stream, format="PNG")
    return "data:image/png;base64," + base64.b64encode(stream.getvalue()).decode(
        "ascii"
    )


class DyeColors:
    """Evaluate the installed game's tag-color method without starting a game."""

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
        # TailoringMenu.GetDyeColor special-cases this native item before tags.
        if item_id == "(O)74":
            return 255, 255, 255, 255
        source = objects[item_id.removeprefix("(O)")]
        item, tags = self.allocate(self.item_type), self.tag_set_type()
        for tag in source.get("ContextTags") or []:
            tags.Add(tag)
        # GetContextTags returns this non-null cache while _contextTagsDirty is
        # false. No item constructor, registry, save or asset runtime is invoked.
        self.tags_field.SetValue(item, tags)
        color = self.color_from_tags(item)
        # The creating rule supplies the default when GetDyeColor returns null:
        # EMC White, native flavored wine Purple, and native flavored juice Green.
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


def collect_profile(profile: str, specs: dict, load_texture) -> dict:
    textures, result = {}, {}
    for item_id, spec in specs.items():
        asset = spec["sourceTexture"]
        if asset not in textures:
            textures[asset] = load_texture(asset)
        texture, path = textures[asset]
        width, height = texture.size
        if width <= 0 or height <= 0:
            raise ValueError(f"Empty source texture: {asset}")

        def sprite(index):
            # This is Game1.getSourceRectForStandardTileSheet's actual formula,
            # including author textures whose width is not a multiple of 16.
            x, y = index * TILE % width, index * TILE // width * TILE
            if x >= width or y >= height:
                raise ValueError(f"Sprite {index} is outside {asset}: {item_id}")
            if x + TILE > width or y + TILE > height:
                # Birch Water's authored 15x16 image has a fully transparent
                # right edge. Transparent padding reproduces that missing
                # transparent sample; never invent opaque outside pixels.
                if (
                    x + TILE > width
                    and texture.getchannel("A")
                    .crop((width - 1, y, width, min(y + TILE, height)))
                    .getbbox()
                ):
                    raise ValueError(
                        f"Nontransparent sprite edge exceeds {asset}: {item_id}"
                    )
                if (
                    y + TILE > height
                    and texture.getchannel("A")
                    .crop((x, height - 1, min(x + TILE, width), height))
                    .getbbox()
                ):
                    raise ValueError(
                        f"Nontransparent sprite edge exceeds {asset}: {item_id}"
                    )
            return data_url(texture.crop((x, y, x + TILE, y + TILE))), [
                x,
                y,
                TILE,
                TILE,
            ]

        url, rectangle = sprite(spec["spriteIndex"])
        entry = {
            **spec,
            "dataUrl": url,
            "sourceRect": rectangle,
            "sourceTextureSize": [width, height],
            "sourceRefs": [
                f"texture:{'game' if profile == 'vanilla' else 'captured-modification'}:{asset}"
            ],
            "capturedFrom": str(path),
        }
        if spec["colorOverlayFromNextIndex"]:
            entry["overlayDataUrl"], entry["overlaySourceRect"] = sprite(
                spec["spriteIndex"] + 1
            )
        result[item_id] = entry
    return {"items": result, "textureAssets": sorted(textures)}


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
            profile: specifications(catalogues[profile], objects[profile])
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
        # Validate the complete texture set before decoding or creating output.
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
                "vanilla": collect_profile("vanilla", specs["vanilla"], xnb.read),
                "modded": collect_profile("modded", specs["modded"], runtime),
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
