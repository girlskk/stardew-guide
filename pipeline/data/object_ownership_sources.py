"""各生成适配器共用的现役原生物品作者证据。

证据适配层只读取声明的 JSON 补丁采集及其清单 UniqueID，
再将原生定义交给纯归属解析器。
生成图鉴、ID 前缀和本机已安装 Mod 不参与判断。
"""

from functools import lru_cache
from pathlib import Path

from .content_ownership import declared_owners, object_owners
from .source_json import read_source_json


@lru_cache(None)
def _evidence(source_root):
    base = Path(source_root).resolve()
    base_manifest = read_source_json(base / "manifest.json")
    packages = [
        (
            base,
            [
                path
                for path in base_manifest["files"]
                if path.startswith("mods/") and path.endswith(".json")
            ],
        )
    ]
    definitions = []
    for package, files in packages:
        manifests = {}
        for relative in files:
            if relative.endswith("/manifest.json"):
                definition = read_source_json(package / relative)
                if isinstance(definition, dict) and isinstance(
                    definition.get("UniqueID"), str
                ):
                    manifests[relative.rsplit("/", 1)[0]] = definition["UniqueID"]
        for relative in files:
            if "/i18n/" in relative or relative.endswith(
                ("/manifest.json", "/config.json")
            ):
                continue
            # 此处选择证据，实际归属使用明确记录。下方会验证原生 Target 及完整 Entries。
            path = package / relative
            text = path.read_text("utf-8-sig")
            if "Objects" not in text:
                continue
            raw = read_source_json(path)
            containers = [
                (folder, uid)
                for folder, uid in manifests.items()
                if relative.startswith(folder + "/")
            ]
            if not containers or not isinstance(raw, dict):
                continue
            _, creator = max(containers, key=lambda pair: len(pair[0]))
            for change in raw.get("Changes", []):
                if (
                    isinstance(change, dict)
                    and change.get("Action") == "EditData"
                    and str(change.get("Target", "")).replace("\\", "/")
                    == "Data/Objects"
                    and not change.get("TargetField")
                    and isinstance(change.get("Entries"), dict)
                ):
                    definitions.append((creator, change["Entries"]))
    internal_manifest = read_source_json(base / "mods/ExtraMachineConfig/manifest.json")
    if internal_manifest["UniqueID"] != "selph.ExtraMachineConfig":
        raise ValueError("Current internal object creator evidence required")
    internal = ({"id": "(O)selph.ExtraMachineConfig.Holder", "contentPack": "EMC"},)
    return declared_owners(base_manifest), definitions, internal


def load_object_owners(source_root, objects, vanilla_objects):
    declarations, definitions, internal = _evidence(str(Path(source_root).resolve()))
    return object_owners(objects, vanilla_objects, declarations, definitions, internal)
