"""Adapt native cooking acquisition/query facts without personal-state reads.

The referenced crop-namespaced APIs are public pure object/shop contracts;
there is no dependency on crop models, generated reports or private state.
"""

from __future__ import annotations

import re
import shlex
from decimal import ROUND_HALF_UP, Decimal

from stardew_guide.data.shop_contexts import (
    farmhouse_upgrade_label,
    npc_relationship_label,
)
from stardew_guide.domain.cooking.rules import (
    native_flavored_object,
    native_item_predicate,
)
from stardew_guide.domain.crops.object_queries import purchase_matches, query_matches
from stardew_guide.domain.crops.shop_prices import constant_condition, offer_price


def shop_offer_identity(shop_id, entry, item_id, query):
    """Stable native offer/output identity, independent of a calculated price."""
    return [
        "shop-offer",
        shop_id,
        str(entry.get("Id") or item_id),
        item_id,
        query,
        entry.get("Condition"),
        entry.get("PerItemCondition"),
        str(max(0, entry.get("Quality", -1))),
        bool(entry.get("IsRecipe")),
        entry.get("TradeItemId"),
        entry.get("TradeItemAmount") if entry.get("TradeItemId") else None,
    ]


def shop_price_input(entry, shop, item_id, rules, *, currency, currency_label):
    """Expose only object-derived quotes affected by an explicit event rule."""
    native = item_id.removeprefix("(O)")
    if not any(native in rule["prices"] for rule in rules.values()):
        return None
    price = entry.get("Price", -1)
    if isinstance(price, str) and re.fullmatch(r"-?\d+", price):
        price = int(price)
    if price is not None and price >= 0 or entry.get("TradeItemId"):
        return None
    return dict(
        kind="object-offer",
        itemId=item_id,
        multiplier=1
        if entry.get("UseObjectDataPrice")
        else 10
        if entry.get("IsRecipe")
        else 2,
        entry={
            key: entry.get(key)
            for key in (
                "PriceModifiers",
                "PriceModifierMode",
                "IgnoreShopPriceModifiers",
            )
        },
        shop={key: shop.get(key) for key in ("PriceModifiers", "PriceModifierMode")},
        currency=currency,
        currencyLabel=currency_label,
    )


def flavored_query(query):
    if not query:
        return None
    tokens = query.split()
    kinds = {
        "wine": "348",
        "juice": "350",
        "jelly": "344",
        "pickle": "342",
        "pickles": "342",
        "driedfruit": "DriedFruit",
        "driedmushroom": "DriedMushrooms",
        "smokedfish": "SmokedFish",
        "agedroe": "447",
        "honey": "340",
        "bait": "SpecificBait",
    }
    if (
        len(tokens) < 3
        or tokens[0] != "FLAVORED_ITEM"
        or tokens[1].lower() not in kinds
    ):
        return None
    flavor = tokens[1].lower()
    ingredient = tokens[2]
    result = dict(
        flavorType=flavor,
        outputItemId="(O)" + kinds[flavor],
        ingredientItemId=ingredient
        if ingredient in ("DROP_IN_ID", "NEARBY_FLOWER_ID")
        or ingredient.startswith("(O)")
        else "(O)" + ingredient,
    )
    if len(tokens) > 3:
        result["argument"] = tokens[3]
    return result


def strings(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, dict):
        for child in value.values():
            yield from strings(child)
    elif isinstance(value, list):
        for child in value:
            yield from strings(child)


def teaching_recipes(value, known):
    """Extract exact command arguments, including quoted/space-containing IDs."""
    result = set()
    for text in strings(value):
        for match in re.finditer(r"%item\s+cookingRecipe\s+([^%]+)%%", text, re.I):
            if match[1].strip() in known:
                result.add(match[1].strip())
        for match in re.finditer(
            r'(?:MarkCookingRecipeKnown\s+\S+\s+|(?:^|/)cookingRecipe\s+|(?:^|/)addCookingRecipe\s+)("[^"]+"|[^/\r\n]+)',
            text,
            re.I,
        ):
            value = match[1].strip()
            if value.strip('"') in known:
                result.add(value.strip('"'))
                continue
            try:
                args = shlex.split(value)
            except ValueError:
                continue
            if args and args[0] in known:
                result.add(args[0])
    return sorted(result)


def reward_items(value, selected_ids):
    """Return native item IDs and complete ordered quantity-option tuples.

    Repeated Random values are weights and zero means no item on that draw.
    The explicit omitted-quantity grammar has a native default of one; an
    unrecognized supplied expression never falls back to that default.
    """

    def quantities(expression):
        expression = expression.strip()
        if not expression:
            return (1,)
        if re.fullmatch(r"\d+", expression):
            options = (int(expression),)
        else:
            match = re.fullmatch(
                r"\{\{Random:\s*(\d+(?:\s*,\s*\d+)*)\s*\}\}", expression, re.I
            )
            if not match:
                raise ValueError(
                    "Unresolved native reward quantity expression: " + expression
                )
            options = tuple(int(value.strip()) for value in match[1].split(","))
        if any(value > 9007199254740991 for value in options):
            raise ValueError(
                "Native reward quantities must be safe nonnegative integers"
            )
        return options

    result = set()
    for text in strings(value):
        for match in re.finditer(
            r"(?:^|/)\s*(?:AddItem|addItem)\s+(\(O\)[^\s/]+|[^\s/]+)([^/]*)", text
        ):
            item = match[1] if match[1].startswith("(O)") else "(O)" + match[1]
            if item not in selected_ids:
                continue
            options = quantities(match[2])
            if max(options) > 0:
                result.add((item, options))
        for match in re.finditer(r"%item\s+object\s+([^%]+)%%", text):
            tokens = match[1].split()
            if len(tokens) % 2:
                raise ValueError("Malformed native mail item grant")
            for at in range(0, len(tokens), 2):
                item = (
                    tokens[at] if tokens[at].startswith("(O)") else "(O)" + tokens[at]
                )
                options = quantities(tokens[at + 1])
                if item in selected_ids and max(options) > 0:
                    result.add((item, options))
    return sorted(result)


def condition_terms(query):
    """Tokenize the native comma-separated AND terms, preserving recipe spaces."""
    for term in re.split(r',(?=(?:[^"]*"[^"]*")*[^"]*$)', str(query)):
        try:
            lexer = shlex.shlex(term.strip(), posix=True)
            lexer.whitespace_split = True
            lexer.quotes = '"'
            lexer.commenters = ""
            bits = list(lexer)
        except ValueError:
            raise ValueError("Malformed native condition: " + str(query))
        if bits:
            yield bits


