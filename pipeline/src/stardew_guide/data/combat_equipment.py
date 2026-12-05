"""Native equipment and referenced-item facts for the combat handbook.

Layer: evidence adaptation. ``prepare`` accepts explicit captured assets,
ownership and author rules. ``build`` reads only the current declared package.
No game, save, DOM, environment or user preference is consulted by this module.
Captured and adapted equipment preserve native numeric weapon units. Armor
capacity and ordinary Defense are distinct.
Effect text never supplies a numeric value.
"""

from __future__ import annotations

import copy
import json
import re
import shlex
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

from stardew_guide.data.combat_player_notes import percentage_text
from stardew_guide.data.public_assets import source_path
from stardew_guide.data.public_definitions import project_definitions
from stardew_guide.data.shop_contexts import (
    farmhouse_upgrade_label,
    npc_relationship_label,
    resolve_shop_context,
    shop_context_request,
)
from stardew_guide.data.source_json import read_source_json
from stardew_guide.domain.combat.catalogue import validate_item_held_effects
from stardew_guide.domain.crops.shop_prices import offer_price

CATEGORIES = (
    "melee",
    "ranged",
    "shields",
    "armor",
    "boots",
    "clothing",
    "hats",
    "rings",
    "trinkets",
)
PACKS = {"V", "SVE", "RSV", "ES", "SNS", "BF", "MC", "MF", "AM", "CR"}
STATS_UNITS = dict(
    minDamage="damage",
    maxDamage="damage",
    speed="native-speed",
    critChance="probability",
    critMultiplier="native-multiplier",
    knockback="native-knockback",
    defense="defense",
    immunity="immunity",
    armorValue="armor-capacity",
)
STAT_FIELDS = dict(
    MinDamage="minDamage",
    MaxDamage="maxDamage",
    Speed="speed",
    CritChance="critChance",
    CritMultiplier="critMultiplier",
    Knockback="knockback",
    Defense="defense",
    Immunity="immunity",
)
BUFF_FIELDS = {
    "CombatLevel": ("战斗等级", "level"),
    "FarmingLevel": ("耕种等级", "level"),
    "FishingLevel": ("钓鱼等级", "level"),
    "MiningLevel": ("采矿等级", "level"),
    "LuckLevel": ("幸运等级", "level"),
    "ForagingLevel": ("采集等级", "level"),
    "MaxStamina": ("最大能量", "energy"),
    "MagneticRadius": ("磁吸半径", "pixel"),
    "Speed": ("移动速度", "native-speed"),
    "Defense": ("防御", "defense"),
    "Attack": ("攻击", "attack-buff"),
    "Immunity": ("免疫", "immunity"),
    "AttackMultiplier": ("伤害倍率加成", "multiplier-addition"),
    "KnockbackMultiplier": ("击退倍率加成", "multiplier-addition"),
    "WeaponSpeedMultiplier": ("武器速度倍率加成", "multiplier-addition"),
    "CriticalChanceMultiplier": ("暴击几率倍率加成", "multiplier-addition"),
    "CriticalPowerMultiplier": ("暴击威力倍率加成", "multiplier-addition"),
    "WeaponPrecisionMultiplier": ("武器精准倍率加成", "multiplier-addition"),
}
QUALIFIERS = dict(
    Objects="O",
    Weapons="W",
    Boots="B",
    Hats="H",
    Shirts="S",
    Pants="P",
    Tools="T",
    Trinkets="TR",
    BigCraftables="BC",
    Mannequins="M",
)
REGISTRY_ORDER = ("O", "BC", "F", "W", "B", "H", "M", "P", "S", "T", "TR", "WP", "FL")
SCYTHE_IDS = frozenset(("(W)47", "(W)53", "(W)66"))
LOCALIZED = re.compile(r"\[LocalizedText ([^:\]]+):([^\]]+)\]")


def _need(condition, message):
    if not condition:
        raise ValueError(message)


def _native(value, qualifier="O"):
    value = str(value)
    return (
        value
        if re.fullmatch(r"\([A-Za-z]+\).+", value)
        else "(" + qualifier + ")" + value
    )


def _effect(
    identity, text, *, stat=None, value=None, unit=None, condition="", source_refs=()
):
    return dict(
        id=identity,
        stat=stat,
        value=value,
        unit=unit,
        text=text,
        conditionText=condition,
        sourceRefs=list(source_refs),
    )


def _number(value):
    """Display only; equipment values and computations keep native precision."""
    rounded = Decimal(str(value)).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)
    if rounded == 0:
        rounded = abs(rounded)
    return format(rounded, "f").rstrip("0").rstrip(".")


def _asset_ref(profile, asset, pointer):
    origin = "game" if profile == "vanilla" else "content"
    return "combat.equipment." + origin + ":" + asset + "#" + pointer


def registry_item_id(value, native_ids):
    """Apply the game's native ID type priority, never a display-name lookup."""
    value = str(value)
    if re.fullmatch(r"\([A-Za-z]+\).+", value):
        return value if value in native_ids else None
    return next(
        (
            "(" + kind + ")" + value
            for kind in REGISTRY_ORDER
            if "(" + kind + ")" + value in native_ids
        ),
        None,
    )


def basic_melee_mechanism(item_id, weapon_type, native_name):
    """Return native baseline special behavior from ID-located native facts.

    Native Type0 loads as3. Name.Contains("Scythe") is an actual entry
    condition, not a display-name identity or an inferred equipment category.
    """
    runtime_type = 3 if weapon_type == 0 else weapon_type
    source = "combat.equipment.game:StardewValley.Tools.MeleeWeapon"
    refs = [
        source + "#ReloadData",
        source + "#animateSpecialMove",
        source + "#doAnimateSpecialMove",
    ]
    if runtime_type == 3 and (item_id in SCYTHE_IDS or "Scythe" in (native_name or "")):
        text = (
            "原版镰刀：不触发本套剑格挡、匕首连刺或棍棒重击特殊招式。"
            if item_id in SCYTHE_IDS
            else "该武器的原生特殊技入口被禁用，不触发本套剑格挡。"
        )
        return dict(
            text=text,
            name="无特殊动作",
            ruleId="native:scythe-special-disabled",
            summary="不可使用特殊动作",
            cooldownSeconds=None,
            sourceRefs=refs + [source + "#IsScythe"],
        )
    rules = {
        3: (
            "举剑格挡；满足原生受伤路径的招架条件时招架来袭怪物。",
            "1.5",
            [
                source + "#beginSpecialMove",
                source + "#doDefenseSwordFunction",
                "combat.equipment.game:StardewValley.Farmer#takeDamage",
            ],
        ),
        1: (
            "进行4次快速刺击判定，不保证同一目标命中4次。",
            "3",
            [source + "#quickStab", source + "#doDaggerFunction"],
        ),
        2: (
            "在周围区域进行范围重击；原生判定矩形为384×384像素，使用武器最低／最高伤害范围。",
            "6",
            [source + "#triggerClubFunction"],
        ),
    }
    if runtime_type not in rules:
        return None
    behavior, cooldown, extra_refs = rules[runtime_type]
    text = (
        "原版基础右键："
        + behavior
        + "基础冷却"
        + cooldown
        + "秒；特技者职业与巧妙附魔可分别将冷却减半。"
        "本项为基础规则，未计算当前角色的最终冷却；专用Mod机制另按对应规则。"
    )
    names = {
        3: ("格挡", "举剑格挡；基础冷却1.5秒"),
        1: ("连刺", "4次快速刺击；基础冷却3秒"),
        2: ("重击", "周围范围重击；基础冷却6秒"),
    }
    name, summary = names[runtime_type]
    return dict(
        text=text,
        name=name,
        ruleId={
            3: "native:sword-parry",
            1: "native:dagger-stab",
            2: "native:club-slam",
        }[runtime_type],
        summary=summary,
        cooldownSeconds=float(cooldown),
        sourceRefs=refs
        + extra_refs
        + [
            "combat.equipment.vanilla:Strings/UI.zh-CN#LevelUp_ProfessionName_Acrobat",
            "combat.equipment.vanilla:Strings/EnchantmentNames.zh-CN#Artful",
        ],
    )


def fill_basic_melee_mechanisms(data, *, vanilla_data=None):
    """Fill only absent native melee mechanisms, preserving dedicated rules."""
    data = copy.deepcopy(data)
    items = {row["id"]: row for row in data["items"]}
    original = {row["id"]: row for row in (vanilla_data or {}).get("equipment", [])}
    for row in data["equipment"]:
        if row["categoryId"] == "melee" and not row["mechanismText"]:
            native = basic_melee_mechanism(
                row["id"], row["weaponType"], items[row["itemId"]]["nativeName"]
            )
            _need(native is not None, "Unsupported native melee mechanism " + row["id"])
            row["mechanismText"] = native["text"]
            row["sourceRefs"] = list(
                dict.fromkeys(row["sourceRefs"] + native["sourceRefs"])
            )
        if row.get("vanilla") is not None and not row["vanilla"]["mechanismText"]:
            before = original.get(row["id"])
            _need(
                before is not None,
                "Original native melee projection required " + row["id"],
            )
            row["vanilla"]["mechanismText"] = before["mechanismText"]
            row["vanilla"]["sourceRefs"] = copy.deepcopy(before["sourceRefs"])
    return data


def project_special_actions(data, *, vanilla_data=None):
    """Expose the captured native special rule as one explicit current field.

    This package captured the baseline in ``mechanismText``. Equality below
    asserts that evidence still represents the audited native rule; native
    type/ID decide the rule. An unexpected dedicated mechanism fails instead
    of being silently removed or interpreted from its prose.
    """
    data = copy.deepcopy(data)
    items = {row["id"]: row for row in data["items"]}
    original = {row["id"]: row for row in (vanilla_data or {}).get("equipment", [])}
    original_items = {row["id"]: row for row in (vanilla_data or {}).get("items", [])}

    def project(row, item, destination):
        destination["specialAction"] = None
        if row["categoryId"] != "melee":
            return
        native = basic_melee_mechanism(row["id"], row["weaponType"], item["nativeName"])
        _need(
            native is not None and destination["mechanismText"] == native["text"],
            "Current captured native melee mechanism differs from audited special rule "
            + row["id"],
        )
        _need(
            set(native["sourceRefs"]) <= set(destination["sourceRefs"]),
            "Native special action needs complete semantic evidence " + row["id"],
        )
        destination["specialAction"] = dict(
            id=row["itemId"] + ":special-action:" + native["ruleId"],
            name=native["name"],
            summary=native["summary"],
            text=native["text"],
            cooldownSeconds=native["cooldownSeconds"],
            sourceRefs=list(native["sourceRefs"]),
        )
        destination["mechanismText"] = ""

    for row in data["equipment"]:
        project(row, items[row["itemId"]], row)
        if row.get("vanilla") is not None:
            _need(
                row["id"] in original,
                "Original special-action facts required " + row["id"],
            )
            project(original[row["id"]], original_items[row["itemId"]], row["vanilla"])
    return data


