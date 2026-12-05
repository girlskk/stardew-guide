"""Project sourced combat facts into the independent mobile catalogue."""

from __future__ import annotations

import json
from collections import defaultdict
from math import prod

STAT_KEYS = (
    "health",
    "damage",
    "defense",
    "speed",
    "experience",
    "missChance",
    "jitteriness",
)
MINE_AREA = "StardewValley.Locations.MineShaft:getMineArea:"
SKULL_CAVERN = MINE_AREA + "121"
QUARRY_MINE = MINE_AREA + "77377"
MINE_GENERATION = ":getMonsterForThisLevel"
VOLCANO_GENERATION = "StardewValley.Locations.VolcanoDungeon:generateContents"
WOODS_GENERATION = "Woods:StardewValley.Locations.Woods:native-spawns"
BUGLAND_GENERATION = "BugLand:StardewValley.Locations.BugLand:native-spawns"
ISLAND_SECRET_GENERATION = (
    "IslandSecret:StardewValley.Locations.IslandSecret:native-spawns"
)
FARM_GENERATION = "Farm:StardewValley.Farm:native-spawns"
GAME_LOCATION_SOURCE = "combat.rules.semantic.GameLocation.Combat"
FARM_ANIMAL_SOURCE = "combat.rules.semantic.FarmAnimal.Combat"
FTM_POST_SPAWN_SETTINGS = {
    "HP",
    "Damage",
    "Defense",
    "EXP",
    "DodgeChance",
    "Sprite",
    "Color",
    "Loot",
    "ExtraLoot",
    "SeesPlayersAtSpawn",
    "StunImmunity",
    "InstantKillImmunity",
    "RangedAttacks",
    "Segments",
    "SightRange",
}
ENGLISH_NAMES = {
    "Dust Spirit": "Dust Sprite",
    "Skeleton:StardewValley.Monsters.Skeleton:isMage:true": "Skeleton Mage",
    "Bat:StardewValley.Monsters.Bat:mineLevel:-666": "Cursed Doll",
}
VARIANT_BEHAVIOR = {
    ("SeesPlayersAtSpawn", True): "生成时会立即发现玩家。",
    ("RangedAttacks", False): "该变体不会使用远程攻击。",
    ("StunImmunity", True): "免疫昏迷效果。",
    ("InstantKillImmunity", True): "免疫直接击杀效果。",
}


# Scoped to these native generation branches. An enemy can have further routes in other rules.
MINE_SPAWN_NOTES = {
    (MINE_AREA + "0", "Duggy"): (1, 30, "藏在可挖掘的地面下。"),
    (MINE_AREA + "0", "Rock Crab"): (
        1,
        30,
        "在前面的生成分支未选中其他怪物时，有机会出现。",
    ),
    (MINE_AREA + "0", "Carbon Ghost"): (31, 39, "只在危险矿井的这一段出现。"),
    (MINE_AREA + "40", "Ghost"): (
        51,
        79,
        "普通矿井。远离入口的有效地块可以出现，每层至多生成一只幽灵。",
    ),
    (MINE_AREA + "40", "Putrid Ghost"): (
        51,
        79,
        "危险矿井。在普通幽灵对应的位置出现，每层至多生成一只幽灵。",
    ),
    (MINE_AREA + "40", "Skeleton"): (70, 79, "70层起进入骷髅生成分支。"),
    (MINE_AREA + "40", "Skeleton:StardewValley.Monsters.Skeleton:isMage:true"): (
        70,
        79,
        "危险矿井70层起，进入骷髅分支时可能出现骷髅法师。",
    ),
    (MINE_AREA + "40", "Haunted Skull"): (
        70,
        79,
        "危险矿井70层起，可能在骷髅分支中出现。",
    ),
    (MINE_AREA + "80", "Squid Kid"): (
        90,
        119,
        "90层起，在远离入口且上方无障碍物的位置尝试生成。",
    ),
    (MINE_AREA + "80", "Shadow Sniper"): (80, 119, "只在危险矿井出现。"),
    (SKULL_CAVERN, "Mummy"): (
        1,
        None,
        "洞穴的木乃伊地图。沙漠节激活对应雕像效果时，木乃伊会变强。",
    ),
    (SKULL_CAVERN, "Carbon Ghost"): (1, None, "木乃伊地图中远离入口的位置可能出现。"),
    (SKULL_CAVERN, "Serpent"): (
        1,
        None,
        "普通模式。可以在楼层生成时出现，也会从地图边缘飞来。",
    ),
    (SKULL_CAVERN, "Royal Serpent"): (1, None, "危险模式中，取代普通飞蛇。"),
    (SKULL_CAVERN, "Pepper Rex"): (
        6,
        None,
        "恐龙层会集中出现。从第6层起，其他楼层的有效位置也可能生成。",
    ),
    (SKULL_CAVERN, "Iridium Crab"): (
        26,
        None,
        "第26层起，前面的怪物生成分支未选中时才会尝试。",
    ),
    (SKULL_CAVERN, "Iridium Bat"): (
        51,
        None,
        "第51层起，可随楼层生成，也会从地图边缘飞来。",
    ),
    (SKULL_CAVERN, "Squid Kid"): (
        1,
        None,
        "危险模式。位于远离入口且上方无障碍物的地块。",
    ),
}