def item_learning_context(trigger_actions, condition, recipe_id):
    """Recognize the captured bottle rule from exact IDs and complete actions.

    Its mail flag is set by one teaching action and reset after the branches;
    it is an internal per-use guard, not an actual letter or player snapshot.
    """
    if str(condition.get("asset", "")).casefold() != "data/triggeractions":
        return None
    rows = (
        list(trigger_actions.items())
        if isinstance(trigger_actions, dict)
        else [(row["Id"], row) for row in trigger_actions]
    )
    entries = dict(rows)
    entry_id = condition.get("entryId")
    entry = entries.get(entry_id)
    reset_id = "Cornucopia.CookingRecipes_RecipeinaBottle_Reset"
    reset = entries.get(reset_id)
    item_id = "Cornucopia_RecipeinaBottle"
    flag = "Cornucopia.CookingRecipes_RecipeinaBottle_RunOnce"
    trigger = "spacechase0.SpaceCore_OnItemUsed"
    if (
        not entry
        or not reset
        or entry.get("Trigger") != trigger
        or reset.get("Trigger") != trigger
    ):
        return None
    if condition.get("query") != entry.get("Condition"):
        return None
    if reset.get("MarkActionApplied") is not False or list(entries).index(
        reset_id
    ) <= list(entries).index(entry_id):
        return None
    if list(condition_terms(reset.get("Condition", ""))) != [
        ["ITEM_ID", "Input", item_id]
    ]:
        return None
    required = {"recipe": False, "guard": False, "item": False}
    for bits in condition_terms(entry.get("Condition", "")):
        if bits == ["true"]:
            continue
        if (
            bits[:2] == ["!PLAYER_HAS_COOKING_RECIPE", "Current"]
            and " ".join(bits[2:]) == recipe_id
        ):
            required["recipe"] = True
        elif bits == ["!PLAYER_HAS_MAIL", "Current", flag]:
            required["guard"] = True
        elif bits == ["ITEM_ID", "Input", item_id]:
            required["item"] = True
        else:
            return None
    if not all(required.values()):
        return None
    actions = entry.get("Actions") or [entry.get("Action")]
    commands = [next(condition_terms(value), []) for value in actions if value]
    reset_commands = [
        next(condition_terms(value), [])
        for value in (reset.get("Actions") or [reset.get("Action")])
        if value
    ]
    if ["RemoveMail", "Current", flag, "all"] not in reset_commands:
        return None
    if ["AddMail", "Current", flag, "received"] not in commands:
        return None
    teaching = [bits for bits in commands if bits[0] == "MarkCookingRecipeKnown"]
    if (
        len(teaching) != 1
        or len(teaching[0]) < 4
        or teaching[0][1] != "Current"
        or teaching[0][-1] != "true"
        or " ".join(teaching[0][2:-1]) != recipe_id
    ):
        return None
    return dict(
        ruleId="Cornucopia.CookingRecipes/recipe-in-a-bottle",
        itemId="(O)" + item_id,
        resetActionId=reset_id,
    )


def used_item_learning_context(trigger_actions, condition, recipe_id):
    """Associate a teaching action with its one native item-use input.

    This recognizes a use action, not a book type. Item names and IDs never
    determine whether the input should be called a book.
    """
    if str(condition.get("asset", "")).casefold() != "data/triggeractions":
        return None
    entries = (
        trigger_actions
        if isinstance(trigger_actions, dict)
        else {row["Id"]: row for row in trigger_actions}
    )
    entry = entries.get(condition.get("entryId"))
    if not entry or entry.get("Trigger") != "spacechase0.SpaceCore_OnItemUsed":
        return None
    if condition.get("query") != entry.get("Condition"):
        return None
    inputs = [
        bits[2]
        for bits in condition_terms(entry.get("Condition", ""))
        if len(bits) == 3 and bits[:2] == ["ITEM_ID", "Input"]
    ]
    if len(inputs) != 1:
        return None
    actions = entry.get("Actions") or [entry.get("Action")]
    commands = [next(condition_terms(value), []) for value in actions if value]
    if not any(
        len(bits) >= 4
        and bits[:2] == ["MarkCookingRecipeKnown", "Current"]
        and bits[-1] == "true"
        and " ".join(bits[2:-1]) == recipe_id
        for bits in commands
    ):
        return None
    native = inputs[0] if inputs[0].startswith("(O)") else "(O)" + inputs[0]
    return dict(ruleId="game.TriggerAction.item-used-cooking-recipe", itemId=native)


def learning_patch_condition_label(patches):
    """Summarize authored alternatives after all same-origin facts are merged.

    An unconditional authored branch already provides the learning source.
    Other branches may change its interface without adding a prerequisite.
    Unknown genuinely conditional sources must be adapted before publication.
    """
    if not patches or any(not patch.get("when") for patch in patches):
        return ""
    labels = []
    for patch in patches:
        when = patch["when"]
        if (
            patch.get("modId", "").casefold() == "cornucopia.cookingrecipes"
            and set(when) == {"WorldTraveler_Extended"}
            and when["WorldTraveler_Extended"] is True
        ):
            label = "需开启料理配方的「环球美食家」，启用更多作物的扩展作物包、扩展树包和草药包，并安装更多花卉、工匠设备。"
        else:
            raise ValueError(
                "Unadapted conditional cooking learning source: " + str(patch)
            )
        if label not in labels:
            labels.append(label)
    return labels[0] if len(labels) == 1 else "（" + " 或 ".join(labels) + "）"


def passive_festival_names(sources):
    """Resolve native passive-festival identities from captured asset/CP facts."""
    names = {
        key: sources["localizer"].resolve(value.get("DisplayName") or key)
        for key, value in sources["assets"].get("Data/PassiveFestivals", {}).items()
    }
    for mod in sources["mods"] if sources["profile"] != "vanilla" else []:
        for change in (
            mod["data"].get("Changes", []) if isinstance(mod["data"], dict) else []
        ):
            if change.get("Target") != "Data/PassiveFestivals" or change.get(
                "TargetField"
            ):
                continue
            for key, value in (change.get("Entries") or {}).items():
                if isinstance(value, dict) and value.get("DisplayName"):
                    names[key] = sources["localizer"].resolve(
                        value["DisplayName"], mod_id=mod["modId"]
                    )
    return names


def progress_flag_labels(sources):
    """Names for proved non-letter progress flags, from their native grant.

    Only this already captured unconditional order is needed by current shop
    facts. No English flag spelling or collector save state supplies a label.
    """
    if sources["profile"] == "vanilla":
        return {}
    result = {}
    for source in sources["mods"]:
        if source["modId"].casefold() != "flashshifter.stardewvalleyexpandedcp":
            continue
        changes = (
            source["data"].get("Changes", [])
            if isinstance(source["data"], dict)
            else []
        )
        titles = {
            key: (value, index)
            for index, change in enumerate(changes)
            if change.get("Action") == "EditData"
            and change.get("Target") == "Strings/SpecialOrderStrings"
            and not change.get("When")
            for key, value in (change.get("Entries") or {}).items()
        }
        for index, change in enumerate(changes):
            if (
                change.get("Action") != "EditData"
                or change.get("Target") != "Data/SpecialOrders"
                or change.get("When")
            ):
                continue
            order = (change.get("Entries") or {}).get("Sophia")
            if (
                not isinstance(order, dict)
                or order.get("Name") != "[Sophia_Name]"
                or "Sophia_Name" not in titles
            ):
                continue
            grants = [
                reward
                for reward in order.get("Rewards") or []
                if reward.get("Type") == "Mail"
                and reward.get("Data", {}).get("MailReceived") == "SophiaFairyGarden"
            ]
            if len(grants) != 1:
                continue
            title, title_index = titles["Sophia_Name"]
            localizer = sources["localizer"]
            label = (
                "完成特别订单「"
                + localizer.resolve(title, mod_id=source["modId"])
                + "」"
            )
            base = "public-data:modded:mod:" + source["path"][5:]
            value = dict(
                label=label,
                sourceRefs=[
                    base + "#Changes/" + str(index) + "/Entries/Sophia",
                    base + "#Changes/" + str(title_index) + "/Entries/Sophia_Name",
                    *localizer.references(title, mod_id=source["modId"]),
                ],
            )
            if "SophiaFairyGarden" in result and result["SophiaFairyGarden"] != value:
                raise ValueError("Conflicting native shop progress label")
            result["SophiaFairyGarden"] = value
    return result


def condition_progress_refs(query, progress_names):
    refs = []
    for bits in condition_terms(query or ""):
        rule = bits[0].lstrip("!").upper()
        if rule in {"ANY", "ALL"}:
            for child in bits[1:]:
                refs.extend(condition_progress_refs(child, progress_names))
        elif rule == "PLAYER_HAS_MAIL" and len(bits) >= 3 and bits[2] in progress_names:
            refs.extend(progress_names[bits[2]]["sourceRefs"])
    return list(dict.fromkeys(refs))


def _condition_value(query, native_items):
    """Three-valued presentation proof; unknown GSQs remain unknown."""
    values = [
        _condition_term_value(bits, native_items) for bits in condition_terms(query)
    ]
    return (
        False
        if any(value is False for value in values)
        else True
        if values and all(value is True for value in values)
        else None
    )


