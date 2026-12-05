"""Pure cooking facts from explicit native records and declared conditions.

Object.Duration uses 700 real milliseconds per game minute. Buff.Duration is
already milliseconds. These contracts follow Object.GetFoodOrDrinkBuffs,
Object.TryCreateBuffsFromData, Object.ModifyItemBuffs and the SpaceCore patch.
"""

from __future__ import annotations

import json
import math
import struct

from stardew_guide.domain.crops.object_queries import purchase_matches
from stardew_guide.domain.crops.prices import sale_price
from stardew_guide.domain.shared.flavored_prices import (
    base_price as flavored_base_price,
)
from stardew_guide.domain.shared.object_prices import rancher_applies

ATTRIBUTES = (
    "CombatLevel",
    "FarmingLevel",
    "FishingLevel",
    "MiningLevel",
    "LuckLevel",
    "ForagingLevel",
    "MaxStamina",
    "MagneticRadius",
    "Speed",
    "Defense",
    "Attack",
    "AttackMultiplier",
    "Immunity",
    "KnockbackMultiplier",
    "WeaponSpeedMultiplier",
    "CriticalChanceMultiplier",
    "CriticalPowerMultiplier",
    "WeaponPrecisionMultiplier",
)
QUALITY_ATTRIBUTES = frozenset(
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
    )
)


def native_item_predicate(rule, arguments, *, item_id, item):
    """Prove a supported native item-only predicate, or return None.

    The caller has already located this object by its qualified native ID and
    supplies its native fields plus complete ContextTags. No player/world
    predicate or missing field is treated as true. Existing object query rules
    own category/type/ID/tag matching; edibility uses the native inclusive range.
    """
    if (
        not isinstance(item_id, str)
        or not item_id.startswith("(O)")
        or not isinstance(item, dict)
    ):
        raise ValueError("Explicit native object identity and fields required")
    if rule == "ITEM_EDIBILITY":
        if (
            len(arguments) not in (1, 2)
            or any(not isinstance(value, str) for value in arguments)
            or type(item.get("Edibility")) is not int
        ):
            return None
        try:
            lower = int(arguments[0])
            upper = int(arguments[1]) if len(arguments) == 2 else None
        except (TypeError, ValueError):
            return None
        return item["Edibility"] >= lower and (
            upper is None or item["Edibility"] <= upper
        )
    fields = {
        "ITEM_CONTEXT_TAG": "ContextTags",
        "ITEM_ID": None,
        "ITEM_CATEGORY": "Category",
        "ITEM_OBJECT_TYPE": "Type",
        "ITEM_HAS_EXPLICIT_OBJECT_CATEGORY": "Category",
    }
    if rule not in fields or fields[rule] is not None and fields[rule] not in item:
        return None
    if (
        rule in {"ITEM_CATEGORY", "ITEM_HAS_EXPLICIT_OBJECT_CATEGORY"}
        and type(item["Category"]) is not int
    ):
        return None
    if rule == "ITEM_OBJECT_TYPE" and not isinstance(item["Type"], str):
        return None
    if rule == "ITEM_CONTEXT_TAG" and (
        not isinstance(item["ContextTags"], (list, tuple, set))
        or any(not isinstance(value, str) for value in item["ContextTags"])
    ):
        return None
    if rule == "ITEM_CONTEXT_TAG":
        # The source records contain static identity/category/pack tags. A
        # missing quality/preserve/runtime tag is not evidence of its absence.
        def static(value):
            return value.startswith(
                ("category_", "id_o_", "item_", "cornucopia_", "modid_")
            ) or value in {"traveling_cart_banned", "edible_mushroom"}

        if any(
            value not in item["ContextTags"] and not static(value)
            for value in arguments
        ):
            return None
    if rule == "ITEM_HAS_EXPLICIT_OBJECT_CATEGORY":
        if arguments:
            return None
    elif not arguments or any(
        not isinstance(value, str) or not value or any(char.isspace() for char in value)
        for value in arguments
    ):
        return None
    return purchase_matches(" ".join([rule, "Target", *arguments]), item_id[3:], item)


