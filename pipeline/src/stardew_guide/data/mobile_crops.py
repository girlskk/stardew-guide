"""为手机投影一年生作物事实。

输入为同批提取的原生作物和物品、声明的本地化物品及配方证据、
归属 ID、栽培说明和已采集图标路径。输出为作物配置。
收获物和种子均采用原生物品 ID，一个收获物可有多个种子或规则变体。
沿用领域的售价、恢复和生长计算，无需读取文件、游戏、HTML 或浏览器。
天数以游戏天计，价格为单件金币，恢复量为每件食用恢复值，
产量为明确参考耕种等级 10 的期望数量。经验值采用手工成功收获的原生奖励
或 SpaceCore 阶段覆盖值。未经核实的路线保留为 null。
用途只列出明确有记录的情形，部分证据无法证明其他用途不存在。
"""

from __future__ import annotations

import json

from stardew_guide.data import planting_fertilizers
from stardew_guide.data.content_packs import PACKS
from stardew_guide.data.cooking_localization import object_display_text
from stardew_guide.data.cooking_sources import source_ref
from stardew_guide.domain.cooking.rules import evaluate_item
from stardew_guide.domain.crops.fertilizer import growth_matrix
from stardew_guide.domain.crops.harvest import evaluate as harvest
from stardew_guide.domain.crops.harvest import farming_experience
from stardew_guide.domain.crops.object_queries import purchase_matches
from stardew_guide.domain.crops.prices import sale_price

QUALITIES = (0, 1, 2, 4)
CATEGORY_LABELS = {
    -75: "蔬菜",
    -79: "水果",
    -80: "花卉",
    -81: "采集品",
    -74: "种子",
    -17: "种子",
    -16: "资源",
    0: "其他",
}
HARVEST_EVIDENCE = "evidence:crop.harvest#StardewValley.Crop::harvest"
SPACECORE_HARVEST_EVIDENCE = (
    "https://github.com/spacechase0/StardewValleyMods/blob/"
    "1793a91f4bcf1944f56c23c09b2ace616adad3b9/framework/SpaceCore/VanillaAssetExpansion/Crops.cs"
)
PEPPER_COLORS = {
    "Cornucopia_BellPepper": ("红", "color_red"),
    "Cornucopia_BellPepperGreen": ("绿", "color_green"),
    "Cornucopia_BellPepperOrange": ("橙", "color_orange"),
    "Cornucopia_BellPepperYellow": ("黄", "color_gold"),
}
# More Flowers 的默认 i18n 文本将 Bluebonnet 标明为一种羽扇豆花。
FLOWER_NAMES = {
    "Cornucopia_Bluebonnet": "蓝色羽扇豆",
    "Cornucopia_BluebonnetSeeds": "蓝色羽扇豆种子",
}


def phase_override(crop, extension, *, early):
    phase = "1" if early else str(len(crop.get("DaysInPhase") or ()))
    return (extension or {}).get("YieldOverrides", {}).get(phase)


def quality_mask(crop, extension, item, *, early):
    """采集到的收获阶段中，此产出能够达到的品质。"""
    override = phase_override(crop, extension, early=early)
    harvest_qualities = set()
    if item == _raw(crop["HarvestItemId"]) and (
        override is None or not override.get("IgnoreDefaultDrops")
    ):
        minimum, maximum = (
            crop.get("HarvestMinQuality", 0),
            crop.get("HarvestMaxQuality"),
        )
        if minimum not in QUALITIES or (
            maximum is not None and maximum not in QUALITIES
        ):
            return None
        harvest_qualities.update(
            quality
            for quality in QUALITIES
            if quality >= minimum and (maximum is None or quality <= maximum)
        )
    for drop in (override or {}).get("Drops", []):
        if _raw(drop["ItemId"]) != item or drop.get("PerItemCondition") == "RANDOM 0":
            continue
        if drop.get("QualityModifiers"):
            return None
        # 原生生成规则的哨兵值 -1 保留物品默认品质。
        quality = drop.get("Quality", -1)
        quality = 0 if quality == -1 else quality
        if quality not in QUALITIES:
            return None
        harvest_qualities.add(quality)
    return (
        sum(
            1 << index
            for index, quality in enumerate(QUALITIES)
            if quality in harvest_qualities
        )
        or None
    )


def experience(seed, crop, extension, objects, *, early):
    """返回所记录阶段每次手工成功收获的奖励。"""
    override = phase_override(crop, extension, early=early)
    if override is not None:
        # SpaceCore 1.28.4 在覆盖的阶段跳过原版经验奖励。
        # 同一次成功收获的所有物品共用一次奖励。
        award = override.get("ExperienceGained")
        return award if type(award) is int and award >= 0 else None
    item = _raw(crop["HarvestItemId"])
    if early or seed in ("495", "496", "497", "498") or crop.get("CustomFields"):
        return None
    # 原生方法先把 Sunflower 转换为 Sunflower Seeds，再计算经验值，
    # 因此应使用种子的售价。
    xp_item = "431" if item == "421" else item
    if xp_item not in objects:
        return None
    return farming_experience(
        objects[xp_item]["Price"], harvest_method=crop.get("HarvestMethod", 0)
    )