def _condition_term_value(bits, native_items):
    negate = bits[0].startswith("!")
    rule = bits[0].lstrip("!").upper()
    tail = bits[1:]
    if rule in {"TRUE", "FALSE"} and not tail:
        value = rule == "TRUE"
    elif rule in {"ANY", "ALL"} and tail:
        children = [_condition_value(child, native_items) for child in tail]
        value = (
            (
                True
                if any(child is True for child in children)
                else False
                if all(child is False for child in children)
                else None
            )
            if rule == "ANY"
            else (
                False
                if any(child is False for child in children)
                else True
                if all(child is True for child in children)
                else None
            )
        )
    elif tail and native_items.get(tail[0]):
        children = [
            native_item_predicate(rule, tail[1:], item_id=item_id, item=item)
            for item_id, item in native_items[tail[0]]
        ]
        value = (
            children[0]
            if children
            and children[0] is not None
            and all(child is children[0] for child in children)
            else None
        )
    else:
        value = None
    return not value if negate and value is not None else value


def _percentage_label(probability):
    """Player-facing percentage only; native query/probability remain unchanged."""
    rounded = (Decimal(str(probability)) * 100).quantize(
        Decimal("0.1"), rounding=ROUND_HALF_UP
    )
    return format(rounded, "f").rstrip("0").rstrip(".")


def _item_tag_label(tail, item_names, negate):
    names = {
        item[3:].lower(): name
        for item, name in item_names.items()
        if item.startswith("(O)")
    }
    categories = {
        "category_fruits": "水果",
        "category_vegetable": "蔬菜",
        "category_flowers": "花卉",
        "category_fish": "鱼类",
        "category_egg": "蛋类",
        "category_milk": "奶类",
        "category_animal_goods": "动物产物",
        "category_greens": "采集物",
        "category_artisan_goods": "工匠物品",
    }
    qualities = {
        "quality_none": "普通",
        "quality_silver": "银星",
        "quality_gold": "金星",
        "quality_iridium": "铱星",
    }
    labels = []
    for tag in tail[1:]:
        tag = tag.lower()
        if tag == "!preserve_sheet_index_-1":
            labels.append("具有具体原料口味")
        elif tag == "preserve_sheet_index_-1":
            labels.append("无具体原料口味")
        elif tag.startswith("id_o_") and tag[5:] in names:
            labels.append("物品为" + names[tag[5:]])
        elif tag.startswith("preserve_sheet_index_") and tag[21:] in names:
            labels.append("口味为" + names[tag[21:]])
        elif tag in qualities:
            labels.append("品质为" + qualities[tag])
        elif tag in categories:
            labels.append("属于" + categories[tag])
        else:
            labels.append("需符合原料要求（具体条件待核实）")
    label = "、".join(dict.fromkeys(labels)) or "需符合原料要求（具体条件待核实）"
    return ("不满足这些原料要求：" if negate else "原料要求：") + label


def machine_case_label(
    case,
    *,
    npc_names=None,
    mail_titles=None,
    item_names=None,
    festival_names=None,
    progress_names=None,
):
    """One player projection for branch conditions, precedence and input ranges."""
    trigger = case.get("triggerType")
    trigger_label = {
        "DayUpdate": "每天清晨自动检查产出",
        "MachineSpawned": "设备放置或生成时触发",
        "OutputCollected": "收取成品时触发",
    }.get(trigger)
    words = [trigger_label] if trigger_label else []
    words += [
        condition_label(
            query,
            npc_names,
            mail_titles,
            item_names,
            festival_names=festival_names,
            progress_names=progress_names,
        )
        for query in case["conditions"]
    ]
    for prior in case["excluded"]:
        label = condition_label(
            prior.get("condition"),
            npc_names,
            mail_titles,
            item_names,
            festival_names=festival_names,
            progress_names=progress_names,
        )
        scope = "前面的产出条件" if prior["kind"] == "output" else "优先配方条件"
        if prior.get("extraInputs"):
            extra = []
            for slot in prior["extraInputs"]:
                names = "／".join(
                    (item_names or {}).get(item, "指定原料")
                    for item in slot["candidateItemIds"]
                )
                qualities = {0: "普通", 1: "银星", 2: "金星", 4: "铱星"}
                quality = (
                    "（" + "／".join(qualities[q] for q in slot["qualityIds"]) + "）"
                    if slot["qualityIds"]
                    else ""
                )
                extra.append(names + quality + " × " + str(slot["count"]))
            label = (
                "还需额外材料：" + "；".join(extra) + ("；" + label if label else "")
            )
        if prior["kind"] != "output" and prior.get("minimumStack", 1) > 1:
            label = (
                "投入堆叠至少 "
                + str(prior["minimumStack"])
                + " 份"
                + ("且" + label if label else "")
            )
        words.append("仅在" + scope + "不成立时适用" + ("：" + label if label else ""))
    if case["inputStackMax"] is not None:
        words.append(
            "投入堆叠最多 "
            + str(case["inputStackMax"])
            + " 份；更多数量会优先匹配其他配方"
        )
    if case.get("locationRuleId"):
        words.append("需地窖或允许熟成的地图地点")
    for modifier in case.get("quantityEffects", []):
        if not modifier.get("residualCondition"):
            continue
        condition = condition_label(
            modifier["residualCondition"],
            npc_names,
            mail_titles,
            item_names,
            festival_names=festival_names,
            progress_names=progress_names,
        )
        effect = {
            "Multiply": "乘以",
            2: "乘以",
            "Add": "增加",
            0: "增加",
            "Set": "设为",
            4: "设为",
        }.get(modifier.get("Modification"), "按规则调整")
        words.append(
            condition + "时，产出数量" + effect + str(modifier.get("Amount", "待核实"))
        )
    if case.get("choiceMode") == "random-item":
        words.append("从该组候选物品中随机获得，不保证每次产出本物品")
    elif case.get("choiceMode") == "random-valid-output":
        words.append("从满足条件的产出中随机选择一种")
    for modifier in case.get("timeModifiers", []):
        condition = (
            condition_label(
                modifier.get("Condition"),
                npc_names,
                mail_titles,
                item_names,
                festival_names=festival_names,
                progress_names=progress_names,
            )
            or "符合条件"
        )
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
        }.get(modifier.get("Modification"), "按规则调整")
        words.append(
            condition + "时，制作时间" + effect + str(modifier.get("Amount", "待核实"))
        )
    if case["status"] == "unresolved":
        words.append("部分制作资格或产出数值待核实；不保证适用于当前原料")
    return "；".join(dict.fromkeys(value for value in words if value))


