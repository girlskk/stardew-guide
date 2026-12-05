"""Project mobile equipment facts from the current public combat adapter.

Identities keep their native qualifiers. Prices are gold per item; probabilities
and raw native stats are never inferred from formatted text or screenshots.
Acquisitions and effects keep their independent content dependencies.
"""

from __future__ import annotations

import copy
import json
import re
from pathlib import Path

from stardew_guide.domain.combat.equipment_values import parrot_levels, values

from .content_packs import PACKS
from .public_assets import source_path
from .public_evidence import read_evidence_json
from .semantic_evidence import read_semantic_text, semantic_source_ref
from .source_json import read_source_json

SCYTHES = {"(W)47", "(W)53", "(W)66"}
ASSETS = dict(
    W="Weapons",
    O="Objects",
    B="Boots",
    H="Hats",
    S="Shirts",
    P="Pants",
    TR="Trinkets",
    T="Tools",
)
TRINKET_EFFECT = "combat.equipment.game:StardewValley.Objects.Trinkets."
EQUIPMENT_NATIVE = "equipment.native"


def trinket_english(source_root, profile):
    """Exact native tokens plus declared author default translations by ID."""
    source = Path(source_root) / "data_sources"
    localization = read_evidence_json(source_root, "trinket.localization")
    if (
        localization.get("schemaVersion") != 1
        or localization.get("id") != "trinket.localization"
        or localization.get("gameVersion") != "1.6.15.24356"
        or localization.get("locale") != "en"
    ):
        raise ValueError("Explicit current native trinket English names required")
    result = copy.deepcopy(localization["items"])
    if profile == "vanilla":
        return result
    package = source / "assets"
    manifest = json.loads((package / "manifest.json").read_text("utf-8-sig"))
    declarations = (
        (
            "(O)MadDog.HashtagBearFam_BearFamilyKeyChain",
            "MadDog.HashtagBearFam",
            "mods/Bear Family Custom NPCs/Data/Weapons.json",
            "mods/Bear Family Custom NPCs/i18n/default.json",
        ),
        (
            "(O)DN.SnS_destykeychain",
            "DN.SnS",
            "mods/Sword & Sorcery/[CP] Sword & Sorcery/Data/Quests & Items/MagicItems.json",
            "mods/Sword & Sorcery/[CP] Sword & Sorcery/i18n/default/Default.json",
        ),
    )
    for qid, uid, definitions, locale in declarations:
        if definitions not in manifest["files"] or locale not in manifest["files"]:
            raise ValueError(
                "Author English requires declared native definition and default locale"
            )
        doc = read_source_json(package / definitions)
        candidates = [
            entry
            for patch in doc.get("Changes", [])
            if patch.get("Target") == "Data/Objects"
            for key, entry in (patch.get("Entries") or {}).items()
            if "(O)" + re.sub(r"\{\{modid\}\}", lambda _: uid, key, flags=re.I) == qid
        ]
        if len(candidates) != 1:
            raise ValueError(
                "Native ID must locate one author English template: " + qid
            )
        token = re.fullmatch(
            r"\{\{i18n:\s*([^{}]+?)\s*\}\}", candidates[0]["DisplayName"]
        )
        translations = read_source_json(package / locale)
        if (
            token is None
            or not isinstance(translations.get(token[1]), str)
            or not translations[token[1]].strip()
        ):
            raise ValueError("Exact author default display token required: " + qid)
        result[qid] = dict(
            text=translations[token[1]],
            sourceRefs=[
                "assets:" + definitions + "#" + qid,
                "assets:" + locale + "#" + token[1],
            ],
        )
    return result


