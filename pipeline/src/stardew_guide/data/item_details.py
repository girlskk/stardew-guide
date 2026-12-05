"""Own facts for the already collected native objects.

Layer: evidence adaptation. Inputs are the explicit cooking source package,
native object metadata and native scene roles. It does not inspect a save or
the installed game and does not select objects by their use as an ingredient.
"""

from __future__ import annotations

import json
import re
import shlex

from stardew_guide.domain.cooking.rules import spawn_stack_bounds

from .cooking_acquisition import (
    condition_label,
    condition_progress_refs,
    flavored_query,
    passive_festival_names,
    progress_flag_labels,
    reward_items,
    shop_offer_identity,
    shop_offers,
)
from .cooking_localization import shop_display_name
from .cooking_sources import source_ref
from .semantic_evidence import read_semantic_text, semantic_source_ref


def _identity(*values):
    return json.dumps(values, ensure_ascii=False, separators=(",", ":"))


def _qid(value):
    return value if value.startswith("(O)") else "(O)" + value


def validate_stardrop_consumption(sources):
    """Guard the retained native branch; the domain itself reads no evidence."""
    evidence = sources["assets"]["rules/consumption"]
    game = [row for row in evidence["assemblies"] if row["id"] == "game"]
    if len(game) != 1 or game[0]["assemblyVersion"] != "1.6.15.24356":
        raise ValueError("Current native consumption assembly required")
    members = [
        row
        for row in game[0]["methods"]
        if row["declaringType"] == "StardewValley.Farmer"
        and row["name"] == "doneEating"
    ]
    if len(members) != 1:
        raise ValueError("One current native Farmer.doneEating member required")
    instructions = [row.split(": ", 1)[1] for row in members[0]["instructions"]]
    sequence = [
        "ldfld Netcode.NetInt StardewValley.Farmer::maxStamina",
        "dup",
        "callvirt T Netcode.NetFieldBase`2<System.Int32,Netcode.NetInt>::get_Value()",
        "ldc.i4.s 34",
        "add",
        (
            "callvirt System.Void "
            "Netcode.NetFieldBase`2<System.Int32,Netcode.NetInt>::set_Value(T)"
        ),
        "ldarg.0",
        "ldarg.0",
        "call System.Int32 StardewValley.Farmer::get_MaxStamina()",
        "conv.r4",
        "call System.Void StardewValley.Farmer::set_stamina(System.Single)",
    ]
    if 'ldstr "(O)434"' not in instructions or not any(
        instructions[index : index + len(sequence)] == sequence
        for index in range(len(instructions))
    ):
        raise ValueError(
            "Current native Stardrop maximum +34 and recovery-to-new-maximum required"
        )


TRIGGER_USE_ITEMS = (
    frozenset(
        {
            "MadDog.HashtagBearFam_" + native
            for native in (
                "TerenRecipes",
                "BearRecipes",
                "SondraRecipes",
                "GunnarRecipes",
                "Adventurer_Cache",
            )
        }
    )
    | frozenset({"Cornucopia_RecipeinaBottle", "Cornucopia_PaperHat"})
    | frozenset(
        {
            "Cornucopia_RecipeBook_" + native
            for native in (
                "Breakfast",
                "Dessert",
                "ComfortFood",
                "SnackFood",
                "Woodland",
                "Mountain",
                "InlandSea",
                "Delta",
                "Highland",
                "Archipelago",
                "Northern",
                "Savanna",
                "SweetSensations",
                "AroundTheWorld",
            )
        }
    )
)


def adventurer_cache_contents(sources, objects, trigger):
    """Read the four authored random grants, including both native potion cases.

    This finite adapter preserves the complete author conditions and candidate
    identities. It does not resolve Random, HasFlag or the collector's progress.
    """
    native = "MadDog.HashtagBearFam_Adventurer_Cache"
    trigger_id = "MadDog.Bearfam_AdventurerCacheOpened"
    matches, token_cases = [], []
    for source in sources["mods"]:
        if source["modId"] != "MadDog.HashtagBearFam" or not isinstance(
            source["data"], dict
        ):
            continue
        reference = source_ref(sources, "mod:" + source["path"].removeprefix("mods/"))
        for index, change in enumerate(source["data"].get("Changes", [])):
            if (
                change.get("Action") != "EditData"
                or change.get("Target") != "Data/TriggerActions"
            ):
                continue
            for row in (change.get("Entries") or {}).values():
                if isinstance(row, dict) and row.get("Id") == trigger_id:
                    if change.get("When") or change.get("TargetField"):
                        raise ValueError(
                            "Current unconditional native cache trigger declaration required"
                        )
                    matches.append((row, reference + "#Changes/" + str(index)))
        for index, token in enumerate(source["data"].get("DynamicTokens", [])):
            if token.get("Name") == "PotionTokenHere":
                choices = [value.strip() for value in token["Value"].split(",")]
                if not choices or any(
                    _qid(value)[3:] not in objects for value in choices
                ):
                    raise ValueError(
                        "Every authored cache potion must have a native object"
                    )
                token_cases.append(
                    dict(
                        when=token.get("When"),
                        itemIds=[_qid(value) for value in choices],
                        sourceRef=reference + "#DynamicTokens/" + str(index),
                    )
                )
    if len(matches) != 1 or [case["when"] for case in token_cases] != [
        None,
        {"HasFlag": "GunnarCopsDandelionStyle"},
    ]:
        raise ValueError(
            "Complete native cache trigger and both authored potion conditions required"
        )
    authored, trigger_ref = matches[0]
    if (
        trigger.get("Id") != trigger_id
        or trigger.get("Trigger") != authored.get("Trigger")
        or trigger.get("Condition") != "ITEM_ID Input (O)" + native
        or trigger.get("Condition") != authored.get("Condition")
        or trigger.get("Actions") != authored.get("Actions")
    ):
        raise ValueError(
            "Public cache actions must retain their complete native expressions"
        )
    groups = []
    patterns = {
        "{{Random: 286, 287, 288}}": "bombs",
        "{{Random: {{PotionTokenHere}}}}": "potions",
        "{{Random: 230, 196, 456, 207, 205, 235}}": "food",
        (
            "{{Random: 167, MadDog.HashtagBearFam_PumpkinJoja, "
            "MadDog.HashtagBearFam_PeachJoja, 184, 436}}"
        ): "provisions",
    }
    for command in authored["Actions"]:
        if not command.startswith("AddItem "):
            continue
        match = re.fullmatch(
            r"AddItem \(O\)(\{\{Random:.*\}\}) (\{\{Random:.*\}\}|[1-9]\d*)", command
        )
        if not match or match[1] not in patterns:
            raise ValueError(
                "Current four native adventurer-cache grant expressions required"
            )
        expression, amount = match.groups()
        rule_id = patterns[expression]
        if rule_id == "potions":
            cases = token_cases
        else:
            candidates = [
                value.strip() for value in expression[len("{{Random:") : -2].split(",")
            ]
            if any(_qid(value)[3:] not in objects for value in candidates):
                raise ValueError(
                    "Every native cache candidate must have an explicit object"
                )
            cases = [
                dict(
                    when=None,
                    itemIds=[_qid(value) for value in candidates],
                    sourceRef=trigger_ref,
                )
            ]
        amounts = (
            [int(value.strip()) for value in amount[len("{{Random:") : -2].split(",")]
            if amount.startswith("{{Random:")
            else [int(amount)]
        )
        if amounts != ([1, 2, 3] if rule_id == "bombs" else [1]):
            raise ValueError("Current native cache grant quantity pool required")
        groups.append(
            dict(
                id=_identity("native-item-use-grant", trigger_id, rule_id),
                ruleId=rule_id,
                cases=cases,
                quantities=amounts,
            )
        )
    if len(groups) != 4 or {group["ruleId"] for group in groups} != set(
        patterns.values()
    ):
        raise ValueError(
            "All four distinct native adventurer-cache grant groups required"
        )
    return dict(
        groups=groups,
        minCount=sum(min(group["quantities"]) for group in groups),
        maxCount=sum(max(group["quantities"]) for group in groups),
        sourceRefs=[trigger_ref, *[case["sourceRef"] for case in token_cases]],
    )


