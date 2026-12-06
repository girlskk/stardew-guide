"""提供手册内容筛选所需的目录和显式现役归属检查。"""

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
    from pipeline.data.guide_context import manifest

    mods = {m["id"].lower(): m for m in manifest()["mods"]}
    return [
        dict(id=code, name=name, version=mods[uid.lower()]["version"])
        for code, name, uid in PACKS
    ]


def validate_content_pack_owners(plants, fish, animals):
    """核对现役稳定归属，来源译名仅用于展示。

    植物使用 pack，鱼和动物使用 contentPack。两者都是受支持的必填字符串 ID，
    无单位且不可为 null。保留原始输入。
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