def trinket_source_evidence(source_root):
    "Validate declared acquisition and equipment-use evidence for the mobile projection."
    root = Path(source_root) / "data_sources"
    manifest = json.loads((root / "catalogues/combat-rules.json").read_text("utf8"))
    entries = {row["id"]: source_path(root, row) for row in manifest["entries"]}
    required = {
        "combat.rules.semantic.MineShaft.Combat": (
            "Trinket.CanSpawnTrinket(Game1.player)",
            "Game1.random.NextDouble() < 0.045",
            "Game1.random.NextDouble() < 0.02",
            "return Trinket.GetRandomTrinket();",
            "Item treasureRoomItem = getTreasureRoomItem();",
            "getSpecialItemForThisMineLevel(mineLevel, x / 64, y / 64)",
        ),
        "combat.rules.semantic.GameLocation.Combat": (
            "Trinket.TrySpawnTrinket(this, monster, monster.getStandingPosition());",
            'who.isWearingRing("526")',
            'who.stats.Get("Book_Void")',
        ),
        "combat.rules.semantic.StardewValley.Objects.BreakableContainer": (
            "location is MineShaft",
            "Trinket.TrySpawnTrinket(location, null,",
            "MineShaft.getSpecialItemForThisMineLevel(level, num, num2)",
        ),
    }
    for source_id, fragments in required.items():
        content = entries[source_id].read_text("utf8")
        if any(fragment not in content for fragment in fragments):
            raise ValueError(
                "Current complete native trinket acquisition source required: "
                + source_id
            )
    mine = read_semantic_text(source_root, "game.mine-shaft")
    if any(
        fragment not in mine
        for fragment in (
            "private void addLevelChests()",
            "if (netIsTreasureRoom.Value || flag)",
            "list.Add(getTreasureRoomItem());",
            "new List<Item> { getTreasureRoomItem() }",
            "getMineArea() == 121 && flag",
        )
    ):
        raise ValueError("Current Skull Cavern chest producer evidence required")
    location = read_semantic_text(source_root, "game.game-location")
    if any(
        fragment not in location
        for fragment in (
            'who.hasTrinketWithID("IridiumSpur")',
            "buffEffects.Speed.Value = 1f;",
            'Name.Equals("LewisBasement")',
            "new Bat(Vector2.Zero, -789)",
        )
    ):
        raise ValueError(
            "Current critical-hit buff and Lewis basement evidence required"
        )
    native = read_evidence_json(source_root, EQUIPMENT_NATIVE)
    if native["id"] != "equipment.native" or native["gameVersion"] != "1.6.15.24356":
        raise ValueError("Same-version equipment behavior evidence required")
    usage_methods = {
        "StardewValley.Companions.HungryFrogCompanion::Update": (
            "2000",
            "300",
            "StardewValley.SlimeHutch",
            "Truffle Crab",
            "789",
            "::prismatic",
            "::Remove(T)",
        ),
        "StardewValley.Companions.HungryFrogCompanion::triggerFullnessTimer": (
            "12000",
            "::fullnessTime",
        ),
        "StardewValley.Companions.HungryFrogCompanion::tongueReachedMonster": (
            "::set_attachedMonster(",
        ),
        "StardewValley.Projectiles.BasicProjectile::behaviorOnCollisionWithPlayer": (
            "BasiliskPaw",
            "::takeDamage(",
        ),
        "StardewValley.Projectiles.DebuffingProjectile::behaviorOnCollisionWithPlayer": (
            "BasiliskPaw",
            "::applyBuff(",
        ),
    }
    usage_refs = {}
    for key, fragments in usage_methods.items():
        matches = [row for row in native["methods"] if key + "(" in row["signature"]]
        if len(matches) != 1 or any(
            not any(
                fragment in str(ins["operand"]) for ins in matches[0]["instructions"]
            )
            for fragment in fragments
        ):
            raise ValueError(
                "Current complete trinket behavior member required: " + key
            )
        usage_refs[key] = EQUIPMENT_NATIVE + "#" + matches[0]["signature"]
    conversion = read_evidence_json(source_root, "equipment.acquisition.semantic")
    if (
        conversion.get("id") != "equipment.acquisition.semantic"
        or conversion.get("assemblyVersion") != "1.6.15.24356"
    ):
        raise ValueError("Same-version native coin receipt evidence required")
    method = next(
        row
        for row in conversion["methods"]
        if row["id"] == "StardewValley.Farmer::OnItemReceived"
    )
    operands = {str(row["operand"]) for row in method["instructions"]}
    if (
        not {
            "(O)GoldCoin",
            "250",
            "25",
            "17",
            "90.0",
            "System.Boolean StardewValley.Game1::get_IsSpring()",
            "StardewValley.Locations.Forest",
        }
        <= operands
    ):
        raise ValueError(
            "Native normal and special gold-coin conversion branches required"
        )
    return dict(
        coinValueGold=250,
        coinSource="equipment.acquisition.semantic#StardewValley.Farmer::OnItemReceived",
        chestRoll=0.045,
        chestSource=semantic_source_ref(
            source_root, "game.mine-shaft", "addLevelChests"
        ),
        spurSource=semantic_source_ref(
            source_root, "game.game-location", "damageMonster"
        ),
        basementSource=semantic_source_ref(
            source_root, "game.game-location", "checkAction"
        ),
        usageRefs=usage_refs,
    )


def natural_trinket_acquisitions(*, facts, definitions, drops, sources):
    """Describe the three player-facing routes and keep their native identities."""
    rule = next(
        row for row in drops if row["id"] == "Trinket:TrySpawnTrinket:monsterDrop"
    )
    natural_ids = {
        qid
        for qid, definition in definitions.items()
        if qid.startswith("(TR)") and definition["data"]["DropsNaturally"]
    }
    if natural_ids != {row["itemId"] for row in rule["rolls"]}:
        raise ValueError(
            "Current native trinket pool must match the complete natural-drop rules"
        )
    chest_chance = f"{sources['chestRoll'] / len(natural_ids):.1%}"
    output = {}
    for row in facts["equipment"]:
        qid = row["id"]
        if row["nativeType"] != "TR" or not definitions[qid]["data"]["DropsNaturally"]:
            continue
        common_refs = [
            definitions[qid]["sourceRef"],
            TRINKET_EFFECT + "Trinket#CanSpawnTrinket/GetRandomTrinket",
        ]
        common = dict(costText="", quantityText="", priceGold=None, requires=[])
        output[qid] = [
            dict(
                **common,
                id="natural-trinket:" + rule["id"] + ":" + qid,
                label="怪物掉落",
                conditionText=(
                    "解锁战斗精通后，击败会正常掉落战利品的怪物便有机会获得。"
                    "每日运气和幸运增益会影响掉落，窃贼戒指与怪物图鉴不会提高这类饰品的掉落率。"
                    "危险模式下，携带特殊奖励的怪物也可能给出饰品。"
                ),
                sourceRefs=list(
                    dict.fromkeys(
                        [
                            *rule["sourceRefs"],
                            *common_refs,
                            "combat.rules.semantic.GameLocation.Combat#monsterDrop",
                            "combat.rules.semantic.MineShaft.Combat#monsterDrop/getSpecialItemForThisMineLevel",
                        ]
                    )
                ),
            ),
            dict(
                **common,
                id="natural-trinket:MineShaft.getTreasureRoomItem:" + qid,
                label="矿井宝箱",
                conditionText=f"解锁战斗精通后，骷髅洞穴的宝箱可以开出这件饰品。按一只已生成的宝箱计算，原版约有 {chest_chance} 的机会。",
                sourceRefs=[
                    sources["chestSource"],
                    "combat.rules.semantic.MineShaft.Combat#getTreasureRoomItem",
                    *common_refs,
                ],
            ),
            dict(
                **common,
                id="natural-trinket:BreakableContainer.releaseContents:" + qid,
                label="矿井箱桶",
                conditionText="解锁战斗精通后，打破矿井、骷髅洞穴或采石场矿井的木箱和木桶有机会获得。每日运气、幸运增益和所在层数会影响机会，危险模式的特殊箱桶奖励也可能给出饰品。",
                sourceRefs=[
                    "combat.rules.semantic.StardewValley.Objects.BreakableContainer#releaseContents",
                    "combat.rules.semantic.MineShaft.Combat#getSpecialItemForThisMineLevel",
                    *common_refs,
                ],
            ),
        ]
    return output