VOLCANO_SPAWN_NOTES = {
    "Magma Duggy": "在非蘑菇层的可生成沙地中出现。",
    "False Magma Cap": "在蘑菇层的可生成地块出现，外形像熔岩菇。",
    "Magma Sprite": "在非蘑菇层远离入口和出口的可生成地块出现。第6层起，这一分支也可能生成熔岩火花。",
    "Magma Sparker": "第6层起，非蘑菇层的飞行怪生成分支可选中熔岩火花。",
    "Lava Lurk": "专用生成点附近需要有适合的岩浆位置。",
    "Hot Head": "在专用生成点出现，熔岩潜伏者未生成时才会尝试这一分支。",
    "Tiger Slime": "专用生成点未生成熔岩潜伏者或炽热头时，可以生成老虎史莱姆。",
    "Spiker": "从地图为尖刺怪设置的专用标记生成。",
}

DEFAULT_DESCRIPTION = (
    "以下为怪物的基础属性；危险模式、矿井进度或特定生成条件可能改变实际数值。"
)


def native_key(*parts):
    return json.dumps(parts, ensure_ascii=False, separators=(",", ":"))


def required_packs(*rows):
    return sorted(
        {
            key
            for row in rows
            for key in (row.get("pack"), *row.get("requires", ()))
            if key and key != "V"
        }
    )


def refs(*sources):
    return list(dict.fromkeys(reference for source in sources for reference in source))


def combine(*values):
    return "\n".join(
        dict.fromkeys(value.strip() for value in values if value and value.strip())
    )


def index_by_monster(rows):
    linked = defaultdict(list)
    for row in rows:
        for monster_id in dict.fromkeys(row["monsterIds"]):
            linked[monster_id].append(row)
    return linked


def player_floor_range(levels, location_ids):
    if levels is None or QUARRY_MINE in location_ids:
        return None
    if SKULL_CAVERN in location_ids and len(location_ids) > 1:
        return None
    offset = 120 if location_ids == [SKULL_CAVERN] else 0
    return {
        key: None if levels[key] is None else levels[key] - offset
        for key in ("min", "max")
    }


def chance_profile(profile):
    rule = profile.get("ruleKind")
    if rule == "volcano-container-sentry":
        primary = profile["primaryChance"]
        return primary * profile["lootChance"] / profile["outcomeCount"] + (
            1 - primary
        ) * (1 - profile["fallbackLootChance"])
    if rule is not None:
        raise ValueError(f"Unknown native spawn probability rule: {rule}")
    return prod(profile["factors"])