def project_equipment_overviews(data):
    """Declare compact display metadata; full effects remain unchanged."""
    data = copy.deepcopy(data)
    unique_summaries = {
        "(W)DN.SnS_ArtificerShield:projectiles": "主手或副手持有：远程弹药伤害×175%（取整）",
        "(W)DN.SnS_DruidShield:transformation-upkeep": "主手或副手持有：免除变形的持续以太消耗",
        "(W)DN.SnS_BardShield:daily-song-limit": "主手或副手持有：有限歌曲每日＋1次，两手不叠加",
        "(W)DN.SnS_SorcererShield:throw-shockwave": "投盾命中：15%概率产生震荡波",
        "(TR)MagicHairDye:hair-color": "佩戴时头发呈彩虹色",
        "(TR)FrogEgg:frog": "召唤青蛙吞食符合条件的怪物；有8种颜色",
        "(TR)MagicQuiver:random-stats": "自动发射魔法箭；分普通、快速、重型和完美变体",
        "(TR)FairyBox:random-stats": "召唤妖精治疗；等级1–5，治疗间隔和强度随等级变化",
        "(TR)ParrotEgg:random-stats": "击杀时有概率获得金币；鹦鹉等级1–4",
        "(TR)IceRod:random-stats": "自动发射穿透冰球；冰冻2–4秒",
        "(TR)IridiumSpur:random-stats": "暴击后加速，持续5–10秒",
        "(TR)BasiliskPaw:debuff-immunity": "免疫原版饰品规则涵盖的负面效果",
        "(O)811:onMonsterSlay:napalm": "击杀时产生半径2的爆炸，不伤玩家",
        "(O)839:takeDamage:thorns": "受到接触伤害时反伤攻击者；数值依实际受伤规则",
        "(O)860:onMonsterSlay:coffee": "击杀时25%掉咖啡；失败后再10%判定浓缩咖啡",
        "(O)880:combined-ring": "保留实际组合的各枚戒指效果",
        "(W)DN.SnS_Bow:bow-ammo": "箭矢基础伤害＝25＋5×奇械师等级；另计随机浮动及伤害加成",
        "(W)DN.SnS_longlivetheking_gun:gun-ammo": "子弹基础伤害＝(25＋5×奇械师等级)×2.5（取整）；第二槽可装钥饰，另计随机浮动及伤害加成",
        "(O)Rafseazz.RSVCP_Glove_of_the_Assassin:WithinPlayerThreshold_Prefix": "佩戴时：对应怪物的警戒阈值整除2，最低2",
        "(O)Rafseazz.RSVCP_Glove_of_the_Assassin:Ghost_Prefix": "幽灵在画面右侧或下侧之外时停止原行为并朝向玩家；不含左侧或上侧",
    }
    # These same equipment effects are consumed by forged-result details.
    # Native compound effect IDs own the player text; raw evidence is retained.
    result_effect_texts = {
        "(O)Rafseazz.RSVCP_Glove_of_the_Assassin:WithinPlayerThreshold_Prefix": {
            "text": "佩戴时，使用此类警戒范围判断的怪物，其警戒阈值除以2并向下取整，最低为2；不代表所有怪物的视野一律减少50%。"
        },
        "(O)Rafseazz.RSVCP_Glove_of_the_Assassin:Ghost_Prefix": {
            "text": "佩戴时，幽灵在画面右侧或下侧之外会停止移动并面向玩家；画面左侧或上侧之外不触发这项限制。"
        },
        "(W)DN.SnS_Bow:bow-ammo": {
            "text": "使用箭矢。箭矢基础伤害为25＋5×奇械师等级；发射时另计随机浮动和适用的伤害加成。"
        },
        "(W)DN.SnS_longlivetheking_gun:gun-ammo": {
            "text": "使用子弹。子弹基础伤害为(25＋5×奇械师等级)×2.5，取整数；第二附件槽可装钥饰。发射时另计随机浮动和适用的伤害加成。"
        },
        "(O)Rafseazz.RSVCP_The_Beautiful_Serpent_s_Ring:companion": {
            "text": "佩戴时召唤1名外观随行伙伴；不提供攻击、回复或角色属性加成。",
            "conditionText": "佩戴戒指，并启用山脊村及其随行伙伴组件时",
        },
        "(O)Rafseazz.RSVCP_The_Fairy_Doe_Fox_s_Ring:companion": {
            "text": "佩戴时召唤1名外观随行伙伴，伙伴带有半径1.5的光源；不提供攻击、回复或角色属性加成。",
            "conditionText": "佩戴戒指，并启用山脊村及其随行伙伴组件时",
        },
        "(W)DN.SnS_ArtificerShield:projectiles": {
            "text": "主手或副手持有奇械师盾牌时，弹弓、弓和枪的弹药伤害额外乘175%后取整数；不增加武器的基础近战伤害。"
        },
        "(W)DN.SnS_SorcererShield:throw-shockwave": {
            "text": "投掷盾牌命中怪物时，有15%概率在碰撞位置生成震荡波，以本次投盾的实际伤害为计算基础；不是常驻的额外伤害加成。"
        },
        "(O)Rafseazz.RSVCP_The_Ring_of_the_Ridge_Deities:companion": {
            "text": "佩戴时召唤1名仅作外观跟随的伙伴，不提供攻击、回复或角色属性加成。",
            "conditionText": "佩戴戒指，并启用山脊村及其随行伙伴组件时",
        },
    }
    wearable_source = "combat.equipment.spacecore:SpaceCore.VanillaAssetExpansion.VanillaAssetExpansion#GameLoop_UpdateTicking"
    items = {item["id"]: item for item in data["items"]}

    def project(row, destination):
        destination["usageSummary"] = ""
        if row["categoryId"] == "shields":
            destination["usageSummary"] = (
                "主手／副手；使用护甲容量"
                if row["slot"] == "offhand"
                else "主手武器；使用原版防御"
            )
        elif row["categoryId"] == "armor":
            destination["usageSummary"] = "独立护甲槽；按剩余容量吸收伤害"
        elif row["categoryId"] == "ranged":
            custom = row.get("nativeFields", {}).get("CustomFields") or {}
            if (
                row.get("weaponType") == 4
                or items[row["itemId"]].get("nativeFields", {}).get("ClassName")
                == "Slingshot"
            ):
                stone_allowed = any(
                    rule.get("itemId") == "(O)390" for rule in row.get("ammoRules", [])
                )
                destination["usageSummary"] = (
                    "弹弓；装填石块等适用弹药"
                    if stone_allowed
                    else "弹弓；装填详情列出的适用弹药"
                )
            elif str(custom.get("Bow", "")).lower() == "true":
                destination["usageSummary"] = (
                    "枪；使用匹配子弹"
                    if str(custom.get("Bullets", "")).lower() == "true"
                    else "弓；使用匹配箭矢"
                )
        elif row["slot"] == "weapon-keychain":
            destination["usageSummary"] = "钥饰；手持或装入对应武器附件槽时生效"
        elif row["slot"] == "held-or-tool-attachment":
            destination["usageSummary"] = "手持或装入工具附件槽时生效"
        elif row["slot"] == "trinket":
            destination["usageSummary"] = "饰品栏装备后生效"
        elif any(
            wearable_source in effect["sourceRefs"] for effect in destination["effects"]
        ):
            slot_names = {
                "shirt": "上衣",
                "pants": "裤装",
                "hat": "帽子",
                "ring": "戒指",
                "boots": "鞋子",
            }
            if row["slot"] in slot_names:
                destination["usageSummary"] = (
                    slot_names[row["slot"]] + "；穿戴或手持时生效"
                )
        # These are current capture status descriptions, not actual effects.
        destination["effectSummary"] = (
            "纯外观，无额外属性"
            if not destination["effects"] and row["categoryId"] in ("clothing", "hats")
            else ""
        )
        destination["effectStatusText"] = ""
        for effect in destination["effects"]:
            common_capacity = effect["id"] == row["itemId"] + ":shield-capacity"
            common_armor = effect["id"] in (
                row["itemId"] + ":armor-capacity",
                row["itemId"] + ":armor-absorption",
            )
            refresh = (
                effect["id"].startswith("wearable:")
                and effect["id"].endswith(":mechanism")
                and wearable_source in effect["sourceRefs"]
            )
            if common_capacity or common_armor or refresh:
                effect["overview"] = False
            if effect["id"] == "(TR)MagicQuiver:random-stats":
                effect["text"] = effect["text"].replace("0.60–0.70秒", "0.6–0.7秒")
            if effect["id"] in unique_summaries:
                effect["summary"] = unique_summaries[effect["id"]]
            if effect["id"] in result_effect_texts:
                effect.update(result_effect_texts[effect["id"]])
            if row["id"] == "(W)DN.SnS_StygiumShield" and effect["stat"] in (
                "LuckLevel",
                "Defense",
            ):
                effect["summary"] = effect["text"]

    for row in data["equipment"]:
        project(row, row)
        if row.get("vanilla") is not None:
            project(row, row["vanilla"])
    for row in data["items"] + data["equipment"]:
        if row["id"] in {"(W)14", "(W)51"}:
            for acquisition in row["acquisitions"]:
                if (
                    acquisition["kind"] == "fishing-treasure"
                    and acquisition["id"] == "fishing-treasure:" + row["id"]
                ):
                    acquisition["conditionText"] = acquisition["conditionText"].replace(
                        "0.05×", "5%×"
                    )
    return data


