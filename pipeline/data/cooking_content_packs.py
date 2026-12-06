"""料理来源所支持的有限内容包归属。"""

COOKING_CONTENT_PACKS = {
    "Cornucopia.CookingRecipes": ("CR", "料理配方"),
    "Cornucopia.MoreCrops": ("MC", "更多作物"),
    "Cornucopia.MoreFlowers": ("MF", "更多花卉"),
    "Cornucopia.ArtisanMachines": ("AM", "工匠设备"),
    "FlashShifter.StardewValleyExpandedCP": ("SVE", "SVE"),
    "Rafseazz.RSVCP": ("RSV", "山脊村"),
    "Lemurkat.EastScarp": ("ES", "东斯卡普"),
    "Lemurkat.EastScarpNPCs": ("ES", "东斯卡普"),
    "DN.SnS": ("SNS", "剑与魔法"),
    "MadDog.HashtagBearFam": ("BF", "熊家族"),
}


def cooking_owner_pack(mod_id):
    for native, (code, _) in COOKING_CONTENT_PACKS.items():
        if native.casefold() == mod_id.casefold():
            return code
    return "OTHER"