def spawn_cases(spawn, monster_id):
    facts = spawn["probabilityFacts"]
    kind = facts["kind"]
    if kind == "weighted-pool":
        total = sum(row["weight"] for row in facts["pool"])
        matching = sum(
            row["weight"] for row in facts["pool"] if row["monsterId"] == monster_id
        )
        return [(None, "", matching / total)]
    if kind == "chance-profiles":
        matches = [
            (row["scopeId"], row["noteText"], chance_profile(row))
            for row in facts["profiles"]
            if monster_id in row["monsterIds"]
        ]
        if matches:
            return matches
    elif kind != "not-fixed":
        raise ValueError(f"Unknown native spawn probability kind: {kind}")
    return [(None, "", None)]


def variant_description(settings):
    notes = [
        note
        for (key, value), note in VARIANT_BEHAVIOR.items()
        if settings.get(key) is value
    ]
    if "Sprite" in settings or "Color" in settings:
        notes.append("具有该区域特有的外观。")
    if "Segments" in settings:
        notes.append(f"尾部有 {settings['Segments']} 节。")
    if "SightRange" in settings:
        notes.append(f"在 {settings['SightRange']} 格范围内发现玩家。")
    return "".join(notes)


def authored_condition(spawn):
    conditions = spawn.get("conditions")
    if conditions is not None and all(
        value in (None, "", [], {}) for value in conditions.values()
    ):
        return ""
    return spawn["conditionText"]


def spawn_variants(spawn, location, monster, seen):
    for index, choice in enumerate(spawn["choices"]):
        if choice["monsterId"] != monster["id"]:
            continue
        stats = {
            key: value
            for key, value in (choice.get("stats") or {}).items()
            if value != monster["stats"].get(key)
        }
        settings = choice.get("settings") or {}
        text = variant_description(settings)
        if not stats and not text:
            continue
        dependencies = required_packs(spawn, location, choice)
        # Candidate selection weights and Loot are represented on their own sections.
        # Identical regional combat settings can share an attribute description.
        signature = json.dumps(
            [
                location["id"],
                dependencies,
                spawn.get("conditions"),
                {
                    key: value
                    for key, value in settings.items()
                    if key not in {"SpawnWeight", "Loot", "ExtraLoot"}
                },
                stats,
            ],
            sort_keys=True,
            separators=(",", ":"),
        )
        if signature in seen:
            continue
        seen.add(signature)
        yield dict(
            id=native_key(spawn["id"], location["id"], "choice", index),
            requires=dependencies,
            condition=combine(location["name"], authored_condition(spawn)),
            text=text,
            stats=stats,
            sourceRefs=spawn["sourceRefs"],
        )


def spawn_display(spawn, location, monster_id, case_id, case_condition, probability):
    facts = spawn["probabilityFacts"]
    location_id = location["id"]
    spawn_id = spawn["id"]
    display = dict(
        floorRange=player_floor_range(location["floorRange"], [location_id]),
        condition=combine(case_condition, authored_condition(spawn)),
        timing=spawn["timingText"],
        quantity=spawn["countText"],
        method=spawn["methodText"],
        probability=probability,
        probabilityNote=facts["noteText"],
    )
    additional_refs = []
    if spawn_id == location_id + MINE_GENERATION:
        rule = MINE_SPAWN_NOTES.get((location_id, monster_id))
        if rule:
            minimum, maximum, condition = rule
            display.update(
                floorRange=dict(min=minimum, max=maximum), condition=condition
            )
    elif spawn_id == VOLCANO_GENERATION:
        note = VOLCANO_SPAWN_NOTES.get(monster_id)
        if note:
            display["condition"] = note
    elif spawn_id == WOODS_GENERATION and case_id:
        display["condition"] = case_condition + "，仅在可放置怪物的位置生成。"
    elif spawn_id == BUGLAND_GENERATION:
        if monster_id == "Grub":
            display.update(
                condition="仅在指定标记地块可用、该地点的怪物少于50只时尝试。",
                timing="每天首次进入时",
                method="标记地块每日生成",
                quantity="每个合格地块生成1只",
            )
        elif monster_id == "Fly":
            display.update(
                condition="玩家位于突变虫穴时，强化苍蝇可在随机地块出现。",
                timing="每10游戏分钟",
                method="在场定时生成",
                quantity="触发时生成1只",
                probability=0.2,
                probabilityNote="每次定时判定的触发率。",
            )
            additional_refs.append(GAME_LOCATION_SOURCE)
    elif spawn_id == ISLAND_SECRET_GENERATION:
        if monster_id == "Tiger Slime":
            display.update(
                condition="在该区域的两个固定点出现。",
                quantity="2只",
                method="固定点生成",
            )
        elif monster_id == "Sludge":
            display.update(
                condition="仅在该区域指定范围内的可用位置出现。",
                quantity="尝试5个随机位置",
                method="指定区域随机生成",
            )
    elif spawn_id == FARM_GENERATION and monster_id == "Truffle Crab":
        display.update(
            condition="猪挖出松露时，有机会变成松露蟹。附近需要有怪物可用的位置。",
            timing="猪挖出松露时",
            method="挖出松露触发",
            quantity="触发后生成1只",
            probability=0.002,
            probabilityNote="每次挖出松露的触发率，生成还需要可用位置。",
        )
        additional_refs.append(FARM_ANIMAL_SOURCE)
    return display, additional_refs


