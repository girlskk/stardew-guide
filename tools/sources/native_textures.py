"""读取原生纹理并采样游戏使用的物品精灵图。"""

from __future__ import annotations

import base64
import io
import struct
import sys
from pathlib import Path

WORK = Path(__file__).resolve().parents[2]
TILE = 16


def texture_name(value: str | None) -> str:
    return (value or "Maps/springobjects").replace("\\", "/")


def object_sprite_specs(catalogue: dict, objects: dict) -> dict[str, dict]:
    result = {}
    for item in catalogue["items"]:
        item_id = item["id"]
        if not item_id.startswith("(O)") or item_id[3:] not in objects:
            raise ValueError(f"Sprite item has no Objects record: {item_id}")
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
    # CP 导出会将资产路径分隔符展平。
    # 嵌套形式也支持明确维护的纹理目录，无需模糊匹配文件名。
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
    """使用已安装的 MonoGame LZX 解码器读取 Texture2D 载荷，无需 GPU。"""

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
            integer()  # 读取器版本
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
        # XNA 内容纹理保存的是预乘 RGBA。PNG 导出使用非预乘透明度，
        # 因此在编码原生像素前要还原预乘。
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


def collect_object_sprites(profile: str, specs: dict, load_texture) -> dict:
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
            # 这是 Game1.getSourceRectForStandardTileSheet 的实际公式，
            # 也适用于纹理宽度并非 16 的倍数的作者资源。
            x, y = index * TILE % width, index * TILE // width * TILE
            if x >= width or y >= height:
                raise ValueError(f"Sprite {index} is outside {asset}: {item_id}")
            if x + TILE > width or y + TILE > height:
                # 白桦树汁原图为 15×16，右边缘完全透明。
                # 用透明像素补齐缺失的采样位置，图外区域保持透明。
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