def identity(*parts):
    return json.dumps(parts, ensure_ascii=False, separators=(",", ":"))


def _raw(value):
    return str(value).removeprefix("(O)")


def recipe_uses(sources, harvest_ids, objects, owners):
    """原生配方材料选择器使用明确的 ID 或原生类别。

    选择器不受支持的料理覆盖暂未收录到此清单，尚未核实的用途仍为未知。
    """
    result = {native: [] for native in harvest_ids}
    localizer, assets = sources["localizer"], sources["assets"]
    pack_ids = {native.lower(): code for code, _, native in PACKS}
    recipe_packs = {}
    for mod in sources["mods"] if sources["profile"] != "vanilla" else []:
        owner = pack_ids.get(mod["modId"].lower())
        if owner is None:
            continue
        for patch in (
            mod["data"].get("Changes", []) if isinstance(mod["data"], dict) else []
        ):
            target = str(patch.get("Target", "")).replace("\\", "/")
            if target not in {
                "Data/CookingRecipes",
                "Data/CraftingRecipes",
                "spacechase0.SpaceCore/CookingRecipeOverrides",
            }:
                continue
            target = (
                "Data/CookingRecipes"
                if target == "spacechase0.SpaceCore/CookingRecipeOverrides"
                else target
            )
            for native in patch.get("Entries") or {}:
                native = (
                    str(native)
                    .replace("{{ModId}}", mod["modId"])
                    .replace("{{modid}}", mod["modId"])
                )
                recipe_packs.setdefault((target, native), set()).add(owner)
    for asset, kind in (
        ("Data/CookingRecipes", "cooking"),
        ("Data/CraftingRecipes", "crafting"),
    ):
        for native, value in assets.get(asset, {}).items():
            fields = value.split("/")
            ingredients = fields[0].split()
            if len(fields) < 3:
                raise ValueError("Malformed native recipe: " + native)
            override = (
                sources["assets"]
                .get("spacechase0.SpaceCore/CookingRecipeOverrides", {})
                .get(native)
                if kind == "cooking"
                else None
            )
            if not override and len(ingredients) % 2:
                # 当前 Luk Chup 原生数据缺少一种材料的数量，
                # 料理生产器也将其标注为不可制作。
                continue
            output = _raw(
                override["ProductQualifiedId"] if override else fields[2].split()[0]
            )
            big = kind == "crafting" and len(fields) > 3 and fields[3].lower() == "true"
            definition = (
                assets.get("Data/BigCraftables", {}).get(output)
                if big
                else objects.get(output)
            )
            label = localizer.resolve(
                (definition or {}).get("DisplayName")
                or (definition or {}).get("Name")
                or native
            )
            deps = recipe_packs.get((asset, native), set())
            for item in harvest_ids:
                if override:
                    matched = False
                    for slot in override["Ingredients"]:
                        if slot["Type"] == "Item":
                            matched |= _raw(slot["Value"]) == item
                        elif slot["Type"] == "Category":
                            matched |= str(objects[item]["Category"]) == str(
                                slot["Value"]
                            )
                        elif slot["Type"] == "ContextTag":
                            terms = [
                                term.strip().lower()
                                for term in slot["Value"].split(",")
                            ]
                            checks = [
                                purchase_matches(
                                    ("!" if term.startswith("!") else "")
                                    + "ITEM_CONTEXT_TAG Target "
                                    + term.lstrip("!"),
                                    item,
                                    objects[item],
                                )
                                for term in terms
                            ]
                            matched |= (
                                all(checks)
                                if slot.get("ContextTagsRequireAll")
                                else any(checks)
                            )
                else:
                    matched = any(
                        _raw(selector) == item
                        or selector == str(objects[item]["Category"])
                        for selector in ingredients[::2]
                    )
                if not matched:
                    continue
                output_owner = owners.get(output, "V") if not big else "V"
                result[item].append(
                    dict(
                        id=identity("crop-use", kind, native, item),
                        kind=kind,
                        label=label,
                        contentPacks=sorted({"V", owners[item], output_owner, *deps}),
                        sourceRefs=[
                            source_ref(
                                sources,
                                "spacechase0.SpaceCore/CookingRecipeOverrides"
                                if override
                                else asset,
                                native,
                            )
                        ],
                    )
                )
    return result


GRAPE_REPLACEMENT = "mods/[CP] Cornucopia More Crops/data/objectreplacements.json"
GRAPE_SEED = "301"
GRAPE_HARVEST = "398"
GRAPE_PACK = "MC"