def regional_spawn_signature(spawn, row, area_inputs):
    facts = spawn["probabilityFacts"]
    if area_inputs is None or facts["kind"] != "weighted-pool":
        return None
    # Candidate eligibility and weights affect appearance. Stats, visuals and loot
    # apply after selection and retain their independent records.
    choices = [
        (
            choice["monsterId"],
            choice["nativeType"],
            choice["weight"],
            {
                key: value
                for key, value in choice["settings"].items()
                if key not in FTM_POST_SPAWN_SETTINGS
            },
        )
        for choice in spawn["choices"]
    ]
    return json.dumps(
        [row["locationId"], row["requires"], row["floorRange"], area_inputs, choices],
        sort_keys=True,
        ensure_ascii=False,
        separators=(",", ":"),
    )


def project_spawns(spawns, locations, monster, regional_inputs):
    projected = []
    variants = []
    seen_variants = set()
    regional_rows = {}
    for spawn in spawns:
        facts = spawn["probabilityFacts"]
        area_inputs = regional_inputs.get(spawn["id"])
        for location_id in dict.fromkeys(spawn["locationIds"]):
            location = locations[location_id]
            variants.extend(spawn_variants(spawn, location, monster, seen_variants))
            base_entry = location.get("vanilla", location)["entryText"]
            entry_override = None
            if location["entryText"] != base_entry:
                dependencies = location.get("modifiedBy")
                if not dependencies:
                    raise ValueError(
                        f"Unscoped combat entry override for {location_id}"
                    )
                entry_override = dict(
                    requires=sorted(set(dependencies)), text=location["entryText"]
                )
            for case_id, condition, probability in spawn_cases(spawn, monster["id"]):
                display, additional_refs = spawn_display(
                    spawn, location, monster["id"], case_id, condition, probability
                )
                row = dict(
                    id=native_key(spawn["id"], location_id, case_id),
                    locationId=location_id,
                    location=location["name"],
                    requires=required_packs(spawn, location),
                    entry=base_entry,
                    entryOverride=entry_override,
                    **display,
                    sourceRefs=refs(
                        spawn["sourceRefs"],
                        facts["sourceRefs"],
                        additional_refs,
                        location["sourceRefs"],
                        location["entrySourceRefs"],
                    ),
                )
                signature = regional_spawn_signature(spawn, row, area_inputs)
                if signature is not None:
                    representative = regional_rows.setdefault(signature, row)
                    if representative is not row:
                        representative["sourceRefs"] = refs(
                            representative["sourceRefs"], row["sourceRefs"]
                        )
                        minimum = area_inputs["MinimumSpawnsPerDay"]
                        maximum = area_inputs["MaximumSpawnsPerDay"]
                        attempts = (
                            str(minimum)
                            if minimum == maximum
                            else f"{minimum}～{maximum}"
                        )
                        representative["quantity"] = f"各区域每天尝试生成 {attempts} 次"
                        continue
                projected.append(row)
    return projected, variants


