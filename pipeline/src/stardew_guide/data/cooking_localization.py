"""Scoped cooking text adaptation from declared game/Mod language resources."""

from __future__ import annotations

import re

from .shop_contexts import resolve_shop_context, shop_context_request

FACTORY_NAMES = {
    "(O)DriedFruit": "果干",
    "(O)DriedMushrooms": "蘑菇干",
    "(O)SmokedFish": "熏鱼",
}
SCENE_NAMES = {
    **{
        "(O)" + native: "石头"
        for native in (
            "32",
            "34",
            "36",
            "38",
            "40",
            "42",
            "48",
            "50",
            "52",
            "54",
            "56",
            "58",
            "343",
            "450",
            "668",
            "670",
            "760",
            "762",
            "845",
            "846",
            "847",
        )
    },
    **{
        "(O)" + native: "杂草"
        for native in (
            "0",
            "313",
            "314",
            "315",
            "316",
            "317",
            "318",
            "452",
            "674",
            "675",
            "676",
            "677",
            "678",
            "679",
            "750",
            "784",
            "785",
            "786",
            "792",
            "793",
            "794",
            "882",
            "883",
            "884",
        )
    },
    **{"(O)" + native: "冰晶" for native in ("319", "320", "321")},
    **{"(O)GreenRainWeeds" + str(index): "绿雨杂草" for index in range(8)},
    "(O)2": "钻石矿点",
    "(O)4": "红宝石矿点",
    "(O)6": "翡翠矿点",
    "(O)8": "紫水晶矿点",
    "(O)10": "黄水晶矿点",
    "(O)12": "绿宝石矿点",
    "(O)14": "海蓝宝石矿点",
    "(O)44": "宝石矿点",
    "(O)46": "神秘石",
    "(O)75": "晶球矿点",
    "(O)76": "冰封晶球矿点",
    "(O)77": "岩浆晶球矿点",
    "(O)95": "放射性矿点",
    "(O)290": "铁矿点",
    "(O)294": "树枝",
    "(O)295": "树枝",
    "(O)751": "铜矿点",
    "(O)764": "金矿点",
    "(O)765": "铱矿点",
    "(O)25": "贻贝矿点",
    "(O)816": "骨头矿点",
    "(O)817": "骨头矿点",
    "(O)818": "黏土矿点",
    "(O)819": "万象晶球矿点",
    "(O)843": "火山晶石矿点",
    "(O)844": "火山晶石矿点",
    "(O)849": "铜矿点",
    "(O)850": "铁矿点",
    "(O)VolcanoGoldNode": "火山金矿点",
    "(O)VolcanoCoalNode0": "火山煤矿点",
    "(O)VolcanoCoalNode1": "火山煤矿点",
    "(O)BasicCoalNode0": "煤矿点",
    "(O)BasicCoalNode1": "煤矿点",
    **{"(O)CalicoEggStone_" + str(index): "卡利科三花蛋石" for index in range(3)},
}


def object_display_text(item_id, text, *, description=False):
    """Display a known source's missing localization without inventing a name."""
    scene_text = {
        "(O)590": ("古物点", "使用锄头挖掘的场景古物点，产物由地点挖掘规则决定。"),
        "(O)SeedSpot": (
            "种子点",
            "使用锄头挖掘的场景种子点，可获得当前季节的浣熊种子。",
        ),
        "(O)PotOfGold": (
            "金币罐",
            "场景中的可交互金币罐；开启后获得金币与小矮妖帽子。",
        ),
    }
    if item_id in scene_text:
        return scene_text[item_id][1 if description else 0]
    if (
        not description
        and item_id in SCENE_NAMES
        and not re.search("[\u4e00-\u9fff]", text)
    ):
        # Some native scene-only objects have an English debug display name.
        # This is an ID-addressed display adapter, never an identity lookup.
        return SCENE_NAMES[item_id]
    if (
        item_id == "(O)MadDog.HashtagBearFam_EasyPerfectionRecipeBook"
        and isinstance(text, str)
        and text.startswith("(no translation:")
        and text.endswith(")")
    ):
        return (
            "原始来源尚未提供可用的中文说明。"
            if description
            else "配方书（中文名称待补充）"
        )
    if item_id == "(O)SpecificBait" and description and "{0}" in text:
        # Native SpecificBait_Description formats its fish-name argument. The
        # unflavored entity has no fish ID; describe that explicit generic scope.
        return text.replace("{0}", "指定鱼类")
    if item_id in FACTORY_NAMES:
        if description and re.search(r"\{\d+\}", text):
            return "具体原料与说明随口味变化，请选择已收录口味。"
        if not description and (
            text in ("Dried", "Smoked") or re.search(r"\{\d+\}", text)
        ):
            return FACTORY_NAMES[item_id]
    return text