def condition_label(
    query,
    npc_names=None,
    mail_titles=None,
    item_names=None,
    *,
    recipe_names=None,
    context=None,
    native_items=None,
    festival_names=None,
    progress_names=None,
):
    if (
        context
        and context.get("ruleId") == "Cornucopia.CookingRecipes/recipe-in-a-bottle"
    ):
        return "每次使用最多学习一份尚未学会的料理配方。"
    if not query or str(query).lower() == "true":
        return ""
    npc_names = npc_names or {}
    mail_titles = mail_titles or {}
    item_names = item_names or {}
    recipe_names = recipe_names or {}
    labels = []
    native_items = native_items or {}
    festival_names = festival_names or {}
    progress_names = progress_names or {}
    unresolved_states = set()
    seasons = {"spring": "春季", "summer": "夏季", "fall": "秋季", "winter": "冬季"}
    days = {
        "monday": "星期一",
        "tuesday": "星期二",
        "wednesday": "星期三",
        "thursday": "星期四",
        "friday": "星期五",
        "saturday": "星期六",
        "sunday": "星期日",
    }
    for bits in condition_terms(query):
        if _condition_term_value(bits, native_items) is True:
            continue
        negate = bits[0].startswith("!")
        rule = bits[0].lstrip("!").upper()
        tail = bits[1:]
        player_selector = tail[0] if rule.startswith("PLAYER_") and tail else None
        quantified_negation = negate and player_selector in ("Any", "All")
        if quantified_negation:
            negate = False
        if rule.lower() in {"true", "false"}:
            permitted = (rule.lower() == "true") != negate
            labels.append("始终满足" if permitted else "不开放")
            continue
        unresolved_state = None
        if rule in {"ANY", "ALL"}:
            children = [
                condition_label(
                    value,
                    npc_names,
                    mail_titles,
                    item_names,
                    recipe_names=recipe_names,
                    native_items=native_items,
                    festival_names=festival_names,
                    progress_names=progress_names,
                )
                or "始终满足"
                for value in tail
            ]
            label = "（" + (" 或 " if rule == "ANY" else " 且 ").join(children) + "）"
        elif rule == "false":
            label = "不开放"
        elif rule in {"SEASON", "LOCATION_SEASON"}:
            label = "／".join(
                seasons.get(value.lower(), "指定季节")
                for value in tail
                if value not in ("Target", "Input", "Here", "Current")
            )
        elif rule == "DAY_OF_WEEK":
            label = "／".join(days.get(value.lower(), "指定日期") for value in tail)
        elif rule == "DAY_OF_MONTH":
            label = "日期 " + "–".join(tail)
        elif rule == "SEASON_DAY" and len(tail) % 2 == 0:
            label = "、".join(
                seasons.get(tail[at].lower(), tail[at]) + tail[at + 1] + "日"
                for at in range(0, len(tail), 2)
            )
        elif rule == "YEAR":
            label = "年份 " + "–".join(tail)
        elif rule == "TIME":
            label = "时间 " + "–".join(
                v[:-2] + ":" + v[-2:] if len(v) > 2 else v + ":00" for v in tail
            )
        elif rule in {"RANDOM", "SYNCED_RANDOM"}:
            probability = next(
                (
                    float(value)
                    for value in reversed(tail)
                    if re.fullmatch(r"0?\.\d+|[01]", value)
                ),
                None,
            )
            label = ("每日固定随机" if rule == "SYNCED_RANDOM" else "随机出现") + (
                "（概率 " + _percentage_label(probability) + "%）"
                if probability is not None
                else ""
            )
            if negate:
                label = (
                    "每日固定随机判定未命中"
                    if rule == "SYNCED_RANDOM"
                    else "随机判定未命中"
                ) + (
                    "（命中概率 " + _percentage_label(probability) + "%）"
                    if probability is not None
                    else ""
                )
                negate = False
        elif rule == "SYNCED_CHOICE":
            label = "每日固定随机轮换"
        elif rule == "PLAYER_FARMHOUSE_UPGRADE" and len(tail) == 2:
            label = farmhouse_upgrade_label(tail[1])
        elif rule == "PLAYER_NPC_RELATIONSHIP" and len(tail) >= 3:
            label = npc_relationship_label(tail[1], tail[2:], npc_names, negate=negate)
            negate = False
        elif rule == "PLAYER_HEARTS" and len(tail) >= 3:
            label = (
                "与"
                + npc_names.get(tail[1], "相关人物")
                + "的友谊达到"
                + tail[2]
                + "心"
            )
        elif rule == "PLAYER_FRIENDSHIP_POINTS" and len(tail) >= 3:
            label = (
                "与"
                + npc_names.get(tail[1], "相关人物")
                + "的友谊达到"
                + str(int(tail[2]) / 250).removesuffix(".0")
                + "心"
            )
        elif rule == "PLAYER_HAS_MAIL" and len(tail) >= 2:
            title = mail_titles.get(tail[1])
            progress = progress_names.get(tail[1])
            if progress and (len(tail) < 3 or tail[2].lower() in {"any", "received"}):
                label = ("尚未达成：" if negate else "") + progress["label"]
            elif title:
                scope = tail[2].lower() if len(tail) >= 3 else "any"
                stages = {
                    "received": (
                        "收取信件《" + title + "》后可用",
                        "仅在尚未收取信件《" + title + "》时提供",
                    ),
                    "mailbox": (
                        "信件《" + title + "》送达邮箱且尚未收取时可用",
                        "仅在信件《" + title + "》不在邮箱时提供",
                    ),
                    "tomorrow": (
                        "信件《" + title + "》进入次日寄送队列时可用",
                        "仅在信件《" + title + "》未安排次日寄送时提供",
                    ),
                    "any": (
                        "信件《" + title + "》寄出或收取后可用",
                        "仅在信件《" + title + "》尚未寄出且未收取时提供",
                    ),
                }
                label = stages.get(scope, stages["any"])[int(negate)]
            else:
                label = (
                    "仅在相应游戏进度尚未达成时提供"
                    if negate
                    else "需达成相应的游戏进度"
                )
                # The raw flags remain in the source record. Repeating the
                # same unknown player/state ten times adds no proven detail.
                unresolved_state = (
                    "mail",
                    player_selector,
                    negate,
                    tail[2].lower() if len(tail) >= 3 else "any",
                    quantified_negation,
                )
            negate = False
        elif rule == "PLAYER_HAS_ITEM" and len(tail) >= 2:
            native = tail[1] if tail[1].startswith("(O)") else "(O)" + tail[1]
            label = (
                "持有"
                + item_names.get(native, "指定物品")
                + (" × " + tail[2] if len(tail) >= 3 else "")
            )
        elif rule == "PLAYER_HAS_SEEN_EVENT":
            label = "已看过指定剧情"
        elif rule == "PLAYER_STAT" and len(tail) >= 3:
            label = (
                (
                    item_names["(O)" + tail[1]] + "使用记录"
                    if "(O)" + tail[1] in item_names
                    else "对应进度记录"
                )
                + "达到 "
                + tail[2]
            )
        elif rule == "PLAYER_COMBAT_LEVEL" and len(tail) >= 2:
            label = "战斗等级至少 " + tail[1]
        elif rule == "PLAYER_HAS_CONVERSATION_TOPIC":
            label = "指定对话进度已触发"
        elif rule == "WORLD_STATE_FIELD" and tail and tail[0] == "TimesFedRaccoons":
            label = "已为浣熊完成至少 " + tail[-1] + " 次请求"
        elif rule == "PLAYER_HAS_CRAFTING_RECIPE":
            label = (
                "仅向尚未学会此制作配方的玩家提供" if negate else "需先学会对应制作配方"
            )
            negate = False
        elif rule == "PLAYER_HAS_COOKING_RECIPE":
            title = recipe_names.get(" ".join(tail[1:])) if len(tail) >= 2 else None
            label = (
                (
                    "仅向尚未学会「" + title + "」配方的玩家提供"
                    if negate
                    else "需先学会「" + title + "」配方"
                )
                if title
                else (
                    "仅向尚未学会此配方的玩家提供"
                    if negate
                    else "需先学会指定的料理配方"
                )
            )
            negate = False
        elif rule == "IS_VISITING_ISLAND":
            label = "相关人物正在姜岛"
        elif rule == "PLAYER_HAS_TOWN_KEY":
            label = "拥有城镇钥匙"
        elif rule == "IS_FESTIVAL_DAY":
            label = "节日当天"
        elif rule == "IS_PASSIVE_FESTIVAL_TODAY" and len(tail) == 1:
            name = festival_names.get(tail[0])
            label = (
                ("非" if negate else "") + name + "当天"
                if name
                else "指定活动当天（活动名称尚未收录）"
            )
            if name:
                negate = False
        elif rule == "IS_COMMUNITY_CENTER_COMPLETE":
            label = "社区中心已修复"
        elif rule == "ITEM_ID" and len(tail) >= 2:
            native = tail[1] if tail[1].startswith("(O)") else "(O)" + tail[1]
            if (
                not negate
                and tail[0] == "Input"
                and context
                and context.get("ruleId")
                == "game.TriggerAction.item-used-cooking-recipe"
                and native == context["itemId"]
            ):
                continue
            label = (
                "投入物为" + item_names[native]
                if native in item_names
                else "投入指定物品"
            )
        elif rule == "ITEM_CONTEXT_TAG":
            label = _item_tag_label(tail, item_names, negate)
            negate = False
        elif rule == "ITEM_CATEGORY":
            categories = {
                "-4": "鱼类",
                "-5": "蛋类",
                "-6": "奶类",
                "-18": "动物产物",
                "-26": "工匠物品",
                "-75": "蔬菜",
                "-79": "水果",
                "-80": "花卉",
                "-81": "采集物",
                "-7": "料理",
                "-17": "出售采集物",
                "-999": "未分类物品",
            }
            label = (
                "物品"
                + ("不属于" if negate else "属于")
                + "／".join(
                    categories.get(value, "指定类别（类别名称待核实）")
                    for value in tail[1:]
                )
            )
            negate = False
        elif rule == "ITEM_OBJECT_TYPE":
            types = {
                "Basic": "普通物品",
                "Fish": "鱼类",
                "Cooking": "料理",
                "Arch": "古物",
                "Minerals": "矿物",
                "Quest": "任务物品",
                "Crafting": "制作物品",
                "Seeds": "种子",
            }
            label = (
                "物品"
                + ("不属于" if negate else "属于")
                + "／".join(
                    types.get(value, "指定类型（类型名称待核实）") for value in tail[1:]
                )
            )
            negate = False
        elif rule == "ITEM_HAS_EXPLICIT_OBJECT_CATEGORY":
            label = "物品具有明确的游戏分类"
        elif rule == "ITEM_EDIBILITY" and len(tail) >= 2:
            label = (
                "投入物必须可食用"
                if tail[1] == "1" and len(tail) == 2
                else "投入物须满足食用要求（具体条件待核实）"
            )
        elif rule == "ITEM_QUALITY" and len(tail) >= 2:
            qualities = {"0": "普通", "1": "银星", "2": "金星", "4": "铱星"}
            label = "投入品质为" + (
                "至".join(qualities.get(value, "指定品质") for value in tail[1:])
                if len(tail) > 2
                else qualities.get(tail[1], "指定品质")
            )
        elif rule == "LOCATION_IS_INDOORS":
            label = "设备位于室内"
        else:
            label = "还有条件尚未核实"
            unresolved_state = ("query", player_selector, negate, quantified_negation)
        if unresolved_state is not None:
            if unresolved_state in unresolved_states:
                continue
            unresolved_states.add(unresolved_state)
        text = "不满足「" + label + "」时可用" if negate else label
        if player_selector:
            if player_selector == "Any":
                text = (
                    "没有任何玩家满足："
                    if quantified_negation
                    else "任意一位玩家满足："
                ) + label
            elif player_selector == "All":
                text = (
                    "并非所有玩家都满足："
                    if quantified_negation
                    else "所有玩家均须满足："
                ) + label
            else:
                scope = {
                    "Current": "当前玩家",
                    "Host": "农场主",
                    "Target": "目标玩家",
                }.get(
                    player_selector,
                    "指定玩家"
                    if re.fullmatch(r"-?\d+", player_selector)
                    else "指定玩家（范围含义待核实）",
                )
                text = scope + "：" + text
        labels.append(text)
    return "；".join(labels)