def annual_grape_facts(
    removed, vanilla_crop, objects, vanilla_seed, shops, vanilla_shops, patch
):
    """无 MC 情形只撤销 Cornucopia 已记录的葡萄灌木改动。"""
    selector = {"Enable Extended Crops Pack": True, "Disable Grape Bushes": False}
    changes = [change for change in patch["Changes"] if change.get("When") == selector]
    (object_fields,) = [
        row["Fields"][GRAPE_SEED]
        for row in changes
        if row.get("Target") == "Data/Objects"
        and GRAPE_SEED in (row.get("Fields") or {})
    ]
    (crop_deletion,) = [
        row["Entries"][GRAPE_SEED]
        for row in changes
        if row.get("Target") == "Data/Crops"
        and GRAPE_SEED in (row.get("Entries") or {})
    ]
    seed_entry = "(O)" + GRAPE_SEED
    (shop_fields,) = [
        row["Fields"][seed_entry]
        for row in changes
        if row.get("Target") == "Data/Shops"
        and row.get("TargetField") == ["SeedShop", "Items"]
        and seed_entry in (row.get("Fields") or {})
    ]
    shop = shops["SeedShop"]
    (current_row,) = [row for row in shop["Items"] if row["Id"] == seed_entry]
    (original_row,) = [
        row for row in vanilla_shops["SeedShop"]["Items"] if row["Id"] == seed_entry
    ]
    if (
        removed != {GRAPE_SEED}
        or _raw(vanilla_crop["HarvestItemId"]) != GRAPE_HARVEST
        or crop_deletion is not None
        or shop_fields != {"Condition": None}
        or current_row["Condition"] is not None
        or original_row["Condition"] != "SEASON fall"
        or set(object_fields) != {"Price", "DisplayName", "Description"}
        or objects[GRAPE_SEED]["Price"] != object_fields["Price"]
    ):
        raise ValueError("The captured Cornucopia grape replacement needs revalidation")
    restored_shops = {
        **shops,
        "SeedShop": {
            **shop,
            "Items": [
                {**row, "Condition": original_row["Condition"]}
                if row["Id"] == seed_entry
                else row
                for row in shop["Items"]
            ],
        },
    }
    restored = {
        **objects[GRAPE_SEED],
        **{field: vanilla_seed[field] for field in object_fields},
    }
    return {**objects, GRAPE_SEED: restored}, restored_shops