def trigger_item_uses(sources, objects):
    """Project bounded current item-use triggers, without a recipe/reward matrix."""
    if sources["profile"] == "vanilla":
        return []
    raw = sources["assets"]
    extensions = raw["spacechase0.SpaceCore/ObjectExtensionData"]
    triggers = raw["Data/TriggerActions"]
    if not isinstance(triggers, list):
        raise ValueError("Current native TriggerActions list required")
    result = []
    for native in sorted(TRIGGER_USE_ITEMS):
        if native not in objects:
            continue
        extension = extensions.get(native)
        if (
            not extension
            or extension.get("UseForTriggerAction") is not True
            or type(extension.get("ConsumeForTriggerAction")) is not bool
        ):
            raise ValueError("Current explicit item-use extension required: " + native)
        rows = []
        for row in triggers:
            if row["Trigger"] != "spacechase0.SpaceCore_OnItemUsed":
                continue
            clauses = [
                shlex.split(clause.strip())
                for clause in (row.get("Condition") or "").split(",")
            ]
            if any(
                len(clause) == 3
                and clause[:2] == ["ITEM_ID", "Input"]
                and _qid(clause[2]) == _qid(native)
                for clause in clauses
            ):
                rows.append(row)
        if not rows:
            raise ValueError("Current native item-use action required: " + native)
        actions = [command for row in rows for command in row.get("Actions") or []]
        recipe_ids = {
            tokens[2]
            for command in actions
            if command.startswith("MarkCookingRecipeKnown ")
            and (tokens := shlex.split(command))[:2]
            == ["MarkCookingRecipeKnown", "Current"]
        }
        if any(recipe not in raw["Data/CookingRecipes"] for recipe in recipe_ids):
            raise ValueError(
                "Item-use recipe grant has no current native recipe: " + native
            )
        facts = [
            (
                "use",
                "使用方式",
                "展开"
                if native == "Cornucopia_PaperHat"
                else "打开"
                if native.endswith("Adventurer_Cache")
                else "阅读"
                if recipe_ids
                else "使用",
                None,
            )
        ]
        paragraphs = []
        if recipe_ids:
            facts.append(
                (
                    "recipe-count",
                    "可学习的料理配方（项）"
                    if native != "MadDog.HashtagBearFam_GunnarRecipes"
                    else "可学习的药剂配方（项）",
                    len(recipe_ids),
                    None,
                )
            )
        if extension["ConsumeForTriggerAction"]:
            facts.append(("consumption", "物品消耗", "使用后消耗1件", None))
        elif native in {
            "Cornucopia_RecipeBook_SweetSensations",
            "Cornucopia_RecipeBook_AroundTheWorld",
        }:
            if not any("## RemoveItem (O)" + native in command for command in actions):
                raise ValueError(
                    "Current first-reading book removal required: " + native
                )
            facts.append(
                ("consumption", "物品消耗", "首次学习时消耗；已经学习后不再消耗", None)
            )
        elif native != "Cornucopia_PaperHat":
            facts.append(("consumption", "物品消耗", "阅读后保留", None))
        if native == "Cornucopia_RecipeinaBottle":
            if not any(
                shlex.split(command) == ["AddItem", native] for command in actions
            ):
                raise ValueError("Current completed bottle return required")
            paragraphs.append(
                "每次尝试学习一项尚未掌握的瓶中食谱；全部候选配方已掌握时会返还瓶子。"
            )
        elif native == "Cornucopia_PaperHat":
            required = {
                "RemoveItem (O)Cornucopia_PaperHat",
                "AddItem (O)Cornucopia_LostPage_Dessert",
                "AddItem (H)Cornucopia_CrumpledHat",
            }
            if not required.issubset(actions):
                raise ValueError("Current paper-hat conversion required")
            facts.extend(
                [
                    ("contents", "展开所得", "1张甜点食谱残页和1顶帽子", None),
                    ("consumption", "物品消耗", "展开后移除原物品", None),
                ]
            )
        elif native == "MadDog.HashtagBearFam_Adventurer_Cache":
            if len(rows) != 1:
                raise ValueError(
                    "One native adventurer-cache item-use trigger required"
                )
            contents = adventurer_cache_contents(sources, objects, rows[0])
            facts.append(
                (
                    "contents",
                    "内容",
                    "炸弹、药剂与食物等4组随机补给，共"
                    + str(contents["minCount"])
                    + "～"
                    + str(contents["maxCount"])
                    + "件",
                    None,
                )
            )
            paragraphs.extend(
                [
                    "各组补给独立随机抽取；药剂候选随相关剧情条件变化。",
                    "打开前应预留足够背包空间。",
                ]
            )
        refs = [
            source_ref(sources, "spacechase0.SpaceCore/ObjectExtensionData", native),
            *[source_ref(sources, "Data/TriggerActions", row["Id"]) for row in rows],
        ]
        if native == "MadDog.HashtagBearFam_Adventurer_Cache":
            refs.extend(contents["sourceRefs"])
        result.append(
            dict(native=native, facts=facts, paragraphs=paragraphs, sourceRefs=refs)
        )
    return result


def validate_festival_and_tea_uses(semantics, raw):
    """The retained native members prove these existing objects' own uses."""
    shops = raw["Data/Shops"]
    if not any(
        row.get("TradeItemId") in ("CalicoEgg", "(O)CalicoEgg")
        for row in shops.get("DesertFestival_EggShop", {}).get("Items") or []
    ):
        raise ValueError("Current native CalicoEgg festival trade currency required")
    fishing = semantics["game.fishing-rod"]
    if any(
        value not in fishing
        for value in (
            '!fromFishPond && Game1.IsSummer && whichFish.QualifiedItemId == "(O)138"',
            "Game1.dayOfMonth >= 20 && Game1.dayOfMonth <= 21",
            'ItemRegistry.Create("(O)TroutDerbyTag")',
        )
    ):
        raise ValueError(
            "Current native non-pond summer rainbow-trout tag rule required"
        )
    location = semantics["game.game-location"]
    if any(
        value not in location
        for value in (
            'case "TroutDerbyBooth_Rewards":',
            'Game1.player.Items.CountId("TroutDerbyTag") > 0',
            'Game1.player.Items.ReduceId("TroutDerbyTag", 1)',
        )
    ):
        raise ValueError("Current native one-tag festival exchange required")
    npc = semantics["game.npc-item-exchange"]
    if any(
        value not in npc
        for value in (
            "value.GiftsThisWeek < 2",
            '|| who.ActiveObject.QualifiedItemId == "(O)StardropTea"',
            'value.GiftsToday == 1 && who.ActiveObject.QualifiedItemId != "(O)StardropTea"',
            'receiveGift(who.ActiveObject, who, who.ActiveObject.QualifiedItemId != "(O)StardropTea")',
            "who.reduceActiveItemByOne()",
        )
    ):
        raise ValueError(
            "Current native StardropTea daily/weekly gift-limit exception required"
        )


def golden_key_context(sources):
    """Only the two current SVE rescue branches; no event/NPC catalogue."""
    native = "FlashShifter.StardewValleyExpandedCP_Golden_Key"
    result = []
    for source in sources["mods"]:
        if source["modId"] != "FlashShifter.StardewValleyExpandedCP":
            continue
        for index, change in enumerate(
            source["data"].get("Changes", [])
            if isinstance(source["data"], dict)
            else []
        ):
            if (
                change.get("Action") != "EditData"
                or str(change.get("Target", "")).replace("\\", "/").casefold()
                != "data/events/custom_highlandscavernprison"
            ):
                continue
            for key, script in (change.get("Entries") or {}).items():
                terms = key.split("/")
                if terms[0] != "55134259":
                    continue
                if (
                    change.get("When")
                    or change.get("TargetField")
                    or "i " + native not in terms
                    or "n HasDwarvishTranslationGuide" not in terms
                    or "e 55134261" not in terms
                    or not any(value in terms for value in ("e 55134260", "k 55134260"))
                    or "removeItem " + native not in script.split("/")
                    or "/changeLocation Custom_HighlandsCavernPrisonEvent/"
                    not in script
                    or "HighlandsDwarf" not in script.split("/")[2].split()
                ):
                    raise ValueError(
                        "Current native Golden Key rescue prerequisites/consumption required"
                    )
                result.append(
                    "public-data:modded:mod:"
                    + source["path"][5:]
                    + "#Changes/"
                    + str(index)
                    + "/Entries/"
                    + key
                )
    if len(result) != 2:
        raise ValueError("Two current native Golden Key rescue branches required")
    return result


def shop_dependencies(sources, *, owner_pack, expand):
    """Native providers of added shops/offers, shared by both source projections."""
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
            return _qid(item)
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
    """Native providers of recipes added by the supported content packs."""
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
    """A null auto-learning sentinel is not an initial recipe grant."""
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


def _teaching(value, known):
    """Read native crafting grant commands; native recipe keys are exact IDs."""

    def strings(raw):
        if isinstance(raw, str):
            yield raw
        elif isinstance(raw, dict):
            for child in raw.values():
                yield from strings(child)
        elif isinstance(raw, list):
            for child in raw:
                yield from strings(child)

    found = set()
    for text in strings(value):
        for match in re.finditer(r"%item\s+craftingRecipe\s+([^%]+)%%", text, re.I):
            if match[1].strip() in known:
                found.add(match[1].strip())
        for match in re.finditer(
            r"(?:MarkCraftingRecipeKnown\s+\S+\s+|(?:^|/)\s*(?:craftingRecipe|addCraftingRecipe)\s+)([^/\r\n]+)",
            text,
            re.I,
        ):
            token = match[1].strip()
            if token.strip('"') in known:
                found.add(token.strip('"'))
                continue
            try:
                parts = shlex.split(token)
            except ValueError:
                continue
            if parts and parts[0] in known:
                found.add(parts[0])
    return sorted(found)


def read_detail_assets(source_root, game_version, identities):
    """Read exact declared current raw context entries, without path discovery."""
    from .public_evidence import collection, evidence_ref, read_evidence_json

    package, manifest = collection(source_root, "entity-context")
    if (
        manifest.get("schemaVersion") != 1
        or manifest.get("packageId") != "entity-context"
        or game_version.replace(" build ", ".") != manifest.get("gameVersion")
    ):
        raise ValueError("Current explicit quest evidence package required")
    values, refs = {}, {}
    for identity in identities:
        entries = [entry for entry in manifest["entries"] if entry["id"] == identity]
        if len(
            entries
        ) != 1 or "pipeline/src/stardew_guide/data/item_details.py" not in entries[
            0
        ].get("consumers", []):
            raise ValueError(
                "Current explicit native quest evidence required: " + identity
            )
        path = (package / entries[0]["path"]).resolve()
        if not path.is_relative_to(package) or not path.is_file():
            raise ValueError("Missing/outside native quest evidence: " + identity)
        values[identity] = read_evidence_json(source_root, identity)
        refs[identity] = evidence_ref(source_root, identity)
    return values, refs


def read_quest_contexts(source_root, game_version):
    """Read the explicit original-game quest context, never a Mod/save replay."""
    values, refs = read_detail_assets(
        source_root,
        game_version,
        ("asset.game:Data/Quests", "asset.game:Data/Quests.zh-CN"),
    )
    original = values["asset.game:Data/Quests"]
    localized = values["asset.game:Data/Quests.zh-CN"]
    if set(original) != set(localized):
        raise ValueError("Native quest/localization identities differ")
    return [
        (
            identity,
            value.split("/"),
            localized[identity].split("/"),
            [ref + "#" + identity for ref in refs.values()],
        )
        for identity, value in original.items()
    ]