def generic_factory_names(objects, localizer):
    """Three native generic objects through the profile's authoritative locale."""
    return {
        identity[3:]: object_display_text(
            identity,
            localizer.resolve(
                objects[identity[3:]].get("DisplayName")
                or objects[identity[3:]]["Name"]
            ),
        )
        for identity in FACTORY_NAMES
    }


class Localizer:
    """Resolve names by their native asset/key, never by reverse name lookup."""

    def __init__(
        self, strings, translations=None, asset_refs=None, translation_refs=None
    ):
        self.strings = strings
        self.translations = translations or {}
        self.asset_refs = asset_refs or {}
        self.translation_refs = translation_refs or {}

    def references(self, text, *, mod_id=None):
        refs = []
        for key in re.findall(r"\{\{i18n:([^{}]+)\}\}", text or ""):
            reference = self.translation_refs.get((mod_id, key.strip()))
            if reference:
                refs.append(reference)
        for asset, key in re.findall(
            r"\[LocalizedText ([^:\[\]]+):([^\[\]]+)\]", text or ""
        ):
            asset = asset.replace("\\", "/")
            direct = self.asset_refs.get((asset, key))
            if direct:
                refs.extend(direct)
            elif self.asset_refs.get(asset):
                refs.append(self.asset_refs[asset] + "#" + key)
        return sorted(set(refs))

    def resolve(self, text, *, mod_id=None):
        if text is None:
            return ""
        if not isinstance(text, str):
            raise TypeError("Localized cooking text must be a string")
        result = text
        for _ in range(12):
            before = result

            def token(match):
                key = match[1].strip()
                table = self.translations.get(mod_id, {})
                if key not in table:
                    raise ValueError(f"Missing scoped translation {mod_id}:{key}")
                return str(table[key])

            result = re.sub(r"\{\{i18n:([^{}]+)\}\}", token, result)

            def localized(match):
                body = match[1]
                asset, sep, key = body.partition(":")
                if not sep:
                    raise ValueError("Malformed LocalizedText: " + body)
                asset = asset.replace("\\", "/")
                table = self.strings.get(asset)
                if table is None or key not in table:
                    raise ValueError(
                        "Missing localized asset/key: " + asset + ":" + key
                    )
                return str(table[key])

            result = re.sub(r"\[LocalizedText ([^\[\]]+)\]", localized, result)
            if result == before:
                break
        if "[LocalizedText " in result or "{{i18n:" in result:
            raise ValueError("Unresolved localized cooking text: " + result)
        return result

    def asset_label(self, asset, key):
        return self.resolve("[LocalizedText " + asset + ":" + key + "]").strip()


