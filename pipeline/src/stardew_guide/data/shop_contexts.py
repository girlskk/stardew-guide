"""Shared display contexts for native shops with declared author evidence.

Layer: pure evidence/display adaptation. Callers locate their own same-version
translation and source references. This module neither reads assets nor imports
a domain or infers identities from names. Anonymous vendors retain a role label
when the captured translation does not establish a Chinese personal name.
"""

from __future__ import annotations

_CONTEXTS = {
    "FlashShifter.StardewValleyExpandedCP_AxelVendor1": (
        "珍品商店（具体店名待补充）",
        "SVE",
        "ShopsDialogue.Axel1",
    ),
    "FlashShifter.StardewValleyExpandedCP_AxelVendor2": (
        "稀有鱼类商店（具体店名待补充）",
        "SVE",
        "ShopsDialogue.Axel2",
    ),
    "FlashShifter.StardewValleyExpandedCP_ChloeVendor1": (
        "甜品商店（具体店名待补充）",
        "SVE",
        "ShopsDialogue.Chloe1",
    ),
    "FlashShifter.StardewValleyExpandedCP_ChloeVendor2": (
        "料理商店（具体店名待补充）",
        "SVE",
        "ShopsDialogue.Chloe2",
    ),
    "FlashShifter.StardewValleyExpandedCP_ChloeVendor3": (
        "料理商店（具体店名待补充）",
        "SVE",
        "ShopsDialogue.Chloe3",
    ),
    "FlashShifter.StardewValleyExpandedCP_ChloeVendor4": (
        "料理商店（具体店名待补充）",
        "SVE",
        "ShopsDialogue.Chloe4",
    ),
    "FlashShifter.StardewValleyExpandedCP_JaceVendor": (
        "宝石商店（具体店名待补充）",
        "SVE",
        "ShopsDialogue.Jace",
    ),
    "FlashShifter.StardewValleyExpandedCP_ZoeyVendor": (
        "种子商店（具体店名待补充）",
        "SVE",
        "ShopsDialogue.Zoey",
    ),
    "FlashShifter.StardewValleyExpandedCP_BearVendor": (
        "熊的商店",
        "SVE",
        "ShopsDialogue.Bear",
    ),
    "FlashShifter.StardewValleyExpandedCP_BlueJunimoVendor": (
        "蓝色祝尼魔商人",
        "SVE",
        "ShopsDialogue.BlueJunimo",
    ),
    "FlashShifter.StardewValleyExpandedCP_GreyJunimoVendor": (
        "灰色祝尼魔商人",
        "SVE",
        "ShopsDialogue.GreyJunimo",
    ),
    "FlashShifter.StardewValleyExpandedCP_PurpleJunimoVendor": (
        "紫色祝尼魔商人",
        "SVE",
        "ShopsDialogue.PurpleJunimo",
    ),
    "FlashShifter.StardewValleyExpandedCP_RedJunimoVendor": (
        "红色祝尼魔商人",
        "SVE",
        "ShopsDialogue.RedJunimo",
    ),
    "Lemurkat.EastScarp_AideenFlowerShop": (
        "东斯卡普花店",
        "ES",
        "FlowerShop.aideen.dialogue",
    ),
    "Lemurkat.EastScarp_CoffeeShop": (
        "东斯卡普咖啡店",
        "ES",
        "CoffeeShop.michael.dialogue",
    ),
    "Lemurkat.EastScarp_Fundraising": (
        "社区温室募款商店",
        "ES",
        "Fundraising.dialogue",
    ),
    "Lemurkat.EastScarp_IceFest_CoffeeShop": (
        "东斯卡普咖啡摊（冰雪节）",
        "ES",
        "CoffeeShop.michael.dialogue",
    ),
    "Lemurkat.EastScarp_InnShop": ("东斯卡普旅馆商店", "ES", "InnShop.rosa.dialogue"),
    "Lemurkat.EastScarp_InnShop.spiritEve": (
        "东斯卡普旅馆商店（万灵节）",
        "ES",
        "InnShop.rosa.spiritEve.dialogue",
    ),
    "Lemurkat.EastScarp_InnShop.spiritEve2": (
        "东斯卡普旅馆商店（万灵节）",
        "ES",
        "InnShop.Michael.spiritEve.dialogue",
    ),
    "Lemurkat.EastScarp_JessieSeedShop": (
        "东斯卡普种子商店",
        "ES",
        "SeedShop.jessie.dialogue",
    ),
    "Lemurkat.EastScarp_LexiShop": ("莱西商店", "ES", "LexiShop.closed"),
    "MadDog.HashtagBearFam_CellarBeeHouse": (
        "熊小屋地下室蜂箱",
        "BF",
        "MadDog.HashtagBearfamBees1",
    ),
    "MadDog.HashtagBearFam_CellarVendingMachine": (
        "熊小屋地下室汽水售货机",
        "BF",
        "MadDog.HashtagBearfamVendingOpen",
    ),
    "MadDog.HashtagBearFam_FruitBowl": (
        "熊小屋果盘",
        "BF",
        "MadDog.HashtagBearfamFruitBowlOpen",
    ),
}


def farmhouse_upgrade_label(minimum):
    return f"农舍至少升级至第{minimum}阶段"


def npc_relationship_label(npc_id, states, npc_names, *, negate):
    """Describe the NPC alternatives after the caller handles the player scope."""
    labels = {
        "Friendly": "普通相识",
        "Roommate": "室友同住",
        "Dating": "恋爱",
        "Engaged": "订婚",
        "Married": "结婚",
        "Divorced": "离婚",
    }
    if not states or any(state not in labels for state in states):
        return "婚恋状态要求待核实"
    if npc_id == "Any":
        target = "任何人物" if negate else "任一人物"
    else:
        target = npc_names.get(npc_id, "相关人物")
    alternatives = "或".join(labels[state] for state in states)
    return f"{'未与' if negate else '已与'}{target}处于{alternatives}状态"


def shop_context_request(shop_id):
    """Return the exact author pack/key to locate, or None for other shops."""
    entry = _CONTEXTS.get(shop_id)
    return entry[1:] if entry else None


def resolve_shop_context(shop_id, translation, source_refs):
    """Project a proven shop context using caller-owned language evidence."""
    entry = _CONTEXTS.get(shop_id)
    if entry is None:
        return None
    if (
        not isinstance(translation, str)
        or not translation.strip()
        or "(no translation:" in translation
        or "{{i18n:" in translation
        or "[LocalizedText " in translation
    ):
        raise ValueError("Resolved shop-context translation required: " + shop_id)
    if (
        not isinstance(source_refs, (list, tuple))
        or not source_refs
        or any(not isinstance(ref, str) or not ref.strip() for ref in source_refs)
    ):
        raise ValueError(
            "Declared shop-context evidence references required: " + shop_id
        )
    return entry[0], list(dict.fromkeys(source_refs))
