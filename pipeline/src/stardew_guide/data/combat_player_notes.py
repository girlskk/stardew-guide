"""Player-facing combat annotations from explicit native rules and facts.

Evidence adaptation only. No displayed prose is parsed and no probability
formula is evaluated here; the frontend probability domain owns that work.
"""

from __future__ import annotations

import math
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation

from stardew_guide.domain.combat.catalogue import validate_drop_location_scopes

COMMON_DROP_RULES = frozenset(
    (
        "GameLocation:monsterDrop:modifiers",
        "GameLocation:monsterDrop:post-list",
        "Trinket:TrySpawnTrinket:monsterDrop",
        "MineShaft:monsterDrop:override",
        "Monster:InitializeForLocation:conditional-items",
    )
)
FTM_SELECTION_SOURCE = "combat.rules.semantic.FarmTypeManager.ModEntry+Generation"

# These are the actual authored flag IDs, not names used to locate entities.
SPAWN_FLAG_LABELS = {
    "SVE_ChallengingBadlands": "绯红荒地挑战难度",
    "SVE_LowMemoryBadlands": "绯红荒地低内存生成模式",
    "SVE_ChallengingHighlandsCavern": "高地洞穴挑战难度",
    "SVE_ChallengingMarshlands": "禁忌迷宫挑战难度",
    "SVE_LowMemoryHighlands": "高地低内存生成模式",
    "SVE_InvasionShrineActivated": "入侵神龛",
    "SVE_BetrayalShrineActivated": "背叛神龛",
}


def _spawn_event_condition(identity, *, any_player, occurred):
    actor = (
        ("至少一位玩家已" if occurred else "所有玩家均未")
        if any_player
        else ("当前玩家已" if occurred else "当前玩家未")
    )
    return actor + "触发剧情事件" + identity + "（剧情名称未收录）"


def percentage_text(value):
    """Display one native gate with at most one decimal; never alter its value."""
    if not isinstance(value, Decimal) or not value.is_finite() or not 0 <= value <= 1:
        raise ValueError("Explicit finite native probability required")
    percentage = value * 100
    if 0 < percentage < Decimal("0.1"):
        return "<0.1%"
    rounded = percentage.quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)
    return format(rounded, "f").rstrip("0").rstrip(".") + "%"


def _spawn_gsq(query, item_names):
    """Interpret only the finite native query forms present in this capture."""
    parts = query.split()
    if len(parts) == 2 and parts[0] == "RANDOM":
        try:
            value = Decimal(parts[1])
        except InvalidOperation:
            value = None
        if value is not None and value.is_finite() and 0 <= value <= 1:
            # Only a unit conversion of the native single gate, not a combined chance.
            return "额外随机门槛：" + percentage_text(value) + "（不含候选抽取）"
    if len(parts) == 3 and parts[:2] == ["!PLAYER_HAS_ITEM", "Any"]:
        identity = parts[2] if parts[2].startswith("(") else "(O)" + parts[2]
        return (
            "所有玩家均未持有「"
            + item_names.get(identity, "指定物品，原生ID：" + identity)
            + "」"
        )
    if len(parts) == 3 and parts[:2] == ["!PLAYER_HAS_SEEN_EVENT", "Current"]:
        return _spawn_event_condition(parts[2], any_player=False, occurred=False)
    return "存在尚未整理的原生游戏条件，不能视为无前提"


def _spawn_cp(condition, value):
    token, separator, argument = condition.partition("|contains=")
    token = token.replace(" ", "")
    enabled = str(value).lower()
    if (
        token == "HasFlag"
        and separator
        and argument in SPAWN_FLAG_LABELS
        and enabled in ("true", "false")
    ):
        suffix = "已激活" if enabled == "true" else "未激活"
        if not argument.endswith("ShrineActivated"):
            suffix = "已启用" if enabled == "true" else "未启用"
        return SPAWN_FLAG_LABELS[argument] + suffix
    if (
        token in ("HasSeenEvent", "HasSeenEvent:AnyPlayer", "HasSeenEvent:anyPlayer")
        and separator
        and enabled in ("true", "false")
    ):
        return _spawn_event_condition(
            argument, any_player=":" in token, occurred=enabled == "true"
        )
    if token == "SkillLevel:Combat" and not separator:
        levels = [level.strip() for level in str(value).split(",")]
        if levels and all(level.isdecimal() for level in levels):
            return "战斗等级为" + "、".join(levels) + "级"
    return "存在尚未整理的内容条件，不能视为无前提"