def trinket_usage(qid, slot, effects, sources):
    """Player-facing behavior, independently sourced from the reroll table."""
    native = sources["usageRefs"]
    frog = "StardewValley.Companions.HungryFrogCompanion::"
    frog_refs = [
        native[frog + method]
        for method in ("Update", "tongueReachedMonster", "triggerFullnessTimer")
    ]
    keychain_refs = list(
        dict.fromkeys(ref for effect in effects for ref in effect["sourceRefs"])
    )
    entries = {
        "(TR)FrogEgg": [
            (
                "follow-and-eat",
                "装备后，青蛙会跳着跟随你。它每隔 2 秒寻找一次附近的怪物，尝试用舌头捉住约 4–5 格内的目标。吞下怪物后会饱腹 12 秒，之后才能再捕食。",
                [TRINKET_EFFECT + "CompanionTrinketEffect#Apply", *frog_refs],
            ),
            (
                "swallow-outcome",
                "被直接吞掉的怪物不会掉落战利品，也不会计入任务或消灭怪物目标。想收集掉落或完成击杀目标时，记得取下青蛙蛋。",
                frog_refs,
            ),
            (
                "target-exceptions",
                "青蛙在史莱姆屋不会主动捕食，也不会主动瞄准松露蟹、五彩史莱姆或镇长地窖的神秘敌人。",
                [
                    native[frog + "Update"],
                    sources["basementSource"],
                    "combat.rules.semantic.StardewValley.Monsters.Bat#.ctor",
                ],
            ),
        ],
        "(TR)MagicQuiver": [
            (
                "targeting",
                "装备后会自动向约 8 格内最近的可瞄准怪物发射魔法箭。箭可以穿过地形和物件，命中路径上的怪物时造成伤害。",
                [TRINKET_EFFECT + "MagicQuiverTrinketEffect#Update"],
            ),
            (
                "target-exceptions",
                "在原版中，箭筒在史莱姆屋不会主动射击，也不会把松露蟹作为瞄准目标。",
                [
                    TRINKET_EFFECT
                    + "MagicQuiverTrinketEffect#GetIgnoredLocations/GetIgnoredMonsterNames",
                    "combat.equipment.vanilla:Data/Trinkets#MagicQuiver",
                ],
            ),
        ],
        "(TR)FairyBox": [
            (
                "healing",
                "装备后会召唤一位跟随你的仙女。生命值未满时，仙女会根据上次治疗后你造成和受到的伤害，结合最大生命值，回复一部分生命。治疗量会有波动。",
                [
                    TRINKET_EFFECT
                    + "FairyBoxTrinketEffect#Apply/OnDamageMonster/OnReceiveDamage/Update"
                ],
            ),
        ],
        "(TR)ParrotEgg": [
            (
                "loot-coins",
                "装备后会召唤一只跟随你的鹦鹉。你对怪物造成致命伤害时，有机会额外获得金币，同一次击杀可能掉落多枚。",
                [TRINKET_EFFECT + "TrinketEffect#Apply/OnDamageMonster"],
            ),
        ],
        "(TR)IceRod": [
            (
                "freeze",
                "装备后会自动朝约 9–10 格内最近的怪物发射冰球。冰球可以穿过地形、物件和怪物，将路径上的敌人冻住，方便你拉开距离。",
                [TRINKET_EFFECT + "IceOrbTrinketEffect#Update"],
            ),
        ],
        "(TR)IridiumSpur": [
            (
                "critical-move-speed",
                "装备后，攻击怪物打出暴击时会获得移动速度 +1。加速持续时间取决于手上这件饰品。",
                [
                    sources["spurSource"],
                    TRINKET_EFFECT + "TrinketEffect#GenerateRandomStats",
                ],
            ),
        ],
        "(TR)BasiliskPaw": [
            (
                "resist-debuffs",
                "装备后能挡住史莱姆黏液减速等战斗负面状态，也能防护怪物弹射物附带的负面效果。攻击本身仍会造成伤害。",
                [
                    "combat.rules.semantic.StardewValley.Monsters.GreenSlime#onDealContactDamage",
                    native[
                        "StardewValley.Projectiles.BasicProjectile::behaviorOnCollisionWithPlayer"
                    ],
                    native[
                        "StardewValley.Projectiles.DebuffingProjectile::behaviorOnCollisionWithPlayer"
                    ],
                ],
            ),
        ],
        "(TR)MagicHairDye": [
            (
                "hair-color",
                "装备后，你的头发会持续变换彩虹色。取下饰品后，头发会恢复原色。",
                [TRINKET_EFFECT + "RainbowHairTrinketEffect#Apply/Unapply"],
            ),
        ],
    }
    if slot == "weapon-keychain":
        stat_effects = [effect for effect in effects if effect["stat"] is not None]
        if not stat_effects or not keychain_refs:
            raise ValueError(
                "Weapon keychain usage must retain proved wearable effects: " + qid
            )
        stats = "、".join(effect["text"] for effect in stat_effects)
        rows = [
            (
                "wearable",
                f"手持钥饰或装入兼容的武器附件槽时，可获得{stats}。同一钥饰的多件副本不会叠加效果。",
                keychain_refs,
            )
        ]
    else:
        rows = entries[qid]
    return [
        dict(id=qid + ":usage:" + identity, text=text, sourceRefs=refs)
        for identity, text, refs in rows
    ]


def native_definitions(package_root, profile, equipment):
    """Read declared native icon/price inputs for exact qualified equipment IDs.

    Runtime weapons/objects/boots/trinkets already have captured final tables.
    Scoped clothing tables use the same declared author Entries as combat's
    producer. This finite ID lookup is not a Content Patcher interpreter.
    """
    root = Path(package_root)
    from .public_assets import source_path

    manifest = json.loads((root / "catalogues/equipment.json").read_text("utf8"))
    entries = {row["id"]: source_path(root, row) for row in manifest["entries"]}
    tables = {}
    for qualifier, asset in ASSETS.items():
        ref = (
            "combat.equipment."
            + (
                "runtime"
                if profile == "modded"
                and asset not in {"Hats", "Shirts", "Pants", "Tools"}
                else "vanilla"
            )
            + ":Data/"
            + asset
        )
        tables[qualifier] = (read_source_json(entries[ref]), ref)
    uids = {pack: uid for pack, _, uid in PACKS}
    documents, result = {}, {}
    for row in equipment:
        qid = row["id"]
        qualifier, native = qid[1:].split(")", 1)
        table, ref = tables[qualifier]
        native_data = table.get(native)
        if profile == "modded" and qualifier in {"H", "S", "P", "T"}:
            for source in row["sourceRefs"]:
                base, _, selector = source.partition("#")
                if (
                    not base.startswith("combat.equipment.author:")
                    or selector != native
                ):
                    continue
                pack = base.split(":", 2)[1]
                document = documents.setdefault(base, read_source_json(entries[base]))
                matches = []
                for change in document.get("Changes", []):
                    if (
                        change.get("Action") != "EditData"
                        or str(change.get("Target", "")).replace("\\", "/").lower()
                        != ("Data/" + ASSETS[qualifier]).lower()
                    ):
                        continue
                    for key, definition in (change.get("Entries") or {}).items():
                        if key.replace("{{ModId}}", uids[pack]) == native:
                            encoded = json.dumps(
                                definition, ensure_ascii=False
                            ).replace("{{ModId}}", uids[pack])
                            matches.append(json.loads(encoded))
                if len(matches) != 1:
                    raise ValueError(
                        "Expected one declared native equipment entry: " + qid
                    )
                native_data, ref = matches[0], base
        if native_data is None:
            raise ValueError("Missing declared native equipment definition: " + qid)
        result[qid] = dict(
            data=copy.deepcopy(native_data), sourceRef=ref + "#" + native
        )
    return result