def acquisition_condition_text(
    query, *, npc_names=None, mail_titles=None, item_names=None
):
    """Describe captured conditions only; never evaluate a player's progress.

    Unresolved native references retain their original raw facts, while the
    normal player surface says which kind of requirement still needs details.
    """
    if not query or query in ("true", "null"):
        return ""
    npc_names, mail_titles, item_names = (
        npc_names or {},
        mail_titles or {},
        item_names or {},
    )
    labels = []
    days = dict(
        zip(
            (
                "Monday",
                "Tuesday",
                "Wednesday",
                "Thursday",
                "Friday",
                "Saturday",
                "Sunday",
            ),
            ("星期一", "星期二", "星期三", "星期四", "星期五", "星期六", "星期日"),
        )
    )
    seasons = {"spring": "春季", "summer": "夏季", "fall": "秋季", "winter": "冬季"}
    for chunk in str(query).split("；"):
        if not chunk:
            continue
        if any(
            token in chunk
            for token in (
                "HasMod",
                "HasFlag",
                "HasSeenEvent",
                "World Traveler",
                "WorldTraveler",
                "BearFamExtraMembers",
            )
        ):
            labels.append("需符合相应扩展内容或剧情配置（具体要求待补充）")
            continue
        # Captured annotations are prose, not a comma-separated GSQ. Never
        # turn a coordinate or a sentence fragment into a separate condition.
        if re.search(r"[\u4e00-\u9fff]", chunk):
            labels.append(
                "另有获取条件（具体要求待补充）"
                if re.search(r"[A-Za-z_]", chunk)
                else chunk
            )
            continue
        for term in re.split(r',(?=(?:[^"]*"[^"]*")*[^"]*$)', chunk):
            try:
                bits = shlex.split(term.strip())
            except ValueError:
                bits = []
            if not bits:
                continue
            raw = bits[0]
            rule = raw.lstrip("!").upper()
            tail = bits[1:]
            negate = raw.startswith("!")
            label = None
            if rule in ("TRUE", "FALSE"):
                label = "始终开放" if (rule == "TRUE") != negate else "不开放"
                negate = False
            elif rule == "MINE_LOWEST_LEVEL_REACHED" and tail and tail[0].isdigit():
                label = "曾到达矿井第" + tail[0] + "层"
            elif rule == "PLAYER_STAT" and len(tail) >= 3:
                stat_id, minimum = tail[1:3]
                if re.fullmatch(r"mastery_[0-4]", stat_id):
                    label = (
                        "已解锁"
                        + ("耕种", "钓鱼", "采集", "采矿", "战斗")[int(stat_id[-1])]
                        + "精通"
                    )
                elif stat_id == "ticketPrizesClaimed":
                    label = "已用奖券兑换奖励至少" + minimum + "次"
                elif "(O)" + stat_id in item_names:
                    label = "已阅读《" + item_names["(O)" + stat_id] + "》"
                else:
                    label = "需要相应游戏进度（具体要求待补充）"
            elif (
                rule in ("PLAYER_HEARTS", "PLAYER_FRIENDSHIP_POINTS") and len(tail) >= 3
            ):
                who = {"Any": "任一人物", "AnyDateable": "任一可约会人物"}.get(
                    tail[1], npc_names.get(tail[1], "相关人物")
                )
                unit = "心" if rule == "PLAYER_HEARTS" else "点友谊"
                label = (
                    "与" + who + "的关系达到" + tail[2] + unit
                    if len(tail) == 3
                    else "与"
                    + who
                    + "的关系在"
                    + tail[2]
                    + "–"
                    + tail[3]
                    + unit
                    + "之间"
                )
            elif rule == "PLAYER_HAS_MAIL" and len(tail) >= 2:
                title = mail_titles.get(tail[1])
                scope = tail[2].lower() if len(tail) > 2 else "any"
                label = (
                    (
                        {
                            "received": "已收取",
                            "mailbox": "邮箱中有",
                            "tomorrow": "将于次日收到",
                        }.get(scope, "已寄出或收到")
                        + "信件《"
                        + title
                        + "》"
                    )
                    if title
                    else "需要相关信件进度（信件要求待补充）"
                )
            elif rule == "PLAYER_HAS_SEEN_EVENT":
                label = "已完成相关剧情（剧情名称待补充）"
            elif rule in ("PLAYER_HAS_ACHIEVEMENT", "PLAYER_HAS_ALL_ACHIEVEMENTS"):
                label = (
                    "已获得全部成就"
                    if rule.endswith("ALL_ACHIEVEMENTS")
                    else "需要相关成就（成就名称待补充）"
                )
            elif rule == "PLAYER_HAS_DIALOGUE_ANSWER":
                label = "需在相关剧情中作出指定选择（具体选项待补充）"
            elif rule == "PLAYER_HAS_CRAFTING_RECIPE":
                label = "已学会对应制作配方"
            elif rule == "PLAYER_HAS_CONVERSATION_TOPIC":
                label = "相关剧情话题生效期间"
            elif rule == "PLAYER_COMBAT_LEVEL" and len(tail) >= 2:
                label = "战斗等级至少" + tail[1] + "级"
            elif rule == "PLAYER_FARMHOUSE_UPGRADE" and len(tail) >= 2:
                label = farmhouse_upgrade_label(tail[1])
            elif rule == "PLAYER_NPC_RELATIONSHIP" and len(tail) >= 3:
                label = npc_relationship_label(
                    tail[1], tail[2:], npc_names, negate=negate
                )
                negate = False
            elif rule == "PLAYER_HAS_ITEM" and len(tail) >= 2:
                label = "持有" + item_names.get(
                    tail[1] if tail[1].startswith("(") else "(O)" + tail[1], "指定物品"
                )
            elif rule == "IS_MULTIPLAYER":
                label = "多人游戏"
            elif (
                rule
                in (
                    "PLAYER_BASE_FARMING_LEVEL",
                    "PLAYER_BASE_FISHING_LEVEL",
                    "PLAYER_BASE_FORAGING_LEVEL",
                    "PLAYER_BASE_MINING_LEVEL",
                    "PLAYER_COMBAT_LEVEL",
                )
                and len(tail) >= 2
            ):
                skill = dict(
                    FARMING="耕种",
                    FISHING="钓鱼",
                    FORAGING="采集",
                    MINING="采矿",
                    COMBAT="战斗",
                )[
                    rule.removeprefix("PLAYER_BASE_")
                    .removeprefix("PLAYER_")
                    .removesuffix("_LEVEL")
                ]
                label = skill + "基础等级至少" + tail[1] + "级"
            elif rule == "DAYS_PLAYED" and tail:
                label = "农场开办至少" + tail[0] + "天"
            elif rule in ("RANDOM", "SYNCED_RANDOM") and tail:
                probability = tail[-1]
                chance = (
                    percentage_text(Decimal(probability))
                    if re.fullmatch(r"0?\.\d+|[01]", probability)
                    else None
                )
                label = ("每日随机供货" if rule == "SYNCED_RANDOM" else "随机供货") + (
                    "，概率" + chance if chance is not None else ""
                )
            elif rule == "SYNCED_CHOICE":
                label = "按当天随机选择结果供货"
            elif rule == "DAY_OF_WEEK":
                label = "／".join(days.get(value, "指定星期") for value in tail)
            elif rule == "DAY_OF_MONTH":
                label = (
                    "每月单数日"
                    if tail == ["odd"]
                    else "每月双数日"
                    if tail == ["even"]
                    else "每月" + ("–".join(tail)) + "日"
                )
            elif rule == "SEASON":
                label = "／".join(
                    seasons.get(value.lower(), "指定季节") for value in tail
                )
            elif rule == "SEASON_DAY" and len(tail) % 2 == 0:
                label = "、".join(
                    seasons.get(tail[i].lower(), "指定季节") + tail[i + 1] + "日"
                    for i in range(0, len(tail), 2)
                )
            elif rule == "YEAR":
                label = (
                    "第" + ("–".join(tail)) + "年" + ("起" if len(tail) == 1 else "")
                )
            elif rule == "TIME":
                label = "开放时间" + (
                    "–".join(value[:-2] + ":" + value[-2:] for value in tail)
                )
            elif rule == "WEATHER":
                label = {"Rain": "雨天", "Storm": "雷雨天"}.get(
                    tail[-1] if tail else "", "指定天气"
                )
            elif rule == "ANY":
                label = "满足任一条件：" + "；或".join(
                    acquisition_condition_text(
                        value,
                        npc_names=npc_names,
                        mail_titles=mail_titles,
                        item_names=item_names,
                    )
                    for value in tail
                )
            elif rule == "WORLD_STATE_FIELD":
                label = "需要相应世界进度（具体要求待补充）"
            elif (
                rule == "S"
                and len(tail) == 2
                and tail[0] in ("Farming", "Fishing", "Foraging", "Mining", "Combat")
            ):
                label = (
                    dict(
                        Farming="耕种",
                        Fishing="钓鱼",
                        Foraging="采集",
                        Mining="采矿",
                        Combat="战斗",
                    )[tail[0]]
                    + "等级达到"
                    + tail[1]
                    + "级时学会配方"
                )
            if label is None:
                label = (
                    "另有获取条件（具体要求待补充）"
                    if re.search(r"[A-Za-z_]", term)
                    else term.strip()
                )
            label = "不满足「" + label + "」时" if negate else label
            if rule.startswith("PLAYER_") and tail:
                actor = {
                    "Host": "主机玩家",
                    "Any": "至少一位玩家（含离线玩家）",
                    "All": "所有玩家（含离线玩家）",
                }.get(tail[0])
                if actor:
                    label = actor + "：" + label
            labels.append(label)
    return "；".join(dict.fromkeys(labels))


def project_player_acquisitions(
    data, shops, *, npc_names=None, mail_titles=None, authored_offers=None
):
    """Add display and numeric purchase facts from explicit source rows."""
    data = copy.deepcopy(data)
    items = {row["id"]: row for row in data["items"]}
    item_names = {identity: row["name"] for identity, row in items.items()}
    offers = {
        (shop_id, str(row.get("Id") or "item:" + str(row.get("ItemId")))): (shop, row)
        for shop_id, shop in shops.items()
        for row in shop.get("Items") or []
    }
    offers.update(
        {
            key: value
            for key, value in (authored_offers or {}).items()
            if key not in offers
        }
    )
    for row in data["items"] + data["equipment"]:
        row["acquisitionStatusText"] = row["acquisitionStatusText"].replace(
            "本期", "当前资料中"
        )
        row["conditionText"] = acquisition_condition_text(
            row.get("conditionText", ""),
            npc_names=npc_names,
            mail_titles=mail_titles,
            item_names=item_names,
        )
        for effect in [
            *row.get("effects", []),
            *(row.get("heldEffect") or {}).get("effects", []),
        ]:
            effect["conditionText"] = acquisition_condition_text(
                effect.get("conditionText", ""),
                npc_names=npc_names,
                mail_titles=mail_titles,
                item_names=item_names,
            )
        if row.get("nativeType") == "T":
            row["toolTypeLabel"] = {
                "Axe": "斧头",
                "Hoe": "锄头",
                "Pickaxe": "十字镐",
                "WateringCan": "喷壶",
            }.get(row["nativeFields"].get("ClassName"), "工具")
        for entry in row["acquisitions"]:
            human = acquisition_condition_text(
                entry.get("conditionText", ""),
                npc_names=npc_names,
                mail_titles=mail_titles,
                item_names=item_names,
            )
            label = {
                "crafting": "制作",
                "tailoring": "缝纫机裁缝",
                "fishing-treasure": "钓鱼宝箱",
                "hidden-interaction": "隐藏互动",
            }.get(entry["kind"], "其他获取途径")
            cost, quantity = "", ""
            if entry["kind"] in ("shop", "recipe-shop"):
                label = entry["shopName"] + (
                    "（制作配方）" if entry.get("isRecipe") else ""
                )
                shop, offer = offers[(entry["shopId"], entry["offerId"])]
                native = offer.get("TradeItemId")
                trade_id = registry_item_id(str(native), set(items)) if native else None
                amount = offer.get("TradeItemAmount", 1) if native else None
                currency = shop.get("Currency", 0)
                quote = offer_price(entry.get("price"), offer, shop)
                entry["purchase"] = {
                    "currency": currency,
                    "price": entry.get("price"),
                    "quotedPrice": quote,
                    "tradeItemId": trade_id,
                    "tradeAmount": amount,
                }
                if native:
                    _need(
                        trade_id in items,
                        "Native trade material must exist: " + str(native),
                    )
                    cost = item_names[trade_id] + " ×" + str(amount)
                    entry["itemIds"] = list(
                        dict.fromkeys([*entry["itemIds"], trade_id])
                    )
                elif quote is not None:
                    cost = _number(quote) + {
                        0: "g",
                        1: "星星币",
                        2: "齐币",
                        4: "齐钻",
                    }.get(currency, "商店代币")
                else:
                    cost = "价格依商店实际供货"
                lower, upper = offer.get("MinStack", -1), offer.get("MaxStack", -1)
                quantity = (
                    (
                        str(lower) + "件"
                        if lower == upper
                        else str(lower) + "–" + str(upper) + "件"
                    )
                    if lower > 0 and upper > 0
                    else "按商店供货数量"
                )
                entry["text"] = label
            elif entry["kind"] == "tailoring":
                entry["text"] = label
                human = "使用可进入的缝纫机"
                if entry.get("randomResultIds"):
                    human += (
                        "；从" + str(len(entry["randomResultIds"])) + "款中随机获得一件"
                    )
                if "IsMale=true" in entry.get("conditionText", ""):
                    human += "；男性款式"
                elif "IsMale=false" in entry.get("conditionText", ""):
                    human += "；女性款式"
                for material in entry["materials"]:
                    candidates = material.get("itemIds") or (
                        [material["itemId"]] if material.get("itemId") else []
                    )
                    names = [item_names[identity] for identity in candidates]
                    content = (
                        "／".join(names)
                        if names
                        else "符合此配方的材料（具体材料待补充）"
                    )
                    material["text"] = (
                        "左槽：" if material["slot"] == "left" else "右槽："
                    ) + content
            elif entry["kind"] == "crafting":
                entry["text"] = label
            elif entry["kind"] == "hidden-interaction":
                hidden = {
                    "hidden:SpecialWaterDroppable": (
                        "古代玩偶 ×1",
                        "1块",
                        "在矿井100层湖边或火山顶层的特殊水面处，手持古代玩偶互动，消耗玩偶并获得遥远之石。",
                    ),
                    "hidden:legendarySword": (
                        "五彩碎片 ×1",
                        "1把",
                        "尚未通过此互动领取银河剑时，在沙漠三根柱子中央(37,11)手持五彩碎片，等待事件完成；获得银河剑并消耗碎片。",
                    ),
                    "hidden:GoldenScythe": (
                        "",
                        "1把",
                        "尚未领取且背包有空位时，与采石场矿井尽头的金色镰刀雕像互动，获得金镰刀。领取后再次互动只会传回矿井入口，不会重复发放。",
                    ),
                    "hidden:ForestPylon": (
                        "遥远之石 ×1",
                        "1把",
                        (
                            "在法师塔地下室将遥远之石交给森林晶塔，触发猫咪事件获得喵刀。"
                            "进入地下室可通过与法师达到1000友谊点（4心）后开放的入口，或从女巫小屋传送；"
                            "4心并非所有通路的必要条件。此互动允许再次交付石头。"
                        ),
                    ),
                }.get(entry["id"])
                cost, quantity, human = hidden or ("", "", "隐藏互动的具体步骤待补充")
            elif entry["kind"] == "fishing-treasure" and entry["id"] in (
                "fishing-treasure:(W)14",
                "fishing-treasure:(W)51",
            ):
                human = (
                    "钓鱼等级至少2级，且此武器尚未登记为已取得的特殊武器。抽中普通奖励的武器分支后（两次分支抽取分别为1/4和1/3），"
                    "再独立按5%×(1＋每日运气)×(离岸距离÷5)判定。宝箱出现、抽取轮数及金色宝箱专用奖励池另有前提，5%不是每个宝箱获得此武器的总概率。"
                    "此渠道产生的武器有随机先天附魔，并登记为特殊武器；其他渠道的同种武器不一定有相同附魔。"
                )
                quantity = "1把"
            else:
                human = "具体获取要求待补充"
            entry["player"] = {
                "label": label,
                "costText": cost,
                "quantityText": quantity,
                "conditionText": human,
            }
    return data