def spawn_stack_bounds(min_stack, max_stack, *, is_recipe, original_stack):
    """Native ApplyItemFields bounds before optional quantity modifiers.

    Evidence: game.item-query-resolver, ItemQueryResolver.ApplyItemFields.
    Inputs are explicit native integer fields, a real recipe flag and the
    query-created item's original stack (or None if it is unknown). Output is
    (minimum, maximum) items per acquisition, with (None, None) for an unknown
    preserved original stack. This is not a sorted pair of the input values.
    """
    if (
        type(min_stack) is not int
        or type(max_stack) is not int
        or type(is_recipe) is not bool
    ):
        raise ValueError(
            "Native integer stack fields and explicit recipe flag required"
        )
    if original_stack is not None and (
        type(original_stack) is not int or original_stack < 0
    ):
        raise ValueError("Explicit nonnegative original item stack or None required")
    if is_recipe:
        return 1, 1
    if min_stack == -1 and max_stack == -1:
        return original_stack, original_stack
    if max_stack > 1:
        minimum = max(min_stack, 1)
        return minimum, max(max_stack, minimum)
    if min_stack > 1:
        return min_stack, min_stack
    return 1, 1


def f32(value):
    return struct.unpack("f", struct.pack("f", value))[0]


def profession_prices(item_id, item, quality, *, bear=False):
    """Explicit farming profession × tapper table from native rule inputs."""
    result = {}
    for mode in ("none", "nonartisan", "artisan", "rancher"):
        price = sale_price(
            item_id[3:],
            item.get("Category"),
            item["Price"],
            mode,
            quality,
            bear=bear,
            rancher_eligible=rancher_applies(item.get("Name"), item.get("Category")),
        )
        result[mode] = {
            "0": price,
            "1": int(f32(price * f32(1.25))) if item.get("Category") == -27 else price,
        }
    return result


def event_sale_input(item_id, item, quality, rules):
    """Explicit raw sale inputs for native objects with conditional base prices."""
    if not any(
        item_id.removeprefix("(O)") in rule["prices"] for rule in rules.values()
    ):
        return None
    return dict(
        kind="object-sale",
        itemId=item_id,
        category=item.get("Category"),
        qualityId=str(quality),
        rancherEligible=rancher_applies(item.get("Name"), item.get("Category")),
    )


def cask_aging_days(input_quality, output_quality, multiplier):
    """Native Cask DayUpdate: explicit quality thresholds and float32 days."""
    thresholds = {0: 56, 1: 42, 2: 28, 4: 0}
    if (
        input_quality not in thresholds
        or output_quality not in thresholds
        or output_quality <= input_quality
    ):
        raise ValueError("Cask requires an attainable higher native quality")
    rate = f32(float(multiplier))
    if not math.isfinite(rate) or rate <= 0:
        raise ValueError("Invalid native cask aging multiplier")
    remaining = f32(thresholds[input_quality])
    target = thresholds[output_quality]
    days = 0
    while remaining > target:
        remaining = f32(remaining - rate)
        days += 1
        if days > 100000:
            raise ValueError("Unsupported cask aging horizon")
    return days


