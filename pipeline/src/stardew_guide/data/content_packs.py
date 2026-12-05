"""Catalogue and explicit current ownership checks for handbook content filters."""

PACKS = [
    ("SVE", "星露谷扩展（SVE）", "FlashShifter.StardewValleyExpandedCP"),
    ("RSV", "山脊村（RSV）", "Rafseazz.RSVCP"),
    ("ES", "东斯卡普（ES）", "Lemurkat.EastScarp"),
    ("SNS", "剑与魔法（SNS）", "DN.SnS"),
    ("BF", "熊家族", "MadDog.HashtagBearFam"),
    ("MC", "更多作物", "Cornucopia.MoreCrops"),
    ("MF", "更多花卉", "Cornucopia.MoreFlowers"),
    ("AM", "工匠设备", "Cornucopia.ArtisanMachines"),
    ("CR", "料理配方", "Cornucopia.CookingRecipes"),
]


def catalogue():
    from stardew_guide.data.guide_context import manifest

    mods = {m["id"].lower(): m for m in manifest()["mods"]}
    return [
        dict(id=code, name=name, version=mods[uid.lower()]["version"])
        for code, name, uid in PACKS
    ]


def validate_sources(plants, fish, animals):
    """Validate current stable owners, never translated source labels.

    Plants use pack; fish and animals use contentPack. Each is a required
    supported string ID with no unit or null value. Inputs are not modified.
    """
    allowed = {"V", *(p[0] for p in PACKS)}
    for group, rows, field in (
        ("plants", plants, "pack"),
        ("fish", fish, "contentPack"),
        ("animals", animals, "contentPack"),
    ):
        for index, row in enumerate(rows):
            owner = row.get(field) if isinstance(row, dict) else None
            if not isinstance(owner, str) or owner not in allowed:
                raise ValueError(
                    f"{group}[{index}].{field} requires a supported content owner ID"
                )