def spawn_condition_text(conditions, item_names):
    """Player wording from native condition values; no formatted-text parsing."""
    if not conditions:
        return "未设置额外季节、天气或剧情前提"
    parts = []
    seasons = {"Spring": "春季", "Summer": "夏季", "Fall": "秋季", "Winter": "冬季"}
    weather = {"Rain": "雨天", "Storm": "雷雨", "GreenRain": "绿雨"}
    if conditions.get("Seasons"):
        parts.append(
            "季节："
            + "、".join(
                seasons.get(value, "尚未整理的季节") for value in conditions["Seasons"]
            )
        )
    for key, label in (("Years", "年份"), ("Days", "日期")):
        if conditions.get(key):
            parts.append(
                label + "：" + "、".join(str(value) for value in conditions[key])
            )
    for key, label in (
        ("WeatherYesterday", "前一日天气"),
        ("WeatherToday", "当天天气"),
        ("WeatherTomorrow", "次日天气"),
    ):
        if conditions.get(key):
            parts.append(
                label
                + "："
                + "、".join(
                    weather.get(value, "尚未整理的天气") for value in conditions[key]
                )
            )
    parts.extend(
        _spawn_gsq(query, item_names)
        for query in conditions.get("GameStateQueries", [])
    )
    parts.extend(
        _spawn_cp(key, value)
        for key, value in conditions.get("CPConditions", {}).items()
    )
    if conditions.get("EPUPreconditions"):
        parts.append("另有尚未整理的区域前置条件")
    if conditions.get("LimitedNumberOfSpawns") is not None:
        parts.append(
            "区域额外生成次数上限："
            + str(conditions["LimitedNumberOfSpawns"])
            + "（统计周期未整理）"
        )
    known = {
        "Years",
        "Seasons",
        "Days",
        "WeatherYesterday",
        "WeatherToday",
        "WeatherTomorrow",
        "GameStateQueries",
        "CPConditions",
        "EPUPreconditions",
        "LimitedNumberOfSpawns",
    }
    if any(
        key not in known and value not in (None, [], {})
        for key, value in conditions.items()
    ):
        parts.append("另有尚未整理的区域条件")
    return "；".join(parts) or "未设置额外季节、天气或剧情前提"


def _spawn_clock(value):
    if type(value) is not int or value < 0 or value % 100 >= 60:
        return "时间配置未整理"
    hour, minute = divmod(value, 100)
    return ("次日" if hour >= 24 else "") + f"{hour % 24:02d}:{minute:02d}"


def spawn_timing_text(timing):
    start, end = timing.get("StartTime"), timing.get("EndTime")
    parts = ["配置时段：" + _spawn_clock(start) + "–" + _spawn_clock(end)]
    interval = timing.get("MinimumTimeBetweenSpawns")
    parts.append(
        "最短间隔：" + str(interval) + "游戏分钟"
        if interval is not None
        else "最短间隔未配置"
    )
    maximum = timing.get("MaximumSimultaneousSpawns")
    parts.append(
        "区域同时上限：" + str(maximum)
        if maximum is not None
        else "区域未设置同时数量上限"
    )
    present = timing.get("OnlySpawnIfAPlayerIsPresent")
    parts.append(
        "仅玩家在该地点时生成"
        if present is True
        else "不要求玩家在该地点"
        if present is False
        else "玩家在场要求未配置"
    )
    return "；".join(parts)


def spacecore_condition_text(action_condition, definition_conditions):
    """The native entry action and candidate gates are explicit source inputs."""
    if all(
        value in (None, "", "TRUE")
        for value in [action_condition, *definition_conditions]
    ):
        return "进入该地牢区域；已收录的怪物候选未设置额外前提"
    return "进入该地牢区域；另有尚未整理的动作或候选前提，不能视为无条件"


