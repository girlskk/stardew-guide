"""使用明确的来源边界读取共用原生资产目录。

数据适配层接收资产根路径、原生资产 ID 及原版或作者内容的明确选择。
输出为新读取的数据、来源引用或已声明的条件规则。
读取过程独立于日期、游戏安装、环境变量、平台和存档。
"""

from __future__ import annotations

from pathlib import Path, PurePosixPath

from .source_json import read_source_json

SOURCE_ID = "public-data"
GAME_VERSION = "1.6.15.24356"


def _path(root, relative):
    if (
        not isinstance(relative, str)
        or not relative
        or "\\" in relative
        or ":" in relative
        or PurePosixPath(relative).is_absolute()
        or any(part in {"", ".", ".."} for part in relative.split("/"))
    ):
        raise ValueError("Invalid public asset path: " + repr(relative))
    root = Path(root).resolve()
    path = (root / relative).resolve()
    if not path.is_relative_to(root) or not path.is_file():
        raise ValueError("Missing or outside public asset: " + relative)
    return path


def read_manifest(data_root):
    """读取唯一的现役目录，元数据只用于追溯采集日期。"""
    root = Path(data_root).resolve()
    document = read_source_json(root / "manifest.json")
    if (
        not isinstance(document, dict)
        or type(document.get("schemaVersion")) is not int
        or document["schemaVersion"] != 1
        or document.get("sourceId") != SOURCE_ID
        or document.get("gameVersion") != GAME_VERSION
    ):
        raise ValueError("Current public native asset catalogue required")
    if not isinstance(document.get("files"), dict) or not isinstance(
        document.get("assets"), dict
    ):
        raise ValueError("Public catalogue requires declared files and native assets")
    if not isinstance(document.get("conditions"), list):
        raise ValueError("Public conditional rules must be an explicit array")
    return document


def asset_path(data_root, asset_id, *, content=False):
    """根据显式声明定位原生资产，标签仅供展示。"""
    if not isinstance(asset_id, str) or not asset_id or type(content) is not bool:
        raise ValueError("Native asset ID and explicit boolean content choice required")
    document = read_manifest(data_root)
    definition = document["assets"].get(asset_id)
    kind = "content" if content else "game"
    if not isinstance(definition, dict) or kind not in definition:
        raise ValueError("Unknown public native asset: " + asset_id + " (" + kind + ")")
    relative = definition[kind]
    if relative not in document["files"]:
        raise ValueError("Undeclared public native asset file: " + repr(relative))
    return _path(data_root, relative)


def read_asset(data_root, asset_id, *, content=False):
    """返回新读取的事实，对可变字段提供明确的表达式。

    内容记录可无损表示时使用原生随机候选数组。没有单一值的字段保留来源表达式
    或 null，完整规则由 ``read_conditions`` 声明。
    此函数只读取规则，不选定随机结果，也不求值取决于进度的作者条件。
    """
    return read_source_json(asset_path(data_root, asset_id, content=content))


def source_path(public_root, entry):
    """解析来源选择，直接复用原生资产索引。

    资产选择包括原生 ID 和来源。其他证据使用明确的公共根相对路径。
    两种来源类型各自独立，原生选择须指向当前声明的位置。
    """
    if "assetRef" in entry:
        reference = entry["assetRef"]
        if (
            "path" in entry
            or not isinstance(reference, dict)
            or set(reference) != {"id", "origin"}
            or reference["origin"] not in {"game", "content"}
        ):
            raise ValueError("Explicit public native asset selection required")
        return asset_path(
            Path(public_root) / "assets",
            reference["id"],
            content=reference["origin"] == "content",
        )
    return _path(public_root, entry.get("path"))


def read_indexed_source(public_root, index, key):
    """以索引的稳定键读取唯一一项明确登记的资料。"""
    document = read_source_json(_path(public_root, index))
    entries = [entry for entry in document["entries"] if entry.get("key") == key]
    if len(entries) != 1:
        raise ValueError("Unknown or duplicate public rule source: " + key)
    return read_source_json(source_path(public_root, entries[0]))


def asset_reference(data_root, asset_id, *, content=False):
    """验证声明的身份后返回稳定的来源引用。"""
    path = asset_path(data_root, asset_id, content=content)
    return SOURCE_ID + ":" + path.relative_to(Path(data_root).resolve()).as_posix()


def read_conditions(data_root, asset_id):
    """返回资产已声明的全部条件，条件由调用方评估。"""
    document = read_manifest(data_root)
    if asset_id not in document["assets"]:
        raise ValueError("Unknown public native asset: " + str(asset_id))
    return [
        entry for entry in document["conditions"] if entry.get("assetId") == asset_id
    ]


def evidence_files(data_root):
    """校验构建或维护检查所需的完整显式输入集合。"""
    root = Path(data_root).resolve()
    document = read_manifest(root)
    paths = [root / "manifest.json"]
    for relative, record in document["files"].items():
        if (
            not isinstance(record, dict)
            or type(record.get("bytes")) is not int
            or record["bytes"] < 0
            or not isinstance(record.get("sources"), list)
            or not record["sources"]
        ):
            raise ValueError("Invalid public asset provenance: " + relative)
        path = _path(root, relative)
        if path.stat().st_size != record["bytes"]:
            raise ValueError(
                "Public asset length differs from declaration: " + relative
            )
        paths.append(path)
    for asset_id, definition in document["assets"].items():
        if (
            not isinstance(asset_id, str)
            or not asset_id
            or not isinstance(definition, dict)
            or not definition
            or set(definition) - {"game", "content"}
        ):
            raise ValueError("Invalid native asset declaration: " + repr(asset_id))
        if any(relative not in document["files"] for relative in definition.values()):
            raise ValueError("Undeclared native asset resource: " + asset_id)
    identities = set()
    for entry in document["conditions"]:
        if (
            not isinstance(entry, dict)
            or not isinstance(entry.get("id"), str)
            or not entry["id"]
            or entry["id"] in identities
            or entry.get("assetId") not in document["assets"]
            or not isinstance(entry.get("nativeId"), str)
            or not entry["nativeId"]
            or not isinstance(entry.get("field"), list)
            or not entry["field"]
            or "expression" not in entry
            or not entry.get("sourceRefs")
        ):
            raise ValueError("Invalid or duplicate public asset condition")
        identities.add(entry["id"])
    return document, tuple(paths)