def shop_offers(shops, objects, selected_ids, native_tags):
    """Yield all possible query matches and prices with their native conditions."""
    for shop_id, shop in shops.items():
        if constant_condition(shop.get("Condition")) is False:
            continue
        for entry in shop.get("Items") or []:
            if constant_condition(entry.get("Condition")) is False:
                continue
            queries = (
                [entry.get("ItemId")]
                if entry.get("ItemId")
                else entry.get("RandomItemId") or []
            )
            if isinstance(queries, str):
                queries = [queries]
            for query in queries:
                if not query:
                    continue
                flavor = flavored_query(query)
                if flavor:
                    candidates = (
                        [flavor["outputItemId"]]
                        if flavor["outputItemId"] in selected_ids
                        else []
                    )
                elif " " not in query:
                    target = query if query.startswith("(O)") else "(O)" + query
                    candidates = [target] if target in selected_ids else []
                else:
                    candidates = sorted(selected_ids)
                for item_id in candidates:
                    native = item_id[3:]
                    obj = dict(
                        objects[native], ContextTags=sorted(native_tags[item_id])
                    )
                    if flavor:
                        if flavor["ingredientItemId"] == "DROP_IN_ID":
                            raise ValueError(
                                "Shop flavor has no exact native ingredient"
                            )
                        obj = dict(
                            native_flavored_object(
                                obj,
                                objects[flavor["ingredientItemId"][3:]],
                                flavor["flavorType"],
                                ingredient_id=flavor["ingredientItemId"],
                                roe_base_price=objects.get("812", {}).get("Price"),
                            ),
                            ContextTags=sorted(native_tags[item_id]),
                        )
                    elif not query_matches(
                        query, native, obj, avoid_repeat=bool(entry.get("AvoidRepeat"))
                    ):
                        continue
                    if not purchase_matches(entry.get("PerItemCondition"), native, obj):
                        continue
                    price = entry.get("Price", -1)
                    if isinstance(price, str) and re.fullmatch(r"-?\d+", price):
                        price = int(price)
                    if isinstance(price, str):
                        raise ValueError(
                            "Unresolved native shop price "
                            + shop_id
                            + "/"
                            + str(entry.get("Id"))
                            + ": "
                            + price
                        )
                    if price is None or price < 0:
                        price = (
                            0
                            if entry.get("TradeItemId")
                            else obj["Price"]
                            * (
                                1
                                if entry.get("UseObjectDataPrice")
                                else 10
                                if entry.get("IsRecipe")
                                else 2
                            )
                        )
                    price = offer_price(price, entry, shop)
                    yield shop_id, shop, entry, item_id, price, query


def _machine_qid(value):
    return value if value.startswith("(O)") else "(O)" + value


def _machine_tags(item_id, state, native_tags):
    tags = {tag.lower() for tag in native_tags[item_id]}
    tags.difference_update(
        {"quality_none", "quality_silver", "quality_gold", "quality_iridium"}
    )
    tags.add(
        {
            0: "quality_none",
            1: "quality_silver",
            2: "quality_gold",
            4: "quality_iridium",
        }[state["quality"]]
    )
    tags = {tag for tag in tags if not tag.startswith("preserve_sheet_index_")}
    tags.add(
        "preserve_sheet_index_"
        + (state["preserve"][3:].lower() if state["preserve"] else "-1")
    )
    return tags


def _machine_condition(query, item_id, state, objects, native_tags):
    """Three-valued static Input proof. World/random conditions stay unknown."""
    states = []
    for bits in condition_terms(query or ""):
        negate = bits[0].startswith("!")
        rule = bits[0].lstrip("!")
        args = bits[1:]
        if rule.lower() in ("true", "false"):
            value = rule.lower() == "true"
        elif rule == "RANDOM" and len(args) == 1 and float(args[0]) in (0, 1):
            value = bool(float(args[0]))
        elif rule in ("ANY", "ALL"):
            children = [
                _machine_condition(child, item_id, state, objects, native_tags)
                for child in args
            ]
            value = (
                (True if True in children else None if None in children else False)
                if rule == "ANY"
                else (
                    False if False in children else None if None in children else True
                )
            )
        elif (
            len(args) >= 1
            and args[0] == "Input"
            and item_id is None
            and state.get("inputAbsent")
        ):
            value = False
        elif len(args) >= 1 and args[0] == "Input" and item_id is not None:
            tail = args[1:]
            if rule == "ITEM_CONTEXT_TAG":
                tags = _machine_tags(item_id, state, native_tags)
                value = all(
                    (tag[1:].lower() not in tags)
                    if tag.startswith("!")
                    else tag.lower() in tags
                    for tag in tail
                )
            elif rule == "ITEM_QUALITY" and 1 <= len(tail) <= 2:
                value = (
                    int(tail[0])
                    <= state["quality"]
                    <= (int(tail[1]) if len(tail) == 2 else 4)
                )
            else:
                value = native_item_predicate(
                    rule,
                    tail,
                    item_id=item_id,
                    item=dict(
                        objects[item_id[3:]],
                        ContextTags=sorted(_machine_tags(item_id, state, native_tags)),
                    ),
                )
        else:
            value = None
        states.append(None if value is None else not value if negate else value)
    return False if False in states else None if None in states else True