def kind(row):
    category = row["categoryId"]
    if category == "melee":
        return (
            "other"
            if row["id"] in SCYTHES
            else {0: "sword", 3: "sword", 1: "dagger", 2: "club"}[row["weaponType"]]
        )
    if category == "ranged":
        return "slingshot" if row.get("weaponType") == 4 else "other"
    return dict(
        shields="shield",
        armor="armor",
        boots="boots",
        rings="ring",
        clothing="clothing",
        hats="hat",
        trinkets="trinket",
    )[category]


def operation_acquisitions(operations, native_items, equipment_ids):
    """Reuse complete proved operations; only actual equipment outputs appear."""
    output = {}
    for operation in operations:
        for result in operation["results"]:
            qid = result.get("itemId")
            if qid not in equipment_ids:
                continue
            inputs = []
            for entry in operation["inputs"]:
                if entry["itemId"] is None:
                    inputs.append(entry["conditionText"])
                else:
                    inputs.append(
                        native_items[entry["itemId"]]["name"]
                        + (
                            " ×" + str(entry["quantity"])
                            if entry["quantity"] is not None
                            else ""
                        )
                        + (
                            "（" + entry["conditionText"] + "）"
                            if entry["conditionText"]
                            else ""
                        )
                    )
            targets = [
                native_items[qid]["name"]
                for qid in operation["targetIds"]
                if qid not in {entry["itemId"] for entry in operation["inputs"]}
            ]
            if targets:
                inputs.insert(0, "适用原装备：" + "、".join(targets))
            inputs.extend(cost["text"] for cost in operation["costs"])
            conditions = [
                operation["conditionText"],
                result["conditionText"],
                result["text"],
                operation["stageText"],
                operation["retentionText"],
            ]
            conditions.extend(
                facility["name"]
                + (
                    "（" + facility["conditionText"] + "）"
                    if facility["conditionText"]
                    else ""
                )
                for facility in operation["facilities"]
            )
            conditions.extend(group["text"] for group in operation["inputGroups"])
            output.setdefault(qid, []).append(
                dict(
                    id="operation:" + result["id"],
                    label=operation["name"],
                    costText="；".join(inputs),
                    quantityText=(
                        "获得 " + str(result["quantity"]) + " 件"
                        if result["quantity"] is not None
                        else ""
                    ),
                    conditionText="；".join(text for text in conditions if text),
                    priceGold=None,
                    requires=sorted(
                        set(
                            [
                                *operation["requires"],
                                *(
                                    [operation["pack"]]
                                    if operation["pack"] != "V"
                                    else []
                                ),
                            ]
                        )
                    ),
                    sourceRefs=operation["sourceRefs"],
                )
            )
    return output


def equipment_material_notes(acquisition, native_items):
    """Restore known recipe inputs from their source identities."""
    if acquisition["kind"] == "crafting":
        materials = [
            f"{native_items[row['itemId']]['name']} ×{row['count']}"
            for row in acquisition["materials"]
            if row["itemId"] in native_items
        ]
        return "；".join(materials), None
    if acquisition["kind"] != "tailoring":
        return None, None
    notes = []
    for row in acquisition["materials"]:
        candidates = [native_items[qid] for qid in row["itemIds"]]
        visible = [item["name"] for item in candidates if item["pack"] == "V"]
        if not visible:
            visible = [
                item["name"]
                for item in candidates
                if item["pack"] == acquisition["pack"]
            ]
        names = list(dict.fromkeys(visible))
        slot = "左槽" if row["slot"] == "left" else "右槽"
        if not names:
            notes.append(f"{slot}：可用材料尚未核实")
            continue
        material = "／".join(names[:5]) + ("等" if len(names) > 5 else "")
        consumption = f"消耗{row['count']}件" if row["consumed"] else "材料保留"
        notes.append(f"{slot}：{material}（{consumption}）")
    if acquisition.get("randomResultIds"):
        notes.append(f"从{len(acquisition['randomResultIds'])}款中随机获得一件")
    native = acquisition.get("conditionText", "")
    if "IsMale=true" in native:
        notes.append("男性款式")
    elif "IsMale=false" in native:
        notes.append("女性款式")
    return "", "；".join(notes)


