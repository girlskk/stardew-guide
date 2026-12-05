"""Mobile production devices projected from the current public equipment facts.

IDs retain their native qualifier; Mill retains its Data/Buildings identity.
Amounts are items, quotes are gold or the declared currency, waits are minutes
or game days. Unknown machine-query results remain explicit nulls.
"""

from __future__ import annotations

import copy
import json
import re
from collections.abc import Mapping

from .cooking_acquisition import (
    condition_label,
    condition_terms,
    extra_machine_inputs,
    flavored_query,
)
from .cooking_inputs import object_tags
from .mobile_artisan import processing_providers
from .processing_equipment import build, catalogue_domains
from .processing_rule_owners import machine_owners
from .semantic_evidence import read_semantic_text, semantic_source_ref

ANVIL_MINUTES = 10


def mushroom_schedule(machine_id, rule):
    """A collected log waits for the next morning before starting its native timer."""
    if machine_id != "(BC)MushroomLog" or rule["Id"] != "Default":
        return None
    triggers = rule.get("Triggers") or []
    days = rule.get("DaysUntilReady", -1)
    if (
        len(triggers) != 1
        or triggers[0].get("Trigger") not in (8, "DayUpdate")
        or days < 0
    ):
        raise ValueError("Mushroom Log schedule needs revalidation")
    return f"通常每 {days + 1} 天一批"