def player_acquisition_facts(root, entries, profile, data):
    """Resolve only declared same-version shop and language assets for display."""
    index = {entry["id"]: entry for entry in entries}
    prefix = (
        "combat.equipment.vanilla:"
        if profile == "vanilla"
        else "combat.equipment.runtime:"
    )
    shops = read_source_json(source_path(root, index[prefix + "Data/Shops"]))
    native_recipes = read_source_json(
        source_path(root, index[prefix + "Data/CraftingRecipes"])
    )
    recipe_ids = {"craft:" + recipe_id: recipe_id for recipe_id in native_recipes}
    for rows in (data["items"], data["equipment"]):
        for row in rows:
            for acquisition in row["acquisitions"]:
                if acquisition["kind"] == "crafting":
                    _need(
                        acquisition["id"] in recipe_ids,
                        "Current native crafting recipe identity required",
                    )
                    acquisition["nativeRecipeId"] = recipe_ids[acquisition["id"]]
    npc_names, mail_titles = {"Krobus": "科罗布斯"}, {}
    for identity, entry in index.items():
        if ":i18n/zh" not in identity:
            continue
        locale = read_source_json(source_path(root, entry))
        for key, value in locale.items():
            if not isinstance(value, str):
                continue
            if key.startswith("Name.") and key.count(".") == 1:
                npc_names[key[5:]] = value
            if key.startswith("Mail.") and "[#]" in value:
                mail_titles[key[5:]] = value.rsplit("[#]", 1)[1]
        if ":BF:" in identity:
            for name in ("Gunnar", "Sigurd", "Teren"):
                if name + "DisplayName" in locale:
                    npc_names["MadDog.HashtagBearFam." + name] = locale[
                        name + "DisplayName"
                    ]
    # Authored conditional offers are current rule consumers even when the
    # captured runtime branch did not include them. Locate their exact native
    # shop/offer pair in their declared source; never restore older products.
    native_pairs = {
        (shop_id, str(offer.get("Id") or "item:" + str(offer.get("ItemId"))))
        for shop_id, shop in shops.items()
        for offer in shop.get("Items") or []
    }
    missing = {
        (entry["shopId"], entry["offerId"])
        for row in data["items"]
        for entry in row["acquisitions"]
        if entry["kind"] in ("shop", "recipe-shop")
        and (entry["shopId"], entry["offerId"]) not in native_pairs
    }
    authored = {}
    documents = {
        reference.split("#", 1)[0]
        for row in data["items"]
        for entry in row["acquisitions"]
        if entry["kind"] in ("shop", "recipe-shop")
        and (entry["shopId"], entry["offerId"]) in missing
        for reference in entry["sourceRefs"]
        if ".author:" in reference
    }
    for identity in sorted(documents):
        document = read_source_json(source_path(root, index[identity]))
        for patch in document.get("Changes", []):
            if patch.get("Target") != "Data/Shops":
                continue
            target = patch.get("TargetField") or []
            entries = patch.get("Entries") or {}
            if len(target) == 2 and target[1] == "Items":
                shop_id = target[0]
                for key, offer in entries.items():
                    pair = (shop_id, str(offer.get("Id") or key))
                    if pair in missing:
                        authored[pair] = (shops.get(shop_id, {}), offer)
            elif not target:
                for shop_id, shop in entries.items():
                    if not isinstance(shop, dict):
                        continue
                    for offer in shop.get("Items") or []:
                        pair = (
                            shop_id,
                            str(offer.get("Id") or "item:" + str(offer.get("ItemId"))),
                        )
                        if pair in missing:
                            authored[pair] = (shop, offer)
    _need(
        missing <= set(authored),
        "Declared authored shop offers required: "
        + repr(sorted(missing - set(authored))),
    )
    return project_player_acquisitions(
        data,
        shops,
        npc_names=npc_names,
        mail_titles=mail_titles,
        authored_offers=authored,
    )


def project_placement_effects(root, entries, profile, data):
    """Describe the current animal-care devices and two cursed mannequins."""
    index = {entry["id"]: entry for entry in entries}
    source = "combat.equipment.semantic.PlacementDevices"
    text = (source_path(root, index[source])).read_text("utf8")
    for native in (
        'case "(BC)165":',
        'case "(BC)272":',
        "location is AnimalHouse",
        "pet(Game1.player, is_auto_pet: true)",
        'value.QualifiedItemId == "(BC)165"',
        "FarmAnimalHarvestType.HarvestWithTool",
        "if (wasAutoPet.Value)",
    ):
        _need(native in text, "Reviewed native placement behavior differs: " + native)
    prefix = (
        "combat.equipment.vanilla:"
        if profile == "vanilla"
        else "combat.equipment.runtime:"
    )
    asset_source = prefix + "Data/BigCraftables"
    native = read_source_json(source_path(root, index[asset_source]))
    effects = {
        "(BC)165": "放在鸡舍或畜棚内，自动收集该建筑动物当天的产物，包括需要挤奶或剪毛的产物；产物保存在设备内，空间不足时无法收取。不会收集室外挖出的松露，也不提供抚摸效果。",
        "(BC)272": "放在鸡舍或畜棚内，每天自动抚摸该建筑中的动物；当天仍可手动抚摸以补足额外友谊收益；自动抚摸本身提供的友谊收益低于手动抚摸。",
    }
    mannequin_source = "combat.equipment.semantic.Mannequin"
    mannequin_text = (source_path(root, index[mannequin_source])).read_text("utf8")
    for token in (
        "public override bool placementAction(",
        "public override bool checkForAction(",
        "public override bool performObjectDropInAction(",
        "public override bool performToolAction(",
        "public override void DayUpdate()",
        "facing.Value = (facing.Value + 1) % 4",
        "if (!(t is MeleeWeapon) && t.isHeavyHitter())",
        "Location is FarmHouse || Location is IslandFarmHouse || Location is Shed",
        "TileLocation.X > 33f && TileLocation.Y > 14f",
        "shirtItem.Value == null || pantsItem.Value == null",
        "Game1.random.NextDouble() < 0.005 && !mannequin.swappedWithFarmerTonight.Value",
    ):
        _need(
            token in mannequin_text,
            "Reviewed native mannequin placement rule differs: " + token,
        )
    mannequin_asset_source = "combat.equipment.vanilla:Data/Mannequins"
    mannequins = read_source_json(source_path(root, index[mannequin_asset_source]))
    cursed_ids = {"(M)CursedMannequinFemale", "(M)CursedMannequinMale"}
    for item in data["items"]:
        item["placementEffect"] = None
        if item["id"] in effects:
            native_id = item["id"][4:]
            _need(
                native_id in native,
                "Existing native animal-care device definition required",
            )
            item["placementEffect"] = dict(
                id=item["id"] + ":placement-effect",
                text=effects[item["id"]],
                sourceRefs=[
                    asset_source + "#" + native_id,
                    source + "#Object.DayUpdate",
                    source
                    + (
                        "#FarmAnimal.dayUpdate"
                        if native_id == "165"
                        else "#FarmAnimal.pet"
                    ),
                ],
            )
        elif item["id"] in cursed_ids:
            native_id = item["id"][3:]
            _need(
                item["nativeType"] == "M" and mannequins[native_id]["Cursed"] is True,
                "Current native cursed mannequin definition required",
            )
            item["placementEffect"] = dict(
                id=item["id"] + ":placement-effect",
                text="可放置并装配帽子、上衣、裤子和鞋。手持服饰可替换对应槽，原物品掉落；未拿着服饰互动时，空模特旋转，已装服饰的模特与玩家整套换装。使用斧、镐等非武器重工具，先逐件取下服饰，清空后再敲击可收回。"
                "诅咒隔夜机制仅在农舍、姜岛农舍或棚屋运行：可能挪动、移到床边或改动墙纸与地板。玩家身穿上衣和裤子在这些房间过夜时，原生每次换装判定概率为0.5%，成功后同夜不会再次交换。"
                "放到皮埃尔杂货店右下区域（格坐标X>33且Y>14）过夜，可解除诅咒并变成普通假人模特。",
                sourceRefs=[
                    mannequin_asset_source + "#" + native_id,
                    *(
                        mannequin_source + "#" + member
                        for member in (
                            "Mannequin.placementAction",
                            "Mannequin.checkForAction",
                            "Mannequin.performObjectDropInAction",
                            "Mannequin.performToolAction",
                            "Mannequin.DayUpdate",
                            "Farmer.dayupdate",
                        )
                    ),
                ],
            )
    return data


def project_shop_names(data, names):
    """Attach declared native-shop display names without changing offer IDs."""
    data = copy.deepcopy(data)
    for rows in (data["items"], data["equipment"]):
        for row in rows:
            for acquisition in row["acquisitions"]:
                if acquisition["kind"] not in ("shop", "recipe-shop"):
                    continue
                label, references = names.get(
                    acquisition["shopId"], ("相关商店（具体店名待补充）", [])
                )
                acquisition["shopName"] = label
                price = acquisition.get("price")
                acquisition["text"] = label + (
                    "，基础价格 " + _number(price) + "g"
                    if price is not None and price >= 0
                    else ""
                )
                acquisition["text"] += (
                    "；购买制作配方，之后仍需准备材料。"
                    if acquisition.get("isRecipe")
                    else "；购买成品，实际供货依条件。"
                )
                acquisition["sourceRefs"] = list(
                    dict.fromkeys(acquisition["sourceRefs"] + references)
                )
    return data


def project_recipe_unlocks(data, skills):
    """Describe native no-auto-unlock recipes through their explicit grants.

    CraftingRecipes' literal ``null`` is a native automatic-learning sentinel,
    not a player requirement or evidence that a recipe is available initially.
    Skill recipe-output references already identify the actual recipe and item;
    only that native pair joins the two fact sets. Display names remain labels.
    """
    data = copy.deepcopy(data)
    grants = {}
    for skill in skills:
        for level in skill["levels"]:
            for ref in level["unlockRefs"]:
                if ref["kind"] != "recipe-output":
                    continue
                pair = ("craft:" + ref["recipeId"], ref["itemId"])
                entry = grants.setdefault(pair, [])
                identity = (skill["id"], level["level"])
                if any(grant["identity"] == identity for grant in entry):
                    continue
                entry.append(
                    dict(
                        identity=identity,
                        label=skill["name"] + " " + str(level["level"]) + "级",
                        sourceRefs=ref["sourceRefs"],
                    )
                )
    for rows in (data["items"], data["equipment"]):
        for row in rows:
            for acquisition in row["acquisitions"]:
                if (
                    acquisition["kind"] != "crafting"
                    or acquisition["conditionText"] != "null"
                ):
                    continue
                matches = grants.get((acquisition["id"], row["id"]))
                condition = (
                    "配方学习条件未收录"
                    if not matches
                    else "达到" + matches[0]["label"] + "时解锁制作配方"
                    if len(matches) == 1
                    else "达到以下任一等级时解锁制作配方："
                    + "或".join(grant["label"] for grant in matches)
                )
                acquisition["conditionText"] = condition
                acquisition["text"] = "制作配方"
                if "player" in acquisition:
                    acquisition["player"]["conditionText"] = condition
                acquisition["sourceRefs"] = list(
                    dict.fromkeys(
                        acquisition["sourceRefs"]
                        + [
                            ref
                            for grant in matches or []
                            for ref in grant["sourceRefs"]
                        ]
                    )
                )
    return data


def project_held_effects(data):
    """Separate a native item's held Buff from an equipment-slot identity.

    The retained capture records SpaceCore's complete effect extensions. Its
    ``held-or-tool-attachment`` records describe detection by ActiveItem or
    Tool.attachments, not a Trinket slot. Preserve those native facts on the
    base item; neither display names nor the presence of a Buff grant a slot.
    ``prepare`` and the declared-capture adapter share this projection.
    """
    data = copy.deepcopy(data)
    items = {item["id"]: item for item in data["items"]}
    for item in items.values():
        item.setdefault("heldEffect", None)
    equipment = []
    for row in data["equipment"]:
        if row["slot"] != "held-or-tool-attachment":
            equipment.append(row)
            continue
        item = items[row["itemId"]]
        _need(
            item["nativeType"] in ("O", "T")
            and row["nativeType"] == item["nativeType"],
            "Held-only effect must preserve its actual ordinary item or tool type",
        )
        _need(item["heldEffect"] is None, "One native held-effect extension per item")
        _need(
            row["effects"], "A held-effect extension needs its complete native effects"
        )
        references = list(
            dict.fromkeys(
                ref for effect in row["effects"] for ref in effect["sourceRefs"]
            )
        )
        usage = (
            "作为当前手持工具时持续生效；切换物品后停止刷新，同一物品的重复副本不叠加。"
            if item["nativeType"] == "T"
            else "手持此物品，或将其装入允许的工具附件槽时持续生效；移开后停止刷新，同一物品的重复副本不叠加。"
        )
        effects = copy.deepcopy(row["effects"])
        wearable_source = "combat.equipment.spacecore:SpaceCore.VanillaAssetExpansion.VanillaAssetExpansion#GameLoop_UpdateTicking"
        for effect in effects:
            if (
                effect["id"].startswith("wearable:")
                and effect["id"].endswith(":mechanism")
                and wearable_source in effect["sourceRefs"]
            ):
                effect["overview"] = False
        item["heldEffect"] = dict(
            effects=effects, usageText=usage, sourceRefs=references
        )
    data["equipment"] = equipment
    coverage = data.get("coverage")
    if coverage is not None:
        coverage["equipment"] = len(equipment)
        coverage["categories"] = {
            category: sum(row["categoryId"] == category for row in equipment)
            for category in CATEGORIES
        }
    validate_item_held_effects(data["items"])
    return data


