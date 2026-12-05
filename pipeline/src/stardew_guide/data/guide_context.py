"""Versioned input boundary shared by every handbook generator.

Profiles are explicit projections of the same public source definitions.
No implicit save reads, no content-pack emulation, no historical report fallback.
"""

from __future__ import annotations

import copy
import json
import os
import re
from functools import lru_cache
from pathlib import Path

from stardew_guide.data.content_ownership import declared_owners
from stardew_guide.data.object_ownership_sources import load_object_owners
from stardew_guide.data.price_events import from_sources as price_event_facts
from stardew_guide.data.public_assets import read_asset, read_manifest
from stardew_guide.data.semantic_evidence import (
    read_semantic_bytes as _read_semantic_bytes,
)
from stardew_guide.data.semantic_evidence import (
    read_semantic_text as _read_semantic_text,
)
from stardew_guide.data.semantic_evidence import (
    semantic_source_ref as _semantic_source_ref,
)
from stardew_guide.domain.shared.price_events import object_prices

SOURCE_W = Path(
    os.environ.get("STARDEW_GUIDE_SOURCE", Path(__file__).resolve().parents[4])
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
    """Read the current semantic package using the configured source boundary."""
    return _read_semantic_bytes(SOURCE_W, evidence_id)


def read_semantic_text(evidence_id):
    return _read_semantic_text(SOURCE_W, evidence_id)


def semantic_source_ref(evidence_id, symbol=""):
    return _semantic_source_ref(SOURCE_W, evidence_id, symbol)


def read_json(path):
    """Read source JSON/JSONC, without evaluating game or patch instructions."""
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
    """Current price-only facts for route and fish-processing calculations.

    Cooking consumes the complete item-event adapter directly. Recovery and
    player-scope facts do not belong to these price-only payloads.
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
    """Return a fresh dict/list for a named game asset such as Data/Objects."""
    kind = "game" if IS_VANILLA or name.startswith("Strings/") else "content"
    if default is not _MISSING and kind not in manifest()["assets"].get(name, {}):
        return copy.deepcopy(default)
    value = copy.deepcopy(_load(name, PROFILE))
    # Captured progress is normalized to explicit base facts; the event is an
    # independent runtime condition consumed by domain calculations.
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
    # O identities use the same explicit creator evidence as the cooking
    # adapter. The remaining branch handles non-object domain IDs only.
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