def attach_spawn_display(spawns, item_facts):
    """Refresh the four existing display strings, leaving all native facts intact."""
    item_names = {item["id"]: item["name"] for item in item_facts}
    native = {
        "Woods:StardewValley.Locations.Woods:native-spawns": (
            "每日地图初始化",
            "最多尝试50个随机位置；实际数量受可放置位置影响",
            "每天首次共享载入时",
            "春季、夏季为绿色史莱姆；秋季在绿色史莱姆和冰冻史莱姆中选择；冬季为冰冻史莱姆。每次位置合法后判定。",
        ),
        "BugLand:StardewValley.Locations.BugLand:native-spawns": (
            "每日初始化与在场追加",
            "每日标记格判定要求当前怪物少于50只；之后的苍蝇单独追加",
            "每日初始化；有玩家在场时每10游戏分钟另行判定苍蝇",
            "强化蛆：指定地图标记格、位置合法且怪物少于50只；强化苍蝇：玩家在该地点时另行追加，两条路径分别处理。",
        ),
        "IslandWest:StardewValley.Locations.IslandWest:native-spawns": (
            "指定区域随机位置",
            "尝试5个随机位置；只有位置可用时才实际生成",
            "地点共享状态初始化时",
            "仅在老虎史莱姆林的指定矩形内尝试；不是姜岛西部全图任意位置。",
        ),
        "IslandSecret:StardewValley.Locations.IslandSecret:native-spawns": (
            "随机区域与固定点生成",
            "高等级史莱姆尝试5个随机位置；另有2个老虎史莱姆固定点",
            "每天首次共享初始化时",
            "高等级史莱姆仅在指定区域的可用位置生成；老虎史莱姆来自另两个固定点，两条路径不合并概率。",
        ),
        "Farm:StardewValley.Farm:native-spawns": (
            "农场夜间生成与松露事件",
            "夜间按有效位置、当前怪物和角色条件决定；松露蟹另行判定",
            "夜间19:00后每10游戏分钟；猪挖出松露时另行判定松露蟹",
            "夜间怪物需要开启农场怪物生成，且没有正在发生的农场事件；候选受战斗等级影响。松露蟹来自猪挖松露，不受夜间开关限制。",
        ),
        "WitchHut:setUpLocationSpecificFlair:cursed-doll": (
            "剧情条件生成",
            "先生成1只；变鸽孩子数超过1、2、3时分别再加1只",
            "地点首次共享载入时",
            "收到被诅咒娃娃相关邮件，且载入前地图没有玩家；数量随已变为鸽子的孩子数增加。",
        ),
        "StardewValley.Locations.VolcanoDungeon:generateContents": (
            "火山地图与专用生成点",
            "普通生成格、最多7次专用位置尝试及专用地图标记分别决定数量",
            "生成火山楼层时",
            "普通生成格需远离出入口；熔岩地鼠需合适沙地，伪熔岩菇需蘑菇层。专用点按熔岩潜伏者、炽热头、老虎史莱姆顺序回退；尖刺怪需专用标记。",
        ),
        "StardewValley.Locations.VolcanoDungeon:performTenMinuteUpdate": (
            "火山飞行怪定时追加",
            "通过前提后尝试追加1只",
            "每10游戏分钟",
            "第1–4层追加熔岩精灵；第6层起还可能追加熔岩火球。第0、5层不追加，现有飞行怪须少于玩家人数的4倍。",
        ),
        "StardewValley.Locations.VolcanoDungeon:BreakableContainer:174": (
            "破坏火山普通木桶",
            "符合哨兵结果时生成1只",
            "破坏普通木桶时",
            "只计火山普通木桶的对应分支；第5层固定金色熔岩菇桶不生成此怪物。",
        ),
        "SNS:ModSnS.Player_Warped:DuskspireRemnant": (
            "暮塔残影条件生成",
            "符合全部条件时生成1只",
            "进入暮塔巢穴时",
            "当前玩家已看过剑与魔法终章剧情；该地图尚未标记本次已战斗，并且没有现存残影。",
        ),
        "SNS:ModSnS.GameLoop_UpdateTicking:DuskspireBehemoth": (
            "暮塔终章首领战",
            "剧情战斗生成1只",
            "终章剧情进入战斗阶段时",
            "终章剧情已进入首领战状态；当前没有播放事件或载入地图，也没有现存终章首领。",
        ),
    }
    mine_conditions = {
        "0": "普通或危险矿井1–39层；候选受楼层、地块、入口距离及此前分支判定影响。危险模式还存在特定楼层的替代分支。",
        "40": "普通或危险矿井40–79层；50层后可能有幽灵，70层后主分支改变。危险模式有额外或替代候选，位置与幽灵数量也有限制。",
        "80": "普通或危险矿井80–119层；按暗区、怪物类别及楼层依次判定。危险模式会改变部分候选和条件概率，不能将顺序分支直接相加。",
        "121": "骷髅洞穴各层；恐龙层、史莱姆层和暗层优先改变候选，深度、危险模式及沙漠节雕像还可能改变分支。",
        "77377": "采石场矿井及对应矿井变体；候选受地块、地图位置及楼层奇偶等原生条件影响。",
    }
    for spawn in spawns:
        identity = spawn["id"]
        if FTM_SELECTION_SOURCE in spawn["sourceRefs"]:
            spawn["methodText"] = "区域定时生成（Mod）"
            spawn["conditionText"] = spawn_condition_text(
                spawn["conditions"], item_names
            )
            spawn["timingText"] = spawn_timing_text(spawn["spawnTiming"])
        elif spawn.get("actionId"):
            spawn["methodText"] = "进入地牢区域时抽取怪物"
            spawn["timingText"] = "每次进入对应区域楼层时"
        elif identity in native:
            (
                spawn["methodText"],
                spawn["countText"],
                spawn["timingText"],
                spawn["conditionText"],
            ) = native[identity]
        elif identity.startswith("StardewValley.Locations.MineShaft:getMineArea:"):
            area = identity.removeprefix(
                "StardewValley.Locations.MineShaft:getMineArea:"
            ).removesuffix(":getMonsterForThisLevel")
            if area in mine_conditions:
                spawn["methodText"] = "矿井楼层生成"
                spawn["countText"] = "由有效位置和分支判定决定，没有固定只数"
                spawn["timingText"] = "生成当前矿井楼层时"
                spawn["conditionText"] = mine_conditions[area]