def _shop_names(root, entries, profile):
    """Resolve player shop labels from declared shop/owner and locale identities.

    Named owners use their native NPC IDs; anonymous shops have explicit
    native-shop labels. No item/display-name lookup or parsing an ID into a
    supposed character is used. Unnamed author vendors keep a meaningful
    source-backed shop role without inventing a translated personal name.
    """
    index = {row["id"]: row for row in entries}
    cached = {}

    def read(source_id):
        _need(source_id in index, "Declared shop source required " + source_id)
        if source_id not in cached:
            cached[source_id] = read_source_json(source_path(root, index[source_id]))
        return cached[source_id]

    def label(source_id, key):
        values = read(source_id)
        _need(
            key in values and isinstance(values[key], str) and values[key],
            "Declared shop localization key required " + source_id + "#" + key,
        )
        return values[key], [source_id + "#" + key]

    prefix = (
        "combat.equipment.vanilla:"
        if profile == "vanilla"
        else "combat.equipment.runtime:"
    )
    shop_source = prefix + "Data/Shops"
    shops = read(shop_source)
    result = {
        shop_id: (
            "相关商店（具体店名待补充）",
            [shop_source + "#" + shop_id + "/Owners"],
        )
        for shop_id in shops
    }

    def put(shop_id, name, refs=()):
        if shop_id in shops:
            result[shop_id] = (
                name,
                list(dict.fromkeys([shop_source + "#" + shop_id + "/Owners", *refs])),
            )

    # Native NPC IDs and the Chinese names used by the captured game. Author
    # locales below provide explicit names and source references for Mod NPCs.
    npc_names = {
        "Abigail": "阿比盖尔",
        "Alex": "亚历克斯",
        "Caroline": "卡洛琳",
        "Clint": "克林特",
        "Demetrius": "德米特里厄斯",
        "Elliott": "艾利欧特",
        "Emily": "艾米丽",
        "Evelyn": "艾芙琳",
        "George": "乔治",
        "Gus": "格斯",
        "Haley": "海莉",
        "Harvey": "哈维",
        "Jas": "贾斯",
        "Jodi": "乔迪",
        "Kent": "肯特",
        "Leah": "莉亚",
        "Leo": "雷欧",
        "Marnie": "玛妮",
        "Maru": "玛鲁",
        "Pam": "潘姆",
        "Penny": "潘妮",
        "Pierre": "皮埃尔",
        "Robin": "罗宾",
        "Sam": "山姆",
        "Sebastian": "塞巴斯蒂安",
        "Shane": "谢恩",
        "Vincent": "文森特",
        "Willy": "威利",
        "Marlon": "马龙",
        "Sandy": "桑迪",
        "Krobus": "科罗布斯",
        "Dwarf": "矮人",
        "MisterQi": "齐先生",
    }
    npc_refs = {}
    if profile == "modded":
        for source_id in index:
            if ":i18n/zh" not in source_id:
                continue
            for key, name in read(source_id).items():
                if (
                    key.startswith("Name.")
                    and key.count(".") == 1
                    and isinstance(name, str)
                    and name
                ):
                    npc_names[key[5:]] = name
                    npc_refs[key[5:]] = [source_id + "#" + key]

    desert_stalls = {
        "DesertFestival_Abigail",
        "DesertFestival_Alex",
        "DesertFestival_Caroline",
        "DesertFestival_Clint",
        "DesertFestival_Demetrius",
        "DesertFestival_Elliott",
        "DesertFestival_Emily",
        "DesertFestival_Evelyn",
        "DesertFestival_George",
        "DesertFestival_Gus",
        "DesertFestival_Haley",
        "DesertFestival_Harvey",
        "DesertFestival_Jas",
        "DesertFestival_Jodi",
        "DesertFestival_Kent",
        "DesertFestival_Leah",
        "DesertFestival_Leo",
        "DesertFestival_Marnie",
        "DesertFestival_Maru",
        "DesertFestival_Pam",
        "DesertFestival_Penny",
        "DesertFestival_Pierre",
        "DesertFestival_Robin",
        "DesertFestival_Sam",
        "DesertFestival_Sebastian",
        "DesertFestival_Shane",
        "DesertFestival_Vincent",
    }
    for shop_id, shop in shops.items():
        owners = list(
            dict.fromkeys(
                owner.get("Name")
                for owner in shop.get("Owners") or []
                if owner.get("Name") in npc_names
            )
        )
        if owners:
            put(
                shop_id,
                "／".join(npc_names[owner] for owner in owners)
                + ("（沙漠节摊位）" if shop_id in desert_stalls else "商店"),
                [ref for owner in owners for ref in npc_refs.get(owner, [])],
            )

    native_labels = {
        "AnimalShop": "玛妮牧场",
        "Blacksmith": "铁匠铺",
        "Carpenter": "木匠商店",
        "Casino": "赌场",
        "DesertTrade": "沙漠商人",
        "DesertFestival_EggShop": "沙漠节三花蛋商店",
        "Dwarf": "矿井矮人商店",
        "FishShop": "威利的鱼店",
        "HatMouse": "帽子老鼠商店",
        "Hospital": "哈维诊所",
        "IceCreamStand": "冰淇淋摊",
        "IslandTrade": "姜岛商人",
        "Joja": "Joja超市",
        "QiGemShop": "齐先生的核桃房",
        "Raccoon": "浣熊商店",
        "ResortBar": "姜岛度假村酒吧",
        "Saloon": "星之果实餐吧",
        "Sandy": "沙漠绿洲商店",
        "SeedShop": "皮埃尔杂货店",
        "ShadowShop": "科罗布斯商店",
        "Traveler": "旅行货车",
        "VolcanoShop": "火山商店",
        "Festival_DanceOfTheMoonlightJellies_Pierre": "月光水母节皮埃尔商店",
        "Festival_EggFestival_Pierre": "复活节皮埃尔商店",
        "Festival_FeastOfTheWinterStar_Pierre": "冬日星盛宴皮埃尔商店",
        "Festival_FlowerDance_Pierre": "花舞节皮埃尔商店",
        "Festival_Luau_Pierre": "夏威夷宴会皮埃尔商店",
        "Festival_SpiritsEve_Pierre": "万灵节皮埃尔商店",
        "Festival_FestivalOfIce_TravelingMerchant": "冰雪节旅行货车",
        "Festival_StardewValleyFair_StarTokens": "星露谷展览会星星币商店",
        "Festival_NightMarket_MagicBoat_Day1": "夜市第1日魔法货船",
        "Festival_NightMarket_MagicBoat_Day2": "夜市第2日魔法货船",
        "Festival_NightMarket_MagicBoat_Day3": "夜市第3日魔法货船",
    }
    for shop_id, name in native_labels.items():
        put(shop_id, name)

    locale = (
        "combat.equipment.vanilla:Strings/StringsFromCSFiles.zh-CN"
        if profile == "vanilla"
        else "combat.equipment.runtime:Strings/StringsFromCSFiles"
    )
    name, refs = label(locale, "MapPage.cs.11099")
    put("AdventureShop", name, refs)
    strings_16 = prefix + (
        "Strings/1_6_Strings.zh-CN" if profile == "vanilla" else "Strings/1_6_Strings"
    )
    name, refs = label(strings_16, "Bookseller")
    put("Bookseller", name, refs)
    put("BooksellerTrade", name + "（换书）", refs)
    if profile == "modded":
        declarations = {
            "Traveler": (
                "combat.equipment.author:SVE:i18n/zh.json",
                "DisplayName.TravellingMerchant",
                "",
            ),
            "FlashShifter.StardewValleyExpandedCP_AlesiaVendor": (
                "combat.equipment.author:SVE:i18n/zh.json",
                "Name.Alesia",
                "商店",
            ),
            "FlashShifter.StardewValleyExpandedCP_IsaacVendor": (
                "combat.equipment.author:SVE:i18n/zh.json",
                "Name.Isaac",
                "商店",
            ),
            "RSVFayeShop": (
                "combat.equipment.author:RSV:i18n/zh.json",
                "Name.Faye",
                "商店",
            ),
            "RSVJioShop": (
                "combat.equipment.author:RSV:i18n/zh.json",
                "Name.Jio",
                "商店",
            ),
            "DN.SnS_LMArmory": (
                "combat.equipment.author:SNS:i18n/zh/zh.json",
                "miscellaneous.mapname.LionsMane.True",
                "商店",
            ),
            "MadDog.HashtagBearFam_GunShop": (
                "combat.equipment.author:BF:i18n/zh.json",
                "GunnarDisplayName",
                "商店",
            ),
            "FlashShifter.StardewValleyExpandedCP_SophiaLedger": (
                "combat.equipment.author:SVE:i18n/zh.json",
                "DisplayName.SophiaLedger",
                "",
            ),
            "RSVHeapsStore": (
                "combat.equipment.author:RSV:i18n/zh.json",
                "Minecart.Heaps",
                "",
            ),
            "RSVJericShop": (
                "combat.equipment.author:RSV:i18n/zh.json",
                "Name.Jeric",
                "商店",
            ),
            "RSVKimpoiShop": (
                "combat.equipment.author:RSV:i18n/zh.json",
                "Name.Kimpoi",
                "果园商店",
            ),
            "RSVMalayaRecipes": (
                "combat.equipment.author:RSV:i18n/zh.json",
                "Custom_Ridgeside_AlissaHouse.Name",
                "（配方）",
            ),
            "RSVPikaRecipes": (
                "combat.equipment.author:RSV:i18n/zh.json",
                "Pikas",
                "（配方）",
            ),
            "RSVEggFestKeahiTrinnie": (
                "combat.equipment.author:RSV:i18n/zh.json",
                "RSVEggFestKeahiTrinnie",
                "",
            ),
            "Lemurkat.EastScarp_JojaMetroMart": (
                "combat.equipment.author:ES:i18n/zh.json",
                "lookup.jojametro",
                "",
            ),
        }
        declarations.update(
            {
                f"RSVMysticFalls{number}": (
                    "combat.equipment.author:RSV:i18n/zh.json",
                    f"Custom_Ridgeside_MysticFalls{number}.Name",
                    "",
                )
                for number in (1, 2, 3)
            }
        )
        for shop_id, (source_id, key, suffix) in declarations.items():
            name, refs = label(source_id, key)
            put(shop_id, name + suffix, refs)

        # These anonymous authored vendors have no captured Chinese personal
        # name. Their native shop definitions/dialogue identify their role.
        for shop_id in shops:
            request = shop_context_request(shop_id)
            if request is None:
                continue
            pack, key = request
            text, refs = label("combat.equipment.author:" + pack + ":i18n/zh.json", key)
            name, refs = resolve_shop_context(shop_id, text, refs)
            put(shop_id, name, refs)
    return result