def _machine_placement(trigger):
    value = trigger.get("Trigger")
    return (
        bool(value & 1)
        if type(value) is int
        else isinstance(value, str)
        and "ItemPlacedInMachine" in re.split(r"[,|]\s*", value)
    )


def _machine_trigger(trigger, item_id, state, objects, native_tags):
    if not _machine_placement(trigger):
        return False
    if item_id is None:
        return None
    required = trigger.get("RequiredItemId")
    if required and _machine_qid(required) != item_id:
        return False
    tags = _machine_tags(item_id, state, native_tags)
    if not all(
        (tag[1:].lower() not in tags) if tag.startswith("!") else tag.lower() in tags
        for tag in trigger.get("RequiredTags") or []
    ):
        return False
    return _machine_condition(
        trigger.get("Condition"), item_id, state, objects, native_tags
    )


def _machine_modified(value, modifiers, mode, item_id, state, objects, native_tags):
    """Use the public native quantity/price operations after static proof."""
    from stardew_guide.domain.crops.shop_prices import modified_price

    active = []
    for modifier in modifiers or []:
        verdict = _machine_condition(
            modifier.get("Condition"), item_id, state, objects, native_tags
        )
        if verdict is False:
            continue
        if verdict is None:
            return None
        active.append(dict(modifier, Condition=None))
    return modified_price(value, active, mode)


def _machine_residual(query, item_id, state, objects, native_tags):
    import json

    terms = []
    for bits in condition_terms(query or ""):
        raw = (
            bits[0]
            + " "
            + " ".join(json.dumps(value, ensure_ascii=False) for value in bits[1:])
            if bits[0] in ("ANY", "ALL")
            else " ".join(bits)
        )
        verdict = _machine_condition(raw, item_id, state, objects, native_tags)
        if verdict is True:
            continue
        if verdict is False:
            return "false"
        if bits[0] in ("ANY", "ALL"):
            children = [
                _machine_residual(value, item_id, state, objects, native_tags)
                for value in bits[1:]
            ]
            if bits[0] == "ANY":
                if "" in children:
                    continue
                children = [value for value in children if value != "false"]
            elif "false" in children:
                return "false"
            else:
                children = [value for value in children if value]
            raw = (
                children[0]
                if len(children) == 1
                else bits[0]
                + " "
                + " ".join(json.dumps(value, ensure_ascii=False) for value in children)
            )
        terms.append(raw)
    return ", ".join(terms)


def _machine_count_bounds(
    minimum, maximum, modifiers, mode, item_id, state, objects, native_tags
):
    from itertools import product

    from stardew_guide.domain.crops.shop_prices import modified_price

    choices = []
    effects = []
    for modifier in modifiers or []:
        verdict = _machine_condition(
            modifier.get("Condition"), item_id, state, objects, native_tags
        )
        if verdict is False:
            continue
        if modifier.get("RandomAmount"):
            return None, None, [modifier]
        active = dict(modifier, Condition=None)
        choices.append([active] if verdict is True else [None, active])
        effects.append(
            dict(
                modifier,
                residualCondition=_machine_residual(
                    modifier.get("Condition"), item_id, state, objects, native_tags
                ),
            )
        )
    if len(choices) > 8:
        return None, None, effects
    bounds = []
    for selected in product(*choices):
        active = [value for value in selected if value]
        for base in (minimum, maximum):
            value = modified_price(base, active, mode)
            if value is None:
                return None, None, effects
            bounds.append(max(1, value))
    return min(bounds), max(bounds), effects


def machine_result_values(output, item_id, state, objects, native_tags):
    """Explicit output fields from one exact input; no sale/consumption formula."""
    from stardew_guide.domain.cooking.rules import cask_aging_days, spawn_stack_bounds
    from stardew_guide.domain.shared.flavored_prices import base_price

    method = output.get("OutputMethod")
    custom = output.get("CustomData") or {}
    if method == "StardewValley.Objects.Cask, Stardew Valley: OutputCask":
        if item_id is None:
            return []
        return [
            dict(
                itemId=item_id,
                quality=q,
                preserve=state["preserve"],
                price=state["price"],
                minCount=1,
                maxCount=1,
                days=cask_aging_days(
                    state["quality"], q, custom.get("AgingMultiplier", "1")
                ),
                minutes=None,
                calendarDays=None,
                nativeFlavor=None,
                outputName=None,
                quantityEffects=[],
            )
            for q in (0, 1, 2, 4)
            if q > state["quality"]
        ]
    ids = (
        [output["ItemId"]] if output.get("ItemId") else output.get("RandomItemId") or []
    )
    if isinstance(ids, str):
        ids = [ids]
    flavor = flavored_query(output.get("ItemId"))
    if flavor:
        ids = [flavor["outputItemId"]]
    result = []
    for native in ids:
        target = _machine_qid(native)
        if target[3:] not in objects:
            continue
        preserve = None
        price = objects[target[3:]]["Price"]
        native_flavor = None
        if flavor:
            ingredient = (
                item_id
                if flavor["ingredientItemId"] == "DROP_IN_ID"
                else flavor["ingredientItemId"]
            )
            if ingredient is None or ingredient[3:] not in objects:
                continue
            preserve = (
                state["preserve"]
                if flavor.get("argument") == "DROP_IN_PRESERVE"
                else ingredient
            )
            native_flavor = dict(flavor, ingredientItemId=ingredient)
            source_price = (
                state["price"]
                if ingredient == item_id
                else objects[ingredient[3:]]["Price"]
            )
            kind = {
                "wine": "Wine",
                "juice": "Juice",
                "jelly": "Jelly",
                "pickle": "Pickle",
                "pickles": "Pickles",
                "driedfruit": "DriedFruit",
                "driedmushroom": "DriedMushroom",
                "smokedfish": "SmokedFish",
                "agedroe": "AgedRoe",
                "bait": "Bait",
            }.get(flavor["flavorType"])
            price = (
                None
                if source_price is None or kind is None
                else base_price(kind, source_price)
            )
        if output.get("CopyPrice"):
            price = state["price"]
        price = _machine_modified(
            price,
            output.get("PriceModifiers"),
            output.get("PriceModifierMode"),
            item_id,
            state,
            objects,
            native_tags,
        )
        if custom.get("selph.ExtraMachineConfig.InheritPreserveId"):
            preserve = state["preserve"] or item_id
        elif output.get("PreserveId") == "DROP_IN":
            preserve = item_id
        elif output.get("PreserveId") == "DROP_IN_PRESERVE":
            preserve = state["preserve"]
        elif output.get("PreserveId"):
            preserve = _machine_qid(output["PreserveId"])
        quality = (
            (state["quality"] if item_id is not None else None)
            if output.get("CopyQuality")
            or flavor
            and flavor.get("argument") == "DROP_IN_QUALITY"
            else max(0, output.get("Quality", -1) or 0)
        )
        quality = _machine_modified(
            quality,
            output.get("QualityModifiers"),
            output.get("QualityModifierMode"),
            item_id,
            state,
            objects,
            native_tags,
        )
        quality = None if quality is None else 4 if quality >= 3 else max(0, quality)
        minimum, maximum = spawn_stack_bounds(
            output.get("MinStack", -1),
            output.get("MaxStack", -1),
            is_recipe=bool(output.get("IsRecipe")),
            original_stack=1,
        )
        minimum, maximum, quantity_effects = _machine_count_bounds(
            minimum,
            maximum,
            output.get("StackModifiers"),
            output.get("StackModifierMode"),
            item_id,
            state,
            objects,
            native_tags,
        )
        result.append(
            dict(
                itemId=target,
                quality=quality,
                preserve=preserve,
                price=price,
                minCount=minimum,
                maxCount=maximum,
                days=None,
                minutes=None,
                calendarDays=None,
                nativeFlavor=native_flavor,
                outputName=output.get("ObjectDisplayName"),
                quantityEffects=quantity_effects,
            )
        )
    return result


