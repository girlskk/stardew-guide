"""读取六个外壳模块明确声明的原生图标证据。

数据适配器接收公开图鉴路径，输出模块 ID 至数据 URL 的映射。
构建时无需访问游戏安装、名称、领域规则或已渲染页面。
"""

import base64

from .public_icons import read_catalogue, ui_images

IDENTITIES = {
    "crops": ("object", "(O)400"),
    "processing": ("big-craftable", "(BC)12"),
    "fish": ("object", "(O)163"),
    "animals": ("farm-animal", "White Chicken"),
    "cooking": ("object", "(O)204"),
    "combat": ("weapon", "(W)65"),
}


def read_icons(path):
    modules = ui_images(read_catalogue(path), "navigation")
    if set(modules) != set(IDENTITIES):
        raise ValueError("Complete versioned module icons are required")
    icons = {}
    for identity, native in IDENTITIES.items():
        record = modules[identity]
        if (record["entityKind"], record["nativeId"]) != native or not record[
            "sourceRefs"
        ]:
            raise ValueError("Unexpected native icon identity: " + identity)
        source = record["dataUrl"]
        if not source.startswith("data:image/png;base64,"):
            raise ValueError("Embedded PNG required: " + identity)
        data = base64.b64decode(source.split(",", 1)[1], validate=True)
        height = 32 if identity == "processing" else 16
        if (
            not data.startswith(b"\x89PNG\r\n\x1a\n")
            or int.from_bytes(data[16:20], "big") != 16
            or int.from_bytes(data[20:24], "big") != height
        ):
            raise ValueError("Native PNG dimensions required: " + identity)
        icons[identity] = source
    return icons