def method_descriptions(source_root):
    """Finite player descriptions of declared same-version output delegates."""
    text = read_semantic_text(source_root, "game.object").replace("\r\n", "\n")
    fragments = {
        "OutputStatueOfEndlessFortune": (
            "Utility.getTodaysBirthdayNPC()?.getFavoriteItem()",
            "Game1.random.Next(4)",
            '"72"',
            '"337"',
            '"749"',
            '"336"',
        ),
        "OutputDeconstructor": (
            "CraftingRecipe.craftingRecipes.TryGetValue(inputItem.Name",
            "object2.sellToStorePrice(-1L) * object2.Stack",
            'inputItem.QualifiedItemId == "(O)710"',
            'ItemRegistry.Create("(O)334", 2)',
        ),
        "OutputAnvil": (
            "inputItem is Trinket",
            "CanBeReforged",
            f"overrideMinutesUntilReady = {ANVIL_MINUTES}",
        ),
        "OutputGeodeCrusher": (
            "Utility.IsGeode(inputItem, disallow_special_geodes: true)",
            "Utility.getTreasureFromGeode(inputItem)",
        ),
        "OutputIncubator": (
            "FarmAnimal.GetAnimalDataFromEgg(inputItem",
            "buildingData.ValidOccupantTypes.Contains(animalDataFromEgg.House)",
        ),
        "OutputSeedMaker": (
            "ItemRegistry.HasItemId(inputItem, cropDatum.Value.HarvestItemId)",
            "new Object(text, random.Next(1, 4))",
        ),
        "OutputMushroomLog": (
            "machine.TileLocation.X - 3",
            "machine.TileLocation.X + 4",
            "machine.TileLocation.Y - 3",
            "machine.TileLocation.Y + 4",
            "is Tree item",
            "item3.growthStage.Value >= 5",
            "item3.hasMoss.Value",
            'Game1.random.NextBool(0.05) ? "(O)422" : (Game1.random.NextBool(0.15) ? "(O)420" : "(O)404")',
            'case "2":\n\t\t\t\t\titem2 = (Game1.random.NextBool(0.1) ? "(O)422" : "(O)420")',
            'case "1":\n\t\t\t\t\titem2 = "(O)257"',
            'case "3":\n\t\t\t\t\titem2 = "(O)281"',
            'case "13":\n\t\t\t\t\titem2 = "(O)422"',
            "Math.Max(1, (int)((float)list.Count * 0.75f))",
            "Math.Max(1, Math.Min(5, Game1.random.Next(1, 3) * (list.Count / 2)))",
            "(float)num * 0.025f + (float)count * 0.025f",
            "while (Game1.random.NextDouble() < (double)num3)",
            "if (num2 == 3)",
            "num2 = 4",
            "Game1.random.ChooseFrom(list2), amount, num2",
        ),
        "OutputSolarPanel": (
            "Utility.CalculateMinutesUntilMorning(Game1.timeOfDay, 7)",
            'ItemRegistry.Create<Object>("(O)787")',
            "location.IsOutdoors && !location.IsRainingHere()",
        ),
    }
    for method, tokens in fragments.items():
        member = text.split("public static Item " + method + "(", 1)[1].split(
            "\n\tpublic ", 1
        )[0]
        if not all(token in member for token in tokens):
            raise ValueError("Complete native machine delegate required: " + method)
    day_update = text.split("public virtual void DayUpdate()", 1)[1].split(
        "\n\tpublic ", 1
    )[0]
    mushroom_update = day_update.split('case "(BC)MushroomLog":', 1)[1].split(
        "break;", 1
    )[0]
    output_machine = text.split("public virtual bool OutputMachine(", 1)[1].split(
        "\n\tpublic ", 1
    )[0]
    utility = read_semantic_text(source_root, "game.utility")
    if (
        "MachineOutputTrigger.DayUpdate" not in day_update
        or "Game1.IsRainingHere(location)" not in mushroom_update
        or "minutesUntilReady.Value -= Utility.CalculateMinutesUntilMorning(Game1.timeOfDay)"
        not in mushroom_update
        or "Utility.CalculateMinutesUntilMorning(Game1.timeOfDay, outputRule.DaysUntilReady)"
        not in output_machine
        or "return CalculateMinutesUntilMorning(currentTime, 1)" not in utility
        or "(daysElapsed - 1) * 1600" not in utility
    ):
        raise ValueError("Complete native Mushroom Log timing required")
    return {
        "OutputStatueOfEndlessFortune": (
            "无需投料",
            "生日人物最爱的礼物；无生日礼物时随机生成钻石、铱锭、万象晶球或金锭 ×1",
            (
                "当天有可识别的生日人物且能选出其最爱礼物时，产出该礼物；否则四种普通产物等概率随机。",
            ),
        ),
        "OutputDeconstructor": (
            "可由制作配方获得的普通物品或设备 ×1",
            "返还原配方中总售价最高的一种材料及其配方数量",
            (
                "只接受制作配方一次产出1个的物品；不会返还全部材料。蟹笼固定返还铜锭 ×2；其余材料总价相同则保留配方中先列出的材料。",
            ),
        ),
        "OutputAnvil": (
            "允许重铸的饰品 ×1",
            "同类饰品，重新随机其可重铸属性",
            ("需要铱锭 ×3。",),
        ),
        "OutputGeodeCrusher": (
            "晶球、冰封晶球、熔岩晶球或万象晶球 ×1",
            "该晶球对应的随机奖励",
            ("不处理古物宝藏、金色椰子及谜之盒。",),
        ),
        "OutputIncubator": (
            "适合所在畜舍孵化的蛋 ×1",
            "该蛋对应的幼年动物",
            (
                "必须放在允许该动物居住的建筑内，且有空余位置；孵化时间按该动物及适用职业计算。",
            ),
        ),
        "OutputSeedMaker": (
            "可制种的作物收获物 ×1",
            "对应种子 ×1–3；也可能为混合种子 ×1–4或上古种子 ×1",
            ("通常产出对应种子，另有小概率替换奖励。被规则排除的收获物不能投入。",),
        ),
        "OutputMushroomLog": (
            "无需投料",
            "同一种蘑菇 ×1–5",
            (
                "放置或收取后，次日清晨开始新一批。四季均可生产，生产期间每遇一个当地雨天额外推进 1 天。",
                "附近树木：以树桩为中心的 7×7 范围内，所有非果树都计入，包括未成熟的树。",
                "产量：树木数除以 2 向下取整，再随机乘以 1 或 2。每批至少 1 个，至多 5 个。附近至少有 10 棵树时，每批固定产出 5 个。",
                "基础品种：普通蘑菇占 80.75%，红蘑菇占 14.25%，紫蘑菇占 5%。基础候选数是树木总数的 75% 向下取整，至少 1 个。",
                (
                    "成熟树候选：每棵成熟橡树增加一个羊肚菌候选，松树增加鸡油菌，神秘树增加紫蘑菇。"
                    "成熟枫树有 90% 概率增加红蘑菇候选，10% 概率增加紫蘑菇。"
                    "其它成熟树按基础品种概率增加一个候选。成品从全部候选中随机抽一种。"
                ),
                "品质：每棵非果树及每棵带苔藓的成熟非果树，各使升星概率增加 2.5 个百分点。从普通开始，按同一概率逐次判定升为银星、金星与铱星。",
            ),
        ),
        "OutputSolarPanel": (
            "无需投料，累计符合条件的日照",
            "电池组 ×1",
            ("需要放在室外，按7天周期累计进度；下雨时不累计，室内不累计。",),
        ),
        "OutputCask": (
            "可熟成的酒、奶酪等产物 ×1",
            "投入的原物，品质随熟成提高",
            (
                "放在地窖或允许熟成的地点；已有铱星品质不再加工。耗时由物品种类和当前品质决定。",
            ),
        ),
    }


QUALITY_NAMES = {0: "普通", 1: "银星", 2: "金星", 4: "铱星"}
QUALITY_TAGS = {
    "quality_none": 0,
    "quality_silver": 1,
    "quality_gold": 2,
    "quality_iridium": 4,
}


def identity_json(values):
    return json.dumps(values, ensure_ascii=False, separators=(",", ":"))


def random_chance(bits):
    """A single native RANDOM gate, excluding distance, luck or other operands."""
    if len(bits) != 2 or bits[0] != "RANDOM":
        return None
    try:
        probability = float(bits[1])
    except ValueError:
        return None
    return probability if 0 <= probability <= 1 else None


