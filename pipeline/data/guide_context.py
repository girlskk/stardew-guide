"""所有手册生成器共用的版本化输入边界。

各环境配置是对同一套公开来源定义的显式投影。
输入取自已声明来源，独立于存档、内容包仿真和历史报告。
"""

from __future__ import annotations

import copy
import json
import os
import re
from functools import lru_cache
from pathlib import Path

from pipeline.data.content_ownership import declared_owners
from pipeline.data.object_ownership_sources import load_object_owners
from pipeline.data.price_events import from_sources as price_event_facts
from pipeline.data.public_assets import asset_reference, read_asset, read_manifest
from pipeline.data.public_evidence import evidence_ref, read_evidence_json
from pipeline.data.semantic_evidence import (
    read_semantic_bytes as _read_semantic_bytes,
)
from pipeline.data.semantic_evidence import (
    read_semantic_text as _read_semantic_text,
)
from pipeline.data.semantic_evidence import (
    semantic_source_ref as _semantic_source_ref,
)
from pipeline.domain.shared.price_events import object_prices

SOURCE_W = Path(
    os.environ.get("STARDEW_GUIDE_SOURCE", Path(__file__).resolve().parents[2])
)
PROFILE = os.environ.get("STARDEW_GUIDE_PROFILE", "modded")
if PROFILE not in ("vanilla", "modded"):
    raise ValueError("STARDEW_GUIDE_PROFILE must be vanilla or modded")
IS_VANILLA = PROFILE == "vanilla"
DATA_ROOT = SOURCE_W / "data_sources/assets"
MODS_ROOT = DATA_ROOT / "mods"
PACK_LABELS = {
    "V": "原版",
    "MC": "更多作物",
    "MF": "更多花卉",
    "AM": "工匠设备",
    "CR": "料理配方",
    "SVE": "SVE",
    "RSV": "山脊村",
    "ES": "东斯卡普",
    "SNS": "剑与魔法",
    "BF": "熊家族",
}


def read_semantic_bytes(evidence_id):
    """通过配置的来源边界读取现役语义包。"""
    return _read_semantic_bytes(SOURCE_W, evidence_id)


def read_semantic_text(evidence_id):
    return _read_semantic_text(SOURCE_W, evidence_id)


def semantic_source_ref(evidence_id, symbol=""):
    return _semantic_source_ref(SOURCE_W, evidence_id, symbol)


def read_json(path):
    """读取来源 JSON 或 JSONC，游戏和补丁指令只作为数据。"""
    path = Path(path)
    raw = path.read_text("utf-8-sig")
    try:
        return json.loads(raw)
    except ValueError:
        clean = re.sub(
            r'("(?:\\.|[^"\\])*")|/\*[\s\S]*?\*/|//[^\r\n]*', lambda m: m[1] or "", raw
        )
        clean = re.sub(
            r'("(?:\\.|[^"\\])*")|,(?=\s*[}\]])', lambda m: m[1] or "", clean
        )
        return json.loads(clean, strict=False)


@lru_cache(None)
def manifest():
    path = DATA_ROOT / "manifest.json"
    if not path.exists():
        raise FileNotFoundError(
            f"Missing verified source capture: {path}. "
            "Provide the complete public data library under STARDEW_GUIDE_SOURCE; "
            "normal builds do not collect or recreate source data."
        )
    return read_manifest(DATA_ROOT)


def read_mod_source(relative):
    """读取已声明的作者补丁，并返回公共资产根下的相对引用。"""
    path = MODS_ROOT / relative
    key = path.relative_to(DATA_ROOT).as_posix()
    if key not in manifest()["files"]:
        raise ValueError("Undeclared public mod source: " + key)
    if not path.is_file() or not path.resolve().is_relative_to(DATA_ROOT.resolve()):
        raise ValueError("Missing or outside public mod source: " + key)
    return read_json(path), key


def current_asset_reference(name, entry):
    """引用当前场景已登记的原生资产或其中的记录。"""
    reference = asset_reference(DATA_ROOT, name, content=not IS_VANILLA)
    return reference + ("#" + entry if entry else "")


def read_evidence_with_reference(identity):
    """读取明确声明的语义 JSON 及其独立来源引用。"""
    return read_evidence_json(SOURCE_W, identity), evidence_ref(SOURCE_W, identity)


def require_acquisition_evidence(condition, message):
    if not condition:
        raise ValueError("Acquisition evidence needs revalidation: " + message)


