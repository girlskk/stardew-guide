"""Build the cooking catalogue from explicit source and semantic facts.

Layer: page model/adaptation. Native object and recipe IDs remain authoritative;
localization, source attribution and display summaries never drive rules.
"""

from __future__ import annotations

import json
import re

from stardew_guide.data import cooking_inputs
from stardew_guide.data.cooking_acquisition import (
    condition_label,
    condition_progress_refs,
    extra_machine_inputs,
    flavored_query,
    item_learning_context,
    learning_patch_condition_label,
    machine_case_label,
    machine_outputs,
    passive_festival_names,
    progress_flag_labels,
    reward_items,
    shop_offer_identity,
    shop_offers,
    shop_price_input,
    teaching_recipes,
    used_item_learning_context,
)
from stardew_guide.data.cooking_localization import (
    object_display_text,
    shop_display_name,
)
from stardew_guide.data.cooking_sources import PACKAGE, load, source_ref
from stardew_guide.data.item_details import (
    build as build_item_facts,
)
from stardew_guide.data.item_details import (
    crafting_dependencies,
    shop_dependencies,
)
from stardew_guide.data.price_events import detail_from_sources
from stardew_guide.domain.cooking.rules import (
    ATTRIBUTES,
    evaluate_item,
    event_sale_input,
    flavored_object,
    native_flavored_object,
    profession_prices,
    spawn_stack_bounds,
)