def acquisition_details(source_root, profile):
    """Validate one native offer/event pair before giving its player description.

    This display adaptation does not change the PC acquisition contract or
    infer an event from a weapon's translated name. The original shop, event
    and friendship facts remain the exact source inputs.
    """
    package = Path(source_root) / "data_sources/assets"
    manifest = read_source_json(package / "manifest.json")
    achievement_file = "game/Data_Achievements.zh-CN.json"
    if achievement_file not in manifest["files"]:
        raise ValueError("Declared Chinese achievement names required")
    achievements = read_source_json(package / achievement_file)
    shops_file = ("game" if profile == "vanilla" else "content") + "/Data_Shops.json"
    if shops_file not in manifest["files"]:
        raise ValueError("Declared native hat shop required")
    shops = read_source_json(package / shops_file)
    result = {}
    for row in shops["HatMouse"]["Items"]:
        condition = row.get("Condition") or ""
        match = re.fullmatch(r"PLAYER_HAS_ACHIEVEMENT Current (\d+)", condition)
        if not match:
            continue
        native = match[1]
        name, description, *_ = achievements[native].split("^")
        result["shop:HatMouse:" + row["Id"]] = dict(
            itemId=row["ItemId"],
            condition=condition,
            conditionText=f"解锁成就「{name}」后可购买。{description}",
            sourceRefs=["assets:" + achievement_file + "#" + native],
        )
    if profile == "vanilla":
        return result
    events = "mods/Ridgeside Village/[CP] Ridgeside Village/Data/Events/Events.json"
    locale = "mods/Ridgeside Village/[CP] Ridgeside Village/i18n/zh.json"
    if events not in manifest["files"] or locale not in manifest["files"]:
        raise ValueError("Declared RSV event and character-name sources required")
    document = read_source_json(package / events)
    candidates = [
        (key, value)
        for patch in document.get("Changes", [])
        if patch.get("Target") == "Data/Events/Beach"
        for key, value in (patch.get("Entries") or {}).items()
        if key.split("/", 1)[0] == "94620008"
    ]
    if len(candidates) != 1:
        raise ValueError("Exact RSV event 94620008 required")
    key, script = candidates[0]
    if "/f June 2000/" not in key or "{{i18n:June.eight_heart.1}}" not in script:
        raise ValueError("RSV June eight-heart event source changed")
    translations = read_source_json(package / locale)
    if not translations.get("Name.June"):
        raise ValueError("Declared June display name required")
    name = translations["Name.June"]
    result["shop:RSVMysticFalls2:Rafseazz.RSVCP.LoveFallsItem20"] = dict(
        itemId="(W)Rafseazz.RSVCP_Treble_Cleaver",
        condition="PLAYER_HAS_SEEN_EVENT Current 94620008, PLAYER_FRIENDSHIP_POINTS Current June 2000",
        conditionText=f"已完成{name}的8心剧情（海滩谈心）；与{name}的关系达到8心",
        sourceRefs=[
            "assets:" + events + "#Data/Events/Beach/" + key,
            "assets:" + locale + "#Name.June",
        ],
    )
    for event_id, offer_number, role, branch in (
        ("75160068", 12, "RSV_Bert8HeartsDinner", "周年晚餐"),
        ("75160069", 13, "RSV_Bert8HeartsOutOfTown", "出城约会"),
    ):
        matches = [
            key
            for patch in document["Changes"]
            for key, script in (patch.get("Entries") or {}).items()
            if key.split("/", 1)[0] == event_id
            and "/f Bert 2000/" in key
            and isinstance(script, str)
            and "/addConversationTopic " + role + "/" in script
        ]
        if len(matches) != 1 or not translations.get("Name.Bert"):
            raise ValueError("Current Bert event source required: " + event_id)
        bert = translations["Name.Bert"]
        result[f"shop:RSVMysticFalls1:Rafseazz.RSVCP.FriendFallsItem{offer_number}"] = (
            dict(
                itemId="(W)Rafseazz.RSVCP_The_Green_Gambler",
                condition=f"PLAYER_HAS_SEEN_EVENT Current {event_id}, PLAYER_FRIENDSHIP_POINTS Current Bert 2500",
                conditionText=f"看过{bert}的8心剧情（{branch}）；与{bert}的关系达到10心",
                sourceRefs=[
                    "assets:" + events + "#" + matches[0],
                    "assets:" + locale + "#Name.Bert",
                ],
            )
        )
    return result


def combat_acquisitions(*, drops, monsters, locations, slayer_rewards, equipment_ids):
    """Project proved drops and slayer rewards with independent dependencies.

    A source identity combines native equipment, native drop rule and its
    explicit scope. Repeated weighted slots in the same candidate pool form
    one channel; no total drop probability is inferred from those weights.
    """
    output, seen = {}, set()
    monsters = {row["id"]: row for row in monsters}
    locations = {row["id"]: row for row in locations}
    for rule in drops:
        for roll in rule["rolls"]:
            qid = roll.get("itemId")
            if qid not in equipment_ids or qid.startswith("(TR)"):
                continue  # Natural trinkets already have their proved channels.
            player = roll["player"]
            groups = {}
            if rule["player"]["scope"] == "common":
                groups["common"] = ([], set())
            else:
                for monster_id in player["monsterIds"]:
                    monster = monsters[monster_id]
                    owner = monster["pack"]
                    names, dependencies = groups.setdefault(owner, ([], set()))
                    names.append(monster["name"])
                    dependencies.update(monster["requires"])
                    if owner != "V":
                        dependencies.add(owner)
            for owner, (names, dependencies) in groups.items():
                identity = ":".join(
                    part
                    for part in (
                        "drop",
                        rule["id"],
                        qid,
                        owner,
                        player["scopeRuleId"],
                        player["configuredOutcomeId"],
                    )
                    if part
                )
                if identity in seen:
                    continue
                seen.add(identity)
                dependencies.update(rule["requires"])
                if rule["pack"] != "V":
                    dependencies.add(rule["pack"])
                label = rule["player"]["label"]
                if names:
                    label = "／".join(dict.fromkeys(names)) + " · " + label
                condition = [
                    rule["player"]["conditionText"],
                    player["conditionText"],
                    player["noteText"],
                ]
                if player["locationIds"] and rule["player"]["scope"] != "common":
                    condition.insert(
                        0,
                        "地点："
                        + "、".join(
                            locations[key]["name"] for key in player["locationIds"]
                        ),
                    )
                if (
                    roll["probabilityKind"] == "independent-roll"
                    and roll["probability"] is not None
                ):
                    condition.append(
                        "基础单次判定概率 "
                        + format(roll["probability"] * 100, ".4g")
                        + "%"
                    )
                output.setdefault(qid, []).append(
                    dict(
                        id=identity,
                        label=label,
                        costText="",
                        quantityText="获得 " + str(roll["quantity"]) + " 件"
                        if roll.get("quantity") is not None
                        else "",
                        conditionText="；".join(
                            dict.fromkeys(part for part in condition if part)
                        ),
                        priceGold=None,
                        requires=sorted(dependencies),
                        sourceRefs=rule["sourceRefs"],
                    )
                )
    for reward in slayer_rewards:
        qid = reward["rewardItemId"]
        if qid not in equipment_ids:
            continue
        dependencies = set(reward["requires"])
        if reward["pack"] != "V":
            dependencies.add(reward["pack"])
        output.setdefault(qid, []).append(
            dict(
                id="slayer-reward:" + reward["id"] + ":" + qid,
                label="冒险家公会讨伐奖励",
                costText="",
                quantityText="获得 1 件",
                conditionText="完成"
                + reward["name"]
                + "讨伐目标（"
                + str(reward["count"])
                + "只）；"
                + reward["unlockText"],
                priceGold=None,
                requires=sorted(dependencies),
                sourceRefs=reward["sourceRefs"],
            )
        )
    return output