def stack_bonus(modifiers, minimum, maximum):
    """Only split an isolated multiplier with proven, disjoint quality gates."""
    if len(modifiers) != 1 or minimum != maximum:
        return None
    modifier = modifiers[0]
    amount = modifier.get("Amount")
    if (
        modifier.get("Modification") not in (2, "Multiply")
        or modifier.get("RandomAmount") is not None
        or type(amount) not in (int, float)
        or amount <= 1
        or int(amount) != amount
    ):
        return None
    terms = list(condition_terms(modifier.get("Condition") or ""))
    if len(terms) != 1:
        return None
    chance = random_chance(terms[0])
    if chance is not None:
        chances = {None: chance}
    elif terms[0][0] == "ANY":
        chances = {}
        for branch in terms[0][1:]:
            gate = list(condition_terms(branch))
            if len(gate) != 2:
                return None
            quality, probability = gate
            if (
                len(quality) != 4
                or quality[:2] != ["ITEM_QUALITY", "Input"]
                or quality[2] != quality[3]
                or quality[2] not in ("0", "1", "2", "4")
            ):
                return None
            native = int(quality[2])
            chance = random_chance(probability)
            if chance is None or native in chances:
                return None
            chances[native] = chance
        if not chances:
            return None
        chances = {native: chances.get(native, 0) for native in QUALITY_NAMES}
    else:
        return None
    return {
        quality: dict(chance=chance, multiplier=int(amount), baseCount=minimum)
        if chance
        else None
        for quality, chance in chances.items()
    }


def rule_quality_group(rule):
    """Group adjacent fixed-output quality branches with identical other facts."""
    triggers = rule.get("Triggers") or []
    outputs = rule.get("OutputItem") or []
    if len(triggers) != 1 or len(outputs) != 1:
        return None
    trigger, output = triggers[0], outputs[0]
    tags = trigger.get("RequiredTags") or []
    native_tags = [tag for tag in tags if tag.lower() in QUALITY_TAGS]
    if len(native_tags) != 1 or not output.get("ItemId") or output.get("CopyQuality"):
        return None
    shape = {
        **rule,
        "Id": None,
        "Triggers": [
            {**trigger, "RequiredTags": [tag for tag in tags if tag not in native_tags]}
        ],
        "OutputItem": [{**output, "Quality": None}],
    }
    return json.dumps(shape, ensure_ascii=False, sort_keys=True)


def morning_schedule(qid, machine, rule):
    triggers = rule.get("Triggers") or []
    if (
        len(triggers) != 1
        or triggers[0]["Trigger"] not in (8, "DayUpdate")
        or rule.get("MinutesUntilReady") != 0
        or rule.get("DaysUntilReady", -1) >= 0
        or machine.get("ReadyTimeModifiers")
    ):
        return None
    if qid == "(BC)246" and not machine.get("ClearContentsOvernightCondition"):
        outputs = rule.get("OutputItem") or []
        if (
            len(outputs) == 1
            and outputs[0].get("ItemId") == "(O)395"
            and outputs[0].get("MinStack", -1) in (-1, 1)
            and outputs[0].get("MaxStack", -1) in (-1, 1)
            and not outputs[0].get("StackModifiers")
        ):
            return "每天早上自动产出 1 杯咖啡，未收取时不会累积。"
    return "每天早上自动产出一次。"