# A small catalogue of native operations, not a per-item translation table.
RULE_NOTES = {
    "Ghost:getExtraDropItems": (
        "任务额外奖励",
        "extra",
        "灵外质调查任务进行中，且尚未取得任务所需灵外质。",
    ),
    "DinoMonster:getExtraDropItems": (
        "恐龙额外奖励",
        "extra",
        "先判定恐龙蛋；未获得时，三种恐龙骨骼随机获得一种。",
    ),
    "Bug:getExtraDropItems:armored": (
        "装甲虫奖励",
        "extra",
        "仅限装甲虫，且必须能够击杀该怪物。",
    ),
    "Mummy:getExtraDropItems": ("额外奖励", "extra", "与普通战利品分别判定。"),
    "Serpent:getExtraDropItems": ("额外奖励", "extra", "与普通战利品分别判定。"),
    "Skeleton:getExtraDropItems": ("额外奖励", "extra", "与普通战利品分别判定。"),
    "MetalHead:getExtraDropItems": (
        "累计击杀奖励",
        "extra",
        "由累计击杀进度和世界决定，不是每次击杀独立判定。",
    ),
    "RockGolem:getExtraDropItems:Wilderness": (
        "荒野石魔额外奖励",
        "extra",
        "先判定帽子；未获得帽子且处于春季时，才判定稻种。",
    ),
    "RockGolem:getExtraDropItems:Iridium": (
        "铱石魔额外奖励",
        "extra",
        "矿石可能连续追加；技能书、戒指和帽子另行判定。",
    ),
    "GreenSlime:getExtraDropItems:colour": (
        "颜色限定奖励",
        "extra",
        "仅限对应颜色和状态的史莱姆；不同颜色分支互斥。",
    ),
    "GreenSlime:getExtraDropItems:eggs": (
        "史莱姆蛋与任务奖励",
        "extra",
        "史莱姆蛋需要已建造史莱姆屋及符合掉蛋条件；七彩胶冻是特殊任务变体的奖励。",
    ),
    "GreenSlime:getExtraDropItems:Tiger": (
        "老虎史莱姆额外奖励",
        "extra",
        "帽子另行判定；芋头、姜、菠萝种子和芒果树苗依顺序互斥。",
    ),
    "Bat:getExtraDropItems:HauntedSkull": (
        "幽灵骷髅额外奖励",
        "extra",
        "先抽取主要奖励池；未抽中才继续判定其他奖励，部分奖励还受季节或金库进度限制。",
    ),
    "BigSlime:getExtraDropItems:heldItem": (
        "持有物奖励",
        "extra",
        "只返还这只大型史莱姆实际持有的物品，没有持有物时不会额外获得。",
    ),
    "GameLocation:monsterDrop:modifiers": (
        "通用击杀加成",
        "extra",
        "窃贼戒指与相关书籍可增加战利品；普通和金色谜之盒属于同一次互斥选择。",
    ),
    "SNS:DuskspireMonster:death:Heart": (
        "暮塔战斗奖励",
        "extra",
        "击败终章首领或再次挑战的残影后，等待死亡演出结束获得；不参与普通战利品加倍。",
    ),
    "GreenSlime:constructor:mineLevel:eggs": (
        "生成时附带奖励",
        "extra",
        "矿井生成的对应史莱姆可能携带蛋；需要已建造史莱姆屋。",
    ),
    "GreenSlime:constructor:mineLevel:purple-minerals": (
        "紫史莱姆生成奖励",
        "extra",
        "仅限深层矿井生成的紫史莱姆；不是所有紫色或繁殖史莱姆都适用。",
    ),
    "GreenSlime:constructor:GoldCoin": (
        "金币史莱姆奖励",
        "extra",
        "先判定是否携带金币，再判定追加数量；特殊替换奖励可能清除此结果。",
    ),
    "GreenSlime:constructor:9999899:replace-drops": (
        "姜岛特殊史莱姆奖励",
        "replacement",
        "仅限姜岛神秘森林的特殊史莱姆，替换其此前普通战利品。",
    ),
    "GreenSlime:mateWith:purple-minerals": (
        "繁殖史莱姆奖励",
        "extra",
        "仅限成功繁殖出的对应紫色后代，与矿井生成奖励不同。",
    ),
    "RockGolem:constructor:difficultyMod": (
        "农场石魔生成奖励",
        "extra",
        "仅限农场对应难度生成的石魔；与击杀时的额外奖励分别判定。",
    ),
    "Grub:constructor-or-setHard:456": (
        "强化蛆奖励",
        "extra",
        "仅限生成或变为强化状态的蛆，不适用于所有普通蛆。",
    ),
    "RockCrab:makeStickBug:replace-drops": (
        "树枝虫奖励",
        "replacement",
        "仅限树枝虫变体，替换普通螃蟹战利品；纤维可能连续追加。",
    ),
    "BigSlime:constructor:heldItem": (
        "大型史莱姆持有物",
        "replacement",
        "一只只保留最后确定的一种持有物；后续特殊条件可能替换此前结果。",
    ),
    "Monster:InitializeForLocation:conditional-items": (
        "通用条件奖励",
        "extra",
        "分别受矿井进度、齐豆任务或沙漠节限制，不是所有击杀都可获得。",
    ),
    "GameLocation:monsterDrop:post-list": (
        "通用击杀奖励",
        "extra",
        "在普通战利品之外另行判定，各项有自己的解锁或场景条件。",
    ),
    "Trinket:TrySpawnTrinket:monsterDrop": (
        "自然饰品奖励",
        "extra",
        "已解锁饰品栏时才可掉落；受怪物生命、种类及幸运影响，触发后随机获得一种饰品。",
    ),
    "MineShaft:monsterDrop:override": (
        "矿井特殊奖励",
        "replacement",
        "特殊奖励触发时会替换普通击杀战利品；候选随矿井层数和危险模式变化。",
    ),
}