def machine_outputs(
    machines, objects, selected_ids, native_tags, extra_outputs, *, input_states
):
    """One ordered native machine branch interface for both cooking consumers.

    Explicit, provenance-backed input states are extended only by actual machine
    outputs. Cases preserve input stack ranges, legal quality/flavor, dynamic
    requirements and prior exclusions. Unknown material states remain unresolved;
    a known empty predicate is not an unconditional recipe.
    """

    states = {}
    owners = {
        item_id: values[0]["contentPack"]
        for item_id, values in input_states.items()
        if values
    }
    for item_id, values in input_states.items():
        if item_id not in native_tags:
            raise ValueError("Machine input has no native object " + item_id)
        for value in values:
            if (
                value["quality"] not in (0, 1, 2, 4)
                or value["preserve"] is not None
                and value["preserve"][3:] not in objects
                or not value["sourceRefs"]
            ):
                raise ValueError(
                    "Explicit legal machine input quality/flavor and provenance required"
                )
            key = (item_id, value["quality"], value["preserve"])
            states[key] = dict(
                quality=value["quality"],
                preserve=value["preserve"],
                price=value.get("basePrice", objects[item_id[3:]]["Price"]),
                sourceRefs=list(value["sourceRefs"]),
                contentPack=value["contentPack"],
            )
    records = {}

    def enumerate_state(item_id, state, *, retain):
        additions = []
        for machine_id, machine in machines.items():
            prior_rules = []
            for rule_index, rule in enumerate(machine.get("OutputRules") or []):
                prior_triggers = []
                for trigger_index, trigger in enumerate(rule.get("Triggers") or []):
                    verdict = _machine_trigger(
                        trigger, item_id, state, objects, native_tags
                    )
                    if verdict is False:
                        continue
                    minimum = max(1, trigger.get("RequiredCount") or 1)
                    maximum = None
                    excluded = []
                    for previous in prior_rules + prior_triggers:
                        if previous["verdict"] is True:
                            cap = previous["minimumStack"] - 1
                            maximum = cap if maximum is None else min(maximum, cap)
                        else:
                            excluded.append(
                                {
                                    key: value
                                    for key, value in previous.items()
                                    if key != "verdict"
                                }
                            )
                    prior = dict(
                        kind="trigger",
                        ruleId=rule.get("Id"),
                        triggerId=trigger.get("Id"),
                        minimumStack=minimum,
                        condition=trigger.get("Condition"),
                        verdict=verdict,
                    )
                    prior_triggers.append(prior)
                    if maximum is not None and maximum < minimum:
                        continue
                    previous_outputs = []
                    for output_index, output in enumerate(rule.get("OutputItem") or []):
                        output_verdict = _machine_condition(
                            output.get("Condition"),
                            item_id,
                            state,
                            objects,
                            native_tags,
                        )
                        if output_verdict is False:
                            continue
                        requirements = list(extra_machine_inputs(output, native_tags))
                        if requirements and output_verdict is True:
                            output_verdict = None
                        output_exclusions = []
                        if rule.get("UseFirstValidOutput"):
                            if any(
                                value["verdict"] is True for value in previous_outputs
                            ):
                                break
                            output_exclusions = [
                                {
                                    key: value
                                    for key, value in previous.items()
                                    if key != "verdict"
                                }
                                for previous in previous_outputs
                            ]
                        previous_outputs.append(
                            dict(
                                kind="output",
                                ruleId=rule.get("Id"),
                                outputId=output.get("Id"),
                                minimumStack=minimum,
                                condition=output.get("Condition"),
                                extraInputs=requirements,
                                verdict=output_verdict,
                            )
                        )
                        results = machine_result_values(
                            output, item_id, state, objects, native_tags
                        )
                        for produced in results:
                            target = produced["itemId"]
                            duration = rule.get("MinutesUntilReady", -1)
                            days = rule.get("DaysUntilReady", -1)
                            case = dict(
                                inputItemId=item_id,
                                inputContentPack=state["contentPack"],
                                outputContentPack=owners[target],
                                contentPacks=sorted(
                                    {state["contentPack"], owners[target]}
                                ),
                                inputQualityId=state["quality"],
                                inputPreserve=state["preserve"],
                                inputPrice=state["price"],
                                inputCount=minimum,
                                inputStackMax=maximum,
                                outputQualityId=produced["quality"],
                                outputPreserve=produced["preserve"],
                                outputPrice=produced["price"],
                                outputName=produced["outputName"],
                                minCount=produced["minCount"],
                                maxCount=produced["maxCount"],
                                minutes=produced["minutes"]
                                if produced["days"] is not None
                                else duration
                                if duration >= 0
                                else None,
                                days=produced["days"]
                                if produced["days"] is not None
                                else days
                                if days >= 0
                                else None,
                                calendarDays=days if days >= 0 else None,
                                nativeFlavor=produced["nativeFlavor"],
                                conditions=[
                                    value
                                    for value in (
                                        trigger.get("Condition")
                                        if verdict is None
                                        else None,
                                        output.get("Condition")
                                        if output_verdict is None
                                        else None,
                                        output.get("PerItemCondition"),
                                    )
                                    if value
                                ],
                                excluded=[*excluded, *output_exclusions],
                                sourceRefs=list(state["sourceRefs"]),
                                status="unresolved"
                                if produced["quality"] is None
                                or produced["price"] is None
                                or produced["minCount"] is None
                                else "conditional"
                                if verdict is None
                                or output_verdict is None
                                or excluded
                                or output_exclusions
                                or output.get("PerItemCondition")
                                else "exact",
                            )
                            case["extraInputs"] = requirements
                            case["triggerType"] = trigger.get("Trigger")
                            case["quantityEffects"] = produced.get(
                                "quantityEffects", []
                            )
                            case["choiceMode"] = (
                                "random-item"
                                if output.get("RandomItemId")
                                else "random-valid-output"
                                if not rule.get("UseFirstValidOutput")
                                and len(rule.get("OutputItem") or []) > 1
                                else "first-valid-output"
                            )
                            case["timeModifiers"] = (
                                machine.get("ReadyTimeModifiers") or []
                            )
                            if case["minutes"] is not None and case["timeModifiers"]:
                                case["baseMinutes"] = case["minutes"]
                                case["minutes"] = _machine_modified(
                                    case["minutes"],
                                    case["timeModifiers"],
                                    machine.get("ReadyTimeModifierMode"),
                                    item_id,
                                    state,
                                    objects,
                                    native_tags,
                                )
                            if (
                                output.get("OutputMethod")
                                == "StardewValley.Objects.Cask, Stardew Valley: OutputCask"
                            ):
                                case["locationRuleId"] = (
                                    "game.cask.Cellar-or-CanCaskHere"
                                )
                            if retain and target in selected_ids:
                                key = (
                                    machine_id,
                                    rule_index,
                                    trigger_index,
                                    output_index,
                                    target,
                                )
                                record = records.setdefault(
                                    key,
                                    dict(
                                        machineId=machine_id,
                                        machine=machine,
                                        rule=rule,
                                        trigger=trigger,
                                        output=output,
                                        itemId=target,
                                        ruleIndex=rule_index,
                                        triggerIndex=trigger_index,
                                        outputIndex=output_index,
                                        candidates=[],
                                        preceding=[
                                            row["Id"]
                                            for row in (
                                                machine.get("OutputRules") or []
                                            )[:rule_index]
                                        ],
                                        extras=[],
                                        cases=[],
                                    ),
                                )
                                if item_id not in record["candidates"]:
                                    record["candidates"].append(item_id)
                                if case not in record["cases"]:
                                    record["cases"].append(case)
                                custom = output.get("CustomData") or {}
                                record["extras"] = [
                                    extra_outputs[key]
                                    for key in (
                                        custom.get(
                                            "selph.ExtraMachineConfig.ExtraOutputIds"
                                        )
                                        or ""
                                    ).split(",")
                                    if key in extra_outputs
                                ]
                            if produced["quality"] is not None:
                                additions.append(
                                    (
                                        (
                                            target,
                                            produced["quality"],
                                            produced["preserve"],
                                        ),
                                        dict(
                                            quality=produced["quality"],
                                            preserve=produced["preserve"],
                                            price=produced["price"],
                                            sourceRefs=[
                                                "Data/Machines#"
                                                + machine_id
                                                + "/"
                                                + str(rule.get("Id"))
                                            ],
                                            contentPack=owners[target],
                                        ),
                                    )
                                )
                prior_rules.extend(dict(value, kind="rule") for value in prior_triggers)
        return additions

    pending = list(states.items())
    while pending:
        next_states = []
        for (item_id, quality, preserve), state in pending:
            for key, value in enumerate_state(item_id, state, retain=False):
                if key not in states:
                    states[key] = value
                    next_states.append((key, value))
                elif (
                    states[key]["price"] != value["price"]
                    and states[key]["price"] is not None
                ):
                    states[key] = dict(states[key], price=None)
                    next_states.append((key, states[key]))
        pending = next_states
    for (item_id, quality, preserve), state in states.items():
        enumerate_state(item_id, state, retain=True)
    # A declared native output with no provable input case is explicitly unknown.
    # This also retains non-placement triggers and dynamic OutputMethod sources.
    covered = set(records)
    for machine_id, machine in machines.items():
        for rule_index, rule in enumerate(machine.get("OutputRules") or []):
            for trigger_index, trigger in enumerate(rule.get("Triggers") or []):
                for output_index, output in enumerate(rule.get("OutputItem") or []):
                    flavor = flavored_query(output.get("ItemId"))
                    targets = (
                        [flavor["outputItemId"]]
                        if flavor
                        else [output["ItemId"]]
                        if output.get("ItemId")
                        else output.get("RandomItemId") or []
                    )
                    if (
                        output.get("OutputMethod")
                        == "StardewValley.Objects.Cask, Stardew Valley: OutputCask"
                        and trigger.get("RequiredItemId")
                    ):
                        targets = [trigger["RequiredItemId"]]
                    for native in targets:
                        target = _machine_qid(native)
                        key = (
                            machine_id,
                            rule_index,
                            trigger_index,
                            output_index,
                            target,
                        )
                        if (
                            target not in selected_ids
                            or key in covered
                            or constant_condition(trigger.get("Condition")) is False
                            or constant_condition(output.get("Condition")) is False
                        ):
                            continue
                        # If at least one supplied material state can match the
                        # trigger but this output is statically false/preceded,
                        # it is proven inapplicable, rather than unknown.
                        trigger_states = [
                            state
                            for (item, q, preserve), state in states.items()
                            if _machine_trigger(
                                trigger, item, state, objects, native_tags
                            )
                            is not False
                        ]
                        if trigger_states and _machine_placement(trigger):
                            continue
                        record = dict(
                            machineId=machine_id,
                            machine=machine,
                            rule=rule,
                            trigger=trigger,
                            output=output,
                            itemId=target,
                            ruleIndex=rule_index,
                            triggerIndex=trigger_index,
                            outputIndex=output_index,
                            candidates=[],
                            preceding=[
                                row["Id"]
                                for row in (machine.get("OutputRules") or [])[
                                    :rule_index
                                ]
                            ],
                            extras=[],
                            cases=[],
                        )
                        automatic = (
                            not _machine_placement(trigger)
                            and not trigger.get("RequiredItemId")
                            and not trigger.get("RequiredTags")
                        )
                        known_trigger = trigger.get("Trigger") in (
                            "DayUpdate",
                            "MachineSpawned",
                            "OutputCollected",
                        )
                        no_input = dict(
                            quality=0, preserve=None, price=None, inputAbsent=automatic
                        )
                        produced_cases = [
                            value
                            for value in machine_result_values(
                                output, None, no_input, objects, native_tags
                            )
                            if value["itemId"] == target
                        ] or [
                            dict(
                                quality=None,
                                preserve=None,
                                price=None,
                                minCount=None,
                                maxCount=None,
                                outputName=output.get("ObjectDisplayName"),
                                nativeFlavor=flavor,
                            )
                        ]
                        for produced in produced_cases:
                            input_dependent = bool(
                                output.get("CopyQuality")
                                or output.get("CopyPrice")
                                or output.get("PreserveId")
                                in ("DROP_IN", "DROP_IN_PRESERVE")
                                or (output.get("CustomData") or {}).get(
                                    "selph.ExtraMachineConfig.InheritPreserveId"
                                )
                            )
                            quality = produced["quality"]
                            if input_dependent and (
                                output.get("PreserveId")
                                or (output.get("CustomData") or {}).get(
                                    "selph.ExtraMachineConfig.InheritPreserveId"
                                )
                            ):
                                quality = None
                            exact_auto = (
                                automatic
                                and known_trigger
                                and not input_dependent
                                and not output.get("Condition")
                                and not trigger.get("Condition")
                                and not output.get("PerItemCondition")
                            )
                            record["cases"].append(
                                dict(
                                    inputItemId=None,
                                    inputContentPack=None,
                                    outputContentPack=owners[target],
                                    contentPacks=[owners[target]],
                                    inputQualityId=None,
                                    inputPreserve=None,
                                    inputPrice=None,
                                    inputCount=None
                                    if automatic
                                    else max(1, trigger.get("RequiredCount") or 1),
                                    inputStackMax=None,
                                    outputQualityId=quality,
                                    outputPreserve=produced["preserve"],
                                    outputPrice=produced["price"],
                                    outputName=produced["outputName"],
                                    minCount=produced["minCount"],
                                    maxCount=produced["maxCount"],
                                    minutes=rule.get("MinutesUntilReady")
                                    if rule.get("MinutesUntilReady", -1) >= 0
                                    else None,
                                    days=rule.get("DaysUntilReady")
                                    if rule.get("DaysUntilReady", -1) >= 0
                                    else None,
                                    calendarDays=None,
                                    nativeFlavor=produced["nativeFlavor"],
                                    conditions=[
                                        value
                                        for value in (
                                            trigger.get("Condition"),
                                            output.get("Condition"),
                                            output.get("PerItemCondition"),
                                        )
                                        if value
                                    ],
                                    triggerType=trigger.get("Trigger"),
                                    excluded=[],
                                    sourceRefs=[],
                                    status="exact" if exact_auto else "unresolved",
                                    unresolvedReasons=[]
                                    if exact_auto
                                    else [
                                        "material-state-not-recorded"
                                        if _machine_placement(trigger)
                                        else "native-trigger"
                                    ],
                                )
                            )
                        records[key] = record
    for record in records.values():
        record["candidates"].sort()
        yield record


