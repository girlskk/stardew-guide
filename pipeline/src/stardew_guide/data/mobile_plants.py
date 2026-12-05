"""Native woody facts and thin flower/herb catalogues for independent mobile.

Annual summaries copy same-batch canonical crop facts. Tree/bush native rules,
object identities and evidence own classification; names never join records.
"""

from __future__ import annotations

import copy
import json
from pathlib import Path

from stardew_guide.domain.cooking.rules import evaluate_item, spawn_stack_bounds
from stardew_guide.domain.crops.harvest import bush_dates
from stardew_guide.domain.crops.harvest import evaluate as harvest
from stardew_guide.domain.crops.prices import sale_price
from stardew_guide.domain.plants.rules import stage_probabilities

from .cooking_acquisition import condition_label, condition_terms
from .cooking_inputs import object_owners
from .cooking_localization import object_display_text
from .cooking_sources import source_ref
from .public_evidence import read_evidence_json
from .source_json import read_source_json

SEASONS = ("spring", "summer", "fall", "winter")
QUALITIES = (0, 1, 2, 4)
NATIVE = "plants.native"


def identity(*parts):
    return json.dumps(parts, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def qid(value):
    value = str(value)
    return value if value.startswith("(O)") else "(O)" + value


def _seasons(values):
    if values is None:
        return []
    if not isinstance(values, list):
        values = [values]
    return [SEASONS[value] if type(value) is int else value.lower() for value in values]


def native_evidence(source_root):
    result = read_evidence_json(source_root, NATIVE)
    if (
        result.get("id") != NATIVE
        or result.get("gameVersion") != "1.6.15.24356"
        or len(result["vanilla"]) != 11
        or len(result["supplements"]) != 5
    ):
        raise ValueError(
            "Current finite native plant asset and member evidence required"
        )
    return result


def icon_objects(*, source_root, profile, sources, extracted):
    """Only native objects that have an actual plants-package consumer."""
    objects = sources["assets"]["Data/Objects"]
    wanted = {
        qid(k)
        for k, v in objects.items()
        if v.get("Category") == -80 or "herb_item" in (v.get("ContextTags") or [])
    }
    wanted.add("(O)251")
    wanted.add("(O)815")
    for field, records in [
        ("Fruit", extracted["trees"]),
        ("ItemsProduced", extracted["bushes"]),
    ]:
        for seed, value in records.items():
            wanted.add(qid(seed))
            for row in value.get(field) or []:
                for item in (
                    [row["ItemId"]]
                    if row.get("ItemId")
                    else row.get("RandomItemId") or []
                ):
                    wanted.add(qid(item))
    evidence = native_evidence(source_root)
    definitions = list(evidence["vanilla"].values()) + (
        [row["definition"] for row in evidence["supplements"]]
        if profile != "vanilla"
        else []
    )
    for value in definitions:
        if value.get("SeedItemId"):
            wanted.add(qid(value["SeedItemId"]))
        for field in ("TapItems", "ShakeItems", "ChopItems", "SeedDropItems"):
            for row in value.get(field) or []:
                for item in (
                    [row["ItemId"]]
                    if row.get("ItemId")
                    else row.get("RandomItemId") or []
                ):
                    wanted.add(qid(item))
    # Annual summaries link their true seeds. The same package owns their tiny
    # native reference sprites; it never borrows the crop subpackage namespace.
    categories = {native: row["Category"] for native, row in objects.items()}
    for seed, crop in extracted.get("crops", {}).items():
        if seed in {"495", "496", "497", "498"}:
            continue
        fact = harvest(
            seed,
            crop,
            extracted.get("extras", {}).get(seed),
            object_categories=categories,
            farming_level=0,
            early=False,
        )
        if any(qid(item) in wanted for item in fact["yields"]):
            wanted.add(qid(seed))
    return {item for item in wanted if item[3:] in objects}


def build_acquisition_input(*, profile, extracted):
    plants = [
        dict(seed=seed, nativeSeedId=seed, harvestRuleId="normal", kindId="fruit-tree")
        for seed in extracted["trees"]
    ]
    plants.extend(
        dict(
            seed=seed.removeprefix("(O)"),
            nativeSeedId=seed.removeprefix("(O)"),
            harvestRuleId="normal",
            kindId="bush",
        )
        for seed in extracted["bushes"]
    )
    if not any(row["seed"] == "251" for row in plants):
        plants.append(
            dict(seed="251", nativeSeedId="251", harvestRuleId="normal", kindId="bush")
        )
    return dict(profile=profile, objects=extracted["objects"], plants=plants)


def _acquisition(seed, acquisition, refs):
    value = acquisition.get(seed)
    if value is None:
        return dict(coverage="unknown", methods=[], offers=[], sourceRefs=refs)
    methods = []
    for route in value["mobileRoutes"]:
        method = {key: field for key, field in route.items() if key != "rule"}
        method["id"] = identity(
            "woody-acquisition", seed, route["mode"], route["shopId"], route["rule"]
        )
        methods.append(method)
    return dict(
        coverage="known" if value["coverage"] == "known" else "partial",
        methods=methods,
        offers=[],
        sourceRefs=value["sources"],
    )


def production_quality(field, row):
    """Return the native quality choices and their player-facing explanation."""
    if field == "Fruit":
        return 15, "随树龄提高：普通／银星／金星／铱星。"
    if row.get("ItemId") == "PREVIOUS_OUTPUT_ID":
        return None, "取决于上一份产物。"
    labels = {0: "普通", 1: "银星", 2: "金星", 4: "铱星"}
    bits = {0: 1, 1: 2, 2: 4, 4: 8}
    modifiers = row.get("QualityModifiers") or []
    if not modifiers:
        quality = max(0, row.get("Quality", -1))
        if quality in labels:
            return bits[quality], labels[quality] + "品质。"
    if (
        len(modifiers) == 1
        and not modifiers[0].get("Condition")
        and modifiers[0].get("Modification") == "Add"
        and row.get("Quality", -1) in (-1, 0)
    ):
        choices = modifiers[0].get("RandomAmount") or []
        if choices and all(value in labels for value in choices):
            values = list(dict.fromkeys(choices))
            return sum(
                bits[value] for value in values
            ), "每次收获随机决定品质：" + "、".join(
                labels[value] + format(choices.count(value) / len(choices), ".0%")
                for value in values
            ) + "。"
    return None, "品质会随该产出方式的条件变化；本次收获后可查看实际品质。"


def production_condition(terms, names, dates):
    """Name the location and discrete dates actually checked by a harvest rule."""
    labels = []
    season_names = dict(zip(SEASONS, ("春季", "夏季", "秋季", "冬季")))
    for bits in terms:
        rule, *args = bits
        if rule == "DAY_OF_MONTH" and dates is not None:
            continue
        if rule == "LOCATION_CONTEXT" and args == ["Target", "Island"]:
            labels.append("仅在姜岛区域。")
        elif (
            rule in ("LOCATION_SEASON", "!LOCATION_SEASON")
            and len(args) > 1
            and all(season.lower() in season_names for season in args[1:])
        ):
            where = "鹈鹕镇历法为" if args[0] == "Town" else "当地季节为"
            seasons = "／".join(season_names[season.lower()] for season in args[1:])
            if rule == "LOCATION_SEASON":
                labels.append(where + seasons + "。")
            elif not (args[0] == "Target" and seasons == "冬季"):
                labels.append(where + seasons + "时不产出。")
        elif rule in ("LOCATION_IS_INDOORS", "!LOCATION_IS_INDOORS"):
            labels.append(
                "仅限室内。" if rule == "LOCATION_IS_INDOORS" else "仅限室外。"
            )
        elif rule == "ANY" and len(args) == 2 and args[1] == "LOCATION_IS_INDOORS Here":
            if args[0] == "!LOCATION_SEASON Here winter":
                labels.append("室内全年可采收，室外须处于非冬季。")
            elif args[0] == "LOCATION_SEASON Town fall":
                labels.append("室内全年可产出，室外以鹈鹕镇入秋为准。")
            else:
                labels.append(condition_label(" ".join(bits), item_names=names))
        else:
            labels.append(condition_label(" ".join(bits), item_names=names))
    return labels


def _membership(native, kind, objects, owners, profile, source_root, sources):
    base = source_ref(sources, "Data/Objects", native)
    if kind == "flower" or owners[native] != "V":
        return [
            dict(
                kind=kind,
                requires=[] if owners[native] == "V" else [owners[native]],
                sourceRefs=[base],
            )
        ]
    if native != "399":
        raise ValueError(
            "New vanilla herb tag requires explicit provider evidence: " + native
        )
    root = Path(source_root) / "data_sources/assets"
    manifest = read_source_json(root / "manifest.json")
    definitions = [
        ("AM", "mods/[CP] Cornucopia Artisan Machines/data/objectcontexttags.json"),
        (
            "CR",
            "mods/[CP] Cornucopia Cooking Recipes/contexttags_compat/contexttags_vanilla.json",
        ),
    ]
    result = []
    for pack, relative in definitions:
        if relative not in manifest["files"]:
            raise ValueError("Declared herb membership provider required")
        document = read_source_json(root / relative)
        rows = [
            row
            for row in document["Changes"]
            if row.get("Target") == "Data/Objects"
            and row.get("TargetField") == ["399", "ContextTags"]
            and "herb_item" in (row.get("Entries") or {}).values()
        ]
        if len(rows) != 1 or rows[0].get("When"):
            raise ValueError("Native spring-onion herb membership predicate changed")
        result.append(
            dict(kind=kind, requires=[pack], sourceRefs=["assets:" + relative])
        )
    return result


def project(
    *,
    source_root,
    profile,
    provenance,
    packs,
    sources,
    extracted,
    crops,
    forage,
    icons,
    acquisition,
):
    """Schema1 profile from explicit same-batch domains and captured raw facts."""
    objects = sources["assets"]["Data/Objects"]
    owners = object_owners(sources)
    localizer = sources["localizer"]
    evidence = native_evidence(source_root)
    from .guide_context import asset, vanilla_asset
    from .mobile_seed_acquisition import declared_shop_dependencies, project_offers
    from .planting_acquisition import SHOP_NAMES, offers

    shops = asset("Data/Shops")
    vanilla_shops = vanilla_asset("Data/Shops")
    claims = (
        declared_shop_dependencies(source_root)
        if profile != "vanilla"
        else ({}, {}, {}, {})
    )
    crop_items = {row["id"]: row for row in crops["crops"]}
    forage_items = {row["id"]: row for row in forage["items"]}

    def name(item):
        obj = objects[item.removeprefix("(O)")]
        return object_display_text(
            qid(item), localizer.resolve(obj.get("DisplayName") or obj["Name"])
        )

    names = {qid(key): name(key) for key in objects}
    wanted = icon_objects(
        source_root=source_root, profile=profile, sources=sources, extracted=extracted
    )
    plants = []
    producers = {}
    prefix = "assets:" + ("game/" if profile == "vanilla" else "content/")

    def production(
        plant,
        field,
        row,
        refs,
        *,
        seasons=(),
        dates=None,
        interval=None,
        conditions=(),
        notes=(),
        resolved_ids=None,
    ):
        ids = (
            resolved_ids
            if resolved_ids is not None
            else [
                qid(item)
                for item in (
                    [row["ItemId"]]
                    if row.get("ItemId")
                    else row.get("RandomItemId") or []
                )
                if str(item).removeprefix("(O)") in objects
            ]
        )
        if not ids:
            return
        wanted.update(ids)
        minimum, maximum = spawn_stack_bounds(
            row.get("MinStack", -1),
            row.get("MaxStack", -1),
            is_recipe=bool(row.get("IsRecipe")),
            original_stack=1,
        )
        if row.get("StackModifiers"):
            minimum = maximum = None
        condition = list(conditions)
        for query in (row.get("Condition"), row.get("PerItemCondition")):
            if query:
                condition.extend(
                    production_condition(condition_terms(query), names, dates)
                )
        if row.get("PreviousItemId") is not None:
            previous = (
                row["PreviousItemId"]
                if isinstance(row["PreviousItemId"], list)
                else [row["PreviousItemId"]]
            )
            condition.append(
                "上一份产物："
                + "／".join(
                    names.get(qid(item), item) if item else "没有上一份产物"
                    for item in previous
                )
            )
        item_owner = {owners[item[3:]] for item in ids} - {"V"}
        quality_mask, quality_text = production_quality(field, row)
        record = dict(
            id=identity(
                "plant-production",
                plant["id"],
                field,
                row.get("Id"),
                ids,
                row.get("Condition"),
                row.get("Season"),
                row.get("PreviousItemId"),
                row.get("ForStump"),
                row.get("MinSize"),
                row.get("MaxSize"),
            ),
            itemIds=ids,
            minCount=minimum,
            maxCount=maximum,
            chance=row.get("Chance", 1),
            seasons=_seasons(list(seasons)),
            dates=dates,
            intervalDays=interval,
            qualityMask=quality_mask,
            qualityText=quality_text,
            conditions=list(dict.fromkeys(condition)),
            notes=list(notes),
            requires=sorted(item_owner),
            sourceRefs=refs,
        )
        plant["production"].append(record)
        for item in ids:
            producers.setdefault(item, []).append(plant["id"])

    def plant_base(seed, native, kind, raw, refs, *, pack=None, identity_id=None):
        seeds = [qid(seed)] if seed and seed.removeprefix("(O)") in objects else []
        wanted.update(seeds)
        missing_name = False
        try:
            raw_name = localizer.resolve(raw.get("DisplayName") or "")
        except ValueError as error:
            if not str(error).startswith("Missing localized asset/key:"):
                raise
            raw_name = ""
            missing_name = True
        label = raw_name or (names[seeds[0]] if seeds else "原生树种 " + native)
        authored_names = {
            "Cornucopia_HibiscusSapling": "Hibiscus_name",
            "Cornucopia_JasmineSapling": "Jasmine_name",
            "Cornucopia_MagnoliaSapling": "Magnolia_name",
            "Cornucopia_WisteriaSapling": "Wisteria_name",
            "Cornucopia_YlangYlangSapling": "YlangYlang_name",
        }
        if native in authored_names:
            token = "{{i18n:" + authored_names[native] + "}}"
            label = localizer.resolve(token, mod_id="Cornucopia.MoreFlowers")
            refs = [
                *refs,
                *localizer.references(token, mod_id="Cornucopia.MoreFlowers"),
            ]
        obj = objects[seeds[0][3:]] if seeds else {}
        return dict(
            id=identity_id or seeds[0],
            nativeId=native,
            kind=kind,
            name=label,
            en=obj.get("Name") if obj.get("Name") and obj["Name"] != seed else None,
            contentPack=pack or owners[seed.removeprefix("(O)")],
            requires=[],
            icon=icons.get(seeds[0]) if seeds else None,
            description=localizer.resolve(
                raw.get("Description") or obj.get("Description") or ""
            ),
            seedItemIds=seeds,
            growth=dict(
                kind="unknown",
                days=None,
                growthChance=None,
                fertilizedGrowthChance=None,
                treeFertilizer="not-applicable",
                notes=[],
                sourceRefs=refs,
            ),
            production=[],
            acquisition=_acquisition(
                seed.removeprefix("(O)") if seed else "", acquisition, refs
            ),
            notes=["原生树名引用的语言键尚未收录；此处显示已核实的对应种苗名称。"]
            if missing_name
            else [],
            sourceRefs=refs,
        )

    for seed, raw in extracted["trees"].items():
        refs = [prefix + "Data_FruitTrees.json#" + seed, "evidence:game.fruit-tree"]
        plant = plant_base(seed, seed, "fruit-tree", raw, refs)
        plant["growth"].update(
            kind="fixed",
            days=28,
            notes=[
                "由新种下的种苗起算，在没有生长障碍且原生生长速率为1时，28日成熟。",
                "周围8格的障碍会阻止未成熟果树生长；年度生长肥、农业学家与临水加速不适用。",
            ],
        )
        plant["notes"].extend(
            [
                "成熟、未变成树桩且符合地点季节规则时，果树每天最多新增1份产物，总共可积存3份。存在多条候选时依次尝试，首次成功后停止。",
                "果树成熟后每112日提高一档品质，最高铱星；雷击时另按对应规则产出。",
            ]
        )
        for row in raw.get("Fruit") or []:
            seasons = _seasons(raw.get("Seasons") or [])
            if row.get("Season") is not None:
                seasons = _seasons(row["Season"])
            production(plant, "Fruit", row, refs, seasons=seasons, interval=1)
        plants.append(plant)
    for seed, raw in extracted["bushes"].items():
        bare = seed.removeprefix("(O)")
        refs = [
            prefix + "furyx639.CustomBush_Data.json#" + seed,
            NATIVE + ":CustomBush.OnDayStarted",
        ]
        # Cornucopia More Crops data/teabushes.json owns this form of the vanilla seed.
        pack = "MC" if bare == "301" else None
        plant = plant_base(bare, seed, "bush", raw, refs, pack=pack)
        plant["growth"].update(
            kind="fixed",
            days=raw["AgeToProduce"],
            notes=[
                "达到原生植株年龄后，再检查季节与产出条件。年度生长肥、农业学家与临水加速不适用。"
            ],
        )
        conditions = [
            condition_label(query, item_names=names)
            for query in raw.get("ConditionsToProduce") or []
        ]
        plant["notes"] = [
            "满足列出的任一产出条件后，按顺序尝试生成产物；首次成功后停止。已有产物时不继续积存，收取后才会在后续日期再次生成。",
            "地点忽略季节或植株受遮蔽时，可跳过产出资格的季节限制。产物自身另设的季节限制只在地点忽略季节时检查。",
            "收获数量与品质由各产物规则决定；植物学家和年度生长肥不会改变灌木的产出。",
        ]
        for row in raw["ItemsProduced"]:
            dates = bush_dates(row.get("Condition"))
            production(
                plant,
                "ItemsProduced",
                row,
                refs,
                seasons=_seasons(raw.get("Seasons") or []),
                dates=dates,
                interval=None,
                conditions=conditions,
            )
        plants.append(plant)
    if not any(plant["id"] == "(O)251" for plant in plants):
        refs = [NATIVE + ":Bush.inBloom/dayUpdate"]
        plant = plant_base("251", "251", "bush", {}, refs)
        plant["growth"].update(
            kind="fixed",
            days=20,
            notes=["植株年龄达到20日后可按原生日期条件产茶；年度生长加成不适用。"],
        )
        production(
            plant,
            "native-tea",
            dict(Id="tea", ItemId="(O)815", MinStack=1, MaxStack=1),
            refs,
            seasons=["spring", "summer", "fall"],
            dates=list(range(22, 29)),
            conditions=["每季22–28日；室外冬季不产，受到遮蔽的地点可按原生规则产茶。"],
        )
        plants.append(plant)
    wild = [
        dict(
            nativeId=key,
            definition=value,
            contentPack="V",
            when={},
            sourceRefs=[NATIVE + ":Data/WildTrees#" + key],
        )
        for key, value in evidence["vanilla"].items()
    ]
    if profile != "vanilla":
        wild.extend(
            dict(entry, definition=dict(evidence["defaults"], **entry["definition"]))
            for entry in evidence["supplements"]
        )
    seed_counts = {}
    nonplantable = set()
    for entry in wild:
        seed = entry["definition"].get("SeedItemId")
        if seed:
            seed_counts[qid(seed)] = seed_counts.get(qid(seed), 0) + 1
    for entry in wild:
        native = entry["nativeId"]
        raw = entry["definition"]
        seed = raw.get("SeedItemId")
        refs = entry["sourceRefs"] + [NATIVE + ":Tree.dayUpdate/fertilize/IsInSeason"]
        unique = (
            seed
            and raw.get("SeedPlantable")
            and seed_counts[qid(seed)] == 1
            and seed.removeprefix("(O)") in objects
        )
        plant = plant_base(
            seed,
            native,
            "wild-tree",
            {},
            refs,
            pack=entry["contentPack"],
            identity_id=qid(seed) if unique else identity("plant", "wild-tree", native),
        )
        normal, fertilized = stage_probabilities(
            raw["GrowthChance"], raw["FertilizedGrowthChance"]
        )
        plant["growth"].update(
            kind="random-stages",
            growthChance=normal,
            fertilizedGrowthChance=fertilized,
            treeFertilizer="effective",
            notes=[
                "未成熟阶段每日先按普通成长率判定；失败后，施过树肥的树再按独立重试率"
                + format(raw["FertilizedGrowthChance"], ".0%")
                + "判定。显示的施肥成长率为两次判定的综合概率。",
                "成熟阶段为5；随机逐阶段成长，不保证固定成熟天数。树肥只能用于未成熟且尚未施肥的普通树。",
                "树肥允许冬季生长，但不解除地图禁植、种子同格占用或邻近成熟普通树的阻挡。",
                "冬季也自然生长。"
                if raw.get("GrowsInWinter")
                else "未施树肥时，冬季暂停；地点忽略季节时例外。",
            ],
        )
        if not raw.get("SeedPlantable"):
            nonplantable.add(plant["id"])
            plant["seedItemIds"] = []
            if native in ("6", "9") and seed == "(O)88":
                plant["name"] = "棕榈树" if native == "6" else "棕榈树（另一树形）"
                plant["en"] = "Palm Tree"
                plant["description"] = "生长在野外的棕榈树。"
                plant["acquisition"].update(
                    coverage="known",
                    methods=[
                        dict(
                            id=identity(
                                "woody-acquisition", plant["id"], "existing-tree"
                            ),
                            label="场景中的野生植株",
                            shopId=None,
                            mode="method",
                            cost=None,
                            notes=["无法通过种下椰子获得。"],
                            contentPacks=[],
                        )
                    ],
                )
            else:
                plant["notes"].append("关联物品不能作为种苗栽种。")
        elif seed and seed_counts[qid(seed)] > 1:
            plant["notes"].append("同一种种苗可能长成多种树形，本页展示其中一种。")
        for key, value in entry["when"].items():
            label = {
                "Enable Extended Trees Pack": "扩展树包",
                "Enable Extended Flowers Pack": "扩展花卉包",
            }.get(key)
            if label is None:
                raise ValueError("Unmapped authored wild-tree configuration predicate")
            plant["notes"].append(("需要启用" if value else "需要停用") + label + "。")
        if raw.get("TapItems"):
            plant["notes"].extend(
                [
                    "树液采集按顺序尝试候选；首次成功时结束，每次只选择一种产物。",
                    "树液间隔按普通树液采集器计算；重型树液采集器或额外条件可能改变等待时间。",
                ]
            )
        for field in ("TapItems", "ShakeItems", "ChopItems", "SeedDropItems"):
            for row in raw.get(field) or []:
                notes = []
                duration_condition = None
                interval = row.get("DaysUntilReady") if field == "TapItems" else None
                modifiers = row.get("DaysUntilReadyModifiers") or []
                if modifiers:
                    values = [
                        (
                            mod.get("Condition"),
                            mod.get("Modification"),
                            mod.get("Amount"),
                            mod.get("RandomAmount"),
                        )
                        for mod in modifiers
                    ]
                    if (
                        values == [("LOCATION_SEASON Target Fall", 4, 1, None)]
                        and interval == 2
                    ):
                        duration_condition = "秋季需1天，其余适用季节需2天。"
                        interval = None
                    else:
                        duration_condition = "等待时间随季节或其他产出条件变化。"
                        interval = None
                date_term = next(
                    (
                        bits
                        for bits in condition_terms(row.get("Condition") or "")
                        if bits[0] == "DAY_OF_MONTH"
                    ),
                    None,
                )
                dates = (
                    bush_dates(" ".join(date_term)) if date_term is not None else None
                )
                conditions = [
                    "方式："
                    + {
                        "TapItems": "树液采集",
                        "ShakeItems": "摇树",
                        "ChopItems": "砍伐",
                        "SeedDropItems": "种子掉落",
                    }[field]
                ]
                if duration_condition:
                    conditions.append(duration_condition)
                if row.get("ForStump") is not None:
                    conditions.append("仅树桩。" if row["ForStump"] else "仅非树桩。")
                smallest, largest = row.get("MinSize"), row.get("MaxSize")
                if smallest is not None and smallest == largest:
                    conditions.append("只在第" + str(smallest) + "生长阶段。")
                else:
                    if smallest in ("Tree", 5):
                        conditions.append("植株须成熟。")
                    elif smallest is not None:
                        conditions.append("从第" + str(smallest) + "生长阶段起。")
                    if largest is not None:
                        conditions.append("最晚在第" + str(largest) + "生长阶段。")
                resolved_ids = None
                if row.get("ItemId") == "PREVIOUS_OUTPUT_ID":
                    resolved_ids = sorted(
                        {
                            qid(other["ItemId"])
                            for other in raw.get("TapItems") or []
                            if other.get("ItemId")
                            and other["ItemId"].removeprefix("(O)") in objects
                        }
                    )
                    notes.append(
                        "实际沿用上一份产物；所列候选仅为本树种已收录路径可产生的前产物，不会同时生成这些物品。"
                    )
                if str(row.get("ItemId", "")).startswith("(H)"):
                    minimum, maximum = spawn_stack_bounds(
                        row.get("MinStack", -1),
                        row.get("MaxStack", -1),
                        is_recipe=bool(row.get("IsRecipe")),
                        original_stack=1,
                    )
                    hat = vanilla_asset("Data/Hats.zh-CN")[row["ItemId"][3:]].split(
                        "/"
                    )[-1]
                    chance = format(row.get("Chance", 1) * 100, "g") + "%"
                    amount = (
                        str(minimum) if minimum == maximum else f"{minimum}–{maximum}"
                    )
                    plant["notes"].append(
                        f"砍倒成熟植株时有{chance}概率掉落{hat}×{amount}。"
                    )
                    plant["sourceRefs"] = [
                        *plant["sourceRefs"],
                        "public-data:game/Data_Hats.zh-CN.json#" + row["ItemId"][3:],
                    ]
                seasons = (
                    list(SEASONS)
                    if row.get("Season") is None
                    else _seasons(row["Season"])
                )
                if any(
                    bits == ["!LOCATION_SEASON", "Target", "Winter"]
                    or bits == ["!LOCATION_SEASON", "Target", "winter"]
                    for bits in condition_terms(row.get("Condition") or "")
                ):
                    seasons = [season for season in seasons if season != "winter"]
                production(
                    plant,
                    field,
                    row,
                    refs,
                    seasons=seasons,
                    dates=dates,
                    interval=interval,
                    conditions=conditions,
                    notes=notes,
                    resolved_ids=resolved_ids,
                )
        plants.append(plant)
    for plant in plants:
        if plant["id"] in nonplantable:
            continue
        for seed in plant["seedItemIds"]:
            native = seed.removeprefix("(O)")
            acquisition = plant["acquisition"]
            verified_labels = {
                method["shopId"]: method["label"]
                for method in acquisition["methods"]
                if method["mode"] == "shop-access" and method["shopId"]
            }
            quotes = project_offers(
                native,
                offers(native, objects),
                objects=objects,
                shops=shops,
                vanilla_shops=vanilla_shops,
                localizer=localizer,
                owners=owners,
                claims=claims,
                profile=profile,
                shop_labels=SHOP_NAMES,
            )
            for quote in quotes:
                if quote["shopId"] in verified_labels:
                    quote["shop"] = verified_labels[quote["shopId"]]
            acquisition["offers"].extend(quotes)
        if (
            plant["acquisition"]["coverage"] == "unknown"
            and plant["acquisition"]["offers"]
        ):
            plant["acquisition"]["coverage"] = "partial"
    ids = [plant["id"] for plant in plants]
    if len(ids) != len(set(ids)):
        raise ValueError("Native plant identity collision")
    items = []
    for item in sorted(wanted):
        native = item[3:]
        obj = objects[native]
        annual = crop_items.get(native)
        spawned = forage_items.get(native)
        values = [
            evaluate_item(
                item,
                obj,
                quality,
                buff_definitions=sources["assets"]["Data/Buffs"],
                extension=sources["assets"]
                .get("spacechase0.SpaceCore/ObjectExtensionData", {})
                .get(native),
            )
            for quality in QUALITIES
        ]
        category = (
            0 if spawned and obj["Category"] == -79 and not annual else obj["Category"]
        )
        prices = {
            key: [
                sale_price(native, category, obj["Price"], mode, quality, bear=bear)
                for quality in QUALITIES
            ]
            for key, mode, bear in [
                ("none", "none", False),
                ("tiller", "nonartisan", False),
                ("bear", "none", True),
                ("tillerBear", "nonartisan", True),
            ]
        }
        if annual:
            prices.update(none=annual["prices"][0], tiller=annual["prices"][1])
        if spawned and not annual:
            prices = copy.deepcopy(spawned["prices"])
        memberships = []
        for kind, member in [
            ("flower", obj.get("Category") == -80),
            ("herb", "herb_item" in (obj.get("ContextTags") or [])),
        ]:
            if member:
                memberships.extend(
                    _membership(
                        native, kind, objects, owners, profile, source_root, sources
                    )
                )
        summary = None
        if annual:
            summary = dict(
                plantings=[
                    dict(
                        id=row["id"],
                        seedId=qid(row["seed"]["id"]),
                        name=row["seed"]["name"],
                        seasons=row["seasons"],
                        special=row["special"],
                        growthDays=row["growthDays"],
                        growth=copy.deepcopy(row["growth"]),
                        regrowDays=row["regrowDays"],
                        sickle=row["sickle"],
                        trellis=row["trellis"],
                        harvestExperience=row["harvestExperience"],
                        qualityMask=row["qualityMask"],
                    )
                    for row in annual["plantings"]
                ]
            )
        item_name = annual["name"] if annual else names[item]
        buffs = [
            dict(
                id=row["effectInstanceId"],
                label=item_name,
                attributes=row["attributes"],
                duration=row["duration"],
                regen=row["regen"],
                isDebuff=row["isDebuff"],
            )
            for row in values[0]["buffs"]
        ]
        description = (
            spawned["description"]
            if spawned
            else object_display_text(
                item, localizer.resolve(obj.get("Description") or ""), description=True
            )
        )
        if item == "(O)Cornucopia_Jasmine":
            # Cornucopia More Flowers i18n default: Jasmine_description.
            description = "这种花带有浓郁的甜香。"
        items.append(
            dict(
                id=item,
                name=item_name,
                en=obj["Name"] if obj["Name"] != native else None,
                contentPack=owners[native],
                icon=icons.get(item),
                description=description,
                categoryId=obj["Category"],
                memberships=memberships,
                base=obj["Price"],
                prices=prices,
                restoration={
                    key: [row[key] for row in values] for key in ("energy", "health")
                }
                if obj.get("Edibility", -300) > -300
                else None,
                buffs=buffs,
                annual=summary,
                forage=dict(
                    sources=[
                        dict(
                            id=row["id"],
                            seasons=list(row["seasons"]),
                            special=row["special"],
                            requires=list(row["contentPacks"]),
                            sourceRefs=list(row["sourceRefs"]),
                        )
                        for row in spawned["sources"]
                    ]
                )
                if spawned
                else None,
                producerIds=list(dict.fromkeys(producers.get(item, []))),
                detail=dict(
                    kind="crop" if annual else "forage" if spawned else "plant-item",
                    id=item,
                ),
                sourceRefs=[source_ref(sources, "Data/Objects", native)],
            )
        )
    return dict(
        profile=profile,
        provenance={key: provenance[key] for key in ("sourceId", "gameVersion")},
        contentPacks=packs,
        fertilizers=copy.deepcopy(crops["fertilizers"]),
        items=items,
        plants=plants,
        coverage=dict(
            kind="partial",
            notes=[
                "花按原生Category=-80、草药按herb_item证据列出；年度摘要直接消费同批作物事实。",
                "普通野树资料为同版原生资产及五个分别声明的完整新增定义，不是任意Mod组合的最终运行合并结果。",
                "未收录种植或获取资料不表示无法种植或无法获取。",
                "树液间隔为基础日历日；完整条件分支与随机概率分开呈现，不保证每日固定产量。",
            ],
            sourceRefs=[
                NATIVE,
                "evidence:game.fruit-tree",
                prefix + "furyx639.CustomBush_Data.json",
            ],
        ),
    )