def _conditions(value):
    """Summarize known native condition fields without exposing query code."""
    if not value:
        return ""
    parts = []
    seasons = {"Spring": "春", "Summer": "夏", "Fall": "秋", "Winter": "冬"}
    weather = {"Rain": "雨天", "Storm": "雷雨", "GreenRain": "绿雨"}
    if value.get("Seasons"):
        parts.append(
            "限"
            + "、".join(seasons.get(s, "指定季节") for s in value["Seasons"])
            + "季"
        )
    for key, label in (
        ("WeatherYesterday", "前一日"),
        ("WeatherToday", "当天"),
        ("WeatherTomorrow", "次日"),
    ):
        if value.get(key):
            parts.append(
                label
                + "须为"
                + "或".join(weather.get(s, "指定天气") for s in value[key])
            )
    if value.get("Years") or value.get("Days"):
        parts.append("限定年份或日期")
    if value.get("GameStateQueries"):
        parts.append("还需满足区域随机、任务或持有物条件")
    if value.get("CPConditions"):
        parts.append("还需满足本区域剧情或难度条件")
    if value.get("EPUPreconditions"):
        parts.append("另有区域前置条件")
    if value.get("LimitedNumberOfSpawns") is not None:
        parts.append("本区域有生成数量限制")
    known = {
        "Years",
        "Seasons",
        "Days",
        "WeatherYesterday",
        "WeatherToday",
        "WeatherTomorrow",
        "GameStateQueries",
        "CPConditions",
        "EPUPreconditions",
        "LimitedNumberOfSpawns",
    }
    if any(
        key not in known and entry not in (None, [], {}) for key, entry in value.items()
    ):
        parts.append("另有特殊区域限制")
    return "；".join(parts)


def _variant_condition(settings):
    parts = []
    for key, label in (("HP", "生命"), ("Damage", "伤害"), ("Defense", "防御")):
        if key in settings:
            parts.append(label + str(settings[key]))
    if "Color" in settings or "Sprite" in settings:
        parts.append("限定外观")
    return "仅限本区域指定变体" + ("（" + "、".join(parts) + "）" if parts else "")