def acquisition_facts(*, profile, items, shops, tailoring, furniture_ids, categories):
    """Explicit supplementary shop/real-tailoring facts from native inputs.

    Tailoring ingredient candidates are OR choices within each required slot;
    they never become AND content dependencies. Recipe conditions stay facts.
    """
    index = {item["id"]: item for item in items}
    registry_ids = set(index) | {"(F)" + key for key in furniture_ids}
    output = {}
    existing = {
        key: {row["id"] for row in item["acquisitions"]} for key, item in index.items()
    }

    def add(item_id, record):
        if item_id in index and record["id"] not in existing[item_id]:
            output.setdefault(item_id, []).append(record)
            existing[item_id].add(record["id"])

    for shop_id, shop in shops.items():
        for offer in shop.get("Items") or []:
            native = offer.get("ItemId")
            if not native or " " in native or "{{" in native:
                continue
            item_id = registry_item_id(native, registry_ids)
            if item_id not in index:
                continue
            offer_id = str(offer.get("Id") or ("item:" + item_id))
            identity = "shop:" + shop_id + ":" + offer_id
            owner = index[item_id]["pack"] if profile == "modded" else "V"
            condition = "；".join(
                str(value)
                for value in (shop.get("Condition"), offer.get("Condition"))
                if value
            )
            price = offer.get("Price", -1)
            recipe_offer = bool(offer.get("IsRecipe"))
            add(
                item_id,
                dict(
                    id=identity,
                    kind="recipe-shop" if recipe_offer else "shop",
                    pack=owner,
                    requires=list(index[item_id]["requires"]),
                    shopId=shop_id,
                    offerId=offer_id,
                    text="商店 "
                    + shop_id
                    + (
                        "，基础价格 " + str(price) + "g"
                        if type(price) in (int, float) and price >= 0
                        else ""
                    )
                    + (
                        "；购买的是制作配方，之后仍需准备制作材料。"
                        if recipe_offer
                        else "；购买成品，实际供货依条件。"
                    ),
                    itemIds=[item_id],
                    price=price if type(price) in (int, float) and price >= 0 else None,
                    isRecipe=recipe_offer,
                    conditionText=condition,
                    sourceRefs=[
                        _asset_ref(profile, "Data/Shops", shop_id + "/" + offer_id),
                        "combat.equipment.acquisition:ItemRegistry#GetTypeDefinitionFor",
                    ],
                ),
            )
    category_tags = {
        -4: "category_fish",
        -75: "category_vegetable",
        -79: "category_fruits",
    }

    def sanitize(value):
        return str(value).strip().lower().replace(" ", "_").replace("'", "")

    tags = {}
    for item in items:
        values = {str(value).lower() for value in item["contextTags"]}
        if item.get("nativeName"):
            values.add("item_" + sanitize(item["nativeName"]))
        raw_id = item["id"].split(")", 1)[1]
        values.add("id_" + item["nativeType"].lower() + "_" + raw_id.lower())
        if categories.get(item["id"]) in category_tags:
            values.add(category_tags[categories[item["id"]]])
        tags[item["id"]] = values
    tag_labels = {
        "item_cloth": "布料",
        "category_fish": "鱼类",
        "category_vegetable": "蔬菜",
        "category_fruits": "水果",
        "season_spring": "春季材料",
        "season_summer": "夏季材料",
        "season_fall": "秋季材料",
        "flower_item": "花卉",
        "fruit_tree_item": "果树产物",
        "ore_item": "矿石",
        "fish_crab_pot": "蟹笼产物",
        "fish_ocean": "海鱼",
    }
    for recipe in tailoring:
        recipe_id = recipe["Id"]
        first, second = recipe["FirstItemTags"], recipe["SecondItemTags"]
        materials = []
        for slot, required, consumed in (
            ("left", first, True),
            ("right", second, recipe["SpendRightItem"]),
        ):
            candidates = [
                key
                for key, values in tags.items()
                if all(tag.lower() in values for tag in required)
            ]
            requirement = " ＋ ".join(
                tag_labels.get(tag.lower(), tag) for tag in required
            )
            label = ("左槽" if slot == "left" else "右槽") + "：任选1件符合条件的材料"
            label += (
                "（需全部标签："
                + requirement
                + ("；消耗1件）" if consumed else "；保留材料）")
            )
            materials.append(
                dict(
                    slot=slot,
                    itemId=candidates[0] if len(candidates) == 1 else None,
                    itemIds=candidates,
                    requiredTags=list(required),
                    count=1,
                    consumed=consumed,
                    text=label,
                )
            )
        feminine, random_ids = (
            recipe.get("CraftedItemIdFeminine"),
            recipe.get("CraftedItemIds") or [],
        )
        results = list(
            dict.fromkeys(
                [
                    value
                    for value in [recipe.get("CraftedItemId"), feminine, *random_ids]
                    if value
                ]
            )
        )
        for target in results:
            if target not in index:
                continue
            condition = "使用可进入的缝纫机；左右槽材料各满足列出的全部原生标签。"
            if feminine:
                condition += (
                    "原生角色IsMale="
                    + ("false" if target == feminine else "true")
                    + "时产出此款式。"
                )
            if random_ids:
                condition += (
                    "从"
                    + str(len(random_ids))
                    + "种原生候选中等概率随机选1件，不是同时产出。"
                )
            record = dict(
                id="tailoring:" + recipe_id + ":" + target,
                kind="tailoring",
                pack="V",
                requires=[],
                text="缝纫机裁缝："
                + "；".join(material["text"] for material in materials)
                + "；每次产出1件。原生配方按清单顺序取第一个匹配项。",
                materials=copy.deepcopy(materials),
                itemIds=[
                    material["itemId"] for material in materials if material["itemId"]
                ],
                outputCount=1,
                recipeId=recipe_id,
                resultIds=results,
                randomResultIds=random_ids,
                conditionText=condition,
                sourceRefs=[
                    "combat.equipment.acquisition:Data/TailoringRecipes#" + recipe_id,
                    "combat.equipment.acquisition:TailoringMenu#CraftItem",
                    "combat.equipment.acquisition:ItemContextTagManager#GetBaseContextTags",
                ],
            )
            add(target, record)
    return output


def apply_acquisition_facts(data, additions):
    """Merge current supplementary facts once, with explicit unknown status."""
    data = copy.deepcopy(data)
    for rows in (data["items"], data["equipment"]):
        for row in rows:
            known = {value["id"] for value in row["acquisitions"]}
            row["acquisitions"].extend(
                copy.deepcopy(value)
                for value in additions.get(row["id"], [])
                if value["id"] not in known
            )
            row["acquisitionStatusText"] = (
                "已收录获取渠道；实际可获得性按对应条件判断。"
                if row["acquisitions"]
                else "本期尚未收录获取渠道。"
            )
    data["coverage"].setdefault("notes", []).append(
        dict(
            id="acquisition-channels",
            text="获取资料收录常规商店、制作、原版裁缝和已核隐藏互动；怪物、讨伐奖励与工艺转化按同一图鉴中的原生物品引用关联。不代表已穷尽每件物品的所有替代渠道，未收录者明确标记。",
        )
    )
    data["coverage"]["acquisitionKnownEquipment"] = sum(
        bool(row["acquisitions"]) for row in data["equipment"]
    )
    data["coverage"]["acquisitionUnknownEquipment"] = sum(
        not row["acquisitions"] for row in data["equipment"]
    )
    return data