def project(
    *,
    profile,
    provenance,
    packs,
    extracted,
    sources,
    owners,
    icons,
    cultivation,
    acquisition,
    quests=(),
    native_profile=None,
):
    """适配显式现役一年生作物，树木类记录由独立清单处理。"""
    objects, crops, extras = (
        extracted["objects"],
        extracted["crops"],
        extracted["extras"],
    )
    categories = {native: row["Category"] for native, row in objects.items()}
    localizer = sources["localizer"]
    prefix = "public-data:" + (
        "game/" if (native_profile or profile) == "vanilla" else "content/"
    )
    facts = {}
    for seed, raw in crops.items():
        variants = [("normal", False)]
        if seed == "Cornucopia_MungBeans":
            variants.append(("early-harvest", True))
        for rule, early in variants:
            record = harvest(
                seed,
                raw,
                extras.get(seed),
                object_categories=categories,
                farming_level=10,
                early=early,
            )
            for item, count in record["yields"].items():
                facts.setdefault(item, []).append(
                    (seed, raw, rule, early, record, count)
                )
    uses = recipe_uses(sources, facts.keys(), objects, owners)
    for quest_id, original, localized, refs, scope in quests:
        if len(original) < 5 or len(localized) < 4 or original[0] != "ItemDelivery":
            continue
        target = original[4].split()
        if len(target) < 2 or _raw(target[1]) not in uses:
            continue
        item = _raw(target[1])
        if scope["excludes"]:
            # 当前范围明确的作物任务列表没有排除变体。
            # 遇到不支持的内容适用条件时，应显式处理。
            raise ValueError(
                "Crop quest requires an explicit exclusion contract: " + quest_id
            )
        uses[item].append(
            dict(
                id=identity("crop-use", "quest", quest_id, item),
                kind="quest",
                label=localized[1] + "：" + localized[3],
                contentPacks=sorted({owners[item], *scope["requires"]}),
                sourceRefs=refs,
            )
        )
    result = []
    for item, variants in sorted(facts.items()):
        obj = objects[item]
        name = FLOWER_NAMES.get(item) or object_display_text(
            "(O)" + item, localizer.resolve(obj.get("DisplayName") or obj["Name"])
        )
        if item in PEPPER_COLORS:
            color, tag = PEPPER_COLORS[item]
            if tag not in (obj.get("ContextTags") or []):
                raise ValueError("Sweet pepper colour needs revalidation: " + item)
            name = f"{name}（{color}）"
        description = object_display_text(
            "(O)" + item,
            localizer.resolve(obj.get("Description") or ""),
            description=True,
        )
        restoration = None
        if obj.get("Edibility", -300) > -300:
            values = [
                evaluate_item(
                    "(O)" + item,
                    obj,
                    quality,
                    buff_definitions=sources["assets"]["Data/Buffs"],
                    extension=sources["assets"]
                    .get("spacechase0.SpaceCore/ObjectExtensionData", {})
                    .get(item),
                )
                for quality in QUALITIES
            ]
            restoration = {
                field: [value[field] for value in values]
                for field in ("energy", "health")
            }
        plantings = []
        for seed, raw, rule, early, record, count in variants:
            seed_obj = objects[seed]
            seed_price = seed_obj.get("Price")
            current = cultivation[(seed, rule)]
            phases = raw["DaysInPhase"]
            notes = list(dict.fromkeys(current["notes"]))
            if item in PEPPER_COLORS and item != _raw(raw["HarvestItemId"]):
                override = phase_override(raw, extras.get(seed), early=early)
                (drop,) = [
                    drop for drop in override["Drops"] if _raw(drop["ItemId"]) == item
                ]
                condition = drop["PerItemCondition"]
                if not condition.startswith("RANDOM "):
                    raise ValueError(
                        "Sweet pepper drop chance needs revalidation: " + item
                    )
                notes.append(
                    f"收获甜椒时，有{float(condition.split()[1]):.0%}的基础概率额外获得{name}。"
                )
            plantings.append(
                dict(
                    id=identity("crop-harvest", seed, rule, item),
                    ruleId=rule,
                    seed=dict(
                        id=seed,
                        name=FLOWER_NAMES.get(seed)
                        or object_display_text(
                            "(O)" + seed,
                            localizer.resolve(
                                seed_obj.get("DisplayName") or seed_obj["Name"]
                            ),
                        ),
                        en=seed_obj["Name"],
                        contentPack=owners[seed],
                        icon=icons[seed],
                        salePrice=(
                            seed_price
                            if type(seed_price) is int and seed_price >= 0
                            else None
                        ),
                        acquisition=acquisition[seed],
                        description=object_display_text(
                            "(O)" + seed,
                            localizer.resolve(seed_obj.get("Description") or ""),
                            description=True,
                        ),
                        sourceRefs=[prefix + "Data_Objects.json#" + seed],
                    ),
                    seasons=raw["Seasons"],
                    special=bool(raw.get("PlantableLocationRules")),
                    growthDays=record["growth"],
                    growth=growth_matrix(
                        phases, is_paddy=raw.get("IsPaddyCrop") is True, early=early
                    ),
                    regrowDays=record["regrow"] if record["regrow"] > 0 else None,
                    qualityMask=quality_mask(raw, extras.get(seed), item, early=early),
                    harvestExperience=experience(
                        seed, raw, extras.get(seed), objects, early=early
                    ),
                    sickle=raw.get("HarvestMethod") in ("Scythe", 1),
                    trellis=raw.get("IsRaised") is True,
                    cultivationNotes=notes,
                    sourceRefs=list(
                        dict.fromkeys(
                            [
                                prefix + "Data_Crops.json#" + seed,
                                *current["sources"],
                                HARVEST_EVIDENCE,
                                planting_fertilizers.GROWTH_SOURCE,
                                *(
                                    [
                                        prefix
                                        + "spacechase0.SpaceCore_CropExtensionData.json#"
                                        + seed,
                                        SPACECORE_HARVEST_EVIDENCE,
                                    ]
                                    if seed in extras
                                    else []
                                ),
                            ]
                        )
                    ),
                )
            )
        result.append(
            dict(
                id=item,
                name=name,
                en=obj["Name"],
                contentPack=owners[item],
                icon=icons[item],
                categoryId=obj["Category"],
                categoryLabel=CATEGORY_LABELS[obj["Category"]],
                base=obj["Price"],
                prices=[
                    [
                        sale_price(item, obj["Category"], obj["Price"], mode, quality)
                        for quality in QUALITIES
                    ]
                    for mode in ("none", "nonartisan")
                ],
                restoration=restoration,
                description=description,
                notes=[],
                plantings=plantings,
                uses=uses[item],
                usesCoverage="partial",
                sourceRefs=[prefix + "Data_Objects.json#" + item],
            )
        )
    return dict(
        profile=profile,
        provenance={key: provenance[key] for key in ("sourceId", "gameVersion")},
        contentPacks=packs,
        crops=result,
        fertilizers=planting_fertilizers.catalogue(
            objects, localizer, object_source_prefix=prefix + "Data_Objects.json#"
        ),
    )