def quest_context_cases(sources, source_root):
    """The captured native quests plus the explicit supported SVE axe override."""
    base = read_quest_contexts(source_root, sources["source"]["gameVersion"])
    override = []
    if sources["profile"] == "modded":
        for source in sources["mods"]:
            if source["modId"] != "FlashShifter.StardewValleyExpandedCP":
                continue
            for index, change in enumerate(
                source["data"].get("Changes", [])
                if isinstance(source["data"], dict)
                else []
            ):
                if (
                    change.get("Action") != "EditData"
                    or change.get("Target") != "Data/Quests"
                    or "100" not in (change.get("Entries") or {})
                ):
                    continue
                value = change["Entries"]["100"]
                if (
                    change.get("When")
                    or not isinstance(value, str)
                    or value.split("/")[4] != "Robin (O)788 Forest 109 83"
                ):
                    raise ValueError(
                        "Current explicit SVE Robin quest context required"
                    )
                translated = sources["localizer"].resolve(value, mod_id=source["modId"])
                override.append(
                    (
                        "100:SVE",
                        value.split("/"),
                        translated.split("/"),
                        [
                            "public-data:modded:mod:"
                            + source["path"][5:]
                            + "#Changes/"
                            + str(index)
                            + "/Entries/100"
                        ],
                        dict(requires=["V", "SVE"], excludes=[]),
                    )
                )
        if len(override) != 1:
            raise ValueError("One current SVE Robin quest override required")
    return [
        (
            identity,
            original,
            localized,
            refs,
            dict(
                requires=["V"],
                excludes=["SVE"] if override and identity == "100" else [],
            ),
        )
        for identity, original, localized, refs in base
    ] + override


def mod_scene_appearances(sources):
    """Follow the captured SnS native definition/group/action/region chain."""
    assets = {}
    for source in sources["mods"] if sources["profile"] == "modded" else []:
        if source["modId"] != "DN.SnS":
            continue
        for index, change in enumerate(
            source["data"].get("Changes", [])
            if isinstance(source["data"], dict)
            else []
        ):
            target = change.get("Target")
            if (
                change.get("Action") != "EditData"
                or change.get("When")
                or change.get("TargetField")
                or target
                not in {
                    "spacechase0.SpaceCore/SpawnableDefinitions",
                    "spacechase0.SpaceCore/SpawningGroups",
                    "Data/TriggerActions",
                    "spacechase0.SpaceCore/Dungeons",
                }
            ):
                continue
            for key, value in (change.get("Entries") or {}).items():

                def expand(text):
                    return re.sub(r"\{\{modid\}\}", source["modId"], text, flags=re.I)

                native, entry = (
                    expand(key),
                    json.loads(expand(json.dumps(value, ensure_ascii=False))),
                )
                assets.setdefault(target, {})[native] = (
                    entry,
                    "public-data:modded:mod:"
                    + source["path"][5:]
                    + "#Changes/"
                    + str(index)
                    + "/Entries/"
                    + key,
                )
    group_id = "DN.SnS_DeepDarkSpawns_Common"
    groups = assets.get("spacechase0.SpaceCore/SpawningGroups", {})
    if group_id not in groups:
        return {}
    group, group_ref = groups[group_id]
    spawn_ids = {
        row["Value"]
        for batch in group.get("SpawnablesToSpawn") or []
        for row in batch.get("SpawnableIds") or []
    }
    action = "spacechase0.SpaceCore_TriggerSpawnGroup " + group_id + " Target"
    actions = {
        key: ref
        for key, (entry, ref) in assets.get("Data/TriggerActions", {}).items()
        if action in (entry.get("Actions") or [])
    }
    region_refs = []
    for dungeon, ref in assets.get("spacechase0.SpaceCore/Dungeons", {}).values():
        for region in (dungeon.get("Regions") or {}).values():
            for trigger in region.get("TriggerActionsOnEntry") or []:
                if trigger in actions:
                    region_refs.extend([ref, actions[trigger]])
    if not region_refs:
        return {}
    result = {}
    for identity, (definition, ref) in assets.get(
        "spacechase0.SpaceCore/SpawnableDefinitions", {}
    ).items():
        native = definition.get("MinableObjectId")
        if (
            identity in spawn_ids
            and definition.get("Type") == "Minable"
            and definition.get("MinableTool") == "Pickaxe"
            and native
        ):
            result[_qid(native)] = dict(
                appearance=dict(
                    methodIds=["spawn"],
                    coverage="known",
                    summary="深暗回廊的已收录分区在进入楼层时触发生成；本矿点是公共矿点组的随机候选，不保证每次进入都出现。",
                ),
                sourceRefs=list(dict.fromkeys([ref, group_ref, *region_refs])),
            )
    return result