def _name(name):
    return name.replace("\\", "/").replace("/", "_") + (
        "" if name.endswith(".json") else ".json"
    )


_MISSING = object()


@lru_cache(None)
def _load(name, profile):
    return read_asset(
        DATA_ROOT,
        name,
        content=profile != "vanilla" and not name.startswith("Strings/"),
    )


@lru_cache(None)
def _price_events():
    relative = (
        "mods/Stardew Valley Expanded/[CP] Stardew Valley "
        "Expanded/code/OtherEvents/SpecialOrder.json"
    )
    if PROFILE == "vanilla":
        return {}
    if relative not in manifest()["files"]:
        raise ValueError("Missing declared Susan price evidence")
    return price_event_facts(
        profile=PROFILE,
        objects=_load("Data/Objects", PROFILE),
        vanilla_objects=_load("Data/Objects", "vanilla"),
        patches=[
            (manifest()["sourceId"] + ":" + relative, read_json(DATA_ROOT / relative))
        ],
        vanilla_source_ref=manifest()["sourceId"] + ":game/Data_Objects.json",
    )


def price_events():
    """为路线与鱼类加工计算提供现役的价格事件事实。

    料理直接使用完整物品事件适配器。恢复与玩家范围事实由完整载荷提供。
    """
    return {
        identifier: copy.deepcopy(
            {
                key: rule[key]
                for key in ("eventId", "contentPack", "prices", "sourceRefs")
            }
        )
        for identifier, rule in _price_events().items()
    }


def asset(name, default=_MISSING):
    """为指定的游戏资产返回新的字典或列表，例如 Data/Objects。"""
    kind = "game" if IS_VANILLA or name.startswith("Strings/") else "content"
    if default is not _MISSING and kind not in manifest()["assets"].get(name, {}):
        return copy.deepcopy(default)
    value = copy.deepcopy(_load(name, PROFILE))
    # 将采集进度归一化为显式基础事实。事件作为独立的运行时条件参与领域计算。
    if name == "Data/Objects" and not IS_VANILLA:
        value = object_prices(value, price_events(), {"susan": False})
    return value


def vanilla_asset(name):
    return copy.deepcopy(_load(name, "vanilla"))


def provenance():
    data = manifest()
    return {
        "sourceId": data["sourceId"],
        "profile": PROFILE,
        "environmentLabel": "纯原版" if IS_VANILLA else "当前 Mod 组合",
        "gameVersion": data["gameVersion"],
        "checkedAt": data["capturedAt"],
        "capturedAt": data["capturedAt"],
        "runtimeContext": {},
        "personalSaveRequired": False,
        "scenario": "公共规划；事件由全局条件独立计算",
        "sourceFiles": {
            k: {"bytes": v["bytes"]}
            for k, v in data["files"].items()
            if k.startswith("game/" if IS_VANILLA else "content/")
        },
        "mods": []
        if IS_VANILLA
        else [{k: m.get(k) for k in ("id", "name", "version")} for m in data["mods"]],
        "contentPackSettings": []
        if IS_VANILLA
        else [
            {"name": m["name"], "config": m["config"]}
            for m in data["mods"]
            if m.get("contentPackFor") and m.get("config")
        ],
        "limitations": ["适用于已核实的原版游戏版本；职业、品质和利润率按各页说明。"]
        if IS_VANILLA
        else data.get("limitations", []),
    }


@lru_cache(None)
def object_packs():
    return load_object_owners(
        DATA_ROOT, _load("Data/Objects", PROFILE), _load("Data/Objects", "vanilla")
    )


def source_pack(item_id, vanilla_ids=()):
    # O 类实体与料理适配器共用显式作者归属证据。剩余分支只处理非物品领域 ID。
    if str(item_id) in object_packs():
        return object_packs()[str(item_id)]
    if item_id in vanilla_ids or str(item_id).isdigit():
        return "V"
    s = str(item_id).lower()
    declared = declared_owners(manifest())
    if str(item_id) in declared:
        return declared[str(item_id)]
    if s.startswith("cornucopia_"):
        return "OTHER"
    if "flashshifter" in s:
        return "SVE"
    if "rafseazz" in s:
        return "RSV"
    if s.startswith("dn.sns"):
        return "SNS"
    if "maddog" in s:
        return "BF"
    if "eastscarp" in s or "lemurkat" in s:
        return "ES"
    return "V" if IS_VANILLA else "其他 Mod"