def _roll_condition(rule, roll):
    identity, item = rule["id"], roll.get("itemId")
    if identity.endswith(":Data.Monsters:base-drops"):
        return "普通战利品表未被特殊规则替换时"
    if ":FTM:" in identity:
        return _variant_condition(roll.get("conditions", {}).get("settings", {}))
    if identity == "GameLocation:monsterDrop:modifiers":
        if item == "(O)MysteryBox":
            return "主玩家已见过神秘飞机；击杀者尚未解锁采集精通"
        if item == "(O)GoldenMysteryBox":
            return "主玩家已见过神秘飞机；击杀者已解锁采集精通"
    if identity == "GameLocation:monsterDrop:post-list":
        if item == "(O)Book_Void":
            return "累计击杀超过10只；首次与再次获得的机会不同"
        if item == "(O)292":
            return "仅在秘密树林击杀"
        if item == "(O)896":
            return "至少100个金色核桃；击杀危险怪物，且危险怪物累计击杀超过50"
        if item == "(O)858":
            return "至少100个金色核桃；击杀危险怪物，且未触发银河之魂奖励"
        if item == "(O)GoldenAnimalCracker":
            return "已解锁耕种精通"
        if item and item.startswith("(O)SkillBook_"):
            return "已游玩超过2天；触发后从五种技能书中随机选择一本"
        return "只在随机外观或仍有未读秘密笔记的相应条件下"
    if identity == "Trinket:TrySpawnTrinket:monsterDrop":
        return "已解锁饰品栏；触发后从可自然掉落饰品中随机选一种"
    if identity == "MineShaft:monsterDrop:override":
        return (
            "科罗布斯10心、住宅至少升级一次，且未结婚或同居时，深层矿井可判定"
            if item == "(O)808"
            else "符合本层特殊奖励或危险模式的对应候选条件"
        )
    if identity == "Monster:InitializeForLocation:conditional-items":
        if item in ("(O)72", "(O)74"):
            return "至少到过矿井底层；在符合条件的矿井怪物中二选一"
        if item == "(O)890":
            return "齐豆任务进行中；灰尘精灵与其他怪物机会不同"
        return "沙漠节骷髅洞穴的正常主路线中，受层数和表现影响"
    if identity == "GreenSlime:getExtraDropItems:colour":
        return {
            "(O)388": "棕色且不是老虎史莱姆",
            "(O)709": "棕色且不是老虎史莱姆",
            "(O)382": "黑色史莱姆",
            "(O)553": "黑色史莱姆",
            "(O)539": "黑色史莱姆",
            "(O)384": "黄色史莱姆",
            "(O)378": "橙色史莱姆",
            "(O)338": "白色史莱姆的对应颜色分支，可能获得1–2件",
            "(O)380": "白色史莱姆的对应颜色分支",
            "(O)72": "纯白或符合对应颜色条件的白色史莱姆",
            "(O)390": "浅色且不属于前述颜色分支的史莱姆",
            "(O)386": "符合掉落条件的紫色史莱姆",
            "(O)485": "第一代紫色史莱姆",
        }.get(item, "仅限对应颜色和状态的史莱姆")
    if identity == "GreenSlime:getExtraDropItems:eggs":
        return (
            "仅限七彩史莱姆，取代其本次其他额外奖励"
            if item == "(O)876"
            else "已建造史莱姆屋；对应种类且符合掉蛋状态"
        )
    if identity == "GreenSlime:getExtraDropItems:Tiger":
        return {
            "(H)91": "独立判定帽子",
            "(O)831": "芋头分支；至少1件，可能连续追加",
            "(O)829": "未触发芋头分支后再判定",
            "(O)833": "未触发芋头和姜分支；至少1件，可能连续追加",
            "(O)835": "前三种互斥奖励均未触发后再判定",
        }.get(item, "仅限老虎史莱姆")
    if identity == "GreenSlime:constructor:mineLevel:eggs":
        floors = {
            "(O)680": "矿井40层前",
            "(O)413": "矿井40–79层",
            "(O)437": "矿井80–120层",
            "(O)439": "符合普通深层生成条件时",
        }
        return "已建造史莱姆屋；" + floors.get(item, "对应矿井生成条件")
    if identity == "GreenSlime:constructor:9999899:replace-drops":
        return (
            "姜岛神秘森林特殊史莱姆；已建造史莱姆屋时"
            if item == "(O)413"
            else "仅限姜岛神秘森林的特殊史莱姆"
        )
    if identity == "RockGolem:constructor:difficultyMod":
        if item in ("(O)749", "(O)770"):
            return "农场石魔生成难度至少5"
        return "农场生成的铱石魔" if item == "(O)337" else "农场石魔生成难度至少10"
    if identity == "BigSlime:constructor:heldItem":
        return {
            "(O)221": "在冰霜及更深矿区生成时先判定",
            "(O)858": "危险矿井中可能替换此前持有物",
            "(O)896": "危险矿井，且未触发齐钻持有物分支",
            "(O)930": "禁止进食的相关特别任务进行中，可能替换此前持有物",
        }.get(item, "只返还最后确定的持有物")
    if identity == "Bat:getExtraDropItems:HauntedSkull":
        if item == "(O)273":
            return "主要奖励池未触发且处于冬季；数量可能连续追加"
        if item in ("(O)275", "(O)749"):
            return "主要奖励池中的候选，具体物品随金库完成进度变化"
        return "对应幽灵骷髅奖励分支被选中时；不同候选不是同时获得"
    return RULE_NOTES[identity][2]