def native_flavored_object(
    item, ingredient, flavor_type, *, ingredient_id=None, roe_base_price=None
):
    """Captured game.object-data-definition CreateFlavored* object fields.

    Prices reuse the shared native base-creation rule. Edibility comes from
    each actual constructor, never from a sale multiplier or displayed name.
    Input quality is supplied separately by the machine's explicit case.
    """
    if ingredient is None:
        if flavor_type != "honey":
            raise ValueError("A native ingredient is required for this flavored object")
        return dict(item, Name="Wild Honey")
    kinds = {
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
        "honey": "Honey",
        "roe": "Roe",
    }
    if flavor_type not in kinds:
        raise ValueError("Unsupported native consumption flavor")
    result = dict(item)
    kind = kinds[flavor_type]
    result["Name"] = (
        "Aged " + ingredient["Name"]
        if flavor_type == "agedroe"
        else "Pickled " + ingredient["Name"]
        if flavor_type in ("pickle", "pickles")
        else "Dried " + ingredient["Name"]
        if flavor_type in ("driedfruit", "driedmushroom")
        else "Smoked " + ingredient["Name"]
        if flavor_type == "smokedfish"
        else ingredient["Name"] + " " + kind
    )
    if flavor_type == "honey":
        result["Price"] = item["Price"] + ingredient["Price"] * 2
    elif flavor_type == "roe":
        result["Price"] = item["Price"] + int(ingredient["Price"] / 2)
    elif flavor_type == "agedroe":
        if ingredient_id != "(O)812" and roe_base_price is None:
            raise ValueError(
                "Aged roe from fish requires the explicit native roe base price"
            )
        price = (
            ingredient["Price"]
            if ingredient_id == "(O)812"
            else roe_base_price + int(ingredient["Price"] / 2)
        )
        result["Price"] = flavored_base_price(kind, price)
    else:
        result["Price"] = flavored_base_price(kind, ingredient["Price"])
    edibility = ingredient["Edibility"]
    scales = {
        "wine": (1.75, 0.1),
        "juice": (2, 0.4),
        "jelly": (2, 0.2),
        "pickle": (1.75, 0.25),
        "pickles": (1.75, 0.25),
        "driedfruit": (3, 0.5),
        "smokedfish": (1.5, 0.3),
    }
    if flavor_type == "driedmushroom":
        result["Edibility"] = edibility * 3
    elif flavor_type in scales:
        positive, inedible = scales[flavor_type]
        if edibility > 0:
            result["Edibility"] = int(f32(f32(edibility) * f32(positive)))
        elif edibility == -300:
            result["Edibility"] = int(f32(f32(ingredient["Price"]) * f32(inedible)))
        else:
            result["Edibility"] = edibility
    return result


def duration(value):
    if value == -2:
        return {"kind": "day", "milliseconds": None}
    if value < 0:
        raise ValueError("Unsupported negative buff duration")
    return {"kind": "timed" if value else "none", "milliseconds": value or None}


def attributes(values):
    values = values or {}
    unknown = set(values) - set(ATTRIBUTES)
    if unknown:
        raise ValueError("Unsupported cooking attributes: " + ",".join(sorted(unknown)))
    if any(
        type(value) not in (int, float) or not math.isfinite(value)
        for value in values.values()
    ):
        raise ValueError("Cooking attributes must be finite numbers")
    return {key: value for key, value in values.items() if value != 0}