def prepare(
    *,
    profile,
    assets,
    identities,
    wearable_rules=(),
    native_effects=None,
    modified_by=None,
    vanilla=None,
    coverage=None,
    acquisition_sources=None,
):
    """Adapt explicit sources into equipment records without mutating any input.

    ``identities`` is keyed by qualified native ID and owns pack/dependencies,
    source refs and author conditions. It is not inferred from a display name.
    ``wearable_rules`` references a real Buff ID and an explicit native item ID.
    Current-snapshot applicability never removes author-proven event branches.
    """
    _need(profile in ("vanilla", "modded"), "Current combat equipment profile required")
    strings = assets["Strings"]

    def text(value):
        if value is None:
            return ""

        def replace(match):
            asset = match[1].replace("\\", "/")
            arguments = shlex.split(match[2])
            key = arguments[0]
            _need(
                key in strings.get(asset, {}),
                "Missing combat localization " + asset + ":" + key,
            )
            result = strings[asset][key]
            return result.format(*arguments[1:]) if len(arguments) > 1 else result

        result = LOCALIZED.sub(replace, str(value))
        _need(
            "[LocalizedText " not in result and "{{" not in result,
            "Unresolved combat display text " + result[:100],
        )
        return result

    items = {}
    records = {}
    for asset, qualifier in QUALIFIERS.items():
        for key, native in assets.get(asset, {}).items():
            item_id = "(" + qualifier + ")" + key
            identity = identities.get(item_id)
            if identity is None:
                continue  # Explicitly outside the supported source catalogue.
            _need(identity["pack"] in PACKS, "Unsupported combat item owner " + item_id)
            if isinstance(native, str):
                parts = native.split("/")
                _need(
                    asset in ("Boots", "Hats") and len(parts) >= 6,
                    "Invalid legacy native item definition " + item_id,
                )
                native_name, description = parts[:2]
                name = (
                    parts[6]
                    if asset == "Boots" and len(parts) > 6
                    else parts[5]
                    if asset == "Hats" and parts[5]
                    else native_name
                )
                name, description = text(name), text(description)
            else:
                native_name = native.get("Name")
                name = text(native.get("DisplayName") or native_name)
                description = text(native.get("Description"))
            _need(name, "Combat item needs an actual display name " + item_id)
            common = dict(
                id=item_id,
                name=name,
                pack=identity["pack"],
                requires=list(identity.get("requires", [])),
                description=description,
                conditionText=identity.get("conditionText", ""),
                sourceRefs=list(identity["sourceRefs"]),
            )
            items[item_id] = dict(
                **common,
                nativeType=qualifier,
                nativeName=native_name,
                icon=identity.get("icon"),
                conditions=copy.deepcopy(identity.get("conditions", [])),
                acquisitions=[],
                contextTags=copy.deepcopy(native.get("ContextTags") or [])
                if isinstance(native, dict)
                else [],
                itemType=native.get("Type") if isinstance(native, dict) else None,
                nativeFields={
                    key: copy.deepcopy(native.get(key))
                    for key in (
                        "ClassName",
                        "UpgradeLevel",
                        "ConventionalUpgradeFrom",
                        "CustomFields",
                    )
                }
                if isinstance(native, dict)
                else {},
            )
            if identity.get("equipmentUnavailableText"):
                items[item_id]["equipmentUnavailableText"] = identity[
                    "equipmentUnavailableText"
                ]
            projected = next(
                (
                    effect.get("descriptionText")
                    for effect in (native_effects or {}).get(item_id, [])
                    if effect.get("descriptionText")
                ),
                None,
            )
            if projected:
                items[item_id]["descriptionTemplate"] = items[item_id]["description"]
                items[item_id]["description"] = projected
            records[item_id] = native

    equipment = []
    for item_id, item in items.items():
        if item.get("equipmentUnavailableText"):
            continue
        source = records[item_id]
        native_type = item["nativeType"]
        category, slot, mechanism = None, None, ""
        stats = dict.fromkeys(STATS_UNITS)
        if native_type == "W":
            custom = source.get("CustomFields") or {}
            stats.update(
                {target: source.get(field) for field, target in STAT_FIELDS.items()}
            )
            if source["Type"] == 4:
                category, slot = "ranged", "weapon"
                stats = dict.fromkeys(STATS_UNITS)
                mechanism = "原生弹弓；伤害由允许装填的弹药及弹弓倍率决定，定义中的占位近战伤害和速度不作为实战属性。"
            elif str(custom.get("Bow", "")).lower() == "true":
                category, slot = "ranged", "weapon"
                stats = dict.fromkeys(STATS_UNITS)
                mechanism = (
                    "枪械使用匹配子弹，伤害取决于弹药及已说明的武器规则；不是零伤害近战武器。"
                    if str(custom.get("Bullets", "")).lower() == "true"
                    else "弓使用匹配箭矢，伤害取决于弹药及已说明的武器规则；不是零伤害近战武器。"
                )
            elif "DN.SnS_Shield" in custom:
                category, slot = "shields", "offhand"
                stats["armorValue"] = (
                    float(custom["ArmorValue"]) if "ArmorValue" in custom else None
                )
                mechanism = "剑与魔法的副手盾牌；护甲容量与原版防御分别计算，格挡和投掷取决于相应规则与技能。"
            elif item_id in {
                "(W)FlashShifter.StardewValleyExpandedCP_Heavy_Shield",
                "(W)Rafseazz.RSVCP_Ridgeback_Hardshell",
            }:
                category, slot = "shields", "weapon"
                mechanism = "原生近战武器类型的盾牌；使用其原生防御及武器行为，不套用剑与魔法副手格挡或护甲容量。"
            else:
                category, slot = "melee", "weapon"
        elif native_type == "B":
            category, slot = "boots", "boots"
            fields = source.split("/")
            stats["defense"], stats["immunity"] = int(fields[3]), int(fields[4])
        elif native_type in ("S", "P"):
            category, slot = "clothing", "shirt" if native_type == "S" else "pants"
        elif native_type == "H":
            category, slot = "hats", "hat"
        elif native_type == "TR":
            category = "trinkets"
            custom = source.get("CustomFields") or {}
            slot = (
                "weapon-keychain"
                if any(key.lower() == "keychain_item" for key in custom)
                else "trinket"
            )
            if slot == "weapon-keychain":
                mechanism = "剑与魔法的钥饰，装入“国王万岁”武器的钥饰附件槽；不是普通饰品栏可直接佩戴的饰品。"
        elif native_type == "T" and source.get("ClassName") == "Slingshot":
            category, slot = "ranged", "weapon"
            mechanism = "弹弓装填游戏允许的弹药，基础伤害取决于弹药及弹弓等级；此处不模拟角色的最终伤害。"
        elif native_type == "O":
            custom = source.get("CustomFields") or {}
            if "ArmorValue" in custom and "armor_item" in (
                source.get("ContextTags") or []
            ):
                category, slot = "armor", "armor"
                stats["armorValue"] = float(custom["ArmorValue"])
                mechanism = (
                    "剑与魔法的独立护甲槽及护甲容量；不等同原版防御，不按衣物类型推断。"
                )
            elif source.get("Type") == "Ring" or source.get("Category") == -96:
                category, slot = "rings", "ring"
            elif "keychain_item" in (source.get("ContextTags") or []):
                category, slot = "trinkets", "weapon-keychain"
                mechanism = "剑与魔法的钥饰附件，保留原生普通物品类型；装入对应武器附件槽后使用。"
        if category is None:
            continue
        common = {
            key: copy.deepcopy(item[key])
            for key in (
                "id",
                "name",
                "pack",
                "requires",
                "description",
                "conditionText",
                "sourceRefs",
            )
        }
        row = dict(
            **common,
            itemId=item_id,
            categoryId=category,
            slot=slot,
            stats=stats,
            statsUnits=dict(STATS_UNITS),
            effects=[],
            acquisitions=[],
            mechanismText=mechanism,
            conditions=copy.deepcopy(item["conditions"]),
            nativeType=native_type,
        )
        if native_type == "W":
            row["weaponType"] = source["Type"]
            row["nativeFields"] = {
                key: copy.deepcopy(source.get(key))
                for key in (
                    "Precision",
                    "AreaOfEffect",
                    "MineBaseLevel",
                    "MineMinLevel",
                    "CanBeLostOnDeath",
                    "Projectiles",
                    "CustomFields",
                )
            }
        elif native_type in ("S", "P"):
            row["nativeFields"] = {
                key: copy.deepcopy(source.get(key))
                for key in (
                    "CanBeDyed",
                    "IsPrismatic",
                    "CanChooseDuringCharacterCustomization",
                    "HasSleeves",
                    "CustomFields",
                )
            }
        elif native_type == "TR":
            row["nativeFields"] = {
                key: copy.deepcopy(source.get(key))
                for key in (
                    "DropsNaturally",
                    "CanBeReforged",
                    "TrinketEffectClass",
                    "CustomFields",
                )
            }
        else:
            row["nativeFields"] = {}
        for effect in (native_effects or {}).get(item_id, []):
            row["effects"].append(
                {
                    key: copy.deepcopy(value)
                    for key, value in effect.items()
                    if key != "descriptionText"
                }
            )
        if native_type == "W":
            for projectile in source.get("Projectiles") or []:
                _need(
                    projectile.get("Id"),
                    "Weapon projectile needs its actual native rule ID",
                )
                detail = (
                    "挥动时发射投射物：基础伤害 "
                    + _number(projectile["Damage"])
                    + "，反弹 "
                    + _number(projectile["Bounces"])
                    + " 次，最大距离 "
                    + _number(projectile["MaxDistance"])
                    + " 格，原生速度 "
                    + _number(projectile["Velocity"])
                    + ("，碰撞爆炸。" if projectile["Explodes"] else "，碰撞不爆炸。")
                )
                effect = _effect(
                    item_id + ":projectile:" + projectile["Id"],
                    detail,
                    stat="projectileDamage",
                    value=projectile["Damage"],
                    unit="damage",
                    source_refs=[
                        _asset_ref(profile, "Data/Weapons", item_id.split(")", 1)[1]),
                        "combat.equipment.game:StardewValley.Tools.MeleeWeapon#FireProjectile",
                    ],
                )
                effect["projectile"] = {
                    key: copy.deepcopy(projectile.get(key))
                    for key in (
                        "Id",
                        "Damage",
                        "Bounces",
                        "MaxDistance",
                        "Velocity",
                        "Explodes",
                        "MinAngleOffset",
                        "MaxAngleOffset",
                    )
                }
                row["effects"].append(effect)
        if category == "ranged":
            explicit_damage = {
                "388": 2,
                "390": 5,
                "378": 10,
                "380": 20,
                "384": 30,
                "382": 15,
                "386": 50,
                "441": 20,
            }
            if native_type == "W" and source["Type"] == 4:
                ammo = [
                    (key, value, explicit_damage.get(key, 1))
                    for key, value in assets["Objects"].items()
                    if key in explicit_damage or value.get("Category") in (-5, -79, -75)
                ]
                rule_text = "原生指定弹药及蛋／水果／蔬菜类别；表中为弹药基础值，随机浮动、弹弓倍率和角色加成另外应用。"
            else:
                field = (
                    "bullet_item"
                    if str(
                        (source.get("CustomFields") or {}).get("Bullets", "")
                    ).lower()
                    == "true"
                    else "arrow_item"
                )
                ammo = [
                    (key, value, None)
                    for key, value in assets["Objects"].items()
                    if field in (value.get("ContextTags") or [])
                ]
                rule_text = (
                    "通过原生上下文标签 " + field + " 选择弹药；SnS伤害公式见完整效果。"
                )
            row["ammoIds"] = ["(O)" + key for key, _, _ in ammo if "(O)" + key in items]
            row["ammoRules"] = [
                dict(
                    itemId="(O)" + key,
                    baseDamage=damage,
                    unit="damage",
                    text=rule_text,
                    sourceRefs=[
                        "combat.equipment.game:StardewValley.Tools.Slingshot#canThisBeAttached"
                        if damage is not None
                        else "combat.equipment.sns:SwordAndSorcerySMAPI.SlingshowBowAmmoAttachPatch1#Postfix"
                    ],
                )
                for key, _, damage in ammo
                if "(O)" + key in items
            ]
        equipment.append(row)

    by_id = {row["id"]: row for row in equipment}
    wearable_count = 0
    for rule in wearable_rules:
        item_id, buff_id = rule["itemId"], rule["buffId"]
        _need(item_id in items, "Wearable rule requires a real native item " + item_id)
        _need(
            buff_id in assets["Buffs"], "Wearable rule requires a real Buff " + buff_id
        )
        row = by_id.get(item_id)
        if row is None:
            # SpaceCore explicitly supports an ordinary object as extra equipment.
            # It remains its real native item type and does not become a new slot.
            item = items[item_id]
            common = {
                key: copy.deepcopy(item[key])
                for key in (
                    "id",
                    "name",
                    "pack",
                    "requires",
                    "description",
                    "conditionText",
                    "sourceRefs",
                )
            }
            row = dict(
                **common,
                itemId=item_id,
                categoryId="trinkets",
                slot="held-or-tool-attachment",
                stats=dict.fromkeys(STATS_UNITS),
                statsUnits=dict(STATS_UNITS),
                effects=[],
                acquisitions=[],
                mechanismText="通过SpaceCore已装备物品、当前持有物或其工具附件机制生效；保留原生类型，不冒充普通戒指。",
                conditions=copy.deepcopy(item["conditions"]),
                nativeType=item["nativeType"],
                nativeFields={},
            )
            equipment.append(row)
            by_id[item_id] = row
        buff = assets["Buffs"][buff_id]
        for field, value in (buff.get("Effects") or {}).items():
            _need(field in BUFF_FIELDS, "Unknown current BuffEffects field " + field)
            if value == 0:
                continue
            _need(type(value) in (int, float), "Numeric Buff value required")
            label, unit = BUFF_FIELDS[field]
            suffix = " 像素" if unit == "pixel" else ""
            effect_id = rule["id"] + ":" + field
            _need(
                not any(effect["id"] == effect_id for effect in row["effects"]),
                "Duplicate wearable effect identity " + effect_id,
            )
            effect = _effect(
                effect_id,
                label + (" +" if value > 0 else " ") + _number(value) + suffix,
                stat=field,
                value=value,
                unit=unit,
                condition=rule.get("conditionText", ""),
                source_refs=rule["sourceRefs"],
            )
            effect["conditions"] = copy.deepcopy(rule.get("conditions", []))
            effect["requires"] = list(rule.get("requires", []))
            row["effects"].append(effect)
        if rule.get("note"):
            note = _effect(
                rule["id"] + ":mechanism",
                rule["note"],
                condition=rule.get("conditionText", ""),
                source_refs=rule["sourceRefs"],
            )
            note["requires"] = list(rule.get("requires", []))
            row["effects"].append(note)
        wearable_count += 1

    def acquisition(item_id, value):
        metadata = (acquisition_sources or {}).get(value["id"], {})
        if metadata.get("conditionText"):
            value["conditionText"] = "；".join(
                part
                for part in (metadata["conditionText"], value.get("conditionText"))
                if part
            )
        if metadata.get("conditions"):
            value["authorConditions"] = copy.deepcopy(metadata["conditions"])
        value["pack"] = metadata.get("pack", "V")
        dependencies = set(metadata.get("requires", []))
        for related in [item_id, *value["itemIds"]]:
            owner = items[related]["pack"]
            dependencies.update(items[related]["requires"])
            if owner != "V":
                dependencies.add(owner)
        if value["pack"] != "V":
            dependencies.add(value["pack"])
        value["requires"] = sorted(dependencies)
        if metadata.get("sourceRefs"):
            value["sourceRefs"].extend(metadata["sourceRefs"])
        if metadata.get("primarySourceRefs"):
            value["sourceRefs"] = list(
                dict.fromkeys(
                    metadata["primarySourceRefs"] + metadata.get("sourceRefs", [])
                )
            )
        if item_id in items and not any(
            existing["id"] == value["id"] for existing in items[item_id]["acquisitions"]
        ):
            items[item_id]["acquisitions"].append(copy.deepcopy(value))
        if item_id in by_id:
            row = by_id[item_id]
            if not any(
                existing["id"] == value["id"] for existing in row["acquisitions"]
            ):
                row["acquisitions"].append(value)

    for shop_id, shop in assets.get("Shops", {}).items():
        for offer in shop.get("Items") or []:
            raw_id = offer.get("ItemId")
            if not raw_id or " " in raw_id or raw_id.startswith("RANDOM"):
                continue
            item_id = registry_item_id(
                raw_id,
                set(items) | {"(F)" + key for key in assets.get("Furniture", {})},
            )
            if item_id not in items:
                continue
            offer_id = str(offer.get("Id") or ("item:" + item_id))
            conditions = [
                str(value)
                for value in (shop.get("Condition"), offer.get("Condition"))
                if value
            ]
            condition = "；".join(conditions)
            price = offer.get("Price", -1)
            price_text = (
                "，基础价格 " + str(price) + "g"
                if type(price) in (int, float) and price >= 0
                else ""
            )
            acquisition(
                item_id,
                dict(
                    id="shop:" + shop_id + ":" + offer_id,
                    kind="recipe-shop" if offer.get("IsRecipe") else "shop",
                    text="商店 "
                    + shop_id
                    + price_text
                    + (
                        "；购买的是制作配方，之后仍需准备制作材料。"
                        if offer.get("IsRecipe")
                        else "；实际供货受商店和商品条件约束。"
                    ),
                    shopId=shop_id,
                    offerId=offer_id,
                    itemIds=[item_id],
                    isRecipe=bool(offer.get("IsRecipe")),
                    price=price if type(price) in (int, float) and price >= 0 else None,
                    conditionText=condition,
                    conditions=conditions,
                    sourceRefs=[
                        _asset_ref(profile, "Data/Shops", shop_id + "/" + offer_id)
                    ],
                ),
            )
    for recipe_id, encoded in assets.get("CraftingRecipes", {}).items():
        fields = encoded.split("/")
        if len(fields) < 5:
            raise ValueError("Incomplete crafting recipe " + recipe_id)
        output = fields[2].split()
        if len(output) not in (1, 2):
            raise ValueError("Unexpected crafting recipe output " + recipe_id)
        item_id = _native(output[0], "BC" if fields[3].lower() == "true" else "O")
        if item_id not in items:
            continue
        tokens = fields[0].split()
        _need(len(tokens) % 2 == 0, "Incomplete combat crafting materials " + recipe_id)
        materials = []
        categories = {-4: "任意鱼", -5: "任意蛋", -6: "任意奶"}
        for index in range(0, len(tokens), 2):
            token, count = tokens[index], int(tokens[index + 1])
            if re.fullmatch(r"-\d+", token):
                category_id = int(token)
                materials.append(
                    dict(
                        itemId=None,
                        categoryId=category_id,
                        count=count,
                        text=categories.get(category_id, "原生类别 " + token),
                    )
                )
            else:
                materials.append(
                    dict(itemId=_native(token), categoryId=None, count=count)
                )
        missing = [
            value["itemId"]
            for value in materials
            if value["itemId"] is not None and value["itemId"] not in items
        ]
        _need(
            not missing,
            "Missing combat crafting material " + recipe_id + ": " + ", ".join(missing),
        )
        acquisition(
            item_id,
            dict(
                id="craft:" + recipe_id,
                kind="crafting",
                text="制作配方；学习与解锁条件：" + (fields[4] or "按原生配方条件"),
                itemIds=[
                    value["itemId"]
                    for value in materials
                    if value["itemId"] is not None
                ],
                materials=materials,
                outputCount=int(output[1]) if len(output) == 2 else 1,
                conditionText=fields[4],
                sourceRefs=[_asset_ref(profile, "Data/CraftingRecipes", recipe_id)],
            ),
        )

    for row in equipment:
        if not row["effects"] and row["categoryId"] in ("clothing", "hats"):
            row["effectStatusText"] = "纯外观，无额外属性"
        elif row["effects"]:
            row["effectStatusText"] = "包含已列出的全部基础及条件效果"
        else:
            row["effectStatusText"] = "见基础属性、使用机制及完整说明"
    equipment = fill_basic_melee_mechanisms(
        dict(items=list(items.values()), equipment=equipment)
    )["equipment"]
    if vanilla is not None:
        original = {row["id"]: row for row in vanilla["equipment"]}
        for row in equipment:
            before = original.get(row["id"])
            if before is None:
                continue
            fields = (
                "name",
                "description",
                "stats",
                "effects",
                "mechanismText",
                "effectStatusText",
                "nativeFields",
                "conditions",
            )

            def business(value):
                if isinstance(value, list):
                    return [business(item) for item in value]
                if isinstance(value, dict):
                    return {
                        key: business(item)
                        for key, item in value.items()
                        if key not in ("sourceRefs",)
                    }
                return value

            changed = any(
                business(row[field]) != business(before[field]) for field in fields
            )
            if changed:
                owners = list((modified_by or {}).get(row["id"], []))
                _need(
                    owners,
                    "Changed vanilla equipment needs an explicitly evidenced modifying source "
                    + row["id"],
                )
                row["modifiedBy"] = owners
                row["vanilla"] = {
                    field: copy.deepcopy(before[field])
                    for field in (*fields, "sourceRefs")
                }
    counts = {
        category: sum(row["categoryId"] == category for row in equipment)
        for category in CATEGORIES
    }
    result = dict(
        profile=profile,
        items=list(items.values()),
        equipment=equipment,
        coverage={
            **copy.deepcopy(coverage or {}),
            "items": len(items),
            "equipment": len(equipment),
            "categories": counts,
            "wearableRules": wearable_count,
        },
    )
    result = project_held_effects(result)
    validate_capture(result)
    return result