def attach_drop_players(drops):
    """Add mandatory player fields, preserving every original fact."""
    for rule in drops:
        identity = rule["id"]
        ordinary = identity.endswith(":Data.Monsters:base-drops")
        configured = ":FTM:" in identity
        if ordinary:
            label, kind, note = (
                "普通战利品",
                "ordinary",
                "各项分别判定；同物品的多次判定可同时获得，特殊替换规则另计。",
            )
            family = "native:ordinary-drop-table"
        elif configured:
            label, kind, note = (
                "区域变体战利品",
                "replacement",
                "选中指定变体后，按其替换列表获得物品；列表中的重复物品计入数量。",
            )
            family = "ftm:configured-loot"
        else:
            if identity not in RULE_NOTES:
                raise ValueError(
                    "Player description required for native drop rule " + identity
                )
            label, kind, note = RULE_NOTES[identity]
            family = identity
        rule["player"] = dict(
            familyId=family,
            scope="common" if identity in COMMON_DROP_RULES else "specific",
            kind=kind,
            label=label,
            conditionText=_conditions(rule.get("conditions")),
            noteText=note,
        )
        for roll in rule["rolls"]:
            existing = roll.get("player", {})
            # A FTM area can select different native monsters. Its parent
            # record describes the whole area, while each configured loot
            # entry belongs only to the candidate that supplied that list.
            # The candidate producer must supply that explicit native ID.
            monster_ids = list(
                existing["monsterIds"] if configured else rule["monsterIds"]
            )
            player = dict(
                conditionText=_roll_condition(rule, roll),
                noteText="",
                monsterIds=monster_ids,
                locationScope="only" if rule["locationIds"] else "any",
                locationIds=list(rule["locationIds"]),
                mineLevelRange=None,
                scopeRuleId=None,
                independenceGroupId=identity if ordinary else None,
                configuredQuantity=None,
                configuredOutcomeId=None,
            )
            player.update(existing)
            if configured:
                player["noteText"] = "不再另加普通战利品；" + (
                    "额外战利品已停用。"
                    if roll.get("conditions", {}).get("settings", {}).get("ExtraLoot")
                    is False
                    else "仍可另行判定该怪物的特殊额外战利品。"
                )
            if identity == "GameLocation:monsterDrop:modifiers":
                player["noteText"] = (
                    "普通与金色谜之盒互相替代；受幸运和谜之盒相关书籍影响，无固定掉落率。"
                )
            roll["player"] = player


def attach_spawn_probabilities(spawns):
    """Supply raw probability inputs; never calculate a derived chance."""
    for spawn in spawns:
        identity = spawn["id"]
        facts = dict(
            kind="not-fixed",
            scopeId=identity,
            noteText="随地点、模式或生成条件变化，未提供单一固定概率。",
            sourceRefs=list(spawn["sourceRefs"]),
        )
        if identity.startswith(("SVE:FTM:", "RSV:FTM:")):
            facts.update(
                kind="weighted-pool",
                scopeId=identity + ":candidate-selection",
                pool=[
                    dict(monsterId=choice["monsterId"], weight=choice["weight"])
                    for choice in spawn["choices"]
                ],
                noteText="区域条件成立后的单次候选抽取；最终生成还受时段、数量上限和可用位置影响。",
            )
        elif (
            spawn.get("actionId")
            and spawn["choices"]
            and all("totalWeight" in c for c in spawn["choices"])
        ):
            totals = {choice["totalWeight"] for choice in spawn["choices"]}
            if len(totals) != 1 or sum(
                choice["weight"] for choice in spawn["choices"]
            ) != next(iter(totals)):
                raise ValueError(
                    "Complete unique monster selection pool required " + identity
                )
            facts.update(
                kind="weighted-pool",
                scopeId=identity + ":monster-selection",
                pool=[
                    dict(monsterId=choice["monsterId"], weight=choice["weight"])
                    for choice in spawn["choices"]
                ],
                noteText="每次怪物候选抽取；地形和可用位置影响实际生成数。",
            )
        elif (
            identity == "StardewValley.Locations.VolcanoDungeon:performTenMinuteUpdate"
        ):
            facts.update(
                kind="chance-profiles",
                noteText="每10游戏分钟追加尝试；现有飞行怪必须少于玩家人数的4倍，第0、5层不追加。",
                profiles=[
                    dict(
                        monsterIds=["Magma Sprite"],
                        factors=[0.1],
                        scopeId=identity + ":floors-1-4",
                        noteText="第1–4层",
                    ),
                    dict(
                        monsterIds=["Magma Sprite", "Magma Sparker"],
                        factors=[0.1, 0.5],
                        scopeId=identity + ":floors-above-5",
                        noteText="第6层及以上",
                    ),
                ],
            )
        elif identity == "Woods:StardewValley.Locations.Woods:native-spawns":
            facts.update(
                kind="chance-profiles",
                noteText="每天最多尝试50个随机位置；这里是每次位置有效时的生成判定，不是全图遇到率。",
                profiles=[
                    dict(
                        monsterIds=["Green Slime"],
                        factors=[0.25],
                        scopeId=identity + ":spring-summer",
                        noteText="春季或夏季",
                    ),
                    dict(
                        monsterIds=["Green Slime", "Frost Jelly"],
                        factors=[0.25, 0.5],
                        scopeId=identity + ":fall",
                        noteText="秋季",
                    ),
                    dict(
                        monsterIds=["Frost Jelly"],
                        factors=[0.25],
                        scopeId=identity + ":winter",
                        noteText="冬季",
                    ),
                ],
            )
        elif (
            identity == "StardewValley.Locations.VolcanoDungeon:BreakableContainer:174"
        ):
            facts.update(
                kind="chance-profiles",
                noteText="击破火山普通木桶时；不包含第5层固定金色熔岩菇桶。",
                profiles=[
                    dict(
                        monsterIds=["Dwarvish Sentry"],
                        scopeId=identity + ":ordinary-container",
                        noteText="每个符合条件的普通木桶",
                        ruleKind="volcano-container-sentry",
                        primaryChance=0.75,
                        lootChance=0.8,
                        outcomeCount=7,
                        fallbackLootChance=0.4,
                    )
                ],
            )
        elif identity == "BugLand:StardewValley.Locations.BugLand:native-spawns":
            facts.update(
                kind="chance-profiles",
                noteText="每日初始化时，在可生成怪物的指定标记格且现存怪物少于50只时判定；后续苍蝇追加是另一条规则。",
                profiles=[
                    dict(
                        monsterIds=["Grub"],
                        factors=[0.33],
                        scopeId=identity + ":daily-grub-marked-tile",
                        noteText="每个符合条件的标记格",
                    ),
                ],
            )
        elif identity.startswith("SNS:ModSnS."):
            facts["noteText"] = "符合对应剧情与挑战条件时生成，不属于普通随机怪物池。"
        spawn["probabilityFacts"] = facts