def author_keychain_acquisitions(source_root):
    """Connect the two current keychains to their exact author reward actions."""
    package = Path(source_root) / "data_sources/assets"
    manifest = read_source_json(package / "manifest.json")["files"]

    def read(relative):
        if relative not in manifest:
            raise ValueError("Declared keychain reward source required: " + relative)
        return read_source_json(package / relative)

    bear = "mods/Bear Family Custom NPCs/"
    sns = "mods/Sword & Sorcery/[CP] Sword & Sorcery/"
    bear_id = "(O)MadDog.HashtagBearFam_BearFamilyKeyChain"
    sns_id = "(O)DN.SnS_destykeychain"
    mail_id = "MadDog.HashtagBearFam_WishYouWereHere"
    trigger_id = "MadDog.Bearfam_FamilyKeychain"
    event_id = "SnS.Ch5.End"
    trigger = next(
        value
        for patch in read(bear + "Data/Triggers.json")["Changes"]
        if (value := (patch.get("Entries") or {}).get(trigger_id))
    )
    mail = next(
        value
        for patch in read(bear + "Data/Mail.json")["Changes"]
        if (value := (patch.get("Entries") or {}).get(mail_id))
    )
    bear_tokens = read(bear + "content.json")["DynamicTokens"]
    bear_token = next(
        row
        for row in bear_tokens
        if row["Name"] == "BearFamFinaleLetter" and row.get("When")
    )
    if (
        trigger["Actions"] != ["AddMail Current " + mail_id + " tomorrow"]
        or trigger["Trigger"] != "DayEnding"
        or trigger["Location"] != "Farm"
        or trigger["Condition"].split()
        != [
            "PLAYER_HAS_SEEN_EVENT",
            "Current",
            "MadDog.BearFam.16191014",
            "MadDog.BearFam.16192008",
            "MadDog.BearFam.16193013",
            "MadDog.BearFam.16199011",
            "MadDog.BearFam.16194011",
        ]
        or "{{BearFamFinaleLetter}}" not in mail
        or bear_token["Value"] != "%action AddItem " + bear_id + " %%"
        or bear_token["When"] != {"HasMod": "DN.SnS", "HasFlag": "DN.SnS_ObtainedLLTK"}
    ):
        raise ValueError("Current bear-family finale and keychain reward required")
    title = read(bear + "i18n/zh.json")["BearFam.WishYouWereHere.Title"]
    sns_tokens = [
        row
        for row in read(sns + "content.json")["DynamicTokens"]
        if row["Name"] == "KeyChainType"
    ]
    event_file = sns + "Data/Events/EventsData_Ch5.json"
    sns_events = [
        (key, value)
        for patch in read(event_file)["Changes"]
        for key, value in (patch.get("Entries") or {}).items()
        if key.split("/", 1)[0] == event_id
    ]
    if (
        len(sns_events) != 1
        or "/{{KeyChainType}}/" not in sns_events[0][1]
        or "/f Mateo 2000/" not in sns_events[0][0]
        or "/n DuskspireDefeated/" not in sns_events[0][0]
        or len(sns_tokens) != 2
        or sns_tokens[0]["Value"] != "addItem (O){{ModID}}_destykeychain 1"
        or sns_tokens[0].get("When")
        or sns_tokens[1]["Value"]
        != "addItem (TR){{ModId}}_OwlBoyKeychain 1/addMailReceived ReceivedTTOwlBoy"
        or sns_tokens[1].get("When") != {"HasMod": "mushymato.TrinketTinker"}
    ):
        raise ValueError("Current chapter-five keychain reward required")
    common = dict(costText="", quantityText="获得 1 件", priceGold=None)
    return {
        bear_id: [
            dict(
                **common,
                id="mail:" + mail_id + ":" + bear_id,
                label=f"信件《{title}》",
                conditionText="看完熊家族五位成员的收尾剧情，并取得剑与魔法的「国王万岁」后，在农场结束当天，次日可收到信件；打开信件领取钥匙扣。",
                requires=["BF", "SNS"],
                sourceRefs=[
                    "assets:" + bear + "Data/Triggers.json#" + trigger_id,
                    "assets:" + bear + "Data/Mail.json#" + mail_id,
                    "assets:" + bear + "content.json#BearFamFinaleLetter",
                    "assets:" + bear + "i18n/zh.json#BearFam.WishYouWereHere.Title",
                ],
            )
        ],
        sns_id: [
            dict(
                **common,
                id="event:" + event_id + ":" + sns_id,
                label="剑与魔法第五章结局",
                conditionText=(
                    "击败暮色尖塔的敌人并推进第五章主线，马特奥达到8心后观看第五章结局，"
                    "即可在剧情中获赠钥饰。启用 Trinket Tinker 时，"
                    "此段剧情会发放该 Mod 的独立饰品版本。"
                ),
                requires=["SNS"],
                sourceRefs=[
                    "assets:" + event_file + "#" + sns_events[0][0],
                    "assets:" + sns + "content.json#KeyChainType",
                ],
            )
        ],
    }