def dynamic_drop_name(group_id, index):
    return {
        ("GameLocation:monsterDrop:post-list", 10): "随机家具、帽子或上衣",
        ("GameLocation:monsterDrop:post-list", 11): "未读的秘密笔记",
        ("MineShaft:monsterDrop:override", 63): "随机宝箱奖励",
    }.get((group_id, index), "随机奖励")


def roll_dependencies(drop, roll, locations):
    scoped = [
        set(required_packs(locations[key])) for key in roll["player"]["locationIds"]
    ]
    # Multiple location IDs are alternatives. A dependency is required only if all alternatives need it.
    shared = set.intersection(*scoped) if scoped else set()
    return sorted(set(required_packs(drop, roll)) | shared)


def monster_key(native_id):
    return "(Monster)" + native_id


def project_drop(drop, locations, items, links, monster_ids):
    player = drop["player"]
    group_id = drop["id"]
    rolls = []
    configured_entries = defaultdict(set)
    for index, roll in enumerate(drop["rolls"]):
        rule = roll["player"]
        members = [
            key for key in dict.fromkeys(rule["monsterIds"]) if key in monster_ids
        ]
        if not members:
            continue
        item_id = roll["itemId"]
        quantity = roll.get("quantity")
        if roll["probabilityKind"] == "configured-loot-entry":
            signature = (
                rule["configuredOutcomeId"],
                item_id,
                json.dumps(roll.get("conditions"), sort_keys=True),
            )
            seen = configured_entries[signature]
            members = [key for key in members if key not in seen]
            seen.update(members)
            quantity = rule["configuredQuantity"]
        if not members:
            continue
        location_ids = list(dict.fromkeys(rule["locationIds"]))
        condition = rule["conditionText"]
        note = rule["noteText"]
        if condition in (player["conditionText"], player["noteText"]):
            condition = ""
        if note == player["noteText"]:
            note = ""
        view = dict(
            id=native_key(group_id, "roll", index),
            itemId=item_id,
            name=items[item_id]["name"]
            if item_id is not None
            else dynamic_drop_name(group_id, index),
            link=links.get(item_id),
            requires=roll_dependencies(drop, roll, locations),
            probability=roll["probability"],
            probabilityKind=roll["probabilityKind"],
            minQuantity=quantity if quantity is not None else roll.get("minQuantity"),
            maxQuantity=quantity if quantity is not None else roll.get("maxQuantity"),
            condition=condition,
            note=note,
            locationIds=location_ids,
            floorRange=player_floor_range(rule["mineLevelRange"], location_ids),
        )
        if player["scope"] == "common":
            view["monsterIds"] = [monster_key(key) for key in members]
        rolls.append(view)
    if not rolls:
        return None
    return dict(
        id=group_id,
        label=player["label"],
        scope=player["scope"],
        kind=player["kind"],
        requires=required_packs(drop),
        condition=player["conditionText"],
        note=player["noteText"],
        rolls=rolls,
        sourceRefs=drop["sourceRefs"],
    )


def project_common_drops(drops, locations, items, links, monster_ids):
    groups = {}
    for drop in drops:
        members = monster_ids.intersection(drop["monsterIds"])
        group = project_drop(drop, locations, items, links, members)
        if group is None:
            continue
        previous = groups.setdefault(group["id"], group)
        if previous != group:
            raise ValueError(f"Conflicting native common reward group: {group['id']}")
    return list(groups.values())


def project_goals(goals, items, links):
    for goal in goals:
        reward = goal["rewardItemId"]
        yield dict(
            id=goal["id"],
            name=goal["name"],
            count=goal["count"],
            rewardItemId=reward,
            rewardName=items[reward]["name"] if reward else goal["rewardText"],
            rewardLink=links.get(reward),
            unlock=goal["unlockText"],
            requires=required_packs(goal),
            sourceRefs=goal["sourceRefs"],
        )