def shop_display_name(shop_id, shop, localizer, npc_names):
    """Display one native shop through declared language/NPC identities.

    Some native shops deliberately have Any/AnyOrNone owners; these are not
    character IDs. A missing title uses a generic product label, with the real
    shop ID retained in acquisition facts for inspection, never a guessed name.
    """
    context = shop_context_request(shop_id)
    if context:
        pack, key = context
        mod_id = {
            "SVE": "FlashShifter.StardewValleyExpandedCP",
            "ES": "Lemurkat.EastScarp",
            "BF": "MadDog.HashtagBearFam",
        }[pack]
        token = "{{i18n:" + key + "}}"
        return resolve_shop_context(
            shop_id,
            localizer.resolve(token, mod_id=mod_id),
            localizer.references(token, mod_id=mod_id),
        )
    asset_keys = {
        "BooksellerTrade": ("Strings/1_6_Strings", "Bookseller"),
        "Hospital": ("Strings/StringsFromCSFiles", "MapPage.cs.11076"),
        "Joja": ("Strings/StringsFromCSFiles", "MapPage.cs.11105"),
        "IceCreamStand": ("Strings/Objects", "IceCream_Name"),
        "QiGemShop": ("Strings/NPCNames", "MisterQi"),
    }
    mod_keys = {
        "Traveler": (
            "FlashShifter.StardewValleyExpandedCP",
            "DisplayName.TravellingMerchant",
        ),
        "VolcanoShop": ("Pathoschild.LookupAnything", "shop.volcano"),
        "FlashShifter.StardewValleyExpandedCP_SophiaLedger": (
            "FlashShifter.StardewValleyExpandedCP",
            "DisplayName.SophiaLedger",
        ),
        "Lemurkat.EastScarp_JojaMetroMart": ("Lemurkat.EastScarp", "lookup.jojametro"),
        "RSVPikaShop": ("Rafseazz.RSVCP", "Pikas"),
        "RSVPikaRecipes": ("Rafseazz.RSVCP", "Pikas"),
        "RSVMalayaShop": ("Rafseazz.RSVCP", "Custom_Ridgeside_AlissaHouse.Name"),
        "RSVMalayaRecipes": ("Rafseazz.RSVCP", "Custom_Ridgeside_AlissaHouse.Name"),
        "RSVEggFestKeahiTrinnie": ("Rafseazz.RSVCP", "RSVEggFestKeahiTrinnie"),
        "DN.SnS_LMCafe": ("DN.SnS", "miscellaneous.mapname.LionsMane.True"),
        "DN.SnS_LMArmory": ("DN.SnS", "miscellaneous.mapname.LionsMane.True"),
        "RSVHeapsStore": ("Rafseazz.RSVCP", "Minecart.Heaps"),
        "RSVJericShop": ("Rafseazz.RSVCP", "Name.Jeric"),
        "RSVFestBoys": ("Rafseazz.RSVCP", "RSVFestBoys"),
        "RSVFestGirls": ("Rafseazz.RSVCP", "RSVFestGirls"),
    }
    npc_ids = {
        "FlashShifter.StardewValleyExpandedCP_AlesiaVendor": ("Alesia",),
        "FlashShifter.StardewValleyExpandedCP_IsaacVendor": ("Isaac",),
        "FlashShifter.StardewValleyExpandedCP_CamillaVendor": ("Camilla",),
        "FlashShifter.StardewValleyExpandedCP_BearVendor": ("Bear",),
        "MadDog.HashtagBearFam_GunShop": ("MadDog.HashtagBearFam.Gunnar",),
        "RSVFestPika": ("Gus", "Pika"),
        "RSVJioShop": ("Jio",),
    }
    # Registered native shops carry their real place/event context. These
    # are explicit source identities, never a parser of the shop ID words.
    desert_npcs = {
        name: npc
        for name, npc in (
            ("DesertFestival_Pierre", "Pierre"),
            ("DesertFestival_Shane", "Shane"),
            ("DesertFestival_Alex", "Alex"),
            ("DesertFestival_Caroline", "Caroline"),
            ("DesertFestival_George", "George"),
            ("DesertFestival_Kent", "Kent"),
            ("DesertFestival_Pam", "Pam"),
            ("DesertFestival_Harvey", "Harvey"),
            ("DesertFestival_Demetrius", "Demetrius"),
            ("DesertFestival_Leah", "Leah"),
            ("DesertFestival_Elliott", "Elliott"),
            ("DesertFestival_Vincent", "Vincent"),
            ("DesertFestival_Sam", "Sam"),
            ("DesertFestival_Evelyn", "Evelyn"),
            ("DesertFestival_Haley", "Haley"),
            ("DesertFestival_Clint", "Clint"),
            ("DesertFestival_Robin", "Robin"),
            ("DesertFestival_Emily", "Emily"),
            ("DesertFestival_Marnie", "Marnie"),
            ("DesertFestival_Jodi", "Jodi"),
        )
    }
    if shop_id in desert_npcs:
        title = localizer.asset_label("Strings/1_6_Strings", "DesertFestival")
        return title + " · " + npc_names[
            desert_npcs[shop_id]
        ] + "摊位", localizer.references(
            "[LocalizedText Strings/1_6_Strings:DesertFestival]"
        )
    night_market = {
        "Festival_NightMarket_MagicBoat_Day1": 1,
        "Festival_NightMarket_MagicBoat_Day2": 2,
        "Festival_NightMarket_MagicBoat_Day3": 3,
    }
    if shop_id in night_market:
        title = localizer.asset_label("Strings/UI", "Billboard_NightMarket")
        return title + "商船 · 第" + str(
            night_market[shop_id]
        ) + "天", localizer.references(
            "[LocalizedText Strings/UI:Billboard_NightMarket]"
        )
    places = {
        "DesertTrade": "沙漠商人",
        "IslandTrade": "姜岛商人",
        "Raccoon": "浣熊商店",
        "DesertFestival_EggShop": "沙漠节 · 卡利科蛋商店",
        "Festival_StardewValleyFair_StarTokens": "星露谷展览会 · 星星币兑换",
        "Festival_FestivalOfIce_TravelingMerchant": "冰雪节 · 旅行商人",
        "Saloon": "星之果实酒吧",
        "ResortBar": "姜岛度假村 · 饮品摊",
        "Lemurkat.EastScarp_Fundraising": "东斯卡普 · 社区温室募捐摊",
        "Lemurkat.EastScarp_CommunityGreenhouse": "东斯卡普 · 社区温室",
        "MadDog.HashtagBearFam_FruitBowl": "熊小屋 · 水果篮",
        "MadDog.HashtagBearFam_CellarFlowerBox": "熊小屋 · 花篮",
        "MadDog.HashtagBearFam_CellarVendingMachine": "熊小屋地下室 · 售货机",
        "MadDog.HashtagBearFam_CellarBeeHouse": "熊小屋地下室 · 蜂房",
    }
    if shop_id in places:
        return places[shop_id], []
    native_vendors = {
        "FlashShifter.StardewValleyExpandedCP_JaceVendor": "Jace",
        "FlashShifter.StardewValleyExpandedCP_AxelVendor1": "Axel",
        "FlashShifter.StardewValleyExpandedCP_AxelVendor2": "Axel",
        "FlashShifter.StardewValleyExpandedCP_ChloeVendor1": "Chloe",
    }
    if shop_id in native_vendors and native_vendors[shop_id] in npc_names:
        return npc_names[native_vendors[shop_id]] + "商店", []
    if shop_id in asset_keys:
        asset, key = asset_keys[shop_id]
        refs = localizer.references("[LocalizedText " + asset + ":" + key + "]")
        title = localizer.asset_label(asset, key)
        return title + ("摊" if shop_id == "IceCreamStand" else ""), refs
    if shop_id in mod_keys:
        mod_id, key = mod_keys[shop_id]
        title = localizer.resolve("{{i18n:" + key + "}}", mod_id=mod_id)
        return title, localizer.references("{{i18n:" + key + "}}", mod_id=mod_id)
    owners = npc_ids.get(shop_id) or tuple(
        owner["Name"]
        for owner in shop.get("Owners") or []
        if owner.get("Name") in npc_names
    )
    if owners:
        return "／".join(
            dict.fromkeys(npc_names[native] for native in owners)
        ) + "商店", []
    # The relationship to a native NPC is explicit here; parsing IDs or
    # translating their words would invent a title that the sources lack.
    festival_owners = {
        "Festival_DanceOfTheMoonlightJellies_Pierre": "Pierre",
        "Festival_EggFestival_Pierre": "Pierre",
        "Festival_FeastOfTheWinterStar_Pierre": "Pierre",
        "Festival_FlowerDance_Pierre": "Pierre",
        "Festival_Luau_Pierre": "Pierre",
        "Festival_SpiritsEve_Pierre": "Pierre",
    }
    if shop_id in festival_owners:
        return {
            "Festival_DanceOfTheMoonlightJellies_Pierre": "月光水母之舞",
            "Festival_EggFestival_Pierre": "复活节",
            "Festival_FeastOfTheWinterStar_Pierre": "冬日星盛宴",
            "Festival_FlowerDance_Pierre": "花舞节",
            "Festival_Luau_Pierre": "夏威夷宴会",
            "Festival_SpiritsEve_Pierre": "万灵节",
        }[shop_id] + " · " + npc_names[festival_owners[shop_id]] + "摊位", []
    return "交易地点待补充", []