def extra_machine_inputs(output, native_tags):
    """Native EMC fuel slots, counts and quality predicates (not UI text)."""
    custom = output.get("CustomData") or {}
    prefix = "selph.ExtraMachineConfig."
    qualities = {
        "quality_none": 0,
        "quality_silver": 1,
        "quality_gold": 2,
        "quality_iridium": 4,
    }
    for key, value in custom.items():
        match = re.fullmatch(re.escape(prefix) + r"Requirement(Tags|Id)\.(\d+)", key)
        if not match:
            continue
        kind, slot = match.groups()
        count = int(custom.get(prefix + "RequirementCount." + slot, "1"))
        if count <= 0:
            raise ValueError("Invalid native extra machine input count")
        terms = [term.strip().lower() for term in value.split(",")]
        quality_ids = [qualities[term] for term in terms if term in qualities]
        if kind == "Id":
            item = value if value.startswith("(O)") else "(O)" + value
            candidates = [item] if item in native_tags else []
        else:
            checks = [term for term in terms if term not in qualities]
            candidates = [
                item
                for item, tags in native_tags.items()
                if all(
                    (term[1:] not in tags) if term.startswith("!") else term in tags
                    for term in checks
                )
            ]
        if not candidates:
            raise ValueError("Unresolved native extra machine fuel: " + value)
        yield dict(
            slotId=slot,
            type="ContextTag" if kind == "Tags" else "Item",
            nativeValue=value,
            count=count,
            candidateItemIds=sorted(candidates),
            qualityIds=quality_ids,
        )