def monster_variant(row):
    stats = row.get("stats") or {}
    text = row["text"]
    if row["id"].startswith("SVE:Data.Monsters:ShadowPeace:1090508:"):
        # The source sets a raw 100 threshold, which is not a percentage probability.
        stats = {
            key: value
            for key, value in stats.items()
            if key not in {"missChance", "moveTowardPlayer"}
        }
        text = "和平状态下不会主动接近玩家，普通攻击极难命中。"
    elif stats and row["id"].startswith("SVE:Data.Monsters:StrongerMonsters:"):
        text = ""
    return dict(
        id=row["id"],
        requires=required_packs(row),
        condition=row["conditionText"],
        text=text,
        stats=stats,
        sourceRefs=row["sourceRefs"],
    )


def project(combat, *, provenance, content_packs, icons, regional_inputs, links=None):
    """Project the unified catalogue and its separately loaded common rewards."""
    evidence = combat["evidence"]
    if (
        combat["profile"] != "modded"
        or evidence["packageId"] != provenance["sourceId"]
        or evidence["gameVersion"] != provenance["gameVersion"]
    ):
        raise ValueError(
            "Mobile monster data requires modded combat facts and matching provenance"
        )
    items = {row["id"]: row for row in combat["items"]}
    locations = {row["id"]: row for row in combat["locations"]}
    spawns = index_by_monster(combat["spawns"])
    goals = index_by_monster(combat["slayerRewards"])
    drops = index_by_monster(
        row for row in combat["drops"] if row["player"]["scope"] == "specific"
    )
    links = links or {}
    groups = project_common_drops(
        (row for row in combat["drops"] if row["player"]["scope"] == "common"),
        locations,
        items,
        links,
        {monster["id"] for monster in combat["monsters"]},
    )
    projected = []
    for monster in combat["monsters"]:
        monster_id = monster["id"]
        item_id = monster_key(monster_id)
        variants = [monster_variant(row) for row in monster.get("variantRules", ())]
        behaviors = [
            dict(
                id=row["id"],
                kind=row["kind"],
                text=row["text"],
                requires=required_packs(row),
                sourceRefs=row["sourceRefs"],
            )
            for row in monster["behaviorRules"]
        ]
        spawn_rules, regional_variants = project_spawns(
            spawns[monster_id], locations, monster, regional_inputs
        )
        description = monster["description"]
        if description == DEFAULT_DESCRIPTION:
            description = ""
        special_drops = [
            group
            for drop in drops[monster_id]
            if (group := project_drop(drop, locations, items, links, {monster_id}))
            is not None
        ]
        projected.append(
            dict(
                id=item_id,
                name=monster["name"],
                en=ENGLISH_NAMES.get(monster_id, monster["nativeName"]),
                contentPack=monster["pack"],
                requires=required_packs(monster),
                icon=icons.get(item_id),
                description=combine(description, monster.get("instanceText")),
                stats={key: monster["stats"].get(key) for key in STAT_KEYS},
                isGlider=monster["isGlider"],
                spawns=spawn_rules,
                drops=special_drops,
                behaviors=behaviors,
                variants=[*variants, *regional_variants],
                slayerGoals=list(project_goals(goals[monster_id], items, links)),
                sourceRefs=monster["sourceRefs"],
            )
        )
    shared = dict(provenance=provenance, contentPacks=content_packs)
    common_rolls = [roll for group in groups for roll in group["rolls"]]
    index_fields = (
        "id",
        "itemId",
        "name",
        "locationIds",
        "floorRange",
        "requires",
        "monsterIds",
    )
    index = [{key: roll[key] for key in index_fields} for roll in common_rolls]
    reward_locations = dict.fromkeys(
        key for roll in common_rolls for key in roll["locationIds"]
    )
    reward_items = [
        {key: monster[key] for key in ("id", "name", "contentPack", "requires")}
        for monster in projected
    ]
    return (
        dict(**shared, items=projected, commonDropIndex=index),
        dict(
            **shared,
            items=reward_items,
            groups=groups,
            locations=[
                dict(id=key, label=locations[key]["name"]) for key in reward_locations
            ],
        ),
    )
