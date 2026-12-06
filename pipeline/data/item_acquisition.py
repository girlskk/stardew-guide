"""从明确的原生商店与制作输入投影获取条件。"""

import json

from pipeline.domain.shared.item_identity import qualified_object_id


def shop_dependencies(sources, *, owner_pack, expand):
    """新增商店与报价的原生提供者，供两个来源投影共用。"""
    vanilla = sources["vanilla"].get("Data/Shops", {})
    shops, offers = {}, {}

    def rows(values):
        return (
            values.items()
            if isinstance(values, dict)
            else ((None, row) for row in values or [])
        )

    def entry_id(key, row):
        if row.get("Id"):
            return str(row["Id"])
        item = row.get("ItemId")
        if isinstance(item, str) and item and " " not in item:
            return qualified_object_id(item)
        return str(key) if key is not None else None

    baseline = {
        shop: {
            identity
            for key, row in rows(value.get("Items"))
            if isinstance(row, dict) and (identity := entry_id(key, row)) is not None
        }
        for shop, value in vanilla.items()
    }

    def add_offers(shop, values, pack):
        for key, row in rows(values):
            if not isinstance(row, dict):
                continue
            identity = entry_id(key, row)
            if identity is not None and identity not in baseline.get(shop, set()):
                offers.setdefault((shop, identity), set()).add(pack)

    for mod in sources["mods"] if sources["profile"] != "vanilla" else []:
        pack = owner_pack(mod["modId"])
        if pack == "OTHER":
            continue
        for change in (
            mod["data"].get("Changes", []) if isinstance(mod["data"], dict) else []
        ):
            if str(change.get("Target", "")).replace("\\", "/") != "Data/Shops":
                continue
            field = [
                expand(value, mod["modId"]) for value in change.get("TargetField") or []
            ]
            entries = json.loads(
                expand(
                    json.dumps(change.get("Entries") or {}, ensure_ascii=False),
                    mod["modId"],
                )
            )
            if len(field) == 2 and field[1] == "Items":
                add_offers(field[0], entries, pack)
            elif len(field) == 1:
                if isinstance(entries.get("Items"), (dict, list)):
                    add_offers(field[0], entries["Items"], pack)
            elif not field:
                for shop, value in entries.items():
                    if not isinstance(value, dict) or "Items" not in value:
                        continue
                    if shop not in vanilla:
                        shops.setdefault(shop, set()).add(pack)
                    add_offers(shop, value["Items"], pack)
    return dict(
        shops={shop: sorted(packs) for shop, packs in shops.items()},
        offers={key: sorted(packs) for key, packs in offers.items()},
    )


def crafting_dependencies(sources, *, owner_pack, expand):
    """受支持内容包新增配方的原生提供者。"""
    vanilla = set(sources["vanilla"].get("Data/CraftingRecipes", {}))
    result = {}
    for mod in sources["mods"] if sources["profile"] != "vanilla" else []:
        pack = owner_pack(mod["modId"])
        if pack == "OTHER":
            continue
        for change in (
            mod["data"].get("Changes", []) if isinstance(mod["data"], dict) else []
        ):
            if (
                str(change.get("Target", "")).replace("\\", "/")
                != "Data/CraftingRecipes"
            ):
                continue
            for key in change.get("Entries") or {}:
                native = expand(key, mod["modId"])
                if native not in vanilla:
                    result.setdefault(native, set()).add(pack)
    return {native: sorted(packs) for native, packs in result.items()}


def crafting_learning(value, *, localizer):
    """null 是自动学习的哨兵值，初始配方仍取自明确的发放规则。"""
    tokens = (value or "").split()
    if tokens and tokens[0] == "s":
        tokens = tokens[1:]
    skills = {
        "Farming": "0",
        "Fishing": "1",
        "Foraging": "2",
        "Mining": "3",
        "Combat": "4",
    }
    if len(tokens) == 2 and tokens[0] in skills and tokens[1].isdigit():
        return (
            localizer.asset_label(
                "Strings/1_6_Strings", "SkillName_" + skills[tokens[0]]
            )
            + " "
            + tokens[1]
            + "级"
        )
    if tokens == ["default"]:
        return "初始配方"
    return None