def native_reward_acquisitions(source_root, profile):
    """Finite native reward channels proved by already-declared full members.

    The equipment IDs and pool rules are explicit; the source checks protect
    this version-specific adaptation without interpreting arbitrary C#.
    """
    mine = read_semantic_text(source_root, "game.mine-shaft")
    replacement = mine.split("public Item GetReplacementChestItem(int floor)", 1)[
        1
    ].split("private void addLevelChests()", 1)[0]
    floor_chests = mine.split("private void addLevelChests()", 1)[1]
    if (
        "Game1.MineChestType.Remixed" not in replacement
        or (
            "Utility.CreateRandom((double)Game1.uniqueIDForThisGame * 512.0, "
            "floor).ChooseFrom(list)"
        )
        not in replacement
        or "Item replacementChestItem = GetReplacementChestItem(mineLevel);"
        not in floor_chests
        or "!Game1.player.chestConsumedMineLevels.ContainsKey(mineLevel)"
        not in floor_chests
    ):
        raise ValueError("Complete fixed and remixed mine chest source required")
    common = dict(costText="", quantityText="获得 1 件", priceGold=None, requires=[])
    output = {}
    refs = [
        semantic_source_ref(
            source_root, "game.mine-shaft", "MineShaft.GetReplacementChestItem"
        ),
        semantic_source_ref(source_root, "game.mine-shaft", "MineShaft.addLevelChests"),
    ]
    item_pattern = r'list\.Add\((?:ItemRegistry\.Create|new Ring)\("([^"\n]+)"\)\);'
    pools = {
        int(floor): [
            value if value.startswith("(") else "(O)" + value
            for value in re.findall(item_pattern, block)
        ]
        for floor, block in re.findall(r"case (\d+):(.*?)break;", replacement, re.S)
    }
    if pools.keys() != {10, 20, 50, 60, 80, 90, 110} or any(
        not candidates for candidates in pools.values()
    ):
        raise ValueError("Current remixed floor-reward pools required")
    fixed = {
        int(floor): value
        for floor, block in re.findall(
            r"case (\d+):(.*?)break;",
            floor_chests.split("if (netIsTreasureRoom.Value || flag)", 1)[0],
            re.S,
        )
        for value in re.findall(item_pattern, block)
    }
    if fixed.keys() != {10, 20, 40, 50, 60, 70, 80, 90, 110}:
        raise ValueError("Current fixed floor-reward pools required")
    for floor, qid in fixed.items():
        condition = (
            "传统矿井奖励下固定获得。"
            if floor in pools
            else "传统与重新混合矿井奖励下均固定获得。"
        )
        output.setdefault(qid, []).append(
            dict(
                **common,
                id=f"native:MineShaft.addLevelChests:{floor}:{qid}",
                label=f"矿井第{floor}层宝箱",
                conditionText=condition + "每位玩家仅可领取一次。",
                sourceRefs=refs,
            )
        )
    for floor, candidates in pools.items():
        for qid in candidates:
            output.setdefault(qid, []).append(
                dict(
                    **common,
                    id=f"native:MineShaft.GetReplacementChestItem:{floor}:{qid}",
                    label=f"矿井第{floor}层宝箱（重新混合奖励）",
                    conditionText=f"开局选择重新混合矿井奖励后，该层从{len(candidates)}种装备中随机选1件。每位玩家仅可领取一次。",
                    sourceRefs=refs,
                )
            )
    utility = read_semantic_text(source_root, "game.utility")
    treasure = utility.split("public static Item getTreasureFromGeode(Item geode)", 1)[
        1
    ].split("public static Vector2 snapToInt", 1)[0]
    required = (
        'qualifiedItemId.Contains("MysteryBox")',
        'Game1.stats.Get("MysteryBoxesOpened") > 10 || qualifiedItemId == "(O)GoldenMysteryBox"',
        'if (random.NextBool(0.1) || qualifiedItemId == "(O)GoldenMysteryBox")',
        "switch (random.Next(15))",
        'return ItemRegistry.Create("(W)60");',
        'random.Choose("(O)533", "(O)534")',
        'return ItemRegistry.Create("(H)MysteryHat");',
        'return ItemRegistry.Create("(S)MysteryShirt");',
        "switch (random.Next(14))",
        "if (random.NextBool(0.4))",
        'ItemRegistry.Create<Ring>("(O)525")',
        'ItemRegistry.Create<Ring>("(O)529")',
        'ItemRegistry.Create<Ring>("(O)888")',
        'ItemRegistry.Create<Ring>("(O)" + random.Next(531, 533))',
    )
    if not all(token in treasure for token in required):
        raise ValueError("Complete native mystery-box equipment reward pools required")
    source = [
        semantic_source_ref(source_root, "game.utility", "Utility.getTreasureFromGeode")
    ]
    for qid in ("(O)525", "(O)529", "(O)888", "(O)531", "(O)532"):
        output.setdefault(qid, []).append(
            dict(
                **common,
                id="native:Utility.getTreasureFromGeode:MysteryBox:ordinary:" + qid,
                label="打开谜之盒",
                conditionText="普通谜之盒的常规奖励池有机会开出。开出高级奖励时改从高级池获得，不会同时获得两个奖励池的物品。",
                sourceRefs=source,
            )
        )
    for qid in ("(W)60", "(O)533", "(O)534", "(H)MysteryHat", "(S)MysteryShirt"):
        output.setdefault(qid, []).append(
            dict(
                **common,
                id="native:Utility.getTreasureFromGeode:MysteryBox:advanced:" + qid,
                label="打开谜之盒／金色谜之盒",
                conditionText="累计开启谜之盒超过10个后，普通谜之盒有机会给出高级奖励；金色谜之盒直接使用高级奖励池。此装备是随机候选，单次只获得一种奖励。",
                sourceRefs=source,
            )
        )
    if profile == "modded":
        output.update(author_keychain_acquisitions(source_root))
    return output