def validate_capture(data):
    return _validate_records(data, captured=True)


def _validate_records(data, *, captured=False):
    _need(
        isinstance(data, dict)
        and data.get("profile") in ("vanilla", "modded")
        and isinstance(data.get("items"), list)
        and isinstance(data.get("equipment"), list)
        and isinstance(data.get("coverage"), dict),
        "Current combat equipment contract required",
    )
    item_ids = set()
    for row in data["items"]:
        _need(
            re.fullmatch(r"\([A-Za-z]+\).+", row["id"]) is not None,
            "Qualified native combat item ID required",
        )
        _need(row["id"] not in item_ids, "Duplicate combat item " + row["id"])
        item_ids.add(row["id"])
        _need(
            row["pack"] in PACKS
            and all(pack in PACKS and pack != "V" for pack in row["requires"]),
            "Explicit current combat item dependencies",
        )
        _need(
            isinstance(row["name"], str)
            and row["name"]
            and isinstance(row["description"], str)
            and row["sourceRefs"],
            "Combat item display and source required",
        )
    equipment_ids = set()
    for row in data["equipment"]:
        _need(
            row["id"] == row["itemId"]
            and row["id"] in item_ids
            and row["id"] not in equipment_ids,
            "Unique native equipment extension",
        )
        equipment_ids.add(row["id"])
        _need(
            row["categoryId"] in CATEGORIES and set(row["stats"]) == set(STATS_UNITS),
            "Current equipment category and stat fields",
        )
        if row["categoryId"] == "trinkets":
            item = next(item for item in data["items"] if item["id"] == row["itemId"])
            _need(
                row["nativeType"] == item["nativeType"]
                and (
                    row["nativeType"] == "TR"
                    or row["nativeType"] == "O"
                    and row["slot"] == "weapon-keychain"
                    and "keychain_item" in item["contextTags"]
                ),
                "Trinkets require a native Trinket or an explicitly tagged weapon keychain",
            )
        if captured:
            _need(
                row["categoryId"] != "melee" or bool(row["mechanismText"]),
                "Native melee mechanism must be explicit",
            )
        _need(
            all(
                value is None or type(value) in (int, float)
                for value in row["stats"].values()
            ),
            "Explicit native numeric equipment stats",
        )
        effect_ids = set()
        for effect in row["effects"]:
            _need(
                effect["id"] not in effect_ids
                and isinstance(effect["text"], str)
                and effect["text"],
                "Unique complete effect",
            )
            effect_ids.add(effect["id"])
            _need(
                effect["value"] is None or type(effect["value"]) in (int, float),
                "Effect numeric value is never parsed from text",
            )
        for acquisition in row["acquisitions"]:
            _need(
                all(item in item_ids for item in acquisition["itemIds"]),
                "Closed equipment acquisition items",
            )
    return data


def validate(data):
    """Validate only the current adapted product equipment contract."""
    _validate_records(data)
    validate_item_held_effects(data["items"])
    for row in data["equipment"]:
        for projection in (
            row,
            *([row["vanilla"]] if row.get("vanilla") is not None else []),
        ):
            _need(
                all(
                    isinstance(projection.get(key), str)
                    for key in ("usageSummary", "effectSummary", "effectStatusText")
                )
                and "specialAction" in projection,
                "Current adapted combat equipment presentation metadata required",
            )
            action = projection["specialAction"]
            if row["categoryId"] != "melee":
                _need(
                    action is None,
                    "Non-melee item cannot inherit a native melee special action",
                )
            else:
                _need(
                    isinstance(action, dict)
                    and set(action)
                    == {
                        "id",
                        "name",
                        "summary",
                        "text",
                        "cooldownSeconds",
                        "sourceRefs",
                    },
                    "Explicit complete melee special action required",
                )
                _need(
                    action["id"].startswith(row["itemId"] + ":special-action:")
                    and all(
                        isinstance(action[key], str) and action[key]
                        for key in ("name", "summary", "text")
                    ),
                    "Special action requires native-derived identity and display fields",
                )
                _need(
                    action["cooldownSeconds"] is None
                    or type(action["cooldownSeconds"]) in (int, float)
                    and action["cooldownSeconds"] >= 0,
                    "Special cooldown is a raw seconds value or null when disabled",
                )
                _need(
                    isinstance(action["sourceRefs"], list) and action["sourceRefs"],
                    "Special action needs semantic evidence",
                )
            for effect in projection["effects"]:
                _need(
                    "summary" not in effect or isinstance(effect["summary"], str),
                    "Effect summary is optional display text",
                )
                _need(
                    "overview" not in effect or type(effect["overview"]) is bool,
                    "Effect overview is explicit presentation metadata",
                )
    return data


def project_content_ownership(data, owners, source_id):
    """Reproject captured item-owner roles; source authors and rules stay facts."""
    result = copy.deepcopy(data)
    original = {row["id"]: row for row in data["items"]}
    current = {row["id"]: row for row in result["items"]}
    changed = {}
    for item_id, row in current.items():
        if (
            item_id.startswith("(O)")
            and item_id[3:] in owners
            and row["pack"] != owners[item_id[3:]]
        ):
            changed[item_id] = owners[item_id[3:]]
            row["pack"] = changed[item_id]
    for rows in (result["items"], result["equipment"]):
        for row in rows:
            if row["id"] in changed:
                row["pack"] = changed[row["id"]]
                row["sourceRefs"] = list(
                    dict.fromkeys([*row["sourceRefs"], source_id + "#" + row["id"][3:]])
                )
            for acquisition in row["acquisitions"]:
                related = [row["id"], *acquisition["itemIds"]]
                if not any(item_id in changed for item_id in related):
                    continue
                # The captured adapter records a union of source-owner and
                # related-item owner roles. Preserve the source's own pack and
                # all unchanged related requirements when replacing that role.
                before = {original[item_id]["pack"] for item_id in related}
                after = {current[item_id]["pack"] for item_id in related}
                dependencies = set(acquisition["requires"]) - before
                dependencies.update(after)
                dependencies.update(
                    pack for item_id in related for pack in current[item_id]["requires"]
                )
                dependencies.add(acquisition["pack"])
                acquisition["requires"] = sorted(dependencies - {"V"})
    return result


def content_ownership_source(package_root, manifest):
    """Read the one explicitly declared sibling native ownership source."""
    from .content_ownership import declared_owners

    declaration = manifest.get("contentOwnershipSource")
    expected = dict(
        id="native-content-ownership:assets:itemPacks",
        packageId="assets",
        path="manifest.json",
        selector="itemPacks",
        consumer="combat_equipment.build: current native content ownership",
    )
    _need(
        declaration == expected,
        "Current explicit combat native ownership source required",
    )
    path = Path(package_root).resolve() / declaration["packageId"] / declaration["path"]
    return (
        declaration["id"],
        path,
        declared_owners(json.loads(path.read_text("utf-8-sig"))),
    )


def build(package_root, profile):
    """Read only the current immutable evidence package; never collect on build."""
    root = Path(package_root).resolve()
    manifest = json.loads((root / "catalogues/equipment.json").read_text("utf8"))
    _need(
        manifest.get("schemaVersion") == 1
        and manifest.get("packageId") == "public-data"
        and manifest.get("evidenceGroup") == "equipment",
        "Current declared equipment evidence required",
    )
    entry = next(
        (
            entry
            for entry in manifest["entries"]
            if entry["id"] == "combat.equipment.catalogue"
        ),
        None,
    )
    _need(
        entry is not None and entry["path"] == "facts/equipment.json",
        "Explicit equipment catalogue entry required",
    )
    for row in manifest["entries"]:
        path = source_path(root, row)
        _need(
            path.is_relative_to(root) and path.is_file(),
            "Missing or escaping declared equipment evidence " + row["id"],
        )
    source_ids = {row["id"] for row in manifest["entries"]}
    ownership_id, _, content_owners = content_ownership_source(root, manifest)
    source_ids.add(ownership_id)
    package = json.loads((source_path(root, entry)).read_text("utf8"))
    _need(
        profile in {"vanilla", "modded"}, "Unknown combat equipment content selection"
    )
    acquisition_entry = next(
        (
            row
            for row in manifest["entries"]
            if row["id"] == "combat.equipment.acquisition.catalogue"
        ),
        None,
    )
    _need(
        acquisition_entry is not None,
        "Explicit current equipment acquisition facts required",
    )
    acquisition_data = json.loads(
        (source_path(root, acquisition_entry)).read_text("utf8")
    )
    game_definitions = project_definitions(package, content=False)
    game_definitions["profile"] = "vanilla"
    original = fill_basic_melee_mechanisms(project_held_effects(game_definitions))
    if profile == "vanilla":
        selected = original
    else:
        content_definitions = project_definitions(package, content=True)
        content_definitions["profile"] = profile
        selected = fill_basic_melee_mechanisms(
            project_held_effects(content_definitions), vanilla_data=original
        )
    result = validate_capture(
        project_content_ownership(
            apply_acquisition_facts(
                selected,
                project_definitions(acquisition_data, content=profile != "vanilla"),
            ),
            content_owners,
            ownership_id,
        )
    )
    result = project_special_actions(result, vanilla_data=original)
    result = project_equipment_overviews(result)
    result = project_shop_names(result, _shop_names(root, manifest["entries"], profile))
    result = player_acquisition_facts(root, manifest["entries"], profile, result)
    result = project_placement_effects(root, manifest["entries"], profile, result)
    validate(result)

    def check_sources(value):
        if isinstance(value, list):
            for child in value:
                check_sources(child)
        elif isinstance(value, dict):
            for key, child in value.items():
                if key == "sourceRefs":
                    _need(
                        isinstance(child, list)
                        and child
                        and all(ref.split("#", 1)[0] in source_ids for ref in child),
                        "Equipment source reference must use an actual full manifest ID: "
                        + repr(child),
                    )
                else:
                    check_sources(child)

    check_sources(result)
    return result
