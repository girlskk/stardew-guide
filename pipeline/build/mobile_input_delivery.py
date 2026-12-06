"""生成并核对手机当前资料目录中的 JSON、压缩承载和图标。"""

from __future__ import annotations

import base64
import gzip
import json
import os
from functools import lru_cache
from urllib.parse import quote

from pipeline.data.mobile_artisan_codec import pack_artisan_data
from pipeline.data.public_icons import image, read_catalogue


def read(path):
    return json.loads(path.read_text("utf-8-sig"))


def json_bytes(payload):
    return json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf8")


@lru_cache(maxsize=1)
def _icon_catalogue(source):
    return read_catalogue(source)


def _sprite_png(entry, identity, size):
    if not entry.get("sourceRefs") or not entry["dataUrl"].startswith(
        "data:image/png;base64,"
    ):
        raise ValueError("Missing native PNG evidence: " + identity)
    data = base64.b64decode(entry["dataUrl"].split(",", 1)[1], validate=True)
    width = int.from_bytes(data[16:20], "big")
    height = int.from_bytes(data[20:24], "big")
    if data[:8] != b"\x89PNG\r\n\x1a\n" or (width, height) != size:
        raise ValueError("PNG differs from expected sprite dimensions: " + identity)
    return data


class MobileInputDelivery:
    """使用明确的图标证据及输出边界生成和读回资料。"""

    def __init__(self, output, icon_source):
        self.output = output
        self.icon_source = icon_source

    def icon_catalogue(self):
        return _icon_catalogue(self.icon_source)

    def icon_collection_ids(self, name):
        return self.icon_catalogue()["collections"][name]

    def write(self, path, payload):
        self.write_bytes(path, json_bytes(payload))

    def write_bytes(self, path, contents):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(contents)
        if path.is_relative_to(self.output) and path.read_bytes() != contents:
            raise OSError(f"Mobile input readback differs: {path}")

    def write_planting(self, payload):
        """保持种植资料的严格 JSON 和原子替换。"""
        path = self.output / "data/planting-planning.json"
        path.parent.mkdir(parents=True, exist_ok=True)
        contents = json.dumps(
            payload, ensure_ascii=False, separators=(",", ":"), allow_nan=False
        ).encode("utf8")
        temporary = path.with_suffix(f".{os.getpid()}.tmp")
        temporary.write_bytes(contents)
        temporary.replace(path)
        if path.read_bytes() != contents:
            raise OSError(f"Mobile input readback differs: {path}")
        print(f"{path}: {len(contents)} bytes")

    def write_object_sprites(self, profile, object_ids, *, namespace):
        """用原生物品 ID 写入 16 像素精灵图，文件名按 URL 编码。"""
        catalogue = self.icon_catalogue()
        result = {}
        for native in object_ids:
            identity = "(O)" + native
            data = _sprite_png(image(catalogue, identity), identity, (16, 16))
            relative = f"{namespace}/{profile}/{quote(native, safe='')}.png"
            self.write_bytes(self.output / "assets" / relative, data)
            result[native] = relative
        return result

    def write_entity_sprites(self, scope, entities, *, namespace, appearances=None):
        """以资料记录 ID 编码文件名，以显式带类型 ID 查图像证据。"""
        catalogue = self.icon_catalogue()
        result = {}
        variants = {} if appearances is None else appearances
        for record_id, identity in entities.items():
            entry = variants.get(identity) or image(catalogue, identity)
            data = _sprite_png(entry, identity, tuple(entry["sourceRect"][2:]))
            filename = (
                base64.urlsafe_b64encode(record_id.encode("utf8"))
                .decode("ascii")
                .rstrip("=")
            )
            relative = f"{namespace}/{scope}/{filename}.png"
            self.write_bytes(self.output / "assets" / relative, data)
            result[record_id] = relative
        return result

    def write_artisan(self, profiles):
        """写入手机构建投影所需的标准工匠事实。"""
        self.write(
            self.output / "data/artisan.json", pack_artisan_data({"profiles": profiles})
        )

    def write_carrier(self, name, raw):
        self.write(
            self.output / f"data/{name}.packed.json",
            dict(
                encoding="gzip-base64",
                jsonBytes=len(raw),
                data=base64.b64encode(gzip.compress(raw, mtime=0)).decode("ascii"),
            ),
        )

    def write_dataset(self, name, contents):
        raw = json_bytes(contents)
        target = self.output / f"data/{name}.json"
        self.write_bytes(target, raw)
        self.write_carrier(name, raw)

    def write_packed(self, name, contents):
        self.write_carrier(name, json_bytes(contents))