def project(
    *,
    profile,
    provenance,
    packs,
    facts,
    definitions,
    icons,
    operations,
    drops,
    monsters,
    locations,
    slayer_rewards,
    acquisition_details,
    native_rewards,
    english_names,
    trinket_sources,
):
    native_items = {item["id"]: item for item in facts["items"]}
    operation_sources = operation_acquisitions(
        operations, native_items, {row["id"] for row in facts["equipment"]}
    )
    natural_sources = natural_trinket_acquisitions(
        facts=facts, definitions=definitions, drops=drops, sources=trinket_sources
    )
    combat_sources = combat_acquisitions(
        drops=drops,
        monsters=monsters,
        locations=locations,
        slayer_rewards=slayer_rewards,
        equipment_ids={row["id"] for row in facts["equipment"]},
    )
    reforge = next(
        operation["reforge"]
        for operation in operations
        if operation["id"] == "StardewValley.Object.OutputAnvil"
    )
    targets = {target["itemId"]: target for target in reforge["targets"]}
    items, rule_refs = [], set()
    for row in facts["equipment"]:
        qid = row["id"]
        calculated = values(row, definitions[qid]["data"])
        rule_refs.update(calculated["sourceRefs"])
        rule_refs.update((row.get("specialAction") or {}).get("sourceRefs", []))
        effects = [
            dict(
                id=effect["id"],
                text=effect["text"],
                conditionText=effect.get("conditionText", ""),
                stat=effect.get("stat"),
                value=effect.get("value"),
                unit=effect.get("unit"),
                requires=effect.get("requires", []),
                sourceRefs=effect["sourceRefs"],
            )
            for effect in row["effects"]
        ]
        acquisitions = []
        for acquisition in row["acquisitions"]:
            player = acquisition["player"]
            detail = acquisition_details.get(acquisition["id"])
            if detail and (
                detail["itemId"] != qid
                or detail["condition"] != acquisition["conditionText"]
            ):
                raise ValueError(
                    "Native event-conditioned acquisition changed: " + acquisition["id"]
                )
            purchase = acquisition.get("purchase") or {}
            price = (
                purchase.get("quotedPrice")
                if acquisition["kind"] == "shop"
                and not acquisition.get("isRecipe")
                and purchase.get("currency") == 0
                and not purchase.get("tradeItemId")
                else None
            )
            material_cost, material_notes = equipment_material_notes(
                acquisition, native_items
            )
            condition = detail["conditionText"] if detail else player["conditionText"]
            acquisitions.append(
                dict(
                    id=acquisition["id"],
                    label=player["label"],
                    costText=player["costText"]
                    if material_cost is None
                    else material_cost,
                    quantityText=player["quantityText"],
                    conditionText=condition
                    if material_notes is None
                    else material_notes,
                    priceGold=price,
                    requires=acquisition.get("requires", []),
                    sourceRefs=list(
                        dict.fromkeys(
                            [
                                *acquisition["sourceRefs"],
                                *(detail["sourceRefs"] if detail else []),
                            ]
                        )
                    ),
                )
            )
        acquisitions.extend(operation_sources.get(qid, []))
        acquisitions.extend(natural_sources.get(qid, []))
        acquisitions.extend(combat_sources.get(qid, []))
        acquisitions.extend(native_rewards.get(qid, []))
        notes = list(
            dict.fromkeys(
                text
                for text in (
                    row.get("conditionText"),
                    row.get("mechanismText"),
                    (row.get("specialAction") or {}).get("text"),
                    row.get("usageSummary"),
                )
                if text
            )
        )
        trinket = None
        if row["categoryId"] == "trinkets":
            proved_target = targets[qid]
            target = {
                key: proved_target[key]
                for key in (
                    "status",
                    "reasonText",
                    "conditionText",
                    "changesText",
                    "parameterColumns",
                    "groups",
                    "sourceRefs",
                )
            }
            target["outcomes"] = [
                {
                    key: outcome[key]
                    for key in ("id", "name", "probability", "parameters", "sourceRefs")
                }
                for outcome in proved_target["outcomes"]
            ]
            level_effects = None
            if qid == "(TR)ParrotEgg":
                level_effects = parrot_levels(
                    coin_value_gold=trinket_sources["coinValueGold"]
                )
                level_effects["sourceRefs"].append(trinket_sources["coinSource"])
                level_effects.update(
                    conditionText="每次有效击杀后，按原生连续判定直到首次失败；下表期望金仅按通常每枚金币拾取兑换250g的路径计算，不是固定每次收益。",
                    noteText=(
                        "特殊拾取路径：春季17日、位于森林（Forest）且原生格子Y>90时，"
                        "该次拾取的金币金额被直接覆盖为25g；不是每枚25g，也不乘该次拾取的堆叠数量。"
                        "等级产生的金币枚数规则不变。"
                    ),
                )
            trinket = dict(
                slot=row["slot"],
                reforge=target,
                levelEffects=level_effects,
                usage=trinket_usage(qid, row["slot"], effects, trinket_sources),
            )
            effects = []
            notes = []
            if qid == "(TR)MagicHairDye":
                acquisitions = [{**entry, "quantityText": ""} for entry in acquisitions]
        english = english_names.get(qid)
        items.append(
            dict(
                id=qid,
                name=row["name"],
                en=english["text"]
                if english is not None
                else native_items[qid]["nativeName"],
                contentPack=row["pack"],
                requires=row["requires"],
                modifiedBy=row.get("modifiedBy", []),
                kind=kind(row),
                icon=icons.get(qid),
                description=row["description"],
                level=calculated["level"],
                stats=row["stats"],
                displayStats=calculated["displayStats"],
                effects=effects,
                acquisition=dict(
                    coverage="partial" if acquisitions else "unknown",
                    entries=acquisitions,
                ),
                sale=calculated["sale"],
                notes=notes,
                trinket=trinket,
                sourceRefs=list(
                    dict.fromkeys(
                        [
                            *row["sourceRefs"],
                            definitions[qid]["sourceRef"],
                            *(english["sourceRefs"] if english is not None else []),
                        ]
                    )
                ),
            )
        )
    return dict(
        profile=profile,
        provenance={key: provenance[key] for key in ("sourceId", "gameVersion")},
        contentPacks=packs,
        items=items,
        coverage=dict(
            kind="partial",
            sourceRefs=sorted(rule_refs),
            notes=[
                "装备范围复用当前战斗目录，包括武器、远程武器、防具、鞋、戒指、衣物、帽子与饰品。",
                "基础属性与价格为未强化的原生物品值；不模拟玩家职业、附魔、锻造或最终伤害。",
                "获取方式只展示当前证据已收录的规则；未收录金币报价不代表不可购买。",
                "基础出售参考为原生程序的未强化物品报价，不代表商店接收该物品；实际出售渠道尚未完整核实。",
                "拓展 Mod 的组合内容为已核实来源投影；不回放任意补丁。",
            ],
        ),
    )