def evaluate_item(item_id, item, quality, *, buff_definitions, extension=None):
    """Return fixed numeric facts; source labels are added by the data adapter."""
    if not isinstance(item_id, str) or not item_id.startswith("(O)"):
        raise ValueError("Cooking requires a native qualified object ID")
    if quality not in (0, 1, 2, 4):
        raise ValueError("Cooking quality must be a native supported quality")
    extension = extension or {}
    edibility = item.get("Edibility", -300)
    energy = math.ceil(edibility * 2.5) + quality * edibility if edibility > -300 else 0
    health = (
        int(f32(f32(energy) * f32(0.68 if item_id == "(O)874" else 0.45)))
        if edibility >= 0
        else 0
    )
    actions = []
    if item_id in ("(O)434", "(O)349"):
        health = 0
    if item_id == "(O)434":
        energy = None
        actions.extend(
            [
                dict(
                    id="game.consume.stardrop.maximum-energy",
                    kind="increase-maximum",
                    resource="energy",
                    amount=34,
                    permanent=True,
                ),
                dict(
                    id="game.consume.stardrop.restore-energy",
                    kind="restore-full",
                    resource="energy",
                ),
            ]
        )
    if item_id == "(O)773":
        energy, health = 0, None
        actions.append(
            dict(id="game.consume.life-elixir", kind="restore-full", resource="health")
        )
    if item_id == "(O)351":
        actions.append(
            dict(
                id="game.consume.muscle-remedy",
                kind="clear-status",
                statusId="exhausted",
            )
        )
    if item_id in ("(O)829", "(O)903"):
        actions.append(dict(id="game.consume.ginger", kind="remove-buff", buffId="25"))
    if item_id == "(O)DN.SnS_ReturnPotion":
        actions.append(
            dict(id="DN.SnS.consume.return-potion", kind="warp", destinationId="Farm")
        )
    if extension.get("EatenHealthRestoredOverride") is not None:
        health = extension["EatenHealthRestoredOverride"]
    if extension.get("EatenStaminaRestoredOverride") is not None:
        energy = extension["EatenStaminaRestoredOverride"]
    if item_id == "(O)434":
        # The native branch returns before ordinary recovery/extension hooks.
        energy, health = None, 0
    effects = []
    raw_effects = item.get("Buffs") or []
    if item_id == "(O)879":
        raw_effects = [dict(BuffId="24", Duration=0)]
    for raw in raw_effects:
        reference = raw.get("BuffId")
        if reference and reference not in buff_definitions:
            raise ValueError("Missing cooking BuffId " + reference)
        definition = buff_definitions[reference] if reference else {}
        values = attributes(definition.get("Effects"))
        # Buff constructor adds explicitly supplied attributes to referenced data.
        additional = attributes(raw.get("CustomAttributes"))
        if quality and item.get("Category") == -7:
            additional = {
                key: value + (1 if key in QUALITY_ATTRIBUTES else 0)
                for key, value in additional.items()
            }
        for key, value in additional.items():
            values[key] = values.get(key, 0) + value
        raw_time = raw.get("Duration", 0)
        if raw_time == -2:
            milliseconds = -2
        elif raw_time:
            milliseconds = int(raw_time * (1.5 if quality else 1)) * 700
        else:
            milliseconds = definition.get("Duration", 0)
        custom = dict(definition.get("CustomFields") or {})
        custom.update(raw.get("CustomFields") or {})
        regen = dict(
            healthPerSecond=float(
                custom.get("spacechase0.SpaceCore/HealthRegeneration", 0)
            ),
            energyPerSecond=float(
                custom.get("spacechase0.SpaceCore/StaminaRegeneration", 0)
            ),
        )
        effect_id = reference or ("drink" if item.get("IsDrink") else "food")
        if not reference and not (values or any(regen.values())):
            continue
        effects.append(
            dict(
                id=effect_id,
                kind="special" if reference else "ordinary",
                attributes=values,
                duration=duration(milliseconds),
                regen=regen,
                effectInstanceId=json.dumps(
                    [
                        item_id,
                        "objects-buff",
                        raw.get("Id"),
                        reference,
                        raw.get("CustomAttributes"),
                        raw_time,
                        raw.get("CustomFields"),
                    ],
                    sort_keys=True,
                    separators=(",", ":"),
                ),
                isDebuff=bool(raw.get("IsDebuff", definition.get("IsDebuff", False))),
            )
        )
    return dict(
        price=int(item.get("Price", 0) * (1 + quality * 0.25)),
        energy=energy,
        health=health,
        buffs=effects,
        actions=actions,
    )


def flavored_object(item, ingredient, multiplier):
    """EMC adds one raw ingredient Price contribution per consumed stack.

    This function models one explicitly selected input stack. Amount/quality do
    not multiply that raw Price in EMC.Utils.applyCraftingChanges (IL_026e-0292).
    Recovery and object buff definitions are copied unchanged by that patch.
    """
    if type(multiplier) not in (int, float) or not math.isfinite(multiplier):
        raise ValueError("Flavor price multiplier must be finite")
    result = dict(item)
    if multiplier > 0:
        result["Price"] = item["Price"] + int(
            f32(f32(ingredient["Price"]) * f32(multiplier))
        )
    return result