def describe_machine_rule(
    rule, *, item_label, objects, tags, methods, identity, trigger_condition_labels=None
):
    """Describe native input selectors and outputs without formatted fallbacks."""
    trigger_condition_labels = trigger_condition_labels or {}
    categories = {
        "category_fruits": "作物-水果",
        "category_vegetable": "作物-蔬菜",
        "category_greens": "采集蔬菜",
        "category_flowers": "花卉",
        "category_fish": "鱼类",
        "category_egg": "蛋类",
        "category_milk": "奶类",
        "category_meat": "肉类",
        "category_gem": "宝石",
        "category_minerals": "矿物",
        "keg_wine": "作物-水果（可酿酒）",
        "keg_juice": "作物-蔬菜（可榨汁）",
        "edible_mushroom": "可食用蘑菇",
        "egg_item": "蛋类",
        "large_egg_item": "大蛋",
        "large_milk_item": "大瓶奶",
        "milk_item": "奶类",
        "plant_milk_item": "植物奶",
        "nut_item": "坚果",
        "herb_item": "草药",
        "spice_item": "香料",
        "bone_item": "骨类材料",
        "slime_egg_item": "史莱姆蛋",
        "cheese_item": "奶酪",
        "grain_item": "谷物",
        "berry_item": "浆果",
        "chili_item": "辣椒",
        "flower_item": "花卉",
        "grape_item": "葡萄",
        "apple_item": "苹果",
        "bean_item": "豆类",
        "bell_pepper_item": "甜椒",
        "cabbage_item": "卷心菜类",
        "pheasant_egg_item": "雉鸡蛋",
        "meat_item": "肉类",
        "shrimp_item": "虾类",
        "squid_item": "鱿鱼类",
        "preserves_jelly": "果酱",
        "preserves_pickle": "腌菜",
        "fish_crab_pot": "蟹笼捕获物",
        "preserve_sheet_index_-1": "无指定风味",
        "quality_none": "普通品质",
        "quality_silver": "银星品质",
        "quality_gold": "金星品质",
        "quality_iridium": "铱星品质",
        "crystalarium_banned": "不能用宝石复制机复制的物品",
        "seedmaker_banned": "不能制种的物品",
        "cornucopia_dehydrator_raisins_banned": "不能按葡萄干配方晾晒的物品",
    }
    by_lower = {"(o)" + key.lower(): "(O)" + key for key in objects}

    class RuleNames(Mapping):
        """Resolve only the native objects used by this rule or predicate."""

        def __getitem__(self, key):
            if (
                not isinstance(key, str)
                or not key.startswith("(O)")
                or key[3:] not in objects
            ):
                raise KeyError(key)
            return item_label(key)

        def __iter__(self):
            return iter("(O)" + key for key in objects)

        def __len__(self):
            return len(objects)

    names = RuleNames()

    def unresolved_item_tag(tag):
        value = tag.lower()
        return not (
            value.startswith(("!", "id_o_", "preserve_sheet_index_"))
            or value in categories
            or any(value in values for values in tags.values())
        )

    def tag_label(tag):
        negative, value = tag.startswith("!"), tag.lstrip("!").lower()
        if value in categories:
            name = categories[value]
        elif value.startswith("id_o_"):
            name = (
                item_label(by_lower.get("(o)" + value[5:], "(O)" + value[5:]))
                or "指定物品"
            )
        elif value.startswith("preserve_sheet_index_"):
            native = by_lower.get("(o)" + value[len("preserve_sheet_index_") :])
            name = (item_label(native) + "风味") if native else "指定风味"
        else:
            name = (
                "／".join(names[qid] for qid, values in tags.items() if value in values)
                or "该设备明确接受的原料"
            )
        return ("排除" if negative else "") + name

    def condition_text(query):
        parts = []
        for bits in condition_terms(query or ""):
            if bits[0].lstrip("!") == "ITEM_CONTEXT_TAG":
                parts.append(
                    "投入物"
                    + ("不能同时满足：" if bits[0].startswith("!") else "须满足：")
                    + "、".join(tag_label(value) for value in bits[2:])
                )
            elif bits[0] in ("ANY", "ALL"):
                parts.append(
                    "（"
                    + (" 或 " if bits[0] == "ANY" else " 且 ").join(
                        condition_text(value) for value in bits[1:]
                    )
                    + "）"
                )
            else:
                parts.append(
                    condition_label(
                        " ".join(bits),
                        item_names=names,
                        native_items=objects,
                        mail_titles={"SigMansplainsHoney": "西格讲解花蜜"},
                    )
                )
        return "；".join(value for value in parts if value)

    inputs, steps, conditions = [], [], []
    extra_tag_without_items = False
    for trigger in rule.get("Triggers") or []:
        item = item_label(trigger.get("RequiredItemId"))
        trigger_tags = trigger.get("RequiredTags") or []
        qualities = [
            QUALITY_TAGS[tag.lower()]
            for tag in trigger_tags
            if tag.lower() in QUALITY_TAGS
        ]
        if not item and any(unresolved_item_tag(tag) for tag in trigger_tags):
            extra_tag_without_items = True
            continue
        group = "、".join(
            tag_label(tag) for tag in trigger_tags if tag.lower() not in QUALITY_TAGS
        )
        name = item or group
        count = trigger.get("RequiredCount", 1)
        if name:
            inputs.append((name, count, qualities))
        else:
            kinds = trigger.get("Trigger")
            automatic = (
                type(kinds) is int
                and not kinds & 1
                or isinstance(kinds, str)
                and "ItemPlacedInMachine" not in kinds
            )
            inputs.append(
                ("无需投料", None, qualities)
                if automatic
                else ("设备可接受的投入物", count, qualities)
            )
        query = trigger.get("Condition")
        if query:
            conditions.append(
                trigger_condition_labels.get(query) or condition_text(query)
            )

    if extra_tag_without_items:
        conditions.append("额外原料由模组扩展，当前资料没有符合额外条件的物品。")
        if not inputs:
            inputs.append(("扩展原料暂未收录", None, []))

    def format_inputs(values, split_quality=None):
        signed = []
        for label, count, qualities in values:
            active = [split_quality] if split_quality is not None else qualities
            suffix = (
                "（" + "／".join(QUALITY_NAMES[value] for value in active) + "）"
                if active
                else ""
            )
            signed.append(label + suffix + (f" ×{count}" if count is not None else ""))
        return "／".join(dict.fromkeys(signed))

    outputs = rule.get("OutputItem") or []
    candidates = [
        (output, list(extra_machine_inputs(output, tags))) for output in outputs
    ]
    qualified_inputs = any(qualities for _, _, qualities in inputs) or any(
        slot["qualityIds"] for _, slots in candidates for slot in slots
    )
    for output, extra_slots in candidates:
        result_inputs = inputs
        notes = []
        inherit_quality = bool(output.get("CopyQuality"))
        method = (output.get("OutputMethod") or "").rsplit(": ", 1)[-1]
        if method:
            if method not in methods:
                raise ValueError("Unmapped mobile device output method: " + method)
            special_input, name, detail = methods[method]
            result_inputs = [(special_input, None, [])]
            notes.extend(detail)
        else:
            flavor = flavored_query(output.get("ItemId"))
            inherit_quality |= bool(
                flavor and flavor.get("argument") == "DROP_IN_QUALITY"
            )
            flavors = {
                "wine": "对应水果的果酒",
                "juice": "对应蔬菜的果汁",
                "honey": "对应蜜源的蜂蜜",
                "jelly": "对应水果的果酱",
                "pickle": "对应蔬菜的腌菜",
                "pickles": "对应蔬菜的腌菜",
                "agedroe": "对应鱼卵的腌制鱼籽",
                "driedfruit": "对应水果的果干",
                "driedmushroom": "对应蘑菇的干蘑菇",
                "smokedfish": "对应鱼类的熏鱼",
                "bait": "对应鱼类的针对性鱼饵",
            }
            name = (
                flavors.get(flavor["flavorType"]) if flavor else None
            ) or item_label(output.get("ItemId"))
            if not name and output.get("ItemId") == "DROP_IN":
                name = "投入的物品"
            if not name and output.get("RandomItemId"):
                name = (
                    "／".join(
                        item_label(value) or value for value in output["RandomItemId"]
                    )
                    + "（随机一种）"
                )
            if not name:
                raise ValueError(
                    "Unmapped native device output: " + repr(output.get("ItemId"))
                )

        extra_inputs = []
        for slot in extra_slots:
            ingredients = "／".join(
                dict.fromkeys(item_label(native) for native in slot["candidateItemIds"])
            )
            if slot["qualityIds"]:
                ingredients += (
                    "（"
                    + "／".join(QUALITY_NAMES[value] for value in slot["qualityIds"])
                    + "）"
                )
            extra_inputs.append(ingredients + " ×" + str(slot["count"]))
        quality = output.get("Quality", -1)
        if inherit_quality:
            name += "（同投入品质）"
        elif quality >= 0 or qualified_inputs:
            normalized = 4 if quality >= 3 else max(0, quality)
            name += "（" + QUALITY_NAMES[normalized] + "）"

        minimum = max(1, output.get("MinStack", -1))
        maximum = max(minimum, output.get("MaxStack", -1))
        count = (
            str(minimum) if maximum == minimum else str(minimum) + "–" + str(maximum)
        )
        modifiers = output.get("StackModifiers") or []
        bonus_by_quality = stack_bonus(modifiers, minimum, maximum)
        gate = list(condition_terms(output.get("Condition") or ""))
        candidate_chance = random_chance(gate[0]) if len(gate) == 1 else None
        for query in (
            output.get("Condition") if candidate_chance is None else None,
            output.get("PerItemCondition"),
        ):
            if query:
                notes.append(condition_text(query))
        for modifier in modifiers if bonus_by_quality is None else []:
            effect = {
                0: "增加",
                1: "减少",
                2: "乘以",
                3: "除以",
                4: "设为",
                "Add": "增加",
                "Subtract": "减少",
                "Multiply": "乘以",
                "Divide": "除以",
                "Set": "设为",
            }[modifier["Modification"]]
            when = condition_text(modifier.get("Condition"))
            amount = (
                str(modifier["Amount"])
                if modifier.get("RandomAmount") is None
                else "随机值（" + "／".join(map(str, modifier["RandomAmount"])) + "）"
            )
            notes.append((when + "时，" if when else "") + "产物数量" + effect + amount)
        for modifier in output.get("QualityModifiers") or []:
            effect = {
                0: "增加",
                1: "减少",
                2: "乘以",
                3: "除以",
                4: "设为",
                "Add": "增加",
                "Subtract": "减少",
                "Multiply": "乘以",
                "Divide": "除以",
                "Set": "设为",
            }[modifier["Modification"]]
            when = condition_text(modifier.get("Condition"))
            values = modifier.get("RandomAmount") or [modifier["Amount"]]
            qualities = "／".join(
                QUALITY_NAMES.get(value, str(value)) for value in values
            )
            notes.append(
                (when + "时，" if when else "")
                + "产物品质"
                + effect
                + qualities
                + ("（随机一种）" if len(values) > 1 else "")
            )
        for input_quality, bonus in (
            bonus_by_quality if bonus_by_quality is not None else {None: None}
        ).items():
            input_text = format_inputs(result_inputs, input_quality)
            if extra_inputs:
                input_text += " ＋ " + " ＋ ".join(extra_inputs)
            output_text = name
            if bonus is None and (
                maximum > 1 or qualified_inputs or bonus_by_quality is not None
            ):
                output_text += " ×" + count
            steps.append(
                dict(
                    id=identity_json([*identity, output["Id"], input_quality]),
                    input=input_text,
                    output=output_text,
                    quantityBonus=bonus,
                    candidateChance=candidate_chance,
                    notes=list(dict.fromkeys(filter(None, notes))),
                )
            )
    if len(outputs) > 1:
        conditions.append(
            "按顺序产出首个符合条件的物品"
            if rule.get("UseFirstValidOutput")
            else "从符合条件的产物中随机选一种"
        )
    return steps, list(dict.fromkeys(filter(None, conditions)))


