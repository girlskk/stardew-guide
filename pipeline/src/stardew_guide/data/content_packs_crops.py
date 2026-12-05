"""内容可见性元数据，适用范围为实际安装的 Mod 组合。"""

import re
import sys
from functools import lru_cache

from stardew_guide.data.guide_context import (
    MODS_ROOT,
    SOURCE_W,
    object_packs,
    read_json,
    source_pack,
    vanilla_asset,
)
from stardew_guide.domain.crops.returns import require_kind_id

PACKS = {"MC", "MF", "AM", "CR", "SVE", "RSV", "ES", "SNS", "BF"}
PACK_IDS = {
    "cornucopia.morecrops": "MC",
    "cornucopia.moreflowers": "MF",
    "cornucopia.artisanmachines": "AM",
    "flashshifter.stardewvalleyexpandedcp": "SVE",
    "rafseazz.rsvcp": "RSV",
    "lemurkat.eastscarp": "ES",
    "lemurkat.eastscarpnpcs": "ES",
    "dn.sns": "SNS",
    "maddog.hashtagbearfam": "BF",
}


@lru_cache(None)
def _rule_owners():
    """将新增配方归于对应来源，已有原版配方的编辑继续沿用原归属。"""
    owners = {}
    vanilla = {
        str(mid).removeprefix("(BC)"): {
            r["Id"] for r in definition.get("OutputRules") or []
        }
        for mid, definition in vanilla_asset("Data/Machines").items()
    }

    def add(mid, rule, pack):
        mid = str(mid).removeprefix("(BC)")
        if rule not in vanilla.get(mid, set()):
            owners.setdefault((mid, rule), set()).add(pack)

    for manifest_path in MODS_ROOT.rglob("manifest.json"):
        pack = PACK_IDS.get(read_json(manifest_path).get("UniqueID", "").lower())
        if not pack:
            continue
        for path in manifest_path.parent.rglob("*.json"):
            if "i18n" in path.parts:
                continue
            raw = path.read_text("utf-8-sig")
            if not re.search(r"Data[\\/]+(?:Machines|Buildings)", raw):
                continue
            try:
                content = read_json(path)
            except ValueError:
                sys.path.insert(0, str(SOURCE_W / ".build/dependencies/pylibs"))
                import json5

                content = json5.loads(raw)
            if not isinstance(content, dict):
                continue
            for change in content.get("Changes", []):
                target = change.get("Target", "").replace("\\", "/")
                field = change.get("TargetField") or []
                entries = change.get("Entries") or {}
                if target == "Data/Machines":
                    if len(field) == 2 and field[1] == "OutputRules":
                        for rid, rule in entries.items():
                            if isinstance(rule, dict):
                                add(field[0], rule.get("Id", rid), pack)
                    elif not field:
                        for mid, machine in entries.items():
                            if not isinstance(machine, dict):
                                continue
                            rules = machine.get("OutputRules") or []
                            for rid, rule in (
                                rules.items()
                                if isinstance(rules, dict)
                                else ((r.get("Id"), r) for r in rules)
                            ):
                                if isinstance(rule, dict):
                                    add(mid, rule.get("Id", rid), pack)
                elif target == "Data/Buildings" and field == [
                    "Mill",
                    "ItemConversions",
                ]:
                    for rid, rule in entries.items():
                        if isinstance(rule, dict):
                            add("Mill", rule.get("Id", rid), pack)
    return owners


def rule_packs(machine_id, rule_id):
    return sorted(
        _rule_owners().get((str(machine_id).removeprefix("(BC)"), rule_id), set())
    )


def rule_pack(machine_id, rule_id):
    """取得只由一个来源拥有的新增规则的归属。多个归属使用 rule_packs。"""
    packs = rule_packs(machine_id, rule_id)
    return packs[0] if len(packs) == 1 else None


@lru_cache(None)
def _vanilla_ids():
    return (
        set(vanilla_asset("Data/Objects"))
        | set(vanilla_asset("Data/BigCraftables"))
        | {"Mill"}
    )


def item_pack(iid):
    return object_packs()[str(iid)]


def machine_pack(mid):
    if str(mid) in _vanilla_ids():
        return "V"
    if str(mid).startswith("Cornucopia_"):
        return "AM"
    return source_pack(mid)


def route_packs(route):
    items = [route.get("item")]
    items += [step["output"] for step in route["steps"]]
    items += [item for step in route["steps"] for item, _ in step.get("coproducts", [])]
    items += [item for item, _ in route.get("extraCost", [])]
    rules = {
        pack
        for step in route["steps"]
        for pack in rule_packs(step["machine"], step.get("rule"))
    }
    return sorted(
        (
            {item_pack(i) for i in items if i}
            | {machine_pack(mid) for mid in route["machines"]}
            | rules
        )
        & PACKS
    )


def metadata(data):
    """渲染前准备明确的内容元数据，无需读取 HTML。"""
    for plant in data["plants"]:
        require_kind_id(plant)
    plants = {
        p["seed"]: {
            key: p[key]
            for key in (
                "pack",
                "item",
                "nativeSeedId",
                "harvestRuleId",
                "kind",
                "kindId",
                "growth",
                "regrow",
                "harvests",
                "cost",
                "seedCost",
                "seedPurchaseAvailable",
            )
        }
        for p in data["plants"]
    }
    return {
        "plants": plants,
        # 没有作物、物品、路线或设备消费此支持 Mod 的占位记录。
        # 保留来源证据即可，无需保留无人使用的可见性元数据。
        "items": {
            iid: item_pack(iid)
            for iid in data["objects"]
            if iid != "selph.ExtraMachineConfig.Holder"
        },
        "machines": {mid: machine_pack(mid) for mid in data["machines"]},
    }