def validate_player_facts(spawns, drops):
    """Validate producer fields and units without calculating game results."""

    def require(condition, message):
        if not condition:
            raise ValueError(message)

    validate_drop_location_scopes(drops)
    for spawn in spawns:
        facts = spawn["probabilityFacts"]
        require(
            facts["kind"] in ("weighted-pool", "chance-profiles", "not-fixed")
            and isinstance(facts["scopeId"], str)
            and facts["scopeId"]
            and isinstance(facts["noteText"], str)
            and facts["sourceRefs"],
            "Complete spawn probability facts required",
        )
        if facts["kind"] == "weighted-pool":
            require(bool(facts["pool"]), "Complete weighted candidate pool required")
            for choice in facts["pool"]:
                require(
                    choice["monsterId"] in spawn["monsterIds"]
                    and type(choice["weight"]) in (int, float)
                    and math.isfinite(choice["weight"])
                    and choice["weight"] > 0,
                    "Positive finite native candidate weight required",
                )
        if facts["kind"] == "chance-profiles":
            require(bool(facts["profiles"]), "Explicit chance profiles required")
            for profile in facts["profiles"]:
                require(
                    profile["scopeId"]
                    and profile["monsterIds"]
                    and set(profile["monsterIds"]) <= set(spawn["monsterIds"])
                    and isinstance(profile["noteText"], str),
                    "Explicit native chance profile scope required",
                )
                if profile.get("ruleKind") == "volcano-container-sentry":
                    require(
                        type(profile["outcomeCount"]) is int
                        and profile["outcomeCount"] > 0,
                        "Native outcome count required",
                    )
                    values = [
                        profile[key]
                        for key in ("primaryChance", "lootChance", "fallbackLootChance")
                    ]
                else:
                    require(
                        "ruleKind" not in profile and bool(profile.get("factors")),
                        "Known native probability inputs required",
                    )
                    values = profile["factors"]
                require(
                    all(
                        type(value) in (int, float)
                        and math.isfinite(value)
                        and 0 <= value <= 1
                        for value in values
                    ),
                    "Raw native chance is finite and measured in 0..1",
                )
    for drop in drops:
        player = drop["player"]
        require(
            set(player)
            == {"familyId", "scope", "kind", "label", "conditionText", "noteText"}
            and player["scope"] in ("specific", "common")
            and player["kind"] in ("ordinary", "replacement", "extra")
            and all(isinstance(player[key], str) for key in player),
            "Complete player drop description required",
        )
        for roll in drop["rolls"]:
            player = roll["player"]
            require(
                set(player)
                == {
                    "conditionText",
                    "noteText",
                    "monsterIds",
                    "independenceGroupId",
                    "configuredQuantity",
                    "configuredOutcomeId",
                    "locationScope",
                    "locationIds",
                    "mineLevelRange",
                    "scopeRuleId",
                }
                and all(
                    isinstance(player[key], str)
                    for key in ("conditionText", "noteText")
                ),
                "Complete player roll description required",
            )
            regional = not drop["monsterIds"] and bool(drop["locationIds"])
            require(
                isinstance(player["monsterIds"], list)
                and (player["monsterIds"] or regional)
                and all(
                    isinstance(identity, str) and identity
                    for identity in player["monsterIds"]
                )
                and len(player["monsterIds"]) == len(set(player["monsterIds"]))
                and set(player["monsterIds"]) <= set(drop["monsterIds"]),
                "Explicit native roll monster applicability required",
            )
            if drop["player"]["familyId"] == "ftm:configured-loot":
                require(
                    len(player["monsterIds"]) == 1,
                    "Configured loot belongs to one native candidate monster",
                )
            require(
                player["independenceGroupId"] is None
                or isinstance(player["independenceGroupId"], str),
                "Explicit independent roll scope required",
            )
            if player["configuredQuantity"] is not None:
                require(
                    type(player["configuredQuantity"]) is int
                    and player["configuredQuantity"] > 0
                    and isinstance(player["configuredOutcomeId"], str)
                    and player["configuredOutcomeId"],
                    "Explicit configured list quantity and outcome required",
                )