def acquisition_channels(row, *, localize, recipe_dependencies):
    """Display each actual acquisition route once, with its own terms and cost."""
    native = row["id"]
    offers = row["offers"]
    acquisition = row["acquisition"]
    offer_ids = {(offer["shopId"], offer["id"]) for offer in offers}
    has_purchase_recipe = any(
        recipe["unlock"]["kind"] == "purchase" for recipe in row["recipes"]
    )
    channels = []
    for source in acquisition["channels"]:
        if (source.get("shopId"), source.get("offerId")) in offer_ids or (
            offers and source["id"] == "purchase:" + native
        ):
            continue  # Reuse the native offer's label, condition and quote together.
        if has_purchase_recipe and source["id"] == "crafting:" + native:
            continue  # The recipe's corresponding shop offer supplies the terms.
        title = (
            "解锁制作配方"
            if source["kind"] == "crafting"
            else localize(source["label"])
        )
        lines = (
            line.strip().removeprefix("获取：")
            for line in localize(source["conditionText"]).splitlines()
        )
        notes = list(dict.fromkeys(line for line in lines if line and line != title))
        dependencies = (
            ["ES"]
            if source["id"] == "quest-mail:EastScarp.SpecialOrders.JojaCola:117"
            else []
        )
        channels.append(
            dict(
                id=source["id"],
                label=title,
                notes=notes,
                cost=source["cost"],
                requires=dependencies,
            )
        )
    for offer in offers:
        channels.append(
            dict(
                id=json.dumps(
                    ["shop-offer", offer["shopId"], offer["id"]], separators=(",", ":")
                ),
                label=offer["shopLabel"]
                + (" · 配方" if offer["recipe"] else " · 设备"),
                notes=[offer["conditionLabel"]] if offer["condition"] else [],
                cost=offer["cost"],
                requires=[],
            )
        )

    # The author documents these equipment rewards independently of shop recipes.
    starting_routes = {
        "Dehydrator": (
            "FarmCave",
            "农场蘑菇洞赠送",
            "为德米特里厄斯的农场洞穴选择蘑菇后，洞内附送一台烘干机。",
        ),
        "FishSmoker": (
            "Riverland",
            "河边农场初始设备",
            "开局时选择河边农场，农场内自带一台熏鱼机。",
        ),
    }
    if native in starting_routes:
        location, title, notes = starting_routes[native]
        channels.append(
            dict(
                id=f"starter:{location}:{native}",
                label=title,
                notes=[notes],
                cost=None,
                requires=[],
            )
        )
    for recipe in row["recipes"]:
        if recipe["id"] == "Cornucopia_Dehydrator":
            channels.append(
                dict(
                    id="mail:Cornucopia.ArtisanMachines_PierreDehydratorAlternate",
                    label="皮埃尔来信 · 晾晒架改造配方",
                    notes=["学会标准烘干机配方后，次日由皮埃尔来信赠送。"],
                    cost=None,
                    requires=recipe_dependencies[recipe["id"]],
                )
            )
    return channels