PACKS = {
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
LABEL_KEYS = {
    "category_egg": "Egg",
    "category_milk": "Milk",
    "category_fruits": "Fruit",
    "category_vegetable": "Vegetable",
    "cheese_item": "Cheese",
    "chili_item": "Chili",
    "soft_cheese_item": "SoftCheese",
    "flour_item": "Flour",
    "edible_flower_item": "EdibleFlower",
    "edible_mushroom": "EdibleMushroom",
    "leafy_green_item": "LeafyGreen",
    "root_vegetable_item": "RootVegetable",
    "yogurt_item": "Yogurt",
    "mayo_item": "Mayonnaise",
    "grain_item": "Grain",
    "bean_item": "Bean",
    "herb_item": "Herb",
    "candied_fruit_item": "CandiedFruit",
    "grape_item": "Grape",
    "rose_item": "Rose",
    "sugar_item": "Sugar",
    "nut_butter_item": "NutButter",
    "meat_item": "Meat",
    "butter_item": "Butter",
    "oil_item": "Oil",
    "cooking_oil_item": "Oil",
}


def qid(value):
    return value if value.startswith("(O)") else "(O)" + value


def identity(*parts):
    return json.dumps(parts, ensure_ascii=False, separators=(",", ":"), sort_keys=True)


def changes(raw):
    return raw.get("Changes", []) if isinstance(raw, dict) else []


def expand(text, mod_id):
    return re.sub(r"\{\{modid\}\}", lambda _: mod_id, str(text), flags=re.I)


def owner_pack(mod_id):
    for native, (code, _) in PACKS.items():
        if native.casefold() == mod_id.casefold():
            return code
    return "OTHER"


def scene_object_metadata(sources, native_id, obj):
    """Project scene roles from ID-addressed native rules, never display text.

    Native Object.Is* deliberately tests Name/Category. That property is a
    rule input, not a lookup key. A role alone does not prove a spawn route.
    """
    kind, rule_id, refs = None, None, []
    appearance = dict(
        methodIds=[], coverage="not-assessed", summary="出现地点和条件暂未收录。"
    )
    special = {
        "590": ("artifact-spot", "game.Object.performToolAction:artifact-spot"),
        "SeedSpot": ("seed-spot", "game.Object.performToolAction:seed-spot"),
        "PotOfGold": ("gold-pot", "game.Object.checkForAction:PotOfGold"),
    }
    if native_id in special:
        kind, rule_id = special[native_id]
        refs.append("evidence:game.object#" + rule_id)
        if native_id in {"590", "SeedSpot"}:
            appearance = dict(
                methodIds=["spawn"],
                coverage="known",
                summary="可在允许生成挖掘点的地点自然出现；出现位置受地块与季节规则限制。",
            )
            refs.append("evidence:game.game-location#spawnObjects")
    elif obj.get("Category") == -999:
        name = obj.get("Name")
        if name == "Stone":
            kind, rule_id = "stone-node", "game.Object.IsBreakableStone"
        elif name == "Twig":
            kind, rule_id = "twig", "game.Object.IsTwig"
        elif isinstance(name, str) and "weeds" in name.casefold():
            kind, rule_id = "weed", "game.Object.IsWeeds"
        else:
            kind, rule_id = "unverified-litter", "native-category:-999:unverified"
        refs.append(
            "evidence:game.object#" + rule_id
            if kind != "unverified-litter"
            else source_ref(sources, "Data/Objects", native_id)
        )
    elif obj.get("Type") == "Litter":
        kind, rule_id = "unverified-litter", "native-type:Litter:unverified"
        refs.append(source_ref(sources, "Data/Objects", native_id))
    if native_id == "Cornucopia_SeaSaltRock" and kind == "unverified-litter":
        # Both installed native definitions agree on this ID's minable role;
        # extra drops remain separate rules and are not claimed exhaustive.
        definitions = []
        for source in sources["mods"]:
            if source["modId"] not in {
                "Cornucopia.ArtisanMachines",
                "Cornucopia.CookingRecipes",
            }:
                continue
            for index, change in enumerate(changes(source["data"])):
                value = (change.get("Entries") or {}).get(native_id)
                if (
                    change.get("Target") == "spacechase0.SpaceCore/SpawnableDefinitions"
                    and value is not None
                ):
                    definitions.append(value)
                    refs.append(
                        PACKAGE
                        + ":modded:mod:"
                        + source["path"][5:]
                        + "#Changes/"
                        + str(index)
                        + "/Entries/"
                        + native_id
                    )
        if definitions and all(
            value.get("Type") == "Minable"
            and value.get("MinableObjectId") == native_id
            and value.get("MinableTool") == "Pickaxe"
            and any(
                entry.get("Value", {}).get("ItemId") == "(O)Cornucopia_SeaSalt"
                for group in value.get("MinableDrops", [])
                for entry in group
            )
            for value in definitions
        ):
            kind, rule_id = "stone-node", "spacecore.SpawnableDefinitions:SeaSaltRock"
            triggers = [
                value
                for value in sources["assets"]["Data/TriggerActions"]
                if value["Id"] == "Cornucopia_SeaSaltRock_Spawn"
            ]
            if len(triggers) > 1:
                raise ValueError("Duplicate native SeaSaltRock spawn trigger")
            if triggers:
                trigger = triggers[0]
                action = (
                    "If RANDOM 0.05 ## spacechase0.SpaceCore_TriggerSpawnGroup "
                    "Cornucopia_SeaSaltRock Beach 62,10,31,16"
                )
                if (
                    trigger["Trigger"] == "DayStarted"
                    and trigger["HostOnly"] is True
                    and trigger["Condition"] == "WORLD_STATE_ID beachBridgeFixed"
                    and trigger["Actions"] == [action, action, action]
                ):
                    appearance = dict(
                        methodIds=["spawn"],
                        coverage="known",
                        summary="海滩木桥修复后，每天由主机在海滩东侧区域进行3次独立的5%生成尝试；"
                        "每次可能生成1个岩盐矿点，不保证出现。",
                    )
                    refs.append(
                        source_ref(
                            sources,
                            "Data/TriggerActions",
                            "Cornucopia_SeaSaltRock_Spawn",
                        )
                    )
    if kind is None:
        return None
    brief = {
        "stone-node": "可用镐破坏的场景石头节点；具体掉落依原生节点规则而定。",
        "weed": "可用镰刀等工具清除的场景杂草；掉落依具体杂草规则而定。",
        "twig": "可用斧清除的场景枝条。",
        "artifact-spot": "使用锄头挖掘的场景古物点，产物由地点挖掘规则决定。",
        "seed-spot": "使用锄头挖掘的场景种子点，可获得当前季节的浣熊种子。",
        "gold-pot": "场景中的可交互金币罐；开启后获得金币与小矮妖帽子。",
        "unverified-litter": "原生定义中的场景杂物，具体交互规则尚未核实。",
    }[kind]
    if rule_id == "spacecore.SpawnableDefinitions:SeaSaltRock":
        brief = "可用镐开采的场景岩盐矿点，可获得海盐。"
    return dict(
        kind=kind,
        ruleId=rule_id,
        brief=brief,
        appearance=appearance,
        sourceRefs=list(dict.fromkeys(refs)),
    )


def detail_event_variants(
    sources, objects, records, machine_input_states, machine_variants
):
    """Materialize local-only cases through existing numeric domain rules."""
    rules = detail_from_sources(
        profile=sources["profile"],
        objects=objects,
        vanilla_objects=sources["vanilla"]["Data/Objects"],
        mods=sources["mods"],
        base_source_ref=source_ref(sources, "Data/Objects", profile="vanilla"),
    )
    existing = {record["id"]: record for record in records}
    localizer = sources["localizer"]
    for rule in rules["items"]:
        item_id, native_id = rule["id"], rule["id"][3:]
        original = existing.get(item_id)
        variants = (
            [
                variant
                for variant in original["variants"]
                if not variant.get("preservedItemId")
            ]
            if original
            else []
        )
        states = [
            state
            for state in machine_input_states[item_id]
            if state["preserve"] is None
        ]
        qualities = sorted(
            {
                0,
                *[int(variant["qualityId"]) for variant in variants],
                *[state["quality"] for state in states],
                *[
                    quality
                    for target, quality, preserve in machine_variants
                    if target == item_id and preserve is None
                ],
            }
        )
        overrides = []
        for case in rule.pop("cases"):
            obj = case["native"]
            name = localizer.resolve(
                obj["DisplayName"], mod_id="FlashShifter.StardewValleyExpandedCP"
            )
            description = localizer.resolve(
                obj["Description"], mod_id="FlashShifter.StardewValleyExpandedCP"
            )
            facts = []
            for quality in qualities:
                previous = next(
                    (
                        variant
                        for variant in variants
                        if int(variant["qualityId"]) == quality
                    ),
                    None,
                )
                value = evaluate_item(
                    item_id,
                    obj,
                    quality,
                    buff_definitions=sources["assets"]["Data/Buffs"],
                    extension=sources["assets"]
                    .get("spacechase0.SpaceCore/ObjectExtensionData", {})
                    .get(native_id),
                )
                refs = list(
                    dict.fromkeys(
                        [
                            *case["sourceRefs"],
                            *[
                                reference
                                for state in states
                                if state["quality"] == quality
                                for reference in state["sourceRefs"]
                            ],
                        ]
                    )
                )
                if previous:
                    current = dict(
                        previous,
                        name=name,
                        energy=value["energy"],
                        health=value["health"],
                        price=value["price"],
                        salePrices=profession_prices(item_id, obj, quality),
                        isEdible=obj["Edibility"] > -300,
                        sourceRefs=refs,
                    )
                else:
                    if value["buffs"] or value["actions"]:
                        raise ValueError(
                            "New local-only object unexpectedly has consumption effects: "
                            + item_id
                        )
                    current = dict(
                        id=identity("item-variant", item_id, quality, None),
                        qualityId=str(quality),
                        qualitySource=None
                        if quality == 0
                        else dict(
                            ruleId="game.Object.obtainable-quality",
                            qualityId=str(quality),
                            sourceRefs=refs,
                        ),
                        label={0: "普通", 1: "银星", 2: "金星", 4: "铱星"}[quality],
                        name=name,
                        contentPacks=["V", "SVE"],
                        sourceRefs=refs,
                        isEdible=obj["Edibility"] > -300,
                        priceInput=None,
                        salePrices=profession_prices(item_id, obj, quality),
                        **value,
                    )
                facts.append(current)
            overrides.append(
                dict(
                    when=case["when"],
                    name=name,
                    description=description,
                    variants=facts,
                    sourceRefs=case["sourceRefs"],
                )
            )
        rule["variantOverrides"] = overrides
    return rules


def build_catalogue(sources, profile=None, *, animals, machine_input_states):
    """Return one current cooking payload without writing output."""
    profile = profile or sources["profile"]
    raw = sources["assets"]
    event_rules = {
        key: dict(rule, consumption=[dict(entry) for entry in rule["consumption"]])
        for key, rule in sources["itemEventRules"].items()
    }
    internal = {record["id"] for record in sources["internalItems"]}
    objects = {
        native: value
        for native, value in raw["Data/Objects"].items()
        if qid(native) not in internal
    }
    recipes_raw = raw["Data/CookingRecipes"]
    buffs = raw["Data/Buffs"]
    localizer = sources["localizer"]
    vanilla_ids = set(sources["vanilla"]["Data/Objects"])
    mods = sources["mods"] if profile != "vanilla" else []
    issues, owners, recipe_owners, name_sources = (
        [],
        cooking_inputs.object_owners(sources),
        {},
        {},
    )
    for source in mods:
        for change in changes(source["data"]):
            target = str(change.get("Target", "")).replace("\\", "/")
            if target not in ("Data/Objects", "Data/CookingRecipes"):
                continue
            for native, value in (change.get("Entries") or {}).items():
                native = expand(native, source["modId"])
                if (
                    target == "Data/Objects"
                    and native in objects
                    and native not in vanilla_ids
                ):
                    if isinstance(value, dict) and value.get("DisplayName"):
                        name_sources.setdefault(
                            native,
                            localizer.references(
                                value["DisplayName"], mod_id=source["modId"]
                            ),
                        )
                elif target == "Data/CookingRecipes" and native in recipes_raw:
                    recipe_owners.setdefault(native, owner_pack(source["modId"]))
    names = {
        qid(native): object_display_text(
            qid(native), localizer.resolve(obj.get("DisplayName") or obj["Name"])
        )
        for native, obj in objects.items()
    }
    native_descriptions = {
        qid(native): localizer.resolve(obj.get("Description") or "")
        for native, obj in objects.items()
    }
    descriptions = {
        item_id: object_display_text(item_id, text, description=True)
        for item_id, text in native_descriptions.items()
    }
    scene_objects = {
        qid(native): scene_object_metadata(sources, native, obj)
        for native, obj in objects.items()
    }
    salt_scene = scene_objects.get("(O)Cornucopia_SeaSaltRock")
    if (
        salt_scene
        and salt_scene["ruleId"] == "spacecore.SpawnableDefinitions:SeaSaltRock"
    ):
        names["(O)Cornucopia_SeaSaltRock"] = "岩盐矿点"
        descriptions["(O)Cornucopia_SeaSaltRock"] = salt_scene["brief"]
    npc_names = {
        native: localizer.resolve(value.get("DisplayName") or native)
        for native, value in raw.get("Data/Characters", {}).items()
    }
    mail = raw.get("Data/mail", {})
    if profile == "vanilla":
        mail = raw.get("Data/mail.zh-CN", mail)
    mail_titles = {
        key: localizer.resolve(value.split("[#]")[-1])
        for key, value in mail.items()
        if isinstance(value, str) and "[#]" in value
    }
    recipe_names = {
        key: names[qid(value.split("/")[2].split()[0])]
        for key, value in recipes_raw.items()
    }
    tags = {
        qid(native): cooking_inputs.object_tags(native, obj, raw.get("Data/Fish", {}))
        for native, obj in objects.items()
    }
    festival_names = passive_festival_names(sources)
    progress_names = progress_flag_labels(sources)

    def native_items(selector, ids):
        return {
            selector: [
                (item, dict(objects[item[3:]], ContextTags=sorted(tags[item])))
                for item in ids
            ]
        }

    overrides = raw.get("spacechase0.SpaceCore/CookingRecipeOverrides", {})
    extensions = raw.get("spacechase0.SpaceCore/ObjectExtensionData", {})
    outputs = {qid(value.split("/")[2].split()[0]) for value in recipes_raw.values()}
    medicine_tags = {
        "potion_item",
        "medicine_item",
        "gunnar_potion_item",
        "sns_potion_item",
    }
    medicine_ids = {item for item, values in tags.items() if values & medicine_tags}
    # These IDs are declared by the installed pack's native source rules,
    # including untagged SVE objects. Never infer them from display names.
    for source in mods:
        if source["modId"].casefold() != "maddog.hashtagbearfam":
            continue
        for change in changes(source["data"]):
            for entry in (change.get("Entries") or {}).values():
                if isinstance(entry, dict):
                    for tab in entry.get("CustomTabs") or []:
                        if isinstance(tab, dict) and tab.get("Id") == "Potions":
                            condition = tab.get("FilterCondition", "")
                            medicine_ids.update(
                                qid(x) for x in condition.split()[2:] if x in objects
                            )
    selected = {
        qid(native)
        for native, obj in objects.items()
        if qid(native) in outputs
        or qid(native) in medicine_ids
        or obj.get("Type") == "Cooking"
        or obj.get("Category") == -7
        or (obj.get("IsDrink") and obj.get("Edibility", -300) > -300)
    }
    # These already catalogued templates obtain their actual quality, preserve
    # and price from the shared native machine adapter. A template's inedible
    # base definition does not remove the real flavored product from details.
    machine_detail_targets = {
        "(O)Cornucopia_Candles",
        "(O)Cornucopia_DriedFlower",
        "(O)Cornucopia_DriedHerb",
        "(O)Cornucopia_DriedVegetable",
        "(O)Cornucopia_EssentialOil",
        "(O)Cornucopia_PickledEggs",
        "(O)Cornucopia_WaxMelts",
        "(O)Cornucopia_NutButter",
        "(O)Cornucopia_PickledFish",
    }
    native_detail_targets = {
        "(O)344",
        "(O)342",
        "(O)812",
        "(O)447",
        "(O)DriedFruit",
        "(O)DriedMushrooms",
        "(O)SmokedFish",
    } | machine_detail_targets
    detail_ids = (
        {
            qid(native)
            for native, obj in objects.items()
            if obj.get("Edibility", -300) > -300
        }
        | {item for item in native_detail_targets if item[3:] in objects}
    ) - selected

    def ref(asset, key=""):
        return source_ref(sources, asset, key)

    def label_actions(facts, item_id, refs):
        for action in facts["actions"]:
            label = descriptions[item_id]
            action_refs = list(refs)
            if item_id == "(O)434":
                if action["kind"] == "increase-maximum":
                    label = "永久增加最大体力34点"
                elif action["kind"] == "restore-full":
                    label = "当前体力恢复至新的最大值"
                action_refs = list(
                    dict.fromkeys(
                        [
                            *action_refs,
                            source_ref(
                                sources,
                                "rules/consumption",
                                "StardewValley.Farmer.doneEating",
                                profile="vanilla",
                            ),
                        ]
                    )
                )
            action.update(label=label, condition=None, sourceRefs=action_refs)

    quality_rules = {row["id"]: row for row in raw["rules/quality-sources"]["rules"]}
    # Animal models own obtainable product membership and the four native
    # product qualities. Consumption and profession prices use the same pure
    # object rules as other cooking facts, without a second price table.
    milk_sources = {}
    for animal in animals["animals"]:
        for field in ("ProduceItemIds", "DeluxeProduceItemIds"):
            for entry in animal[field]:
                item_id = qid(entry["ItemId"])
                if item_id in selected and objects[item_id[3:]].get("Category") == -6:
                    milk_sources.setdefault(item_id, []).append(animal["id"])
    milk_sources = {item_id: sorted(set(ids)) for item_id, ids in milk_sources.items()}

    def quality_source(rule_id):
        definition = quality_rules[rule_id]
        if rule_id == "game.CraftingPage.qi-seasoning":
            keys = ("ingredientItemId", "ingredientCount", "countUnit")
        elif rule_id == "game.Cask.gold-aging":
            keys = ("inputQualityId",)
        else:
            keys = ()
        return dict(
            ruleId=rule_id,
            **{key: definition[key] for key in keys},
            **({"qualityId": "2"} if rule_id == "game.Machine.output-quality" else {}),
        )

    translation = sources["translations"].get("Cornucopia.CookingRecipes", {})
    condition_records = {}

    def ingredient(kind, value, count, label=None):
        if kind == "Category":
            value = cooking_inputs.CATEGORY_TAGS.get(int(value), str(value))
            kind = "ContextTag" if value.startswith("category_") else "Category"
        terms = (
            sorted({part.strip().lower() for part in value.split(",")})
            if kind == "ContextTag"
            else [qid(value) if kind == "Item" else value]
        )
        require_all = (
            bool(ingredient.require_all)
            if kind == "ContextTag" and len(terms) > 1
            else False
        )
        predicate_id = identity("ingredient", kind, terms, require_all)
        if predicate_id not in condition_records:
            if kind == "Item":
                candidates = [terms[0]] if terms[0] in names else []
                title = names.get(terms[0], "")
            elif kind == "ContextTag":
                candidates = []
                for native, item_tags in tags.items():
                    checks = [
                        (term[1:] not in item_tags)
                        if term.startswith("!")
                        else term in item_tags
                        for term in terms
                    ]
                    if all(checks) if require_all else any(checks):
                        candidates.append(native)
                key = LABEL_KEYS.get(terms[0]) if len(terms) == 1 else None
                text_key = "Ingredient_" + key + "Any" if key else None
                title = translation.get(text_key) if text_key else None
                label_refs = []
                if title:
                    label_refs = [
                        localizer.translation_refs[
                            ("Cornucopia.CookingRecipes", text_key)
                        ]
                    ]
                if not title:
                    native_category_keys = {
                        "category_egg": "CraftingRecipe.cs.572",
                        "category_milk": "CraftingRecipe.cs.573",
                        "category_fish": "CraftingRecipe.cs.571",
                        "category_vegetable": "CraftingRecipe.cs.570",
                        "category_greens": "CraftingRecipe.cs.568",
                    }
                    title = (
                        localizer.asset_label(
                            "Strings/StringsFromCSFiles", native_category_keys[terms[0]]
                        )
                        if len(terms) == 1 and terms[0] in native_category_keys
                        else label
                    )
                    if len(terms) == 1 and terms[0] in native_category_keys:
                        label_refs = localizer.references(
                            "[LocalizedText Strings/StringsFromCSFiles:"
                            + native_category_keys[terms[0]]
                            + "]"
                        )
                if not title:
                    raise ValueError(
                        "No declared Chinese ingredient label: " + predicate_id
                    )
                if not label_refs:
                    label_refs = [ingredient.label_source_ref]
            else:
                candidates = [
                    qid(native)
                    for native, obj in objects.items()
                    if str(obj.get("Category")) == str(value)
                ]
                title = label
            if not candidates:
                raise ValueError(
                    "Ingredient predicate has no current native candidates: "
                    + predicate_id
                )
            condition_records[predicate_id] = dict(
                id=predicate_id,
                type=kind,
                values=terms,
                requireAll=require_all,
                label=title,
                candidateItemIds=sorted(candidates),
                sourceRefs=[ref("Data/Objects")],
                labelSourceRefs=label_refs
                if kind == "ContextTag"
                else [ref("Data/Objects", terms[0][3:])],
            )
        record = condition_records[predicate_id]
        if kind == "Item":
            required_id = terms[0]
        elif kind == "ContextTag" and (require_all or len(terms) == 1):
            required_id = required_tag_item(terms)
        else:
            required_id = None
        return dict(
            predicateId=predicate_id,
            requiredItemId=required_id,
            count=count,
            label=record["label"],
            candidateItemIds=record["candidateItemIds"],
            labelSourceRefs=record["labelSourceRefs"],
        )

    ingredient.require_all = False
    ingredient.label_source_ref = ref("Data/CookingRecipes")
    native_tag_ids = {}
    for native in objects:
        native_tag_ids.setdefault("id_o_" + native.lower(), set()).add(qid(native))

    def required_tag_item(native_tags):
        explicit = set()
        for tag in native_tags:
            matches = native_tag_ids.get(tag.lower(), set())
            if len(matches) > 1:
                raise ValueError("Ambiguous native item context tag: " + tag)
            explicit.update(matches)
        return next(iter(explicit)) if len(explicit) == 1 else None

    recipes, unlocks, acquisitions = [], [], []
    unlock_by_recipe = {}
    unlock_index = {}

    def add_unlock(recipe_id, kind, label, condition, source_refs):
        # Game asset names are case-insensitive; recipe dictionary keys are
        # case-sensitive. Normalize only the asset identity, never entity IDs.
        origin_asset = condition.get("asset") or condition.get("target")
        origin = (
            origin_asset.casefold() if origin_asset else None,
            condition.get("entryId"),
        )
        unlock_id = identity(
            "recipe-unlock", recipe_id, kind, origin if all(origin) else condition
        )
        if unlock_id not in unlock_index:
            record = dict(
                id=unlock_id,
                recipeId=recipe_id,
                kind=kind,
                label=label,
                condition=condition,
                conditionLabel="",
                acquisitionIds=[],
                sourceRefs=list(source_refs),
            )
            unlocks.append(record)
            unlock_index[unlock_id] = record
            unlock_by_recipe.setdefault(recipe_id, []).append(unlock_id)
        else:
            record = unlock_index[unlock_id]
            record["sourceRefs"] = list(
                dict.fromkeys(record["sourceRefs"] + source_refs)
            )
            for patch in condition.get("contentPatches", []):
                if patch not in record["condition"].setdefault("contentPatches", []):
                    record["condition"]["contentPatches"].append(patch)
        context = item_learning_context(
            raw.get("Data/TriggerActions", {}), record["condition"], recipe_id
        )
        if context is None:
            context = used_item_learning_context(
                raw.get("Data/TriggerActions", {}), record["condition"], recipe_id
            )
        record["conditionLabel"] = condition_label(
            record["condition"].get("query"),
            npc_names,
            mail_titles,
            names,
            recipe_names=recipe_names,
            context=context,
            festival_names=festival_names,
            progress_names=progress_names,
        )
        if context:
            record["label"] = "使用「" + names[context["itemId"]] + "」学习"
            if context.get("resetActionId"):
                reset_ref = ref("Data/TriggerActions", context["resetActionId"])
                if reset_ref not in record["sourceRefs"]:
                    record["sourceRefs"].append(reset_ref)
        return record

    for native, value in recipes_raw.items():
        parts = value.split("/")
        output = parts[2].split()
        item_id, amount = qid(output[0]), int(output[1]) if len(output) > 1 else 1
        tokens = parts[0].split()
        ingredients = []
        missing_ingredients = []
        override = overrides.get(native)
        if override:
            ingredient.label_source_ref = ref(
                "spacechase0.SpaceCore/CookingRecipeOverrides", native
            )
            item_id, amount = override["ProductQualifiedId"], override["ProductAmount"]
            if item_id not in names:
                raise ValueError(
                    "Current recipe override has missing output: " + native
                )
            for row in override["Ingredients"]:
                ingredient.require_all = row.get("ContextTagsRequireAll", False)
                ingredients.append(
                    ingredient(
                        row["Type"],
                        row["Value"],
                        row["Amount"],
                        row.get("OverrideText"),
                    )
                )
        else:
            ingredient.label_source_ref = ref("Data/CookingRecipes", native)
            for at in range(0, len(tokens), 2):
                ingredient.require_all = False
                if at + 1 == len(tokens):
                    missing_ingredients.append(
                        dict(
                            itemId=qid(tokens[at]),
                            count=None,
                            label=names[qid(tokens[at])],
                            candidateItemIds=[qid(tokens[at])],
                        )
                    )
                    issues.append(
                        dict(
                            id="missing-ingredient-quantity:" + native,
                            kind="source-anomaly",
                            label="原生配方缺少原料数量，不能据此完整制作。",
                            sourceRefs=[ref("Data/CookingRecipes", native)],
                        )
                    )
                else:
                    ingredients.append(
                        ingredient(
                            "Category" if tokens[at].startswith("-") else "Item",
                            tokens[at],
                            int(tokens[at + 1]),
                        )
                    )
        recipes.append(
            dict(
                id=native,
                outputItemId=item_id,
                outputCount=amount,
                ingredients=ingredients,
                isValid=not missing_ingredients,
                missingIngredients=missing_ingredients,
                contentPack=recipe_owners.get(native, owners[item_id[3:]]),
                unlockIds=[],
                sourceRefs=[ref("Data/CookingRecipes", native)],
            )
        )
        unlock = parts[3].split() if len(parts) > 3 else []
        if unlock and unlock[0] == "default":
            add_unlock(
                native,
                "default",
                "初始配方",
                {"kind": "default"},
                [ref("Data/CookingRecipes", native)],
            )
        elif len(unlock) >= 3 and unlock[0] == "f":
            add_unlock(
                native,
                "friendship",
                "与"
                + npc_names.get(unlock[1], unlock[1])
                + "的友谊达到 "
                + unlock[-1]
                + " 心后学习",
                {"kind": "friendship", "npcId": unlock[1], "hearts": int(unlock[2])},
                [ref("Data/CookingRecipes", native)],
            )
        elif len(unlock) >= 3 and unlock[0] == "s":
            add_unlock(
                native,
                "skill",
                "技能达到 " + unlock[-1] + " 级后学习",
                {"kind": "skill", "skillId": unlock[1], "level": int(unlock[2])},
                [ref("Data/CookingRecipes", native)],
            )
        elif len(unlock) >= 2 and unlock[0] == "e":
            add_unlock(
                native,
                "event",
                "指定剧情后学习",
                {"kind": "event", "eventId": unlock[1]},
                [ref("Data/CookingRecipes", native)],
            )
    recipe_ids = {row["id"] for row in recipes}
    for native in overrides:
        if native not in recipe_ids:
            issues.append(
                dict(
                    id="orphan-recipe-override:" + native,
                    kind="source-anomaly",
                    label="覆盖键与原生配方键不匹配，未应用该覆盖；未纠正大小写。",
                    sourceRefs=[
                        ref("spacechase0.SpaceCore/CookingRecipeOverrides", native)
                    ],
                )
            )
    tv = raw.get("Data/TV/CookingChannel", {})
    for episode, value in tv.items():
        native = value.split("/")[0]
        if native in recipe_ids:
            day = (int(episode) - 1) % 16 * 7 + 7
            year = 1 + (int(episode) - 1) // 16
            season = ["spring", "summer", "fall", "winter"][(day - 1) // 28]
            date = (day - 1) % 28 + 1
            add_unlock(
                native,
                "television",
                "酱料女皇：第 "
                + str(year)
                + " 年，"
                + ["春", "夏", "秋", "冬"][(day - 1) // 28]
                + str(date)
                + " 日（此后两年循环；可看重播）",
                {
                    "kind": "television",
                    "yearParity": year,
                    "seasonId": season,
                    "day": date,
                    "episodeId": episode,
                },
                [ref("Data/TV/CookingChannel", episode)],
            )
    acquisition_index = {}
    for shop_id, shop, row, item_id, price, query in shop_offers(
        raw["Data/Shops"], objects, selected, tags
    ):
        condition = {
            "kind": "game-query",
            "query": row.get("Condition"),
            "shopCondition": shop.get("Condition"),
            "stock": row.get("AvailableStock"),
            "isRecipe": bool(row.get("IsRecipe")),
            "itemQuery": query,
            "perItemCondition": row.get("PerItemCondition"),
            "randomSelection": bool(
                row.get("RandomItemId")
                or query.startswith(("RANDOM_ITEMS", "rsv_choose_k"))
            ),
            "priceModifiers": row.get("PriceModifiers"),
            "shopPriceModifiers": shop.get("PriceModifiers"),
        }
        if flavored_query(query):
            condition["nativeFlavor"] = flavored_query(query)
        shop_label, shop_label_refs = shop_display_name(
            shop_id, shop, localizer, npc_names
        )
        constraint = condition_label(
            row.get("Condition"),
            npc_names,
            mail_titles,
            names,
            native_items=native_items("Target", [item_id]),
            festival_names=festival_names,
            progress_names=progress_names,
        )
        shop_constraint = condition_label(
            shop.get("Condition"),
            npc_names,
            mail_titles,
            names,
            native_items=native_items("Target", [item_id]),
            festival_names=festival_names,
            progress_names=progress_names,
        )
        stock = row.get("AvailableStock")
        if stock == -1:
            stock_label = "不限量"
        elif stock is not None:
            stock_label = "库存 " + str(stock) + " 份"
        else:
            stock_label = ""
        supply = "；".join(value for value in [constraint, shop_constraint] if value)
        price_currency = shop.get("Currency") or "gold"
        currency_labels = {
            "gold": "g",
            1: localizer.asset_label(
                "Strings/StringsFromCSFiles", "FishingGame.cs.12013"
            )
            .split("{0}")[-1]
            .strip(),
            2: "齐币",
            4: localizer.asset_label("Strings/Objects", "QiGem_Name"),
        }
        trade_id = qid(row["TradeItemId"]) if row.get("TradeItemId") else None
        aid = identity(*shop_offer_identity(shop_id, row, item_id, query))
        source_refs = [
            ref("Data/Shops", shop_id + "/" + str(row.get("Id", item_id))),
            ref("Data/Characters"),
        ] + shop_label_refs
        source_refs += [
            reference
            for query in (
                row.get("Condition"),
                row.get("PerItemCondition"),
                shop.get("Condition"),
            )
            for reference in condition_progress_refs(query, progress_names)
        ]
        price_input = shop_price_input(
            row,
            shop,
            item_id,
            event_rules,
            currency=price_currency,
            currency_label=currency_labels[price_currency],
        )
        if price_input:
            source_refs += [
                reference
                for rule in event_rules.values()
                if item_id[3:] in rule["prices"]
                for reference in rule["sourceRefs"]
            ]
        minimum, maximum = spawn_stack_bounds(
            row.get("MinStack", -1),
            row.get("MaxStack", -1),
            is_recipe=bool(row.get("IsRecipe")),
            original_stack=1,
        )
        record = dict(
            id=aid,
            itemId=item_id,
            kind="recipe-shop" if row.get("IsRecipe") else "shop",
            shopId=shop_id,
            offerId=row.get("Id")
            if isinstance(row.get("Id"), str) and row["Id"]
            else None,
            shopLabel=shop_label,
            label=shop_label
            + "："
            + ("购买配方" if row.get("IsRecipe") else "购买成品"),
            price=price,
            priceInput=price_input,
            priceCurrency=price_currency,
            priceCurrencyLabel=currency_labels[price_currency],
            tradeItemId=trade_id,
            tradeItemLabel=names[trade_id] if trade_id else None,
            currency=price_currency,
            count=minimum,
            stockLabel=stock_label,
            maxCount=maximum,
            tradeItemCount=row.get("TradeItemAmount") if trade_id else None,
            condition=dict(
                condition, outputQualityId=str(max(0, row.get("Quality", -1)))
            ),
            conditionLabel=supply,
            sourceRefs=source_refs,
        )
        if aid in acquisition_index:
            prior = acquisition_index[aid]
            prior["sourceRefs"] = list(dict.fromkeys(prior["sourceRefs"] + source_refs))
        else:
            acquisitions.append(record)
            acquisition_index[aid] = record
        if row.get("IsRecipe"):
            for recipe in recipes:
                if recipe["outputItemId"] == item_id:
                    unlock_condition = dict(
                        condition,
                        shopId=shop_id,
                        asset="Data/Shops",
                        entryId=str(row.get("Id") or item_id) + "/" + shop_id,
                    )
                    unlock_record = add_unlock(
                        recipe["id"],
                        "recipe-shop",
                        shop_label + "：购买配方",
                        unlock_condition,
                        source_refs,
                    )
                    if aid not in unlock_record["acquisitionIds"]:
                        unlock_record["acquisitionIds"].append(aid)
                    unlock_record["conditionLabel"] = supply
    # Merged mail, triggers and only the event assets with actual teaching
    # consumers are independent of the currently selected player's progress.
    for native_target, definition in raw.items():
        if (
            native_target != "Data/mail"
            and native_target != "Data/TriggerActions"
            and not native_target.startswith("Data/Events/")
        ):
            continue
        records = (
            definition.items()
            if isinstance(definition, dict)
            else [(entry["Id"], entry) for entry in definition]
        )
        for key, value in records:
            if native_target == "Data/mail":
                kind = "mail"
            elif native_target.startswith("Data/Events/"):
                kind = "event"
            else:
                kind = "action"
            for reward_id, quantity_options in reward_items(value, selected):
                query = value.get("Condition") if isinstance(value, dict) else None
                trigger = value.get("Trigger") if isinstance(value, dict) else None
                if kind == "mail":
                    acquisition_label = "信件赠送"
                elif kind == "event":
                    acquisition_label = "剧情奖励"
                else:
                    acquisition_label = "触发动作赠送"
                acquisitions.append(
                    dict(
                        id=identity("reward", native_target, key, reward_id),
                        itemId=reward_id,
                        kind="reward",
                        label=acquisition_label,
                        count=min(quantity_options),
                        maxCount=max(quantity_options),
                        minutes=None,
                        days=None,
                        ingredients=[],
                        price=None,
                        tradeItemCount=None,
                        condition=dict(
                            kind=kind,
                            asset=native_target,
                            entryId=key,
                            query=query,
                            trigger=trigger,
                        ),
                        conditionLabel="；".join(
                            filter(
                                None,
                                [
                                    condition_label(
                                        query,
                                        npc_names,
                                        mail_titles,
                                        names,
                                        festival_names=festival_names,
                                        progress_names=progress_names,
                                    ),
                                    "需由对应地点／剧情动作触发"
                                    if trigger == "Manual"
                                    else "",
                                    "可能没有奖励" if 0 in quantity_options else "",
                                ],
                            )
                        ),
                        sourceRefs=[ref(native_target, key)],
                    )
                )
            for native in teaching_recipes(value, recipe_ids):
                if kind == "mail":
                    label = mail_titles.get(key) or "信件教授配方"
                elif kind == "event":
                    label = "剧情教授配方"
                else:
                    label = "书籍／触发动作教授配方"
                condition = {
                    "kind": kind,
                    "asset": native_target,
                    "entryId": key,
                    "query": value.get("Condition")
                    if isinstance(value, dict)
                    else None,
                    "trigger": value.get("Trigger")
                    if isinstance(value, dict)
                    else None,
                }
                add_unlock(native, kind, label, condition, [ref(native_target, key)])
    # Retain scoped learning actions, mail, events and their native CP conditions.
    for source in mods:
        for index, change in enumerate(changes(source["data"])):
            native_target = str(change.get("Target", "")).replace("\\", "/")
            for key, value in (change.get("Entries") or {}).items():
                expanded = json.loads(
                    expand(json.dumps(value, ensure_ascii=False), source["modId"])
                )
                for native in teaching_recipes(expanded, recipe_ids):
                    if native_target.lower() == "data/mail":
                        kind = "mail"
                    elif native_target.lower().startswith("data/events/"):
                        kind = "event"
                    else:
                        kind = "action"
                    add_unlock(
                        native,
                        kind,
                        {
                            "mail": "信件教授配方",
                            "event": "剧情教授配方",
                            "action": "书籍／触发动作教授配方",
                        }[kind],
                        {
                            "kind": kind,
                            "asset": native_target,
                            "entryId": expand(key, source["modId"]),
                            "query": value.get("Condition")
                            if isinstance(value, dict)
                            else None,
                            "contentPatches": [
                                {
                                    "modId": source["modId"],
                                    "when": change.get("When") or {},
                                    "query": value.get("Condition")
                                    if isinstance(value, dict)
                                    else None,
                                }
                            ],
                        },
                        [
                            PACKAGE
                            + ":modded:mod:"
                            + source["path"][5:]
                            + "#"
                            + str(key)
                        ],
                    )
    # Authored patches of one native teaching source are alternatives. Wait
    # until every branch is known so source order cannot turn OR into AND.
    for record in unlocks:
        patch_label = learning_patch_condition_label(
            record["condition"].get("contentPatches", [])
        )
        record["conditionLabel"] = "；".join(
            filter(None, [record["conditionLabel"], patch_label])
        )
    for recipe in recipes:
        recipe["unlockIds"] = unlock_by_recipe.get(recipe["id"], [])
    # Crafting recipes use their native boolean output type; big-craftable IDs
    # overlap object IDs and must never be mistaken for consumable outputs.
    for native, value in raw.get("Data/CraftingRecipes", {}).items():
        parts = value.split("/")
        if len(parts) < 4 or parts[3].lower() != "false":
            continue
        output = parts[2].split()
        item_id = qid(output[0])
        if item_id not in selected:
            continue
        tokens = parts[0].split()
        slots = []
        if len(tokens) % 2:
            raise ValueError("Incomplete native crafting ingredients: " + native)
        for at in range(0, len(tokens), 2):
            item = qid(tokens[at])
            slots.append(
                dict(
                    requiredItemId=item,
                    label=names[item],
                    count=int(tokens[at + 1]),
                    candidateItemIds=[item],
                )
            )
        unlock_tokens = (
            parts[4].split() if len(parts) > 4 and parts[4] != "null" else []
        )
        if unlock_tokens and unlock_tokens[0] == "s":
            unlock_tokens = unlock_tokens[1:]
        skill_ids = {
            "Combat": "combat",
            "Farming": "farming",
            "Fishing": "fishing",
            "Mining": "mining",
            "Foraging": "foraging",
        }
        if len(unlock_tokens) == 2 and unlock_tokens[0] in skill_ids:
            skill_label = (
                localizer.asset_label(
                    "Strings/UI", "Character_" + skill_ids[unlock_tokens[0]]
                )
                + "等级至少 "
                + unlock_tokens[1]
            )
        elif unlock_tokens:
            skill_label = "需满足对应配方的学习条件"
        else:
            skill_label = ""
        acquisitions.append(
            dict(
                id=identity("crafting", native, item_id),
                itemId=item_id,
                kind="crafting",
                label="制作配方：" + names[item_id],
                craftingRecipeId=native,
                ingredients=slots,
                count=int(output[1]) if len(output) > 1 else 1,
                maxCount=int(output[1]) if len(output) > 1 else 1,
                minutes=None,
                days=None,
                price=None,
                tradeItemCount=None,
                condition={
                    "kind": "crafting-recipe",
                    "unlock": parts[4] if len(parts) > 4 else None,
                },
                conditionLabel="；".join(
                    filter(None, ["需先学会对应制作配方", skill_label])
                ),
                sourceRefs=[ref("Data/CraftingRecipes", native)],
            )
        )
    big = raw.get("Data/BigCraftables", {})
    cask_ids = set()
    machine_variants = {}
    machine_records = list(
        machine_outputs(
            raw.get("Data/Machines", {}),
            objects,
            selected | detail_ids,
            tags,
            raw.get("selph.ExtraMachineConfig/ExtraOutputs", {}),
            input_states=machine_input_states,
        )
    )
    for branch in machine_records:
        machine_id, machine, rule, trigger, output, item_id = (
            branch[key]
            for key in ("machineId", "machine", "rule", "trigger", "output", "itemId")
        )
        if machine_id.removeprefix("(BC)") not in big:
            continue
        machine_name = localizer.resolve(
            big[machine_id.removeprefix("(BC)")]["DisplayName"]
        )
        is_cask = (
            output.get("OutputMethod")
            == "StardewValley.Objects.Cask, Stardew Valley: OutputCask"
        )
        if is_cask:
            cask_ids.add(item_id)
        additional = list(extra_machine_inputs(output, tags))
        groups = {}
        for case in branch["cases"]:
            native_case = {
                key: case.get(key)
                for key in (
                    "inputItemId",
                    "inputPreserve",
                    "inputCount",
                    "inputStackMax",
                    "outputPreserve",
                    "outputPrice",
                    "minCount",
                    "maxCount",
                    "minutes",
                    "days",
                    "calendarDays",
                    "conditions",
                    "excluded",
                    "status",
                    "quantityEffects",
                    "extraInputs",
                    "timeModifiers",
                    "choiceMode",
                )
            }
            group_key = identity(native_case)
            groups.setdefault(group_key, []).append(case)
            if case["outputQualityId"] is not None:
                key = (item_id, case["outputQualityId"], case["outputPreserve"])
                refs = list(
                    dict.fromkeys(
                        [
                            ref("Data/Machines", machine_id + "/" + str(rule["Id"])),
                            *case["sourceRefs"],
                        ]
                    )
                )
                prior = machine_variants.get(key)
                price_case = dict(
                    basePrice=case["outputPrice"],
                    inputItemId=case["inputItemId"],
                    inputPreserve=case["inputPreserve"],
                    sourceRefs=refs,
                )
                if prior:
                    prior["sourceRefs"] = list(
                        dict.fromkeys([*prior["sourceRefs"], *refs])
                    )
                    if price_case not in prior["priceCases"]:
                        prior["priceCases"].append(price_case)
                    if (
                        case["outputPrice"] is None
                        or prior["price"] != case["outputPrice"]
                    ):
                        prior["price"] = None
                else:
                    machine_variants[key] = dict(
                        price=case["outputPrice"],
                        priceCases=[price_case],
                        sourceRefs=refs,
                        case=case,
                        output=output,
                    )
        if item_id not in selected:
            continue
        for group_key, cases in groups.items():
            case = cases[0]
            slots = []
            if case["inputItemId"]:
                input_label = names[case["inputItemId"]] + (
                    "（" + names[case["inputPreserve"]] + "口味）"
                    if case["inputPreserve"]
                    else ""
                )
                slots.append(
                    dict(
                        requiredItemId=case["inputItemId"],
                        label=input_label,
                        count=case["inputCount"],
                        candidateItemIds=[case["inputItemId"]],
                    )
                )
            elif trigger.get("RequiredItemId") or trigger.get("RequiredTags"):
                required_id = (
                    qid(trigger["RequiredItemId"])
                    if trigger.get("RequiredItemId")
                    else required_tag_item(trigger["RequiredTags"])
                )
                requirement = (
                    condition_label(
                        "ITEM_CONTEXT_TAG Input "
                        + " ".join(trigger.get("RequiredTags") or []),
                        item_names=names,
                    )
                    if trigger.get("RequiredTags")
                    else names[required_id]
                )
                slots.append(
                    dict(
                        requiredItemId=required_id,
                        label=requirement,
                        count=case["inputCount"],
                        candidateItemIds=[required_id] if required_id else [],
                    )
                )
            for extra in machine.get("AdditionalConsumedItems") or []:
                extra_id = qid(extra["ItemId"])
                slots.append(
                    dict(
                        requiredItemId=extra_id,
                        label=names[extra_id],
                        count=extra["RequiredCount"],
                        candidateItemIds=[extra_id],
                    )
                )
            for fuel in additional:
                fuel_tags = [term.strip() for term in fuel["nativeValue"].split(",")]
                required_id = (
                    qid(fuel["nativeValue"])
                    if fuel["type"] == "Item"
                    else required_tag_item(fuel_tags)
                )
                fuel_label = (
                    names[required_id]
                    if required_id
                    else condition_label(
                        "ITEM_CONTEXT_TAG Input " + " ".join(fuel_tags),
                        item_names=names,
                    )
                )
                slots.append(
                    dict(
                        requiredItemId=required_id,
                        label=fuel_label,
                        count=fuel["count"],
                        candidateItemIds=fuel["candidateItemIds"],
                        qualityIds=fuel["qualityIds"],
                        predicateId=identity(
                            "emc-machine-input",
                            machine_id,
                            rule["Id"],
                            output["Id"],
                            fuel["slotId"],
                            fuel["type"],
                            fuel["nativeValue"],
                        ),
                        sourceRefs=[
                            ref(
                                "Data/Machines",
                                machine_id
                                + "/"
                                + rule["Id"]
                                + "/"
                                + output["Id"]
                                + "/CustomData",
                            ),
                            ref("rules/machine-inputs"),
                        ],
                    )
                )
            condition = dict(
                kind="machine",
                triggerId=trigger["Id"],
                trigger=trigger.get("Trigger"),
                query=trigger.get("Condition"),
                outputCondition=output.get("Condition"),
                perItemCondition=output.get("PerItemCondition"),
                ruleId=rule["Id"],
                outputId=output["Id"],
                precedingRuleIds=branch["preceding"],
                useFirstValidOutput=rule.get("UseFirstValidOutput"),
                outputMethod=output.get("OutputMethod"),
                readyTimeModifiers=machine.get("ReadyTimeModifiers"),
                inputRequirement=dict(
                    itemId=qid(trigger["RequiredItemId"])
                    if trigger.get("RequiredItemId")
                    else None,
                    tags=trigger.get("RequiredTags") or [],
                ),
                extraInputRequirements=additional,
                onlyCompleteOvernight=machine.get("OnlyCompleteOvernight"),
                output=output,
                extraOutputs=branch["extras"],
                ruleIndex=branch["ruleIndex"],
                triggerIndex=branch["triggerIndex"],
                outputIndex=branch["outputIndex"],
                machineCases=cases,
                outputQualityIds=sorted(
                    {
                        str(value["outputQualityId"])
                        for value in cases
                        if value["outputQualityId"] is not None
                    }
                ),
            )
            if case.get("locationRuleId"):
                condition["locationRuleId"] = case["locationRuleId"]
            # Residual world/random requirements stay separate from known input
            # state facts; the shared adapter supplies their player wording.
            conditions = [
                machine_case_label(
                    case,
                    npc_names=npc_names,
                    mail_titles=mail_titles,
                    item_names=names,
                    festival_names=festival_names,
                    progress_names=progress_names,
                )
            ]
            conditions += [
                "额外产物："
                + names[qid(extra["ItemId"])]
                + "；"
                + condition_label(
                    extra.get("Condition"),
                    npc_names,
                    mail_titles,
                    names,
                    festival_names=festival_names,
                    progress_names=progress_names,
                )
                for extra in branch["extras"]
                if extra.get("ItemId")
            ]
            if is_cask:
                conditions.append("需地窖或允许熟成的地图地点")
            if output.get("CopyQuality"):
                conditions.append("保留主投入物品质")
            if machine.get("OnlyCompleteOvernight"):
                conditions.append("仅在过夜后完成")
            native_scope = [
                case["inputItemId"],
                case["inputPreserve"],
                case["outputPreserve"],
                sorted(
                    {
                        (value["inputQualityId"], value["outputQualityId"])
                        for value in cases
                    },
                    key=str,
                ),
                case["conditions"],
                case["excluded"],
            ]
            acquisitions.append(
                dict(
                    id=identity(
                        "machine",
                        machine_id,
                        rule["Id"],
                        branch["triggerIndex"],
                        output["Id"],
                        item_id,
                        native_scope,
                    ),
                    itemId=item_id,
                    kind="machine",
                    label=machine_name + "：" + ("熟成" if is_cask else "制作"),
                    machineId=machine_id,
                    machineLabel=machine_name,
                    ingredients=slots,
                    count=case["minCount"],
                    maxCount=case["maxCount"],
                    minutes=case["minutes"],
                    days=case["days"],
                    price=None,
                    tradeItemCount=None,
                    condition=condition,
                    conditionLabel="；".join(conditions),
                    sourceRefs=list(
                        dict.fromkeys(
                            [
                                ref(
                                    "Data/Machines", machine_id + "/" + str(rule["Id"])
                                ),
                                *[
                                    reference
                                    for value in cases
                                    for reference in value["sourceRefs"]
                                ],
                                *[
                                    ref(
                                        "selph.ExtraMachineConfig/ExtraOutputs",
                                        extra["Id"],
                                    )
                                    for extra in branch["extras"]
                                ],
                            ]
                        )
                    ),
                )
            )
    item_records, detail_records = [], []
    for item_id in sorted(selected | detail_ids):
        native, obj = item_id[3:], objects[item_id[3:]]
        item_refs = [
            ref("Data/Objects", native),
            ref("rules/consumption"),
            ref("rules/acquisition-prices"),
            ref("rules/quality-sources"),
        ]
        item_refs += [
            reference
            for rule in event_rules.values()
            if native in rule["prices"]
            for reference in rule["sourceRefs"]
        ]
        item_refs += [
            reference
            for rule in event_rules.values()
            for entry in rule["consumption"]
            if entry["itemId"] == item_id
            for reference in entry["sourceRefs"]
        ]
        label_refs = (
            localizer.references(obj.get("DisplayName"))
            or name_sources.get(native)
            or [ref("Data/Objects", native)]
        )
        if item_id in milk_sources:
            item_refs += [
                "animal-data.json#products/" + native,
                "evidence:game.farm-animal#produce-quality",
            ]
        source_states = [
            state
            for state in machine_input_states[item_id]
            if state["preserve"] is None
        ]
        qualities = sorted(
            {
                0,
                *[state["quality"] for state in source_states],
                *[
                    quality
                    for (target, quality, preserve) in machine_variants
                    if target == item_id and preserve is None
                ],
                *([2] if item_id in outputs else []),
            }
        )
        if item_id in detail_ids and obj.get("Edibility", -300) <= -300:
            # Drop an unproved template state, but retain real unflavored
            # outputs such as the native chicken/ostrich pickled-egg rules.
            qualities = (
                sorted(
                    {
                        quality
                        for target, quality, preserve in machine_variants
                        if target == item_id and preserve is None
                    }
                )
                if item_id in machine_detail_targets
                else []
            )
        variants = []
        for quality in qualities:
            machine_fact = machine_variants.get((item_id, quality, None))
            effective = (
                dict(obj, Price=machine_fact["price"])
                if machine_fact and machine_fact["price"] is not None
                else obj
            )
            facts = evaluate_item(
                item_id,
                effective,
                quality,
                buff_definitions=buffs,
                extension=extensions.get(native),
            )
            facts["salePrices"] = profession_prices(item_id, effective, quality)
            facts["priceInput"] = event_sale_input(
                item_id, effective, quality, event_rules
            )
            if native == "SmokedFish" or any(
                state.get("priceSource") == "fish" for state in source_states
            ):
                facts["price"] = None
                facts["salePrices"] = {
                    mode: {"0": None, "1": None} for mode in facts["salePrices"]
                }
            if native in {"296", "410"}:
                facts["bearSalePrices"] = profession_prices(
                    item_id, effective, quality, bear=True
                )
                if machine_fact and machine_fact["price"] is None:
                    facts["bearSalePrices"] = {
                        mode: {"0": None, "1": None} for mode in facts["bearSalePrices"]
                    }
            if machine_fact and machine_fact["price"] is None:
                facts["price"] = None
                facts["salePrices"] = {
                    mode: {"0": None, "1": None} for mode in facts["salePrices"]
                }
                facts["priceCases"] = machine_fact["priceCases"]
            for effect_index, effect in enumerate(facts["buffs"]):
                definition = buffs.get(effect["id"], {})
                effect["label"] = (
                    localizer.resolve(definition.get("DisplayName"))
                    if effect["kind"] == "special"
                    else names[item_id]
                )
                effect["sourceRefs"] = item_refs + (
                    [ref("Data/Buffs", effect["id"])]
                    + localizer.references(definition.get("DisplayName"))
                    if effect["kind"] == "special"
                    else label_refs
                )
            label_actions(facts, item_id, item_refs)
            state_refs = list(
                dict.fromkeys(
                    [
                        *[
                            reference
                            for state in source_states
                            if state["quality"] == quality
                            for reference in state["sourceRefs"]
                        ],
                        *(machine_fact["sourceRefs"] if machine_fact else []),
                    ]
                )
            )
            quality_label = {0: "普通", 1: "银星", 2: "金星", 4: "铱星"}[quality]
            if quality == 0:
                quality_fact = None
            elif item_id in milk_sources:
                quality_fact = dict(
                    ruleId="game.FarmAnimal.product-quality",
                    productItemId=item_id,
                    animalIds=milk_sources[item_id],
                )
                quality_label += "（动物产物）"
            elif item_id in outputs and quality == 2:
                quality_fact = quality_source("game.CraftingPage.qi-seasoning")
                quality_label += "（" + names["(O)917"] + "）"
            else:
                quality_fact = dict(
                    ruleId="game.Object.obtainable-quality",
                    qualityId=str(quality),
                    sourceRefs=state_refs,
                )

            variants.append(
                dict(
                    id=item_id + "|quality:" + str(quality),
                    qualityId=str(quality),
                    qualitySource=quality_fact,
                    label=quality_label,
                    name=names[item_id],
                    contentPacks=[owners[native]],
                    sourceRefs=list(
                        dict.fromkeys(
                            [
                                *item_refs,
                                *(
                                    state_refs
                                    if item_id in machine_detail_targets
                                    else []
                                ),
                            ]
                        )
                    ),
                    **(
                        {"isEdible": obj.get("Edibility", -300) > -300}
                        if item_id in detail_ids
                        else {}
                    ),
                    **facts,
                )
            )
        if item_id in medicine_ids:
            kind_id = "medicine"
        elif obj.get("IsDrink"):
            kind_id = "drink"
        else:
            kind_id = "food"

        records = item_records if item_id in selected else detail_records
        records.append(
            dict(
                id=item_id,
                name=names[item_id],
                description=descriptions[item_id],
                isDrink=bool(obj.get("IsDrink")),
                contentPack=owners[native],
                kindId=kind_id,
                priceSource="fish"
                if native == "SmokedFish"
                or any(state.get("priceSource") == "fish" for state in source_states)
                else "cooking",
                searchText=names[item_id] + " " + descriptions[item_id],
                variants=variants,
                recipeIds=[
                    row["id"] for row in recipes if row["outputItemId"] == item_id
                ],
                acquisitionIds=[
                    row["id"] for row in acquisitions if row["itemId"] == item_id
                ],
                sourceRefs=item_refs,
                labelSourceRefs=label_refs,
            )
        )
    flavor_rules = []
    item_index = {item["id"]: item for item in item_records}
    recipe_index = {recipe["id"]: recipe for recipe in recipes}
    for recipe_id, config in raw.get(
        "selph.ExtraMachineConfig/ExtraCraftingConfig", {}
    ).items():
        recipe = recipe_index.get(recipe_id)
        if recipe is None:
            raise ValueError("Flavor config has no exact native recipe: " + recipe_id)
        output_id = recipe["outputItemId"]
        record = item_index[output_id]
        variable = [
            entry
            for entry in config.get("IngredientConfigs") or []
            if entry.get("OutputPreserveId") is not None
        ]
        if len(variable) != 1 or variable[0].get("InputPreserveId") != "DROP_IN_ID":
            raise ValueError("Unsupported native flavor configuration: " + recipe_id)
        rule = variable[0]
        if rule.get("ItemId"):
            value = rule["ItemId"]
            kind = "Category" if value.startswith("-") else "Item"
        else:
            kind, value = "ContextTag", rule.get("ContextTags")
        ingredient.require_all = True
        ingredient.label_source_ref = ref(
            "selph.ExtraMachineConfig/ExtraCraftingConfig", recipe_id + "/" + rule["Id"]
        )
        matching = ingredient(kind, value, 1, rule["Id"])
        legal = {
            item for slot in recipe["ingredients"] for item in slot["candidateItemIds"]
        }
        candidates = [item for item in matching["candidateItemIds"] if item in legal]
        rule_id = identity("emc-crafting", recipe_id, rule["Id"])
        rule_ref = ref(
            "selph.ExtraMachineConfig/ExtraCraftingConfig", recipe_id + "/" + rule["Id"]
        )
        flavor_rules.append(
            dict(
                id=rule_id,
                recipeId=recipe_id,
                outputItemId=output_id,
                ingredientPredicateId=matching["predicateId"],
                candidateItemIds=candidates,
                nameTemplate=config.get("ObjectDisplayName"),
                sourceRefs=[rule_ref],
            )
        )
        for input_id in candidates:
            changed = flavored_object(
                objects[output_id[3:]],
                objects[input_id[3:]],
                rule.get("OutputPriceMultiplier") or 0,
            )
            flavored_name = config["ObjectDisplayName"].replace(
                "%PRESERVED_DISPLAY_NAME", names[input_id]
            )
            for quality in (0, 2):
                facts = evaluate_item(
                    output_id,
                    changed,
                    quality,
                    buff_definitions=buffs,
                    extension=extensions.get(output_id[3:]),
                )
                facts["salePrices"] = profession_prices(output_id, changed, quality)
                facts["priceInput"] = event_sale_input(
                    output_id, changed, quality, event_rules
                )
                for effect in facts["buffs"]:
                    definition = buffs.get(effect["id"], {})
                    effect["label"] = (
                        localizer.resolve(definition.get("DisplayName"))
                        if effect["kind"] == "special"
                        else flavored_name
                    )
                    effect["sourceRefs"] = [
                        rule_ref,
                        ref("Data/Objects", output_id[3:]),
                    ]
                label_actions(facts, output_id, [rule_ref])
                record["variants"].append(
                    dict(
                        id=identity(
                            output_id, "emc-flavor", rule_id, input_id, quality
                        ),
                        qualityId=str(quality),
                        qualitySource=None
                        if quality == 0
                        else quality_source("game.CraftingPage.qi-seasoning"),
                        name=flavored_name,
                        label=flavored_name
                        + " · "
                        + (
                            "普通"
                            if quality == 0
                            else "金星（" + names["(O)917"] + "）"
                        ),
                        contentPacks=sorted(
                            {"CR", owners[output_id[3:]], owners[input_id[3:]]}
                        ),
                        ingredientItemIds=[input_id],
                        ruleId=rule_id,
                        preservedItemId=input_id,
                        flavorType="emc",
                        sourceRefs=[rule_ref, ref("Data/Objects", input_id[3:])],
                        **facts,
                    )
                )
    # The same native reference owns one set of consumption facts. Machines
    # and shops supply actual legal quality/preserve states, not guessed stars.
    all_items = {item["id"]: item for item in [*item_records, *detail_records]}
    native_types = {
        "348": "wine",
        "350": "juice",
        "344": "jelly",
        "342": "pickle",
        "812": "roe",
        "447": "agedroe",
        "DriedFruit": "driedfruit",
        "DriedMushrooms": "driedmushroom",
        "SmokedFish": "smokedfish",
        "SpecificBait": "bait",
        "340": "honey",
    }
    type_labels = {
        "wine": "Wine",
        "juice": "Juice",
        "jelly": "Jelly",
        "pickle": "Pickles",
        "pickles": "Pickles",
        "roe": "Roe",
        "agedroe": "AgedRoe",
        "driedfruit": "DriedFruit",
        "driedmushroom": "DriedFruit",
        "smokedfish": "SmokedFish",
        "bait": "SpecificBait",
        "honey": "Honey",
    }
    factories = {
        "wine": "Wine",
        "juice": "Juice",
        "jelly": "Jelly",
        "pickle": "Pickle",
        "pickles": "Pickle",
        "roe": "Roe",
        "agedroe": "AgedRoe",
        "driedfruit": "DriedFruit",
        "driedmushroom": "DriedMushroom",
        "smokedfish": "SmokedFish",
        "bait": "Bait",
        "honey": "Honey",
    }
    for item_id, states in machine_input_states.items():
        if item_id not in all_items:
            continue
        for state in states:
            if state["preserve"] is not None:
                machine_variants.setdefault(
                    (item_id, state["quality"], state["preserve"]),
                    dict(
                        price=state.get("basePrice", objects[item_id[3:]]["Price"]),
                        sourceRefs=state["sourceRefs"],
                        case=dict(
                            nativeFlavor=None,
                            inputItemId=state["preserve"],
                            inputPrice=objects[state["preserve"][3:]]["Price"],
                        ),
                        output={},
                    ),
                )
    for acquisition in acquisitions:
        flavor = acquisition["condition"].get("nativeFlavor")
        if not flavor:
            continue
        input_id = flavor["ingredientItemId"]
        output_id = flavor["outputItemId"]
        if input_id not in names:
            raise ValueError("Missing native shop flavor ingredient " + input_id)
        changed = native_flavored_object(
            objects[output_id[3:]],
            objects[input_id[3:]],
            flavor["flavorType"],
            ingredient_id=input_id,
            roe_base_price=objects["812"]["Price"],
        )
        quality = int(acquisition["condition"]["outputQualityId"])
        machine_variants.setdefault(
            (output_id, quality, input_id),
            dict(
                price=changed["Price"],
                sourceRefs=acquisition["sourceRefs"],
                case=dict(
                    nativeFlavor=flavor,
                    inputItemId=input_id,
                    inputPrice=objects[input_id[3:]]["Price"],
                ),
                output={},
            ),
        )

    def display_flavor(output_id, preserve, flavor_type, format_text):
        ingredient = names[preserve]
        base_name = names[output_id]
        if format_text:

            def localized(match):
                body = match[1]
                asset_key, _, argument = body.partition(" ")
                asset, _, key = asset_key.partition(":")
                return (
                    localizer.asset_label(asset, key).replace("{0}", argument)
                    if argument
                    else localizer.asset_label(asset, key)
                )

            title = re.sub(r"\[LocalizedText ([^\[\]]+)\]", localized, format_text)
            title = (
                localizer.resolve(title)
                .replace("%PRESERVED_DISPLAY_NAME_LOWERCASE", ingredient.lower())
                .replace("%PRESERVED_DISPLAY_NAME", ingredient)
            )
            return (
                title.replace("%DISPLAY_NAME_LOWERCASE", base_name.lower())
                .replace("%DISPLAY_NAME", base_name)
                .replace("{0}", ingredient)
            )
        if flavor_type in type_labels:
            prefix = type_labels[flavor_type]
            specific = prefix + "_Flavored_" + preserve + "_Name"
            key = (
                specific
                if specific in localizer.strings["Strings/Objects"]
                else prefix + "_Flavored_Name"
            )
            return (
                localizer.asset_label("Strings/Objects", key)
                .replace("{0}", ingredient)
                .replace("{1}", ingredient.lower())
            )
        return base_name + " · " + ingredient

    for (output_id, quality, preserve), source in sorted(
        machine_variants.items(), key=lambda value: str(value[0])
    ):
        if preserve is None or output_id not in all_items:
            continue
        record = all_items[output_id]
        base = objects[output_id[3:]]
        case = source["case"]
        native_flavor = case.get("nativeFlavor")
        flavor_type = (
            native_flavor["flavorType"]
            if native_flavor
            else native_types.get(output_id[3:], "machine")
        )
        input_id = native_flavor["ingredientItemId"] if native_flavor else preserve
        input_obj = dict(objects[input_id[3:]])
        if (
            native_flavor
            and input_id == case["inputItemId"]
            and case["inputPrice"] is not None
        ):
            input_obj["Price"] = case["inputPrice"]
        changed = (
            native_flavored_object(
                base,
                input_obj,
                flavor_type,
                ingredient_id=input_id,
                roe_base_price=objects["812"]["Price"],
            )
            if flavor_type != "machine"
            else dict(base)
        )
        if source["price"] is not None:
            changed["Price"] = source["price"]
        title = display_flavor(
            output_id, preserve, flavor_type, source["output"].get("ObjectDisplayName")
        )
        native_factory = flavor_type in factories
        rule_id = (
            "game.ObjectDataDefinition.CreateFlavored" + factories[flavor_type]
            if native_factory
            else "game.Object.OutputMachine"
        )
        rule_ref = (
            "evidence:game.object-data-definition#"
            if native_factory
            else "evidence:game.object#"
        ) + rule_id
        refs = [
            *source["sourceRefs"],
            ref("Data/Objects", output_id[3:]),
            ref("Data/Objects", preserve[3:]),
            rule_ref,
        ]
        if flavor_type in ("wine", "juice"):
            refs.append(ref("rules/native-flavors", rule_id))
        if flavor_type in type_labels:
            prefix = type_labels[flavor_type]
            default_key = prefix + "_Flavored_Name"
            specific_key = prefix + "_Flavored_" + preserve + "_Name"
            refs.extend(
                localizer.references(
                    "[LocalizedText Strings/Objects:" + default_key + "]"
                )
            )
            if specific_key in localizer.strings["Strings/Objects"]:
                refs.extend(
                    localizer.references(
                        "[LocalizedText Strings/Objects:" + specific_key + "]"
                    )
                )
        for token in re.findall(
            r"\[LocalizedText ([^\[\]]+)\]",
            source["output"].get("ObjectDisplayName") or "",
        ):
            refs.extend(
                localizer.references("[LocalizedText " + token.split(" ", 1)[0] + "]")
            )
        refs = list(dict.fromkeys(refs))
        facts = evaluate_item(
            output_id,
            changed,
            quality,
            buff_definitions=buffs,
            extension=extensions.get(output_id[3:]),
        )
        facts["salePrices"] = profession_prices(output_id, changed, quality)
        facts["priceInput"] = event_sale_input(output_id, changed, quality, event_rules)
        if record["priceSource"] == "fish":
            facts["price"] = None
            facts["salePrices"] = {
                mode: {"0": None, "1": None} for mode in facts["salePrices"]
            }
        if source["price"] is None:
            facts["price"] = None
            facts["salePrices"] = {
                mode: {"0": None, "1": None} for mode in facts["salePrices"]
            }
            facts["priceCases"] = source.get("priceCases", [])
        for effect in facts["buffs"]:
            definition = buffs.get(effect["id"], {})
            effect["label"] = (
                localizer.resolve(definition.get("DisplayName"))
                if effect["kind"] == "special"
                else title
            )
            effect["sourceRefs"] = refs
        label_actions(facts, output_id, refs)
        instance_description = {}
        if output_id in {
            "(O)DriedFruit",
            "(O)DriedMushrooms",
            "(O)SmokedFish",
        } and re.search(r"\{\d+\}", native_descriptions[output_id]):
            description = native_descriptions[output_id].replace("{0}", names[preserve])
            instance_description["description"] = (
                description
                if not re.search(r"\{\d+\}", description)
                else "原始来源未提供可用的具体口味说明。"
            )
        record["variants"].append(
            dict(
                id=identity(output_id, "game-flavor", flavor_type, preserve, quality),
                qualityId=str(quality),
                qualitySource=None
                if quality == 0
                else dict(
                    ruleId="game.Object.obtainable-quality",
                    qualityId=str(quality),
                    sourceRefs=refs,
                ),
                name=title,
                label=title
                + " · "
                + {0: "普通", 1: "银星", 2: "金星", 4: "铱星"}[quality],
                flavorType=flavor_type,
                contentPacks=sorted(
                    {
                        owners[output_id[3:]],
                        owners[preserve[3:]],
                        *case.get("contentPacks", []),
                    }
                ),
                preservedItemId=preserve,
                ingredientItemIds=[preserve],
                ruleId=rule_id,
                sourceRefs=refs,
                **instance_description,
                **(
                    {"isEdible": changed.get("Edibility", -300) > -300}
                    if output_id in detail_ids
                    else {}
                ),
                **facts,
            )
        )
    detail_records = [item for item in detail_records if item["variants"]]
    for recipe in recipes:
        recipe["variantIds"] = [
            variant["id"]
            for variant in item_index[recipe["outputItemId"]]["variants"]
            if variant.get("flavorType") == "emc"
            and variant.get("ruleId")
            in {row["id"] for row in flavor_rules if row["recipeId"] == recipe["id"]}
            or not variant.get("preservedItemId")
            and (
                variant["qualityId"] == "0"
                or variant["qualitySource"]
                and variant["qualitySource"]["ruleId"]
                == "game.CraftingPage.qi-seasoning"
            )
        ]
    for acquisition in acquisitions:
        if acquisition.get("variantIds"):
            continue
        record = item_index[acquisition["itemId"]]
        cases = acquisition["condition"].get("machineCases")
        if cases is not None:
            scopes = {
                (str(case["outputQualityId"]), case["outputPreserve"])
                for case in cases
                if case["outputQualityId"] is not None
            }
            acquisition["variantIds"] = [
                variant["id"]
                for variant in record["variants"]
                if (variant["qualityId"], variant.get("preservedItemId")) in scopes
            ]
        elif acquisition["condition"].get("nativeFlavor"):
            scope = acquisition["condition"]["nativeFlavor"]
            quality = acquisition["condition"]["outputQualityId"]
            acquisition["variantIds"] = [
                variant["id"]
                for variant in record["variants"]
                if variant["qualityId"] == quality
                and variant.get("preservedItemId") == scope["ingredientItemId"]
            ]
        else:
            qualities = acquisition["condition"].get("outputQualityIds") or [
                acquisition["condition"].get("outputQualityId", "0")
            ]
            acquisition["variantIds"] = [
                variant["id"]
                for variant in record["variants"]
                if not variant.get("flavorType") and variant["qualityId"] in qualities
            ]
        if not acquisition["variantIds"] and not cases:
            raise ValueError(
                "Acquisition has no supported native output variant: "
                + acquisition["id"]
            )
    attribute_keys = set().union(
        *(
            set(effect["attributes"])
            for item in [*item_records, *detail_records]
            for variant in item["variants"]
            for effect in variant["buffs"]
        )
    )
    icons = sources.get("icons")
    if icons is None:
        raise ValueError(
            "Current cooking evidence has no profile-specific native icons"
        )
    for item in item_records:
        icon = icons["items"][item["id"]]
        item["iconDataUrl"] = icon["dataUrl"]
        item["sourceRefs"] = list(
            dict.fromkeys(item["sourceRefs"] + icon["sourceRefs"])
        )
        for variant in item["variants"]:
            variant_icon = icons["variants"].get(variant["id"])
            if variant.get("flavorType") in {"wine", "juice"} and variant_icon is None:
                # Native quality changes the star/price, not the preserved
                # ingredient's captured color; reuse that same-flavor sprite.
                variant_icon = icons["variants"].get(
                    identity(
                        item["id"],
                        "game-flavor",
                        variant["flavorType"],
                        variant["preservedItemId"],
                        0,
                    )
                )
            variant["iconDataUrl"] = (
                variant_icon["dataUrl"] if variant_icon else icon["dataUrl"]
            )
            if variant_icon:
                variant["sourceRefs"] = list(
                    dict.fromkeys(variant["sourceRefs"] + variant_icon["sourceRefs"])
                )
    native_label_keys = dict(
        zip(
            (
                "FarmingLevel",
                "FishingLevel",
                "MiningLevel",
                "LuckLevel",
                "ForagingLevel",
                "MaxStamina",
                "MagneticRadius",
                "Defense",
                "Attack",
                "Speed",
            ),
            ("480", "483", "486", "489", "492", "495", "498", "501", "504", "507"),
        )
    )
    attribute_records = []
    emc = sources["translations"].get("selph.ExtraMachineConfig", {})
    for key in ATTRIBUTES:
        if key not in attribute_keys:
            continue
        if key in native_label_keys:
            title = localizer.asset_label(
                "Strings/StringsFromCSFiles", "Buff.cs." + native_label_keys[key]
            )
        elif key == "CombatLevel":
            title = localizer.asset_label("Strings/UI", "Character_combat")
        elif key + "Buff" in emc:
            title = emc[key + "Buff"].replace("{0}", "").strip()
        else:
            raise ValueError("Missing actual attribute translation: " + key)
        if key in native_label_keys:
            label_refs = localizer.references(
                "[LocalizedText Strings/StringsFromCSFiles:Buff.cs."
                + native_label_keys[key]
                + "]"
            )
        elif key == "CombatLevel":
            label_refs = localizer.references(
                "[LocalizedText Strings/UI:Character_combat]"
            )
        else:
            label_refs = [
                localizer.translation_refs[("selph.ExtraMachineConfig", key + "Buff")]
            ]
        if key.endswith("Multiplier"):
            unit = "ratio"
        elif key == "MagneticRadius":
            unit = "pixels"
        else:
            unit = "number"

        attribute_records.append(
            dict(
                id=key,
                label=title,
                unit=unit,
                sourceRefs=label_refs,
            )
        )
    used_packs = {item["contentPack"] for item in [*item_records, *detail_records]} | {
        owners[native] for native in objects
    }
    pack_labels = {
        "V": "原版",
        **{code: label for code, label in PACKS.values()},
        "OTHER": "其他 Mod",
    }
    for rule in event_rules.values():
        for entry in rule["consumption"]:
            target = next(
                item
                for item in [*item_records, *detail_records]
                if item["id"] == entry["itemId"]
            )
            candidates = [
                variant
                for variant in target["variants"]
                if variant.get("preservedItemId") is None
            ]
            if {variant["qualityId"] for variant in candidates} != {
                "0",
                "1",
                "2",
                "4",
            } or len(candidates) != 4:
                raise ValueError("Complete native plain wine quality family required")
            entry["variants"] = []
            for variant in candidates:
                active = evaluate_item(
                    entry["itemId"],
                    dict(
                        objects[entry["itemId"][3:]], Edibility=entry["activeEdibility"]
                    ),
                    int(variant["qualityId"]),
                    buff_definitions=buffs,
                    extension=extensions.get(entry["itemId"][3:]),
                )
                entry["variants"].append(
                    dict(
                        variantId=variant["id"],
                        qualityId=variant["qualityId"],
                        base={key: variant[key] for key in ("energy", "health")},
                        active={key: active[key] for key in ("energy", "health")},
                    )
                )
    detail_event_rules = detail_event_variants(
        sources,
        objects,
        [*item_records, *detail_records],
        machine_input_states,
        machine_variants,
    )
    item_facts = build_item_facts(
        sources,
        owners=owners,
        names=names,
        tags=tags,
        scene_objects=scene_objects,
        shop_dependencies=shop_dependencies(
            sources, owner_pack=owner_pack, expand=expand
        ),
        recipe_dependencies=crafting_dependencies(
            sources, owner_pack=owner_pack, expand=expand
        ),
    )
    # Display text follows the same native use facts as the detail. Authored
    # descriptions/HUD messages may state an obsolete number of grants.
    description_refs = {}
    recipe_books = {
        "(O)MadDog.HashtagBearFam_" + native: kind
        for native, kind in (
            ("TerenRecipes", "料理"),
            ("BearRecipes", "料理"),
            ("SondraRecipes", "料理"),
            ("GunnarRecipes", "药剂"),
        )
    }
    for record in item_facts["items"]:
        if record["id"] not in recipe_books:
            continue
        effect_id = identity(
            "native-item-use", record["id"], "spacechase0.SpaceCore_OnItemUsed"
        )
        effect = next(
            (effect for effect in record["effects"] if effect["id"] == effect_id), None
        )
        count = (
            next(
                (
                    fact["value"]
                    for fact in effect["facts"]
                    if fact["id"] == "recipe-count"
                ),
                None,
            )
            if effect
            else None
        )
        if type(count) is not int or count <= 0:
            raise ValueError("Native recipe-book grant count required: " + record["id"])
        descriptions[record["id"]] = (
            "阅读后学习"
            + str(count)
            + "份"
            + recipe_books[record["id"]]
            + "配方；使用后消耗1件。"
        )
        description_refs[record["id"]] = effect["sourceRefs"]
        for item in [*item_records, *detail_records]:
            if item["id"] == record["id"]:
                item["description"] = descriptions[record["id"]]
                item["searchText"] = names[record["id"]] + " " + item["description"]
                item["sourceRefs"] = list(
                    dict.fromkeys([*item["sourceRefs"], *effect["sourceRefs"]])
                )
    for record in item_facts["items"]:
        if record["scene"] is not None:
            original = scene_objects[record["id"]]
            scene_objects[record["id"]] = dict(
                original,
                appearance=record["scene"]["appearance"],
                sourceRefs=list(
                    dict.fromkeys(
                        [*original["sourceRefs"], *record["scene"]["sourceRefs"]]
                    )
                ),
            )
    return dict(
        itemFacts=item_facts,
        internalItems=sources["internalItems"],
        profile=profile,
        source=dict(sources["source"], scenarioId=profile),
        items=item_records,
        detailItems=detail_records,
        itemEventRules=event_rules,
        detailEventRules=detail_event_rules,
        ingredientItems=[
            dict(
                id=item_id,
                name=name,
                description=descriptions[item_id],
                contentPack=owners[item_id[3:]],
                nativeType=objects[item_id[3:]].get("Type"),
                nativeCategory=objects[item_id[3:]].get("Category"),
                sceneObject=scene_objects[item_id],
                sourceRefs=list(
                    dict.fromkeys(
                        [
                            ref("Data/Objects", item_id[3:]),
                            *localizer.references(
                                objects[item_id[3:]].get("Description")
                            ),
                            *description_refs.get(item_id, []),
                            *((scene_objects[item_id] or {}).get("sourceRefs", [])),
                        ]
                    )
                ),
            )
            for item_id, name in sorted(names.items())
        ],
        attributes=attribute_records,
        recipes=recipes,
        ingredientConditions=list(condition_records.values()),
        flavorRules=flavor_rules,
        unlocks=unlocks,
        acquisition=acquisitions,
        sources=[dict(id=code, label=pack_labels[code]) for code in sorted(used_packs)],
        kinds=[
            dict(id="food", label="食物"),
            dict(id="drink", label="饮品"),
            dict(id="medicine", label="药剂"),
        ],
        issues=issues,
        labels=dict(
            healthRegen=sources["translations"]
            .get("spacechase0.SpaceCore", {})
            .get("health-regen", ""),
            energyRegen=sources["translations"]
            .get("spacechase0.SpaceCore", {})
            .get("stamina-regen", ""),
            qualities={"0": "普通", "1": "银星", "2": "金星", "4": "铱星"},
        ),
    )


def build(source_root, profile, *, animals, crops, fish, ponds):
    """Public build boundary used by the existing scenario orchestrator."""
    sources = load(source_root, profile)
    return build_catalogue(
        sources,
        profile,
        animals=animals,
        machine_input_states=cooking_inputs.build_input_states(
            sources, crops=crops, fish=fish, animals=animals, ponds=ponds
        ),
    )