def build(
    sources,
    *,
    owners,
    names,
    tags,
    scene_objects,
    shop_dependencies,
    recipe_dependencies,
):
    """Return facts for the existing native object set, without expanding it."""
    raw = sources["assets"]
    validate_stardrop_consumption(sources)
    objects = {
        native: value
        for native, value in raw["Data/Objects"].items()
        if _qid(native) in names
    }
    localizer = sources["localizer"]
    root = sources["sourceRoot"].parent
    semantic_ids = (
        "game.object",
        "game.fishing-rod",
        "game.bobber-bar",
        "game.game-location",
        "game.hoe-dirt",
        "game.utility",
        "game.cask",
        "game.mine-shaft",
        "game.volcano-resource-generation",
        "game.island-resource-generation",
        "game.forest-gold-pot",
        "game.npc-item-exchange",
        "game.desert-festival-fishing-quest",
        "game.event-item-context",
    )
    semantics = {key: read_semantic_text(root, key) for key in semantic_ids}
    semantic_refs = {key: semantic_source_ref(root, key) for key in semantic_ids}

    def sem(key, symbol):
        return semantic_refs[key] + "#" + symbol

    def ref(asset, key=""):
        return source_ref(sources, asset, key)

    records = {
        native: dict(
            id=_qid(native),
            contentPack=owners[native],
            baseSalePrice=(
                obj.get("Price")
                if type(obj.get("Price")) is int
                and obj["Price"] >= 0
                and obj.get("Type") != "Quest"
                and not scene_objects[_qid(native)]
                else None
            ),
            effects=[],
            crafting=[],
            shops=[],
            rewards=[],
            scene=None,
            sourceRefs=[ref("Data/Objects", native)],
        )
        for native, obj in objects.items()
    }

    def effect(
        native,
        rule,
        title,
        facts=(),
        paragraphs=(),
        *,
        evidence="game.object",
        symbol=None,
        item_refs=None,
    ):
        if native not in records:
            return
        row = dict(
            id=rule,
            title=title,
            facts=[
                dict(
                    id=key,
                    label=label,
                    value=value,
                    unit=unit,
                    itemId=(item_refs or {}).get(key),
                )
                for key, label, value, unit in facts
            ],
            paragraphs=list(paragraphs),
            sourceRefs=[sem(evidence, symbol or rule)],
            scope=dict(requires=[owners[native]], excludes=[]),
        )
        records[native]["effects"].append(row)
        return row

    # These constants are read from the retained native methods, not translated
    # descriptions. Guards fail if the captured rule has changed underneath.
    checks = {
        "game.fishing-rod": ["maxTackleUses = 20", "num2 *= 0.5f", '"(O)908"'],
        "game.bobber-bar": ["* 24", "bobberBarHeight += 12", "challengeBaitFishes = 3"],
        "game.hoe-dirt": ["return 0.33f;", "return 0.66f;", "return 3;"],
        "game.object": [
            "private void readBook(",
            "gainExperience(i, 20)",
            '"Book_PriceCatalogue"',
        ],
        "game.cask": ["GetDaysForQuality(GetNextQuality(heldObject.Value.Quality))"],
        "game.mine-shaft": [
            "private Object createLitterObject(",
            "getRandomGemRichStoneForThisLevel",
            "mineLevel > 50",
        ],
        "game.volcano-resource-generation": [
            "private Object createStone(",
            "private int chooseStoneTypeIndexOnly(",
            '"VolcanoGoldNode"',
        ],
        "game.island-resource-generation": [
            "public void digSiteUpdate(",
            '"(O)816"',
            'new Object("25", 1)',
        ],
        "game.forest-gold-pot": ["case 17:", "case 18:", '"(O)PotOfGold"'],
    }
    for key, fragments in checks.items():
        if any(fragment not in semantics[key] for fragment in fragments):
            raise ValueError("Current ordinary item semantic rule required: " + key)
    validate_festival_and_tea_uses(semantics, raw)
    row = effect(
        "CalicoEgg",
        "game.Shop.calico-egg-currency",
        "兑换用途",
        [("use", "使用场景", "沙漠节摊位兑换商品", None)],
        ["兑换时按商品标明的三花蛋数量消耗。"],
    )
    row["sourceRefs"] = [ref("Data/Shops", "DesertFestival_EggShop")]
    row = effect(
        "TroutDerbyTag",
        "game.FishingRod.trout-derby-tag",
        "获取与兑奖",
        [
            ("fish", "相关鱼类", names["(O)138"], None),
            ("period", "获取时间", "夏季20—21日", None),
            ("use", "使用地点", "鳟鱼大赛兑奖摊位", None),
            ("consumption", "每次兑奖消耗（枚）", 1, None),
        ],
        ["钓上该鱼时有机会获得；鱼塘捕获不适用。"],
        evidence="game.fishing-rod",
        symbol="doneHoldingFish",
        item_refs={"fish": "(O)138"},
    )
    row["sourceRefs"].append(
        sem("game.game-location", "answerDialogueAction:TroutDerbyBooth_Rewards")
    )
    effect(
        "StardropTea",
        "game.NPC.stardrop-tea-gift-limits",
        "赠礼作用",
        [
            (
                "gift-limit",
                "赠礼次数",
                "不受普通每日／每周赠礼次数限制，且不计入这两项次数",
                None,
            ),
            ("consumption", "每次赠送消耗（杯）", 1, None),
        ],
        ["仍需满足角色可接受礼物等其它条件。"],
        evidence="game.npc-item-exchange",
        symbol="tryToReceiveActiveObject:StardropTea",
    )
    for native, obj in objects.items():
        if obj.get("Category") == -21:
            multiplier = (
                0.375
                if native in {"774", "ChallengeBait"}
                else 0.33
                if native == "DeluxeBait"
                else 0.5
            )
            effect(
                native,
                "game.FishingRod.bait",
                "鱼饵作用",
                [
                    ("attachment", "装配位置", "支持鱼饵的鱼竿鱼饵槽", None),
                    (
                        "bite-time",
                        "原版咬钩等待时间",
                        multiplier * 100,
                        "percent-of-base",
                    ),
                ],
                [
                    "原版咬钩等待时间最低为0.5秒；具体等待时间还受钓鱼等级、首次抛竿和钓具影响。"
                ],
                evidence="game.fishing-rod",
                symbol="calculateTimeUntilFishingBite/CanUseBait",
            )
        if obj.get("Category") == -22:
            effect(
                native,
                "game.FishingRod.tackle",
                "钓具作用",
                [
                    ("attachment", "装配位置", "支持钓具的鱼竿钓具槽", None),
                    ("durability", "原版耐久上限", 20, "uses"),
                ],
                evidence="game.fishing-rod",
                symbol="maxTackleUses/CanUseTackle",
            )
        if obj.get("Category") in (-102, -103):
            book_facts = [("use", "使用方式", "阅读", None)]
            if native.startswith("SkillBook_") and native[-1:] in "01234":
                skill = localizer.asset_label(
                    "Strings/1_6_Strings", "SkillName_" + native[-1]
                )
                book_facts.append(("experience", skill + "经验", 250, "experience"))
            elif native == "PurpleBook":
                book_facts.append(
                    ("experience", "五项基础技能各获经验", 250, "experience")
                )
            elif native not in {"Book_PriceCatalogue", "Book_AnimalCatalogue"}:
                book_facts.append(
                    (
                        "first-reading",
                        "首次阅读",
                        "获得书籍能力"
                        if native != "Book_QueenOfSauce"
                        else "学习尚未掌握的酱料女皇料理配方",
                        None,
                    )
                )
                xp_tag = next(
                    (
                        tag
                        for tag in obj.get("ContextTags") or []
                        if tag.lower().startswith("book_xp_")
                    ),
                    None,
                )
                skill_labels = {
                    "farming": "耕种",
                    "fishing": "钓鱼",
                    "mining": "采矿",
                    "combat": "战斗",
                    "foraging": "采集",
                }
                skill = (
                    skill_labels.get(xp_tag.split("_", 2)[-1].lower())
                    if xp_tag
                    else None
                )
                book_facts.append(
                    (
                        "repeat-reading",
                        "重复阅读",
                        (skill + "经验 +100") if skill else "五项基础技能各获20经验",
                        None,
                    )
                )
            effect(
                native,
                "game.Object.readBook",
                "阅读资料",
                book_facts,
                evidence="game.object",
                symbol="readBook",
            )
    for use in trigger_item_uses(sources, objects):
        native = use["native"]
        records[native]["effects"].append(
            dict(
                id=_identity(
                    "native-item-use", _qid(native), "spacechase0.SpaceCore_OnItemUsed"
                ),
                title="使用作用",
                facts=[
                    dict(id=key, label=label, value=value, unit=unit, itemId=None)
                    for key, label, value, unit in use["facts"]
                ],
                paragraphs=use["paragraphs"],
                sourceRefs=use["sourceRefs"],
                scope=dict(requires=[owners[native]], excludes=[]),
            )
        )
    if (
        'base.QualifiedItemId == "(O)842"' not in semantics["game.object"]
        or "Game1.player.secretNotesSeen.Add(num)" not in semantics["game.object"]
    ):
        raise ValueError("Current native journal scrap reading required")
    effect(
        "842",
        "game.Object.journal-scrap",
        "阅读作用",
        [("use", "使用方式", "阅读", None)],
        [
            "解锁下一张尚未读过的姜岛日记残页，并记录到秘密纸条收藏；全部残页已经读过时不能继续使用。"
        ],
        symbol="performUseAction:842",
    )
    if (
        'heldObject.Value.QualifiedItemId == "(O)915"' not in semantics["game.object"]
        or "num++;" not in semantics["game.object"]
    ):
        raise ValueError("Current native pressure nozzle radius rule required")
    effect(
        "915",
        "game.Object.pressure-nozzle",
        "装配作用",
        [
            ("attachment", "装配位置", "洒水器", None),
            ("radius", "洒水半径增加", 1, "tiles"),
        ],
        symbol="GetModifiedRadiusForSprinkler",
    )
    for native in ("MysteryBox", "GoldenMysteryBox"):
        if native in objects:
            if (
                "geode_crusher_ignored" not in tags[_qid(native)]
                or 'Contains("MysteryBox")' not in semantics["game.utility"]
            ):
                raise ValueError(
                    "Current native mystery-box geode scope required: " + native
                )
            effect(
                native,
                "game.Utility.open-mystery-box:" + native,
                "开启方式",
                [
                    ("location", "开启地点", "铁匠铺，由克林特敲开", None),
                    ("method", "设备限制", "不能放入晶球破开器", None),
                ],
                ["敲开后获得对应神秘盒的随机奖励。"],
                evidence="game.utility",
                symbol="IsGeode/getTreasureFromGeode",
            )
    musk = raw["Data/Buffs"]["24"]
    if (
        'who.applyBuff("24")' not in semantics["game.object"]
        or musk["Duration"] != 600000
    ):
        raise ValueError("Current native MonsterMusk action and duration required")
    effect(
        "879",
        "game.Object.monster-musk",
        "喷洒作用",
        [
            ("use", "使用方式", "喷洒", None),
            ("effect", "作用", localizer.resolve(musk["Description"]), None),
            ("duration", "持续时间", musk["Duration"] / 1000, "seconds"),
        ],
        ["使用后消耗；活动、过场、游泳等不可使用状态下不能喷洒。"],
        symbol="MonsterMusk/performUseAction:879",
    )
    if "879" in records:
        records["879"]["effects"][-1]["sourceRefs"].append(ref("Data/Buffs", "24"))
    for native, amount in [("686", 5), ("687", 10)]:
        effect(
            native,
            "game.FishingRod.spinner",
            "旋式鱼饵效果",
            [("bite-upper", "原版咬钩时间随机上限减少", amount, "seconds")],
            evidence="game.fishing-rod",
            symbol="calculateTimeUntilFishingBite",
        )
    effect(
        "703",
        "game.FishingRod.magnet",
        "磁铁效果",
        [("treasure", "原版宝箱出现概率增加", 15, "percentage-points")],
        ["宝箱还需满足已捕获鱼类记录等条件，最终概率同时受运气、职业和其它钓具影响。"],
        evidence="game.fishing-rod",
        symbol="pullFishFromWater",
    )
    effect(
        "908",
        "game.GameLocation.magic-bait",
        "魔法鱼饵适用范围",
        [("ignore", "忽略的常规限制", "鱼类季节、时间与天气", None)],
        [
            "仍需符合该鱼的地点／鱼区、钓鱼等级、落钩位置、水深及其它未被忽略的条件；不会把所有鱼加入所有地点。"
        ],
        evidence="game.game-location",
        symbol="GetFishFromLocationData/GetFishFromFishData",
    )
    effect(
        "DeluxeBait",
        "game.BobberBar.deluxe-bait",
        "高级鱼饵效果",
        [("bar", "原版钓鱼条高度增加", 12, "pixels")],
        evidence="game.bobber-bar",
        symbol="BobberBar",
    )
    effect(
        "ChallengeBait",
        "game.BobberBar.challenge-bait",
        "挑战鱼饵效果",
        [("start", "起始可获鱼数量", 3, "items")],
        ["鱼离开捕获条时会损失一条；三条全部损失时本次捕获失败。"],
        evidence="game.bobber-bar",
        symbol="BobberBar/update",
    )
    effect(
        "SpecificBait",
        "game.GameLocation.specific-bait",
        "针对性鱼饵",
        [("flavor", "适用鱼类", "当前选择口味对应的鱼类", None)],
        ["只针对该鱼原有的可捕获条件，不绕过地点、季节、时间和天气限制。"],
        evidence="game.game-location",
        symbol="GetFishFromLocationData",
    )
    tackle = {
        "691": ("跟随效果", "较容易跟随移动较慢的鱼；效果仍受鱼的移动影响。"),
        "692": ("稳定效果", "减少捕获条触底时的反弹。"),
        "693": (
            "宝箱效果",
            "捕获条覆盖尚未捕获的宝箱时，即使鱼离开捕获条也不损失鱼的捕获进度；宝箱捕获完成后恢复通常规则。",
        ),
        "694": ("脱钩效果", "鱼离开捕获条时，捕获进度损失减慢；多个陷阱浮标收益递减。"),
        "856": (
            "稀有鱼效果",
            "改变适用稀有鱼规则的选择机会；不解除该鱼的地点和其它捕获条件。",
        ),
        "877": (
            "品质效果",
            "原版捕获品质提升一级，金星提升为铱星；新手鱼竿仍按自身品质规则处理。",
        ),
        "SonarBobber": ("识别效果", "在原版钓鱼小游戏中显示正在咬钩的鱼。"),
    }
    for native, (label, text) in tackle.items():
        effect(
            native,
            "game.fishing-tackle:" + native,
            "专有效果",
            [(native, label, text, None)],
            evidence="game.fishing-rod" if native == "856" else "game.bobber-bar",
            symbol="HasCuriosityLure" if native == "856" else "BobberBar/update/draw",
        )
    effect(
        "695",
        "game.BobberBar.cork-bobber",
        "软木塞浮标效果",
        [("bar", "每个浮标增加原版钓鱼条高度", 24, "pixels")],
        evidence="game.bobber-bar",
        symbol="BobberBar",
    )
    effect(
        "693",
        "game.FishingRod.treasure-hunter",
        "寻宝者概率",
        [("treasure", "每个钓具增加原版宝箱概率", 5, "percentage-points")],
        evidence="game.fishing-rod",
        symbol="pullFishFromWater",
    )
    for native, level in [("368", 1), ("369", 2), ("919", 3)]:
        effect(
            native,
            "game.HoeDirt.quality-fertilizer",
            "施肥效果",
            [("quality-level", "品质提升等级", level, "level")],
            [
                "提升作物品质判定；最终品质还取决于耕种等级等条件。"
                + ("需在作物发芽前施用。" if native in {"368", "369"} else ""),
                "同一块耕地不能叠加不同肥料。",
            ],
            evidence="game.hoe-dirt",
            symbol="GetFertilizerQualityBoostLevel/CheckApplyFertilizerRules",
        )
    for native, chance in [("370", 33), ("371", 66), ("920", 100)]:
        effect(
            native,
            "game.HoeDirt.retaining-soil",
            "施肥效果",
            [("retention", "隔夜保持湿润概率", chance, "percent")],
            ["同一块耕地不能叠加不同肥料。"],
            evidence="game.hoe-dirt",
            symbol="GetFertilizerWaterRetentionChance/CheckApplyFertilizerRules",
        )
    for native, boost in [("465", 10), ("466", 25), ("918", 33)]:
        effect(
            native,
            "game.HoeDirt.speed-fertilizer",
            "施肥效果",
            [("growth-speed", "生长速度加成", boost, "percent")],
            [
                "只改变首次成熟阶段，不缩短复收间隔；实际成熟天数按该作物阶段规则计算。同一块耕地不能叠加不同肥料。"
            ],
            evidence="game.hoe-dirt",
            symbol="GetFertilizerSpeedBoost/CheckApplyFertilizerRules",
        )
    effect(
        "805",
        "game.Object.tree-fertilizer",
        "施肥对象",
        [("target", "使用对象", "尚未成熟的普通树木", None)],
        ["用于树木，不作为农作物耕地肥料。具体树种的生长效果按对应树木规则处理。"],
        evidence="game.object",
        symbol="placementAction:805",
    )
    effect(
        "TreasureTotem",
        "game.Object.treasure-totem",
        "使用条件",
        [
            ("location", "地点", "室外", None),
            ("radius", "生成位置", "以玩家为中心约3格的环形区域", None),
        ],
        ["仅在可挖掘、未占用且满足遮挡等条件的地块生成古物点；不会保证生成固定数量。"],
        symbol="treasureTotem/performUseAction",
    )
    effect(
        "681",
        "game.Object.rain-totem",
        "使用条件",
        [("weather", "作用时间", "次日", None)],
        [
            "要求当前地点环境允许使用雨水图腾；节日与地点环境规则可能阻止或改变次日天气。"
        ],
        symbol="rainTotem",
    )
    for native, destination in [
        ("688", "农场"),
        ("689", "山区"),
        ("690", "海滩"),
        ("261", "沙漠"),
        ("886", "姜岛"),
    ]:
        effect(
            native,
            "game.Object.warp-totem:" + native,
            "传送作用",
            [("destination", "目的地", destination, None)],
            ["使用后消耗；活动、过场或其它不可操作状态下不能发动。"],
            symbol="performUseAction",
        )
    effect(
        "872",
        "game.Object.fairy-dust",
        "使用作用",
        [("target", "适用对象", "允许运用仙女粉且正在生产的设备", None)],
        [
            "使普通设备完成当前生产；用于陈酿桶时推进到下一个陈酿品质阶段，不会直接跳过全部阶段。"
        ],
        symbol="TryApplyFairyDust",
    )
    if "872" in records:
        records["872"]["effects"][-1]["sourceRefs"].append(
            sem("game.cask", "TryApplyFairyDust")
        )
    for native, radius in [("286", 3), ("287", 5), ("288", 7)]:
        effect(
            native,
            "game.Object.bomb:" + native,
            "使用作用",
            [("radius", "原版爆炸半径参数", radius, "tiles")],
            [
                "放置后引爆，可破坏适用地物并伤害范围内角色；实际破坏范围还受爆炸与地物规则限制。"
            ],
            symbol="placementAction",
        )
    effect(
        "Book_Bombs",
        "game.GameLocation.book-bombs",
        "能力效果",
        [("self-damage", "自身受到的炸弹伤害", 75, "percent-of-base")],
        evidence="game.game-location",
        symbol="explode",
    )
    effect(
        "102",
        "game.lost-book",
        "馆藏资料",
        [("role", "物品性质", "博物馆图书馆藏书", None)],
        ["挖掘获得的遗失之书用于补全图书馆藏书，与阅读以获得永久能力的书籍分开。"],
        symbol="getDescription",
    )
    # A compact own-acquisition summary, not a reverse drop/production matrix.
    mining_nodes = {
        "909": ["95"],
        "848": ["843", "844"],
        "719": ["25"],
        "535": ["75"],
        "536": ["76"],
        "537": ["77"],
        "881": ["816", "817"],
        "330": ["818"],
        "749": ["819"],
        "66": ["8"],
        "68": ["10"],
        "60": ["12"],
        "62": ["14"],
        "70": ["6"],
        "64": ["4"],
        "72": ["2"],
        "378": ["849", "751"],
        "380": ["850", "290"],
        "382": [
            "BasicCoalNode0",
            "BasicCoalNode1",
            "VolcanoCoalNode0",
            "VolcanoCoalNode1",
        ],
        "384": ["764", "VolcanoGoldNode"],
        "386": ["765"],
        "390": ["668", "670", "845", "846", "847"],
    }
    for native, nodes in mining_nodes.items():
        if native not in objects:
            continue
        known_nodes = [node for node in nodes if node in objects]
        if not known_nodes:
            continue
        node_label = (
            names[_qid(native)] + "矿点"
            if native
            in {
                "60",
                "62",
                "64",
                "66",
                "68",
                "70",
                "72",
                "378",
                "380",
                "382",
                "384",
                "386",
                "848",
                "909",
            }
            else "对应的原生石头节点"
        )
        effect(
            native,
            "game.GameLocation.breakStone",
            "开采获取",
            [("nodes", "开采对象", node_label, None)],
            [
                "用镐破坏对应矿点获得；节点出现地点与额外产量依该地点、等级和职业等规则决定。"
            ],
            evidence="game.game-location",
            symbol="breakStone",
        )
        records[native]["effects"][-1]["sourceRefs"].extend(
            ref("Data/Objects", node) for node in known_nodes
        )
    effect(
        "388",
        "game.Object.twig-wood",
        "清理获取",
        [("objects", "已证获取对象", "场景中的树枝", None)],
        ["用斧清理树枝或用爆炸破坏树枝可获得木材；不代表木材仅有这一种获取途径。"],
        symbol="performToolAction/onExplosion",
    )
    geode_sources = {}
    for native, obj in objects.items():
        for drop in obj.get("GeodeDrops") or []:
            output = drop.get("ItemId")
            if output and " " not in output and _qid(output) in names:
                geode_sources.setdefault(_qid(output), []).append(native)
    for item_id, geodes in geode_sources.items():
        effect(
            item_id[3:],
            "game.Utility.geode-candidates",
            "敲开晶球获取",
            [
                (
                    "geodes",
                    "已收录候选容器",
                    "、".join(names[_qid(native)] for native in dict.fromkeys(geodes)),
                    None,
                )
            ],
            ["敲开对应晶球时有机会获得；候选记录不等于保证产出或最终概率。"],
            evidence="game.utility",
            symbol="getTreasureFromGeode",
        )
    for native, obj in objects.items():
        spots = obj.get("ArtifactSpotChances") or {}
        if spots:
            labels = [
                localizer.resolve(
                    raw.get("Data/Locations", {}).get(location, {}).get("DisplayName")
                    or location
                )
                for location in spots
            ]
            effect(
                native,
                "game.Object.artifact-spot-candidates",
                "古物点获取",
                [("locations", "已收录候选地点", "、".join(labels), None)],
                [
                    "进入候选不保证挖出该物品；实际结果还受地点、顺序和其它挖掘规则影响。"
                ],
                evidence="game.game-location",
                symbol="digUpArtifactSpot",
            )

    npc_names = {
        key: localizer.resolve(value.get("DisplayName") or key)
        for key, value in raw.get("Data/Characters", {}).items()
    }
    for quest_id, original, localized, refs, scope in quest_context_cases(
        sources, root
    ):
        if (
            len(original) < 5
            or len(localized) < 5
            or original[0] not in {"LostItem", "SecretLostItem", "ItemDelivery"}
        ):
            continue
        target = original[4].split()
        if (
            len(target) < 2
            or not target[1].startswith("(O)")
            or target[1][3:] not in records
        ):
            continue
        native = target[1][3:]
        if objects[native].get("Type") != "Quest":
            continue
        facts = [
            ("quest", "任务", localized[1], None),
            ("recipient", "交付对象", npc_names.get(target[0], target[0]), None),
        ]
        if original[0] == "LostItem" and len(target) == 5:
            location = localizer.resolve(
                raw.get("Data/Locations", {}).get(target[2], {}).get("DisplayName")
                or target[2]
            )
            facts.extend(
                [
                    ("location", "接取任务后的取得地点", location, None),
                    (
                        "tile",
                        "原生地图坐标",
                        "X=" + target[3] + "，Y=" + target[4],
                        None,
                    ),
                ]
            )
        records[native]["effects"].append(
            dict(
                id="game.Quest:" + quest_id,
                title="任务资料",
                facts=[
                    dict(id=key, label=label, value=value, unit=unit, itemId=None)
                    for key, label, value, unit in facts
                ],
                paragraphs=[localized[3]],
                sourceRefs=refs,
                scope=scope,
            )
        )

    # These are the current object's own interactions. They neither enumerate
    # arbitrary uses nor replay a captured player's quest progress.
    npc_rule = semantics["game.npc-item-exchange"]
    if 'case "(O)71":' not in npc_rule or 'who.hasQuest("102")' not in npc_rule:
        raise ValueError("Current native O71 task consumer required")
    effect(
        "71",
        "game.NPC.trimmed-shorts",
        "任务交付",
        [
            ("recipient", "交付对象", npc_names["Lewis"], None),
            ("condition", "条件", "正在进行“镇长的短裤”任务", None),
        ],
        ["将这件物品交给刘易斯可以完成该任务；交付会消耗物品。"],
        evidence="game.npc-item-exchange",
        symbol="tryToReceiveActiveObject:71",
    )

    context_ids = (
        "detail.content.vanilla-item-exchange-dialogue",
        "detail.content.vanilla-event-item-context",
        "asset.game:Data/SpecialOrders",
        "asset.game:Strings/SpecialOrderStrings",
        "asset.game:Strings/SpecialOrderStrings.zh-CN",
    )
    contexts, context_refs = read_detail_assets(
        root, sources["source"]["gameVersion"], context_ids
    )
    dialogue_id = "detail.content.vanilla-item-exchange-dialogue"
    dialogue = contexts[dialogue_id]
    if (
        dialogue.get("schemaVersion") != 1
        or dialogue.get("gameVersion") != "1.6.15.24356"
    ):
        raise ValueError("Current native item exchange dialogue required")
    for native in ("864", "865", "866", "867", "868", "869"):
        matches = [
            row
            for row in dialogue["records"]
            if row["key"] == "accept_" + native and row["locale"] == "zh-CN"
        ]
        if len(matches) != 1:
            raise ValueError(
                "One current accepted quest item/NPC pair required: " + native
            )
        match = matches[0]
        output = "(O)" + str(int(native) + 1)
        if output not in names or match["npcId"] not in npc_names:
            raise ValueError("Current native exchange target required: " + native)
        row = effect(
            native,
            "game.NPC.pirate-wife:" + native,
            "任务交换",
            [
                ("quest", "所属任务", "海盗的妻子", None),
                ("recipient", "交换对象", npc_names[match["npcId"]], None),
                ("output", "换得物品", names[output], None),
            ],
            ["任务进行期间交付此物，对方接受后消耗该物品并交给你下一件交换物。"],
            evidence="game.npc-item-exchange",
            symbol="tryToReceiveActiveObject:130",
            item_refs={"output": output},
        )
        row["sourceRefs"].append(
            context_refs[dialogue_id] + "#" + match["asset"] + "/" + match["key"]
        )
    if (
        'who.ActiveObject?.QualifiedItemId == "(O)870"'
        not in semantics["game.island-resource-generation"]
    ):
        raise ValueError("Current native Birdie final exchange required")
    effect(
        "870",
        "game.IslandWest.pirate-locket",
        "任务交付",
        [
            ("quest", "所属任务", "海盗的妻子", None),
            ("recipient", "交付对象", npc_names["Birdie"], None),
            ("location", "交付地点", "姜岛西部", None),
        ],
        ["在任务进行期间将这件物品交还贝啼，触发完成剧情；交付会消耗物品。"],
        evidence="game.island-resource-generation",
        symbol="IslandWest.checkAction:870",
    )

    event_id = "detail.content.vanilla-event-item-context"
    event = contexts[event_id]
    if event.get("schemaVersion") != 1 or event.get("gameVersion") != "1.6.15.24356":
        raise ValueError("Current native event item context required")
    beach = [
        row
        for row in event["records"]
        if row["eventId"] == "13" and row["locale"] == "zh-CN"
    ]
    if (
        len(beach) != 1
        or "/playerControl haleyBeach/" not in beach[0]["script"]
        or 'ItemRegistry.Create<Object>("(O)742")'
        not in semantics["game.event-item-context"]
    ):
        raise ValueError("Current native Haley bracelet event pair required")
    row = effect(
        "742",
        "game.Event.haley-bracelet",
        "剧情交互",
        [
            ("location", "出现地点", "海莉的海滩手镯剧情", None),
            ("interaction", "交互", "找到手镯后返回海莉身边，继续剧情", None),
        ],
        ["这是该剧情流程中出现和移除的道具，不会由这段交互发放为普通背包赠礼物品。"],
        evidence="game.event-item-context",
        symbol="setUpPlayerControlSequence/receiveActionPress:haleyBeach",
    )
    row["sourceRefs"].append(
        context_refs[event_id] + "#" + beach[0]["asset"] + "/" + beach[0]["eventKey"]
    )

    if (
        not objects["791"].get("GeodeDrops")
        or "geode_crusher_ignored" not in tags["(O)791"]
    ):
        raise ValueError("Current native golden coconut opening scope required")
    effect(
        "791",
        "game.Utility.golden-coconut",
        "开启方式",
        [
            ("opening", "使用途径", "晶球敲开服务", None),
            ("device", "设备限制", "不能放入晶球粉碎机", None),
        ],
        ["按黄金椰子的专用产物规则判定开启结果。"],
        evidence="game.utility",
        symbol="IsGeode/getTreasureFromGeode",
    )

    if 'base.Name == "Pierre"' not in npc_rule or '"PierreStocklist"' not in npc_rule:
        raise ValueError("Current native Pierre stocklist recipient required")
    effect(
        "897",
        "game.NPC.pierre-stocklist",
        "交付作用",
        [
            ("recipient", "交付对象", npc_names["Pierre"], None),
            ("effect", "交付效果", "解锁皮埃尔的反季种子货品", None),
        ],
        ["农场尚未解锁该货品时交给皮埃尔；交付会消耗存货单，解锁记录对全体玩家生效。"],
        evidence="game.npc-item-exchange",
        symbol="tryToReceiveActiveObject:897",
    )

    festival_rule = semantics["game.desert-festival-fishing-quest"]
    if (
        'new ItemDeliveryQuest("Willy", "GoldenBobber"' not in festival_rule
        or 'ItemRegistry.Create("CalicoEgg", 30)' not in festival_rule
    ):
        raise ValueError("Current native golden bobber daily challenge required")
    row = effect(
        "GoldenBobber",
        "game.DesertFestival.golden-bobber",
        "当日挑战道具",
        [
            ("time", "适用日期", "沙漠节第3天", None),
            ("recipient", "交付对象", npc_names["Willy"], None),
            ("reward", "交付奖励", "30 × " + names["(O)CalicoEgg"], None),
        ],
        [
            "先接取威利当日的寻找黄金浮漂挑战；当日钓鱼宝箱在未持有此物时会给出浮漂。须在当天交还威利。"
        ],
        evidence="game.desert-festival-fishing-quest",
        symbol="answerDialogueAction/customQuestCompleteBehavior",
        item_refs={"reward": "(O)CalicoEgg"},
    )
    row["sourceRefs"].append(
        sem("game.fishing-rod", "openTreasureMenuEndFunction:GoldenBobber")
    )

    # Only the two already catalogued native order items are projected.
    orders_id = "asset.game:Data/SpecialOrders"
    strings_id = "asset.game:Strings/SpecialOrderStrings.zh-CN"
    orders, order_strings = contexts[orders_id], contexts[strings_id]

    def order_text(value):
        return re.sub(r"\[([^\[\]]+)\]", lambda match: order_strings[match[1]], value)

    for source in sources["mods"]:
        for change in (
            source["data"].get("Changes", [])
            if isinstance(source["data"], dict)
            else []
        ):
            if change.get("Target") == "Data/SpecialOrders" and (
                {"Wizard", "Wizard2"} & set(change.get("Entries") or {})
                or (change.get("TargetField") or [None])[0] in {"Wizard", "Wizard2"}
                or {"Wizard", "Wizard2"} & set(change.get("Fields") or {})
            ):
                # This captured optional-framework patch changes only end-of-order
                # removal. It does not change the purpose, recipient or rewards
                # projected here; do not claim that removal is universal.
                if (
                    change.get("TargetField") == ["Wizard2"]
                    and change.get("Entries") == {"ItemToRemoveOnEnd": None}
                    and change.get("When") == {"HasMod": "selph.ExtraMachineConfig"}
                ):
                    continue
                raise ValueError(
                    "Current supported order overrides need explicit scopes"
                )
    for native, order_id in [("875", "Wizard"), ("876", "Wizard2")]:
        order = orders[order_id]
        deliveries = [
            value for value in order["Objectives"] if value["Type"] == "Deliver"
        ]
        if order["ItemToRemoveOnEnd"] != native or len(deliveries) != 1:
            raise ValueError("Current native order item identity required: " + native)
        delivery = deliveries[0]
        accepted = delivery["Data"]["AcceptedContextTags"].split()
        if not all(tag in tags["(O)" + native] for tag in accepted):
            raise ValueError("Current native order item predicate required: " + native)
        reward = next(value for value in order["Rewards"] if value["Type"] == "Money")
        row = effect(
            native,
            "game.SpecialOrder:" + order_id,
            "特别订单用品",
            [
                ("order", "所属订单", order_text(order["Name"]), None),
                (
                    "recipient",
                    "交付对象",
                    npc_names[delivery["Data"]["TargetName"]],
                    None,
                ),
                ("count", "交付数量（份）", int(delivery["RequiredCount"]), None),
                ("money", "任务金币奖励（g）", int(reward["Data"]["Amount"]), None),
            ],
            [order_text(order["Text"]), "在对应特别订单期间用于收集和交付。"],
            evidence="game.npc-item-exchange",
            symbol="tryToReceiveActiveObject:specialOrders",
        )
        row["sourceRefs"].extend(
            [
                context_refs[orders_id] + "#" + order_id,
                context_refs[strings_id] + "#" + order["Name"][1:-1],
            ]
        )

    if sources["profile"] == "modded":
        key_context = golden_key_context(sources)
        row = effect(
            "FlashShifter.StardewValleyExpandedCP_Golden_Key",
            "sve.Event:55134259",
            "使用作用",
            [
                ("location", "使用地点", "高地洞穴的牢房", None),
                ("use", "作用", "营救被关押的高地矮人", None),
                (
                    "condition",
                    "条件",
                    "携带钥匙并已掌握矮人语；先触发持钥匙时的前置剧情",
                    None,
                ),
                ("consumption", "物品消耗", "营救剧情会消耗钥匙", None),
            ],
        )
        row["sourceRefs"] = key_context

        def authored(mod_id, target, identity):
            matches = []
            for source in sources["mods"]:
                if source["modId"] != mod_id:
                    continue
                for index, change in enumerate(
                    source["data"].get("Changes", [])
                    if isinstance(source["data"], dict)
                    else []
                ):
                    if (
                        change.get("Action") == "EditData"
                        and change.get("Target") == target
                        and identity in (change.get("Entries") or {})
                    ):
                        if change.get("When") or change.get("TargetField"):
                            raise ValueError(
                                "Explicit current authored context scope required: "
                                + identity
                            )
                        matches.append(
                            (
                                change["Entries"][identity],
                                "public-data:modded:mod:"
                                + source["path"][5:]
                                + "#Changes/"
                                + str(index)
                                + "/Entries/"
                                + identity,
                            )
                        )
            if len(matches) != 1:
                raise ValueError(
                    "One current authored native context required: " + identity
                )
            return matches[0]

        # SpaceCore's effective native object extension, rather than an earlier
        # overwritten patch, owns the actual NPC allow-list for these two items.
        extension_asset = "spacechase0.SpaceCore/ObjectExtensionData"
        for native, npc in [
            ("MadDog.HashtagBearFam_Teren_Book", "MadDog.HashtagBearFam.Teren"),
            (
                "MadDog.HashtagBearFam_KingoftheForest_Whiskey",
                "MadDog.HashtagBearFam.Sigurd",
            ),
        ]:
            extension = raw[extension_asset][native]
            if (
                extension.get("GiftableToNpcAllowList") != {npc: True}
                or npc not in npc_names
            ):
                raise ValueError(
                    "Current native specific gift target required: " + native
                )
            row = effect(
                native,
                "spacecore.ObjectExtensionData.gift-target:" + native,
                "指定交付对象",
                [("recipient", "可接受对象", npc_names[npc], None)],
                ["交给指定人物使用；其他人物不会接受这件物品。"],
            )
            row["sourceRefs"] = [
                ref(extension_asset, native),
                ref("Data/Characters", npc),
            ]

        native = "EastScarp_Tristan_Oversized_Woolly_Hat"
        tailor, tailor_ref = authored(
            "Lemurkat.EastScarp", "Data/TailoringRecipes", "Lemurkat.TristanWoollyHat"
        )
        hat, hat_ref = authored(
            "Lemurkat.EastScarp", "Data/Hats", "EastScarp_Tristan_Woolly_Hat"
        )
        if (
            tailor.get("FirstItemTags") != ["item_" + native]
            or tailor.get("SecondItemTags") != ["item_wool"]
            or tailor.get("CraftedItemId") != "(H)EastScarp_Tristan_Woolly_Hat"
            or tailor.get("SpendRightItem") is not True
            or "item_wool" not in tags["(O)440"]
        ):
            raise ValueError("Current explicit Tristan hat tailoring input required")
        result_name = localizer.resolve(hat, mod_id="Lemurkat.EastScarp").split("/")[5]
        row = effect(
            native,
            "eastscarp.Tailoring:Lemurkat.TristanWoollyHat",
            "缝纫改制",
            [
                ("material", "另一件材料", names["(O)440"], None),
                ("result", "改制结果", result_name, None),
            ],
            [
                "将这件大帽子与动物毛一起放入缝纫机，消耗右侧动物毛，改成可以佩戴的帽子。"
            ],
            item_refs={"material": "(O)440"},
        )
        row["sourceRefs"] = [tailor_ref, hat_ref, ref("Data/Objects", "440")]

        native = "EastScarp_Vintage_Ruby_Ring"
        quest, quest_ref = authored(
            "Lemurkat.EastScarpNPCs", "Data/Quests", "5787_VintageRubyRing"
        )
        trigger, trigger_ref = authored(
            "Lemurkat.EastScarpNPCs",
            "Data/TriggerActions",
            "EastScarp.VintageRubyRing.Rosa",
        )
        event, event_ref = authored(
            "Lemurkat.EastScarpNPCs",
            "Data/Events/EastScarp_VillageInn",
            "57874012/e 57874011/i EastScarp_Vintage_Ruby_Ring",
        )
        if (
            trigger.get("Trigger") != "LocationChanged"
            or trigger.get("Condition")
            != "PLAYER_HAS_ITEM Current "
            + native
            + ", !PLAYER_HAS_SEEN_EVENT Current 57874012"
            or trigger.get("Action") != "AddQuest 5787_VintageRubyRing"
            or "/removeQuest 5787_VintageRubyRing/" not in event
        ):
            raise ValueError("Current explicit Rosa ring quest context required")
        localized = localizer.resolve(quest, mod_id="Lemurkat.EastScarpNPCs").split("/")
        row = effect(
            native,
            "eastscarp.Quest:5787_VintageRubyRing",
            "剧情任务用途",
            [
                ("quest", "相关任务", localized[1], None),
                ("recipient", "展示对象", npc_names["Rosa"], None),
                ("location", "前往地点", "东斯卡普旅店", None),
            ],
            [localized[3] + "；持有戒指并完成前置剧情后，在旅店向罗莎展示。"],
        )
        row["sourceRefs"] = [quest_ref, trigger_ref, event_ref]
    mail = (
        raw.get("Data/mail.zh-CN", raw.get("Data/mail", {}))
        if sources["profile"] == "vanilla"
        else raw.get("Data/mail", {})
    )
    mail_titles = {
        key: value.split("[#]")[-1]
        for key, value in mail.items()
        if isinstance(value, str) and "[#]" in value
    }
    festival_names = passive_festival_names(sources)
    progress_names = progress_flag_labels(sources)

    def conditions(*queries, item_id=None):
        native_items = (
            {
                "Target": [
                    (
                        item_id,
                        dict(objects[item_id[3:]], ContextTags=sorted(tags[item_id])),
                    )
                ]
            }
            if item_id
            else None
        )
        return "；".join(
            dict.fromkeys(
                value
                for query in queries
                if query
                and (
                    value := condition_label(
                        query,
                        npc_names,
                        mail_titles,
                        names,
                        native_items=native_items,
                        festival_names=festival_names,
                        progress_names=progress_names,
                    )
                )
            )
        )

    selected = set(names)
    currency_labels = {
        "gold": "g",
        1: localizer.asset_label("Strings/StringsFromCSFiles", "FishingGame.cs.12013")
        .split("{0}")[-1]
        .strip(),
        2: "齐币",
        4: localizer.asset_label("Strings/Objects", "QiGem_Name"),
    }
    for shop_id, shop, row, item_id, price, query in shop_offers(
        raw.get("Data/Shops", {}), objects, selected, tags
    ):
        label, refs = shop_display_name(shop_id, shop, localizer, npc_names)
        trade_id = _qid(row["TradeItemId"]) if row.get("TradeItemId") else None
        flavor = flavored_query(query)
        currency = shop.get("Currency") or "gold"
        minimum, maximum = spawn_stack_bounds(
            row.get("MinStack", -1),
            row.get("MaxStack", -1),
            is_recipe=bool(row.get("IsRecipe")),
            original_stack=1,
        )
        offer = dict(
            id=_identity(*shop_offer_identity(shop_id, row, item_id, query)),
            shopId=shop_id,
            offerId=row.get("Id") or item_id,
            isRecipe=bool(row.get("IsRecipe")),
            label=label,
            price=price,
            currency=currency,
            currencyLabel=currency_labels[currency],
            tradeItemId=trade_id,
            tradeItemCount=row.get("TradeItemAmount") if trade_id else None,
            minCount=minimum,
            maxCount=maximum,
            stock=row.get("AvailableStock"),
            quality=max(0, row.get("Quality", -1)),
            preserve=flavor["ingredientItemId"] if flavor else None,
            supplyKind="random"
            if row.get("RandomItemId")
            or query.split()[0] in {"RANDOM_ITEMS", "rsv_choose_k"}
            else "conditional"
            if query.split()[0] == "ALL_ITEMS"
            else "fixed",
            condition=conditions(
                shop.get("Condition"),
                row.get("Condition"),
                row.get("PerItemCondition"),
                item_id=item_id,
            ),
            contentPacks=sorted(
                {
                    owners[item_id[3:]],
                    *([owners[trade_id[3:]]] if trade_id else []),
                    *shop_dependencies["shops"].get(shop_id, []),
                    *shop_dependencies["offers"].get(
                        (shop_id, str(row.get("Id") or item_id)), []
                    ),
                }
            ),
            sourceRefs=list(
                dict.fromkeys(
                    [
                        ref(
                            "Data/Shops", shop_id + "/" + str(row.get("Id") or item_id)
                        ),
                        *refs,
                        *[
                            source
                            for condition in (
                                shop.get("Condition"),
                                row.get("Condition"),
                                row.get("PerItemCondition"),
                            )
                            for source in condition_progress_refs(
                                condition, progress_names
                            )
                        ],
                    ]
                )
            ),
        )
        if offer["id"] not in {value["id"] for value in records[item_id[3:]]["shops"]}:
            records[item_id[3:]]["shops"].append(offer)

    recipes = raw.get("Data/CraftingRecipes", {})
    known = set(recipes)
    teaching = {}
    for asset, definitions in raw.items():
        if asset not in {"Data/mail", "Data/TriggerActions"} and not asset.startswith(
            "Data/Events/"
        ):
            continue
        values = (
            definitions.items()
            if isinstance(definitions, dict)
            else ((entry["Id"], entry) for entry in definitions)
        )
        for key, value in values:
            grants, rewards = _teaching(value, known), reward_items(value, selected)
            if not grants and not rewards:
                continue
            condition = (
                conditions(value.get("Condition")) if isinstance(value, dict) else ""
            )
            for recipe_id in grants:
                teaching.setdefault(recipe_id, []).append(
                    dict(
                        id=_identity(asset, key),
                        label=mail_titles.get(key)
                        or (
                            "信件教授" if asset == "Data/mail" else "剧情／触发动作教授"
                        ),
                        condition=condition,
                        sourceRefs=[ref(asset, key)],
                    )
                )
            for item_id, quantity_options in rewards:
                records[item_id[3:]]["rewards"].append(
                    dict(
                        id=_identity("item-reward", asset, key, item_id),
                        label="信件赠送"
                        if asset == "Data/mail"
                        else "剧情／触发动作赠送",
                        quantityOptions=list(quantity_options),
                        condition=condition,
                        contentPacks=[owners[item_id[3:]]],
                        sourceRefs=[ref(asset, key)],
                    )
                )
    for recipe_id, encoded in recipes.items():
        parts = encoded.split("/")
        if len(parts) < 4 or parts[3].lower() != "false":
            continue
        output = parts[2].split()
        item_id = _qid(output[0])
        if item_id not in selected:
            continue
        tokens = parts[0].split()
        if len(tokens) % 2:
            raise ValueError("Incomplete native own crafting ingredients: " + recipe_id)
        ingredients = []
        for index in range(0, len(tokens), 2):
            native, count = tokens[index], int(tokens[index + 1])
            if native.startswith("-"):
                category = int(native)
                candidates = (
                    [
                        _qid(key)
                        for key, obj in objects.items()
                        if obj.get("Category") == category
                    ]
                    if category != -777
                    else [
                        _qid(key)
                        for key in ("495", "496", "497", "498")
                        if key in objects
                    ]
                )
                label = (
                    "任意鱼类"
                    if category == -4
                    else "任意四季野生种子"
                    if category == -777
                    else "指定原生类别原料"
                )
            else:
                candidates, label = [_qid(native)], names[_qid(native)]
            ingredients.append(
                dict(
                    id=_identity("crafting-ingredient", recipe_id, native),
                    itemIds=sorted(candidates),
                    label=label,
                    count=count,
                )
            )
        refs = [ref("Data/CraftingRecipes", recipe_id)]
        learning = list(teaching.get(recipe_id, []))
        skill = crafting_learning(
            parts[4] if len(parts) > 4 else None, localizer=localizer
        )
        if skill:
            learning.insert(
                0,
                dict(
                    id=_identity("crafting-unlock", recipe_id),
                    label=skill,
                    condition="",
                    sourceRefs=refs,
                ),
            )
        records[item_id[3:]]["crafting"].append(
            dict(
                id=_identity("crafting", recipe_id, item_id),
                nativeRecipeId=recipe_id,
                outputCount=int(output[1]) if len(output) > 1 else 1,
                ingredients=ingredients,
                learning=learning,
                contentPacks=sorted(
                    {
                        owners[item_id[3:]],
                        *recipe_dependencies.get(recipe_id, []),
                        *(
                            owners[slot["itemIds"][0][3:]]
                            for slot in ingredients
                            if len(slot["itemIds"]) == 1
                        ),
                    }
                ),
                sourceRefs=refs,
            )
        )
    mod_appearances = mod_scene_appearances(sources)
    for native, record in records.items():
        scene = scene_objects[record["id"]]
        if scene:
            tools = {
                "stone-node": ("Pickaxe", "镐"),
                "weed": ("Scythe", "镰刀等可清理工具"),
                "twig": ("Axe", "斧"),
                "artifact-spot": ("Hoe", "锄头"),
                "seed-spot": ("Hoe", "锄头"),
            }
            tool = tools.get(scene["kind"])
            appearance, scene_refs = scene["appearance"], list(scene["sourceRefs"])
            weed_seasons = {
                "784": "春季",
                "674": "春季",
                "675": "春季",
                "785": "夏季",
                "676": "夏季",
                "677": "夏季",
                "786": "秋季",
                "678": "秋季",
                "679": "秋季",
            }
            if native in {"294", "295", "343", "450", *weed_seasons}:
                season = weed_seasons.get(native, "春、夏、秋季")
                appearance = dict(
                    methodIds=["spawn"],
                    coverage="known",
                    summary=season
                    + "可通过日常杂物生成／扩散出现；此分支不在海滩、沙漠和冬季运行，农场与姜岛西部受启用中的金钟限制。",
                )
                scene_refs.append(
                    sem("game.game-location", "spawnWeedsAndStones/getWeedForSeason")
                )
            elif native in {"GreenRainWeeds" + str(index) for index in range(8)}:
                appearance = dict(
                    methodIds=["spawn"],
                    coverage="known",
                    summary="绿雨期间可在符合地块条件的区域由杂物生成规则出现。",
                )
                scene_refs.append(sem("game.game-location", "spawnWeedsAndStones"))
            mine_appearance = {
                "2": "矿井51层以后有独立钻石矿点生成机会；更浅层的其它规则另计。",
                "4": "矿井宝石矿点生成分支；首次抵达矿底前从80层起进入该宝石候选。",
                "6": "矿井宝石矿点生成分支；首次抵达矿底前从40层起进入该宝石候选。",
                "8": "矿井宝石矿点生成分支；首次抵达矿底前的浅层也在候选中。",
                "10": "矿井宝石矿点生成分支；首次抵达矿底前的浅层也在候选中。",
                "12": "矿井宝石矿点生成分支；首次抵达矿底前从80层起进入该宝石候选。",
                "14": "矿井宝石矿点生成分支；首次抵达矿底前从40层起进入该宝石候选。",
                "44": "矿井与骷髅洞穴的稀有宝石矿点生成分支。",
                "46": "矿井101层之后以及骷髅洞穴的稀有神秘石生成分支。",
                "751": "普通矿井的浅层矿区可出现；矿石簇与骷髅洞穴也使用此铜矿点。",
                "290": "矿井40—79层矿区可出现；矿石簇与骷髅洞穴也可生成。",
                "764": "矿井80—120层矿区及骷髅洞穴可出现。",
                "765": "骷髅洞穴的矿石生成与矿石簇分支可出现，深度会影响生成机会。",
                "95": "矿井启用额外危险难度时，非5的倍数层可生成；不会保证每层出现。",
                "849": "危险矿井浅层矿区的铜矿点分支。",
                "850": "火山地牢的铁矿点生成分支。",
                "319": "普通矿井40—79层冰区可生成；危险矿井相应冰区也可出现。",
                "320": "普通矿井40—79层冰区可生成；危险矿井相应冰区也可出现。",
                "321": "普通矿井40—79层冰区可生成；危险矿井相应冰区也可出现。",
                "313": "矿井浅层区域的成片杂草分支，以及危险矿井40—69层相应分支可生成。",
                "314": "矿井浅层区域的成片杂草分支，以及危险矿井40—69层相应分支可生成。",
                "315": "矿井浅层区域的成片杂草分支，以及危险矿井40—69层相应分支可生成。",
                "316": "普通矿井80—120层矿区的成片杂草分支可生成。",
                "317": "普通矿井80—120层矿区的成片杂草分支可生成。",
                "318": "普通矿井80—120层矿区的成片杂草分支可生成。",
                "882": "危险矿井40—69层非黑暗区的特殊杂草分支可生成。",
                "883": "危险矿井40—69层非黑暗区的特殊杂草分支可生成。",
                "884": "危险矿井40—69层非黑暗区的特殊杂草分支可生成。",
                "BasicCoalNode0": "采石场矿洞的东侧区域可生成。",
                "BasicCoalNode1": "采石场矿洞的东侧区域可生成。",
                **{
                    key: "矿井浅层矿区以及相应的危险／黑暗区域普通石头生成分支。"
                    for key in ("32", "34", "36", "38", "40", "42")
                },
                **{
                    key: "普通矿井40—79层冰区的石头生成分支。"
                    for key in ("48", "50", "52", "54")
                },
                **{
                    key: "普通矿井80—120层矿区的石头生成分支。"
                    for key in ("56", "58", "760", "762")
                },
                **{
                    key: "矿井与采石场矿洞中，部分石头会以此普通节点生成。"
                    for key in ("668", "670")
                },
                **{
                    key: "沙漠节期间骷髅洞穴的矿石分支可生成。"
                    for key in (
                        "CalicoEggStone_0",
                        "CalicoEggStone_1",
                        "CalicoEggStone_2",
                    )
                },
            }
            if native in mine_appearance:
                appearance = dict(
                    methodIds=["spawn"],
                    coverage="known",
                    summary=mine_appearance[native],
                )
                scene_refs.append(
                    sem(
                        "game.mine-shaft",
                        "populateLevel/createLitterObject/getRandomGemRichStoneForThisLevel/getAppropriateOre/tryToAddAreaUniques",
                    )
                )
            volcano_nodes = {
                "843",
                "844",
                "845",
                "846",
                "847",
                "849",
                "850",
                "765",
                "819",
                "VolcanoGoldNode",
                "VolcanoCoalNode0",
                "VolcanoCoalNode1",
            }
            if native in volcano_nodes:
                volcano_text = (
                    "火山地牢按楼层布局、地块与原生矿点选择规则生成；不保证每层出现。"
                )
                appearance = dict(
                    methodIds=["spawn"],
                    coverage="known",
                    summary=(
                        appearance["summary"] + "；"
                        if appearance["coverage"] == "known"
                        else ""
                    )
                    + volcano_text,
                )
                scene_refs.append(
                    sem(
                        "game.volcano-resource-generation",
                        "GenerateEntities/createStone/chooseStoneTypeIndexOnly",
                    )
                )
            if native == "25":
                appearance = dict(
                    methodIds=["spawn"],
                    coverage="known",
                    summary="姜岛西部南岸的贻贝矿点区域按日常生成规则补充；区域已有矿点较多或随机落点不适合放置时不会新增，不保证每天出现。",
                )
                scene_refs.append(
                    sem(
                        "game.island-resource-generation",
                        "IslandWest.DayUpdate/spawnObjects",
                    )
                )
            elif native in {"816", "817", "818"}:
                appearance = dict(
                    methodIds=["spawn"],
                    coverage="known",
                    summary="姜岛北部挖掘场由每日更新尝试生成；受区域现有物件数量、可挖掘地块和空间限制，不保证每天出现。",
                )
                scene_refs.append(
                    sem(
                        "game.island-resource-generation",
                        "IslandNorth.DayUpdate/digSiteUpdate/isTileOpenForDigSiteStone",
                    )
                )
            elif native == "PotOfGold":
                appearance = dict(
                    methodIds=["spawn"],
                    coverage="known",
                    summary="每年春季17日在煤矿森林瀑布附近尝试生成；原版地图位置为X=52、Y=98，地块被占用时不会覆盖。春季18日会移除仍留在该位置的金币罐。",
                )
                scene_refs.append(sem("game.forest-gold-pot", "Forest.DayUpdate"))
            if record["id"] in mod_appearances:
                appearance = mod_appearances[record["id"]]["appearance"]
                scene_refs.extend(mod_appearances[record["id"]]["sourceRefs"])
            record["scene"] = dict(
                toolIds=[tool[0]] if tool else [],
                toolLabel=tool[1] if tool else None,
                interaction=scene["brief"],
                appearance=appearance,
                sourceRefs=list(dict.fromkeys(scene_refs)),
            )
    return {"items": list(records.values())}