def project(
    *, sources, extracted, profile, provenance, packs, source_root, icons, artisan
):
    from .guide_context import asset

    machines = asset("Data/Machines")
    craftables = asset("Data/BigCraftables")
    domains = catalogue_domains(
        profile=profile,
        machines=machines,
        big_craftables=craftables,
        route_domains={"Mill": ["crops"]},
    )
    # Acquisition consumes only these explicit object and device identities.
    normalized = dict(
        profile=profile,
        objects={
            key: dict(name=value.get("DisplayName") or value["Name"])
            for key, value in extracted["objects"].items()
        },
        machines={},
    )
    facts = build(
        normalized, device_domains=domains, include_acquisition_materials=False
    )
    owners = machine_owners(sources)
    providers, _ = processing_providers(source_root, profile, sources)
    native_rules = {
        (mid.removeprefix("(BC)"), rule["Id"])
        for mid, value in sources["vanilla"]["Data/Machines"].items()
        for rule in value.get("OutputRules") or []
    }
    objects = asset("Data/Objects")
    fish = asset("Data/Fish")
    tags = {
        "(O)" + native: object_tags(native, value, fish)
        for native, value in objects.items()
    }
    methods = method_descriptions(source_root)

    def label(value):
        value = str(value or "")
        return sources["localizer"].resolve(value)

    def item_label(qid):
        if qid and not str(qid).startswith("("):
            qid = "(O)" + str(qid)
        match = re.fullmatch(r"\((O|BC)\)(.+)", str(qid))
        pool = objects if match and match[1] == "O" else craftables
        row = pool.get(match[2]) if match else None
        return label(row.get("DisplayName") or row["Name"]) if row else None

    def requires(values):
        return sorted(set(values) - {"V"})

    def material(row):
        return {key: row[key] for key in ("itemId", "label", "count", "contentPack")}

    result = []
    for row in facts["devices"]:
        native = row["id"]
        qid = native if row["kind"] == "building" else "(BC)" + native
        owner = "V" if row["kind"] == "building" else owners[native]
        if owner == "OTHER":
            raise ValueError("Unproved mobile device owner: " + native)
        recipes = []
        for recipe in row["recipes"]:
            unlock = recipe["unlock"]
            recipes.append(
                dict(
                    id=recipe["id"],
                    recipeId=recipe["id"],
                    label=recipe["label"],
                    count=recipe["output"]["count"],
                    unlockSkill=unlock["skillId"].lower()
                    if unlock["kind"] == "skill"
                    else None,
                    materials=[material(value) for value in recipe["materials"]],
                    condition=None,
                    requires=requires(recipe["contentPacks"]),
                )
            )
        for variant in row["recipeVariants"]:
            original = next(
                recipe
                for recipe in row["recipes"]
                if recipe["id"] == variant["recipeId"]
            )
            unlock = original["unlock"]
            recipes.append(
                dict(
                    id=variant["id"],
                    recipeId=variant["recipeId"],
                    label=original["label"],
                    count=original["output"]["count"],
                    unlockSkill=unlock["skillId"].lower()
                    if unlock["kind"] == "skill"
                    else None,
                    materials=[material(value) for value in variant["materials"]],
                    condition=copy.deepcopy(variant["condition"]),
                    requires=requires(variant["contentPacks"]),
                )
            )
        rules = []
        previous_group = None
        machine = machines.get(qid, {})
        pauses = set(machine.get("PreventTimePass") or [])
        bee_restrictions = (
            {
                "!LOCATION_SEASON Target Winter": "室内、冬季不产生蜂蜜。季节以蜂房所在地点为准。"
            }
            if qid == "(BC)10" and pauses in ({1, 5}, {"Inside", "Winter"})
            else {}
        )
        bee_pause_shown = False
        daily_schedule_shown = False
        for rule in machine.get("OutputRules") or []:
            key = (native, rule["Id"])
            dependencies = requires([owner, *providers.get(key, [])])
            if key not in native_rules and key not in providers:
                # Keep the verified full-combination rule, explicitly scoped to
                # that full combination instead of guessing its creator.
                dependencies = requires(pack["id"] for pack in packs)
            triggers = rule.get("Triggers") or []
            minutes = rule.get("MinutesUntilReady", -1)
            days = rule.get("DaysUntilReady", -1)
            outputs = rule.get("OutputItem") or []
            if (
                len(outputs) == 1
                and outputs[0].get("OutputMethod")
                == "StardewValley.Object, Stardew Valley: OutputAnvil"
            ):
                minutes, days = ANVIL_MINUTES, -1
            identity = [qid, rule["Id"]]
            if rule["Id"] is None:
                identity.extend(
                    [
                        [
                            [
                                trigger.get(field)
                                for field in (
                                    "Id",
                                    "RequiredItemId",
                                    "RequiredTags",
                                    "Condition",
                                )
                            ]
                            for trigger in triggers
                        ],
                        [
                            [
                                output.get(field)
                                for field in (
                                    "Id",
                                    "ItemId",
                                    "OutputMethod",
                                    "Condition",
                                )
                            ]
                            for output in rule.get("OutputItem") or []
                        ],
                    ]
                )
            steps, conditions = describe_machine_rule(
                rule,
                item_label=item_label,
                objects=objects,
                tags=tags,
                methods=methods,
                identity=identity,
                trigger_condition_labels=bee_restrictions,
            )
            bee_pause_shown |= any(
                trigger.get("Condition") in bee_restrictions for trigger in triggers
            )
            morning = morning_schedule(qid, machine, rule)
            daily_schedule_shown |= morning is not None
            shape = rule_quality_group(rule)
            group = (shape, dependencies) if shape else None
            if group is not None and group == previous_group:
                rules[-1]["steps"].extend(steps)
            else:
                rules.append(
                    dict(
                        id=identity_json(identity),
                        steps=steps,
                        notes=conditions,
                        minutes=minutes if minutes >= 0 else None,
                        days=days if days >= 0 else None,
                        schedule=mushroom_schedule(qid, rule) or morning,
                        requires=dependencies,
                    )
                )
            previous_group = group
        related = {}
        for branch in artisan["branches"]:
            if branch["machineId"] == qid:
                item = next(
                    item for item in artisan["items"] if item["id"] == branch["itemId"]
                )
                related[item["id"]] = dict(
                    id=item["id"], name=item["name"], requires=list(item["requires"])
                )
        definition = craftables.get(native, {})
        channels = acquisition_channels(
            row,
            localize=label,
            recipe_dependencies={
                recipe["recipeId"]: recipe["requires"] for recipe in recipes
            },
        )
        acquisition_sources = list(row["acquisition"]["sourceRefs"])
        acquisition_sources.extend(
            ref for offer in row["offers"] for ref in offer["sourceRefs"]
        )
        if native in ("Dehydrator", "FishSmoker"):
            acquisition_sources.append(
                "https://www.stardewvalley.net/stardew-valley-1-6-update-full-changelog/"
            )
        machine_timing_sources = (
            [
                semantic_source_ref(source_root, "game.object", "DayUpdate"),
                semantic_source_ref(
                    source_root, "game.utility", "CalculateMinutesUntilMorning"
                ),
            ]
            if qid == "(BC)MushroomLog"
            else []
        )
        construction = row["construction"]
        if construction:
            construction = dict(
                priceG=construction["priceG"],
                days=construction["days"],
                builderLabel=construction["builderLabel"],
                materials=[material(value) for value in construction["materials"]],
                condition=construction["conditionLabel"] or None,
            )
        operation = copy.deepcopy(row["operation"])
        if bee_pause_shown:
            operation["facts"] = [
                fact for fact in operation["facts"] if fact["id"] != "pause"
            ]
        triggers = [
            trigger
            for rule in machine.get("OutputRules") or []
            for trigger in rule.get("Triggers") or []
        ]
        manual = any(
            (type(trigger.get("Trigger")) is int and trigger["Trigger"] & 1)
            or (
                isinstance(trigger.get("Trigger"), str)
                and "ItemPlacedInMachine"
                in [part.strip() for part in trigger["Trigger"].split(",")]
            )
            for trigger in triggers
        )
        if manual:
            operation["facts"] = [
                fact for fact in operation["facts"] if fact["id"] != "activation"
            ]
        if rules:
            # Per-rule input selectors and automatic work are now fully shown
            # alongside outputs, rather than repeated as generic usage prose.
            operation["facts"] = [
                fact
                for fact in operation["facts"]
                if fact["id"] not in {"inputs", "activation", "input-quantity"}
            ]
            if qid == "(BC)Anvil":
                # The native reforge output description already contains the cost.
                operation["consumables"] = []
        if row["kind"] == "building":
            for fact in operation["facts"]:
                if fact["id"] == "activation":
                    fact["label"] = "投料与收取"
        result.append(
            dict(
                id=qid,
                kind=row["kind"],
                name=row["name"],
                en=definition.get("Name") or ("Mill" if native == "Mill" else None),
                description=row["description"],
                contentPack=owner,
                requires=requires([owner]),
                icon=icons.get(qid),
                acquisition=dict(
                    coverage=row["acquisition"]["coverage"],
                    summary=label(row["acquisition"]["summary"]),
                    channels=channels,
                    sourceRefs=list(dict.fromkeys(acquisition_sources)),
                ),
                recipes=recipes,
                construction=construction,
                operation=operation,
                rules=rules,
                artisan=list(related.values()),
                sourceRefs=list(
                    dict.fromkeys(
                        [
                            *row["sourceRefs"],
                            *acquisition_sources,
                            *row["operation"]["sourceRefs"],
                            *machine_timing_sources,
                            *(
                                [
                                    semantic_source_ref(
                                        source_root,
                                        "game.object",
                                        "ShouldTimePassForMachine",
                                    )
                                ]
                                if bee_pause_shown
                                else []
                            ),
                            *(
                                [
                                    semantic_source_ref(
                                        source_root, "game.object", "DayUpdate"
                                    )
                                ]
                                if daily_schedule_shown
                                else []
                            ),
                            *[
                                semantic_source_ref(
                                    source_root,
                                    "game.cask"
                                    if "Objects.Cask" in output["OutputMethod"]
                                    else "game.object",
                                    output["OutputMethod"].rsplit(": ", 1)[-1],
                                )
                                for rule in machines.get(qid, {}).get("OutputRules")
                                or []
                                for output in rule.get("OutputItem") or []
                                if output.get("OutputMethod")
                            ],
                        ]
                    )
                ),
            )
        )
    known = {row["id"] for row in result}
    missing = {branch["machineId"] for branch in artisan["branches"]} - known
    if missing:
        raise ValueError(
            "Artisan machine is missing from mobile devices: " + str(sorted(missing))
        )
    return dict(
        profile=profile, provenance=provenance, contentPacks=packs, devices=result
    )
