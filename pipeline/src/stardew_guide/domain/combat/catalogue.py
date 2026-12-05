"""Pure composition of captured combat facts and their native item closure.

Inputs are explicit current dictionaries. This module does not load evidence,
configuration, environment, storage or a current save and does not simulate a
character. Domain-specific rules remain in the supplied complete rule records.
"""

import json
import math
import re
from copy import deepcopy

GROUPS = (
    "equipment",
    "monsters",
    "locations",
    "spawns",
    "drops",
    "operations",
    "skills",
    "slayerRewards",
)
PACKS = frozenset(("V", "SVE", "RSV", "ES", "SNS", "BF", "MC", "MF", "AM", "CR"))
QUALIFIED = re.compile(r"^\([A-Za-z]+\).+$")
ITEM_KEYS = frozenset(
    ("itemId", "outputItemId", "rewardItemId", "materialId", "tradeItemId")
)
ITEM_LIST_KEYS = frozenset(("itemIds", "targetIds", "rewardItemIds", "ammoIds"))
RELATIONS = {
    "monsterId": "monsters",
    "monsterIds": "monsters",
    "baseMonsterId": "monsters",
    "locationId": "locations",
    "locationIds": "locations",
    "spawnIds": "spawns",
    "dropIds": "drops",
    "operationId": "operations",
    "operationIds": "operations",
}


def _identity(value, label):
    if (
        not isinstance(value, str)
        or not value
        or value != value.strip()
        or any(ord(c) < 32 for c in value)
    ):
        raise ValueError("Invalid combat " + label)
    return value


def validate_coverage(coverage):
    """Require current structured help facts; preserve unrelated source statistics."""
    fields = {
        "equipment": ("notes", "deferred", "notEnabled"),
        "rules": ("limitations", "deferred", "inactive"),
    }
    if not isinstance(coverage, dict) or set(coverage) != set(fields):
        raise ValueError("Current combat coverage requires equipment and rules")
    for section, lists in fields.items():
        facts = coverage[section]
        if (
            not isinstance(facts, dict)
            or not isinstance(facts.get("summary"), str)
            or any(key not in facts for key in lists)
        ):
            raise ValueError("Current combat coverage fields required: " + section)
        for key in lists:
            entries, identities = facts[key], set()
            if not isinstance(entries, list):
                raise ValueError(
                    "Structured combat coverage list required: " + section + "." + key
                )
            for entry in entries:
                if not isinstance(entry, dict):
                    raise ValueError(
                        "Structured combat coverage record required: "
                        + section
                        + "."
                        + key
                    )
                identity = _identity(entry.get("id"), "coverage identity")
                if identity in identities:
                    raise ValueError("Duplicate combat coverage identity: " + identity)
                identities.add(identity)
                if not isinstance(entry.get("text"), str) or not entry["text"].strip():
                    raise ValueError(
                        "Explicit combat coverage text required: " + identity
                    )
                if key == "notEnabled" and any(
                    not isinstance(entry.get(field), str) or not entry[field].strip()
                    for field in ("name", "conditionText")
                ):
                    raise ValueError(
                        "Explicit disabled equipment name and condition required: "
                        + identity
                    )
                if key == "inactive":
                    sources = entry.get("sourceRefs")
                    if (
                        not isinstance(sources, list)
                        or not sources
                        or any(
                            not isinstance(ref, str) or not ref.strip()
                            for ref in sources
                        )
                        or len(sources) != len(set(sources))
                    ):
                        raise ValueError(
                            "Explicit inactive coverage sources required: " + identity
                        )
    return coverage


def _records(records, label):
    if not isinstance(records, list):
        raise ValueError("Combat array required: " + label)
    seen = set()
    for record in records:
        if not isinstance(record, dict):
            raise ValueError("Combat record required: " + label)
        identity = _identity(record.get("id"), label + " identity")
        if identity in seen:
            raise ValueError("Duplicate combat identity: " + label + "/" + identity)
        seen.add(identity)
        if record.get("pack") not in PACKS:
            raise ValueError("Unknown combat content owner: " + identity)
        requires = record.get("requires")
        if (
            not isinstance(requires, list)
            or len(requires) != len(set(requires))
            or any(p not in PACKS for p in requires)
        ):
            raise ValueError("Invalid combat dependencies: " + identity)
        if any(
            not isinstance(record.get(key), str)
            for key in ("name", "description", "conditionText")
        ):
            raise ValueError("Missing combat display contract: " + identity)
        if (
            not isinstance(record.get("sourceRefs"), list)
            or not record["sourceRefs"]
            or any(not isinstance(ref, str) or not ref for ref in record["sourceRefs"])
        ):
            raise ValueError("Missing combat source reference: " + identity)
        if "stats" in record:
            if not isinstance(record["stats"], dict) or any(
                value is not None
                and (type(value) not in (int, float) or not math.isfinite(value))
                for value in record["stats"].values()
            ):
                raise ValueError("Combat stats require finite raw numbers: " + identity)
    return {record["id"]: record for record in records}


def validate_skill_experience(skills):
    """Validate native action identity and raw XP without interpreting prose."""
    source_keys = {
        "id",
        "kind",
        "nativeId",
        "name",
        "experience",
        "additionalExperience",
        "conditionText",
        "additionalConditionText",
        "noteText",
        "sourceRefs",
    }
    exclusion_keys = {"id", "nativeId", "name", "text", "sourceRefs"}
    for skill in skills:
        if "experienceDetails" not in skill:
            raise ValueError(
                "Explicit nullable skill experience details required: " + skill["id"]
            )
        details = skill["experienceDetails"]
        if details is None:
            continue
        if (
            not isinstance(details, dict)
            or set(details) != {"sources", "exclusions"}
            or not isinstance(details["sources"], list)
            or not details["sources"]
            or not isinstance(details["exclusions"], list)
        ):
            raise ValueError(
                "Current structured skill experience details required: " + skill["id"]
            )
        seen, spell_ids = set(), set()
        for excluded, rows in (
            (False, details["sources"]),
            (True, details["exclusions"]),
        ):
            for row in rows:
                if not isinstance(row, dict) or set(row) != (
                    exclusion_keys if excluded else source_keys
                ):
                    raise ValueError(
                        "Complete current skill experience record required: "
                        + skill["id"]
                    )
                native_id = _identity(row["nativeId"], "skill experience native action")
                kind = None if excluded else row["kind"]
                if not excluded and kind not in ("spell", "book", "initial"):
                    raise ValueError(
                        "Native skill experience source kind required: " + skill["id"]
                    )
                expected = (
                    ["skill-experience-exclusion", skill["id"], native_id]
                    if excluded
                    else ["skill-experience", skill["id"], kind, native_id]
                )
                identity = json.dumps(
                    expected, ensure_ascii=False, separators=(",", ":")
                )
                if row["id"] != identity or identity in seen:
                    raise ValueError(
                        "Unique native skill experience identity required: "
                        + skill["id"]
                    )
                seen.add(identity)
                refs = row["sourceRefs"]
                if (
                    not isinstance(row["name"], str)
                    or not row["name"].strip()
                    or not isinstance(refs, list)
                    or not refs
                    or any(not isinstance(ref, str) or not ref.strip() for ref in refs)
                    or len(refs) != len(set(refs))
                ):
                    raise ValueError(
                        "Named and evidenced skill experience source required: "
                        + identity
                    )
                if excluded:
                    if (
                        not isinstance(row["text"], str)
                        or not row["text"].strip()
                        or native_id in spell_ids
                    ):
                        raise ValueError(
                            "Explicit non-overlapping skill experience exclusion required: "
                            + identity
                        )
                    continue
                if kind == "spell":
                    spell_ids.add(native_id)
                if kind == "book" and not QUALIFIED.fullmatch(native_id):
                    raise ValueError(
                        "Qualified native skill book ID required: " + identity
                    )
                if (
                    any(
                        type(row[key]) is not int or row[key] < 0
                        for key in ("experience", "additionalExperience")
                    )
                    or any(
                        not isinstance(row[key], str)
                        for key in (
                            "conditionText",
                            "additionalConditionText",
                            "noteText",
                        )
                    )
                    or (
                        row["additionalExperience"] > 0
                        and not row["additionalConditionText"].strip()
                    )
                    or (
                        row["additionalExperience"] == 0
                        and row["additionalConditionText"] != ""
                    )
                ):
                    raise ValueError(
                        "Raw nonnegative skill XP and explicit additional condition required: "
                        + identity
                    )
    return skills


def validate_entity_details(monsters, equipment, skills):
    """Require explicit current behavior, appearance and experience facts."""
    for monster in monsters:
        if type(monster.get("isGlider")) is not bool or not isinstance(
            monster.get("behaviorRules"), list
        ):
            raise ValueError(
                "Current explicit monster movement and behavior facts required: "
                + monster["id"]
            )
        identities = set()
        for rule in monster["behaviorRules"]:
            identity = _identity(rule.get("id"), "monster behavior identity")
            if (
                identity in identities
                or rule.get("kind")
                not in ("movement", "attack", "protection", "defeat")
                or not isinstance(rule.get("text"), str)
                or not rule["text"].strip()
                or not isinstance(rule.get("sourceRefs"), list)
                or not rule["sourceRefs"]
                or any(
                    not isinstance(ref, str) or not ref for ref in rule["sourceRefs"]
                )
            ):
                raise ValueError(
                    "Unique evidenced native monster behavior required: "
                    + monster["id"]
                )
            identities.add(identity)
    for gear in equipment:
        if gear.get("nativeType") in ("S", "P"):
            fields = gear.get("nativeFields")
            if not isinstance(fields, dict) or any(
                key not in fields
                or fields[key] is not None
                and type(fields[key]) is not bool
                for key in (
                    "CanBeDyed",
                    "IsPrismatic",
                    "CanChooseDuringCharacterCustomization",
                    "HasSleeves",
                )
            ):
                raise ValueError(
                    "Explicit boolean or inapplicable clothing traits required: "
                    + gear["id"]
                )
    for skill in skills:
        curve = skill.get("experienceCurve")
        if (
            not isinstance(curve, list)
            or not curve
            or any(type(value) is not int or value <= 0 for value in curve)
            or any(left >= right for left, right in zip(curve, curve[1:]))
            or any(level["level"] > len(curve) for level in skill["levels"])
        ):
            raise ValueError(
                "Increasing native cumulative skill experience thresholds required: "
                + skill["id"]
            )
    validate_skill_experience(skills)


def validate_placement_effects(items):
    for item in items:
        if "placementEffect" not in item:
            raise ValueError(
                "Explicit nullable placement effect required: " + item["id"]
            )
        effect = item["placementEffect"]
        if effect is not None and item.get("nativeType") not in ("BC", "M"):
            raise ValueError(
                "Placement effect requires a native placed BC or M item: " + item["id"]
            )
        if effect is not None and (
            not isinstance(effect, dict)
            or set(effect) != {"id", "text", "sourceRefs"}
            or not isinstance(effect["id"], str)
            or not effect["id"].startswith(item["id"] + ":")
            or not isinstance(effect["text"], str)
            or not effect["text"].strip()
            or not isinstance(effect["sourceRefs"], list)
            or not effect["sourceRefs"]
            or any(not isinstance(ref, str) or not ref for ref in effect["sourceRefs"])
        ):
            raise ValueError(
                "Complete evidenced native placement effect required: " + item["id"]
            )


def _item_references(value):
    result = set()
    if isinstance(value, dict):
        for key, field in value.items():
            if key in ITEM_KEYS and field is not None:
                result.add(_identity(field, "item reference"))
            elif key in ITEM_LIST_KEYS:
                if not isinstance(field, list):
                    raise ValueError("Invalid combat item reference list: " + key)
                result.update(_identity(ref, "item reference") for ref in field)
            elif key not in ("vanilla", "conditionVariants"):
                result.update(_item_references(field))
    elif isinstance(value, list):
        for field in value:
            result.update(_item_references(field))
    return result


def _check_relations(value, indexes):
    if isinstance(value, list):
        for item in value:
            _check_relations(item, indexes)
    elif isinstance(value, dict):
        for key, field in value.items():
            if key in RELATIONS:
                if key.endswith("Ids") and not isinstance(field, list):
                    raise ValueError("Combat relationship array required: " + key)
                targets = (
                    field
                    if isinstance(field, list)
                    else []
                    if field is None
                    else [field]
                )
                for identity in targets:
                    _identity(identity, key)
                    if identity not in indexes[RELATIONS[key]]:
                        raise ValueError(
                            "Unresolved combat relationship: " + key + "/" + identity
                        )
            elif key not in ("vanilla", "conditionVariants"):
                _check_relations(field, indexes)


def validate_drop_location_scopes(drops, locations=None):
    """Validate the current explicit reward geography contract, without I/O.

    The adapter calls this for shape validation; composition also supplies its
    complete native location directory for reference and interval closure.
    Empty ``only`` never means ``any``. Mine levels use the game's internal
    inclusive numbering, which is distinct from local dungeon floor labels.
    """
    for drop in drops:
        for roll in drop["rolls"]:
            player = roll.get("player")
            if (
                not isinstance(player, dict)
                or not {"locationScope", "locationIds", "mineLevelRange", "scopeRuleId"}
                <= player.keys()
            ):
                raise ValueError("Current explicit reward location scope required")
            scope, identities, interval, rule_id = (
                player[key]
                for key in (
                    "locationScope",
                    "locationIds",
                    "mineLevelRange",
                    "scopeRuleId",
                )
            )
            if scope not in ("any", "only") or not isinstance(identities, list):
                raise ValueError("Invalid reward location scope shape")
            for identity in identities:
                _identity(identity, "reward location identity")
            if len(identities) != len(set(identities)):
                raise ValueError("Duplicate reward location identity")
            if scope == "any" and identities or scope == "only" and not identities:
                raise ValueError(
                    "Reward only scope must be nonempty; any scope must be empty"
                )
            if drop["locationIds"] and not set(identities) <= set(drop["locationIds"]):
                raise ValueError(
                    "Reward location scope must not escape its parent rule"
                )
            if rule_id is not None:
                _identity(rule_id, "reward scope rule identity")
            if interval is not None:
                if (
                    not isinstance(interval, dict)
                    or set(interval) != {"min", "max"}
                    or type(interval["min"]) is not int
                    or interval["min"] < 0
                    or interval["max"] is not None
                    and (
                        type(interval["max"]) is not int
                        or interval["max"] < interval["min"]
                    )
                    or scope != "only"
                    or rule_id is None
                ):
                    raise ValueError(
                        "Explicit inclusive native mine level range required"
                    )
            if locations is None:
                continue
            for identity in identities:
                if identity not in locations:
                    raise ValueError("Unresolved reward location identity: " + identity)
                if interval is None:
                    continue
                location = locations[identity]
                native_range = location.get("floorRange")
                if (
                    not identity.startswith(
                        "StardewValley.Locations.MineShaft:getMineArea:"
                    )
                    or not isinstance(native_range, dict)
                    or set(native_range) != {"min", "max"}
                    or type(native_range["min"]) is not int
                    or native_range["min"] < 0
                    or native_range["max"] is not None
                    and (
                        type(native_range["max"]) is not int
                        or native_range["max"] < native_range["min"]
                    )
                ):
                    raise ValueError(
                        "Native mine level range requires a supported mine location"
                    )
                if (
                    native_range["max"] is not None
                    and native_range["max"] < interval["min"]
                ) or (
                    interval["max"] is not None
                    and native_range["min"] > interval["max"]
                ):
                    raise ValueError(
                        "Reward location does not intersect its native mine level range"
                    )


def validate_location_entries(locations):
    """Keep entry evidence and spawn context distinct in the current facts."""
    for location in locations:
        if "accessText" in location or not isinstance(
            location.get("spawnContextText"), str
        ):
            raise ValueError(
                "Required current location spawnContextText; no accessText alias"
            )
        entry = location.get("entryText")
        sources = location.get("entrySourceRefs")
        if not isinstance(entry, str) or not entry.strip() or entry != entry.strip():
            raise ValueError("Required explicit current location entryText")
        if (
            not isinstance(sources, list)
            or any(not isinstance(source, str) or not source for source in sources)
            or len(sources) != len(set(sources))
        ):
            raise ValueError("Explicit location entrySourceRefs array required")
        if (entry == "进入条件未收录") != (not sources):
            raise ValueError(
                (
                    "Unrecorded entry requirements must be explicit; known entry "
                    "text needs its own evidence"
                )
            )


def validate_enchantment_results(operations):
    """Only enchantment outcomes require separate native display metadata."""
    for operation in operations:
        if operation.get("primaryView") != "enchant":
            continue
        seen = set()
        for result in operation["results"]:
            identity = _identity(result.get("id"), "enchantment result")
            if identity in seen:
                raise ValueError("Duplicate native enchantment result identity")
            seen.add(identity)
            if any(
                not isinstance(result.get(field), str) or not result[field].strip()
                for field in ("name", "effectText", "targetText")
            ):
                raise ValueError(
                    "Explicit enchantment result name, effectText and targetText required"
                )
            kinds = result.get("targetKinds")
            if (
                not isinstance(kinds, list)
                or not kinds
                or any(
                    not isinstance(kind, str) or kind not in operation["targetKinds"]
                    for kind in kinds
                )
                or len(kinds) != len(set(kinds))
            ):
                raise ValueError(
                    "Explicit enchantment result targetKinds must be a nonempty subset of its operation"
                )
            sources = result.get("sourceRefs")
            if (
                not isinstance(sources, list)
                or not sources
                or any(not isinstance(source, str) or not source for source in sources)
                or len(sources) != len(set(sources))
            ):
                raise ValueError("Explicit enchantment result evidence required")
            effects = result.get("effects")
            if (
                not isinstance(effects, list)
                or not effects
                or any(
                    not isinstance(effect.get("text"), str) or not effect["text"]
                    for effect in effects
                )
            ):
                raise ValueError("Complete enchantment result effects required")
            expected = "；".join(
                effect["text"]
                + (
                    "（" + effect["conditionText"] + "）"
                    if effect.get("conditionText")
                    else ""
                )
                for effect in effects
            )
            if result["effectText"] != expected:
                raise ValueError(
                    "Enchantment effectText must describe every structured effect"
                )


def validate_workshop_selections(operations, skills):
    """Validate explicit workshop roles and native unlock/status metadata.

    Material slots and destination choices are different inputs. Their roles
    and native skill requirements are facts, never inferred from display text.
    """
    skill_ids = {skill["id"] for skill in skills}
    metadata = {"selectionRole", "unlockRequirement", "effectStatus"}

    def requirement(owner):
        if "unlockRequirement" not in owner:
            raise ValueError("Required explicit workshop unlockRequirement")
        value = owner["unlockRequirement"]
        if value is not None and (
            not isinstance(value, dict)
            or set(value) != {"skillId", "level"}
            or not isinstance(value["skillId"], str)
            or value["skillId"] not in skill_ids
            or type(value["level"]) is not int
            or value["level"] < 0
        ):
            raise ValueError(
                "Workshop unlockRequirement needs a native skill and nonnegative integer level"
            )

    def status(owner):
        if "effectStatus" not in owner:
            raise ValueError("Required explicit workshop effectStatus")
        value = owner["effectStatus"]
        if value is not None and (
            not isinstance(value, dict)
            or set(value) != {"kind", "text"}
            or value["kind"] != "inactive"
            or not isinstance(value["text"], str)
            or not value["text"].strip()
            or value["text"] != value["text"].strip()
        ):
            raise ValueError(
                "Workshop effectStatus needs an explicit inactive player explanation"
            )

    for operation in operations:
        if "workshopKind" not in operation:
            raise ValueError("Required explicit operation workshopKind")
        kind = operation["workshopKind"]
        if operation.get("primaryView") != "workshop":
            if kind is not None:
                raise ValueError("Only a workshop operation can declare workshopKind")
            if any(
                metadata & group.keys()
                or any(
                    {"unlockRequirement", "effectStatus"} & choice.keys()
                    for choice in group.get("choices", [])
                )
                for group in operation.get("inputGroups", [])
            ):
                raise ValueError(
                    "Workshop selection metadata belongs only to a workshop"
                )
            continue
        if kind not in ("weapon-modification", "shield-conversion"):
            raise ValueError("Required current workshopKind")
        groups = operation.get("inputGroups")
        if not isinstance(groups, list) or not groups:
            raise ValueError("Workshop inputGroups must be nonempty")
        result_ids = {result["id"] for result in operation["results"]}
        group_ids = set()
        for group in groups:
            if not isinstance(group, dict):
                raise ValueError("Workshop input group must be a record")
            identity = _identity(group.get("id"), "workshop input group")
            if identity in group_ids:
                raise ValueError("Duplicate native workshop input group")
            group_ids.add(identity)
            expected_role = (
                "material" if kind == "weapon-modification" else "destination"
            )
            if (
                group.get("selectionRole") != expected_role
                or type(group.get("optional")) is not bool
            ):
                raise ValueError(
                    "Workshop selectionRole and optional are explicit facts"
                )
            requirement(group)
            status(group)
            choices = group.get("choices")
            if not isinstance(choices, list) or not choices:
                raise ValueError("Workshop choices must be nonempty")
            choice_ids = set()
            for choice in choices:
                if not isinstance(choice, dict):
                    raise ValueError("Workshop choice must be a record")
                identity = _identity(choice.get("id"), "workshop choice")
                if identity in choice_ids:
                    raise ValueError("Duplicate native workshop choice")
                choice_ids.add(identity)
                requirement(choice)
                status(choice)
                results = choice.get("resultIds")
                if (
                    not isinstance(results, list)
                    or not results
                    or any(
                        not isinstance(value, str) or value not in result_ids
                        for value in results
                    )
                    or len(results) != len(set(results))
                ):
                    raise ValueError(
                        "Workshop choice resultIds must resolve to its operation results"
                    )


def validate_trinket_reforge(operations, items, equipment):
    """Require the one complete native reforge catalogue and explicit outcomes."""
    target_fields = {
        "itemId",
        "status",
        "reasonText",
        "conditionText",
        "changesText",
        "outcomes",
        "sourceRefs",
        "summaryText",
        "parameterColumns",
        "noteText",
        "groups",
    }
    outcome_fields = {
        "id",
        "name",
        "probability",
        "resultText",
        "conditionText",
        "noteText",
        "sourceRefs",
        "parameters",
        "appearance",
    }
    equipment_ids = {
        row["itemId"] for row in equipment if row["categoryId"] == "trinkets"
    }

    def sources(values):
        return (
            isinstance(values, list)
            and bool(values)
            and all(
                isinstance(value, str) and value.strip() == value and value
                for value in values
            )
            and len(values) == len(set(values))
        )

    for operation in operations:
        if "reforge" not in operation:
            raise ValueError("Required explicit operation reforge field")
        catalogue = operation["reforge"]
        if operation.get("primaryView") != "reforge":
            if catalogue is not None:
                raise ValueError("Only a reforge operation owns reforge facts")
            continue
        if (
            operation["id"] != "StardewValley.Object.OutputAnvil"
            or not isinstance(catalogue, dict)
            or set(catalogue) != {"targets", "commonText"}
            or not isinstance(catalogue["targets"], list)
            or not isinstance(catalogue["commonText"], str)
            or not catalogue["commonText"].strip()
        ):
            raise ValueError("Explicit native OutputAnvil reforge catalogue required")
        seen, available = set(), []
        for target in catalogue["targets"]:
            if not isinstance(target, dict) or set(target) != target_fields:
                raise ValueError("Required current reforge target fields")
            item_id = _identity(target["itemId"], "reforge item")
            if item_id not in items or item_id not in equipment_ids or item_id in seen:
                raise ValueError(
                    "Reforge target must be unique current trinket equipment"
                )
            seen.add(item_id)
            status = target["status"]
            if status not in (
                "eligible",
                "conditional",
                "ineligible",
                "unknown",
            ) or any(
                not isinstance(target[field], str)
                for field in (
                    "reasonText",
                    "conditionText",
                    "changesText",
                    "summaryText",
                    "noteText",
                )
            ):
                raise ValueError(
                    "Explicit reforge eligibility and player explanations required"
                )
            if not sources(target["sourceRefs"]) or not isinstance(
                target["outcomes"], list
            ):
                raise ValueError(
                    "Explicit reforge target sourceRefs and outcomes required"
                )
            if status in ("eligible", "conditional"):
                if (
                    not target["changesText"].strip()
                    or not target["outcomes"]
                    or not target["summaryText"].strip()
                ):
                    raise ValueError(
                        "Supported reforge needs its changed parameters and complete outcomes"
                    )
                if status == "conditional" and not target["conditionText"].strip():
                    raise ValueError(
                        "Conditional reforge needs its explicit applicability condition"
                    )
                available.append(item_id)
            elif not target["reasonText"].strip() or target["outcomes"]:
                raise ValueError(
                    "Unavailable or unknown reforge needs a reason and no asserted outcomes"
                )
            columns = target["parameterColumns"]
            if not isinstance(columns, list) or any(
                not isinstance(column, dict)
                or set(column) != {"id", "label"}
                or not all(
                    isinstance(column[field], str) and column[field].strip()
                    for field in ("id", "label")
                )
                for column in columns
            ):
                raise ValueError("Explicit reforge parameter columns required")
            column_ids = [column["id"] for column in columns]
            if len(column_ids) != len(set(column_ids)):
                raise ValueError("Unique reforge parameter columns required")
            if status in ("ineligible", "unknown") and (
                columns or target["groups"] or target["summaryText"]
            ):
                raise ValueError(
                    "Unavailable reforge cannot assert outcome presentation"
                )
            outcome_ids = set()
            for outcome in target["outcomes"]:
                if not isinstance(outcome, dict) or set(outcome) != outcome_fields:
                    raise ValueError("Required current reforge outcome fields")
                identity = _identity(outcome["id"], "reforge outcome")
                try:
                    components = json.loads(identity)
                except ValueError as error:
                    raise ValueError(
                        "Stable native reforge outcome identity required"
                    ) from error
                if (
                    not isinstance(components, list)
                    or len(components) < 4
                    or components[:3]
                    != ["trinket-reforge-outcome", operation["id"], item_id]
                    or any(
                        not (
                            isinstance(value, str)
                            and value.strip() == value
                            and value
                            or type(value) is int
                            and value >= 0
                        )
                        for value in components[3:]
                    )
                    or identity
                    != json.dumps(components, ensure_ascii=False, separators=(",", ":"))
                    or identity in outcome_ids
                ):
                    raise ValueError(
                        "Unique canonical native reforge outcome identity required"
                    )
                outcome_ids.add(identity)
                if (
                    any(
                        not isinstance(outcome[field], str)
                        for field in ("name", "resultText", "conditionText", "noteText")
                    )
                    or not outcome["name"].strip()
                    or not outcome["resultText"].strip()
                    or not sources(outcome["sourceRefs"])
                ):
                    raise ValueError(
                        "Explicit reforge outcome player text and evidence required"
                    )
                chance = outcome["probability"]
                if chance is not None and (
                    type(chance) not in (int, float)
                    or not math.isfinite(chance)
                    or not 0 <= chance <= 1
                ):
                    raise ValueError(
                        "Reforge outcome probability is a finite ratio or explicit null"
                    )
                parameters = outcome["parameters"]
                if (
                    not isinstance(parameters, dict)
                    or set(parameters) != set(column_ids)
                    or any(
                        not isinstance(value, str) or not value.strip()
                        for value in parameters.values()
                    )
                ):
                    raise ValueError(
                        "Reforge outcome parameters must cover exactly the explicit semantic columns"
                    )
                appearance = outcome["appearance"]
                if appearance is not None:
                    if (
                        not isinstance(appearance, dict)
                        or set(appearance)
                        != {
                            "variantId",
                            "textureAsset",
                            "sourceRect",
                            "effect",
                            "sourceRefs",
                            "imageUrl",
                            "previewText",
                        }
                        or type(appearance["variantId"]) is not int
                        or appearance["variantId"] < 0
                        or not isinstance(appearance["textureAsset"], str)
                        or not appearance["textureAsset"].strip()
                        or appearance["effect"] not in ("none", "prismatic")
                        or not sources(appearance["sourceRefs"])
                        or not isinstance(appearance["previewText"], str)
                        or not appearance["previewText"].strip()
                        or not isinstance(appearance["imageUrl"], str)
                        or not re.fullmatch(
                            r"data:image/(?:png|gif);base64,[A-Za-z0-9+/]+={0,2}",
                            appearance["imageUrl"],
                        )
                    ):
                        raise ValueError(
                            "Explicit native reforge appearance metadata required"
                        )
                    rect = appearance["sourceRect"]
                    if (
                        not isinstance(rect, dict)
                        or set(rect) != {"x", "y", "width", "height"}
                        or any(
                            type(value) is not int or value < 0
                            for value in rect.values()
                        )
                        or not rect["width"]
                        or not rect["height"]
                    ):
                        raise ValueError(
                            "Reforge appearance requires a nonempty native texture rectangle"
                        )
            groups = target["groups"]
            if not isinstance(groups, list):
                raise ValueError("Explicit reforge outcome groups required")
            group_ids, grouped_outcomes = set(), []
            for group in groups:
                if not isinstance(group, dict) or set(group) != {
                    "id",
                    "conditionText",
                    "outcomeIds",
                }:
                    raise ValueError("Required current reforge group fields")
                identity = _identity(group["id"], "reforge outcome group")
                try:
                    parts = json.loads(identity)
                except ValueError as error:
                    raise ValueError(
                        "Stable native reforge group identity required"
                    ) from error
                if (
                    not isinstance(parts, list)
                    or len(parts) < 4
                    or parts[:3] != ["trinket-reforge-group", operation["id"], item_id]
                    or any(
                        not (
                            isinstance(value, str)
                            and value.strip() == value
                            and value
                            or type(value) is int
                            and value >= 0
                        )
                        for value in parts[3:]
                    )
                    or identity
                    != json.dumps(parts, ensure_ascii=False, separators=(",", ":"))
                    or identity in group_ids
                ):
                    raise ValueError(
                        "Unique canonical native reforge group identity required"
                    )
                group_ids.add(identity)
                members = group["outcomeIds"]
                if (
                    not isinstance(group["conditionText"], str)
                    or not group["conditionText"].strip()
                    or not isinstance(members, list)
                    or not members
                    or any(
                        not isinstance(value, str) or value not in outcome_ids
                        for value in members
                    )
                    or len(members) != len(set(members))
                ):
                    raise ValueError(
                        "Reforge group needs explicit conditions and unique references to current outcomes"
                    )
                grouped_outcomes.extend(members)
            if groups and (
                len(grouped_outcomes) != len(set(grouped_outcomes))
                or set(grouped_outcomes) != outcome_ids
            ):
                raise ValueError(
                    "Reforge groups must partition every current outcome without overlap"
                )
        if seen != equipment_ids:
            raise ValueError(
                "Reforge target catalogue must cover exactly the current trinket equipment"
            )
        if operation.get("targetIds") != available:
            raise ValueError(
                "Reforge targetIds must be exactly the supported native targets in catalogue order"
            )


def validate_skill_unlocks(skills, items, equipment, operations):
    """Validate the sole current typed native level-to-item reference shape."""
    equipment_ids = {row["itemId"] for row in equipment}
    operation_index = {row["id"]: row for row in operations}
    fields = {"id", "kind", "itemId", "recipeId", "operationId", "sourceRefs"}
    for skill in skills:
        if not isinstance(skill.get("levels"), list):
            raise ValueError("Required native skill levels array")
        for level in skill["levels"]:
            if (
                not isinstance(level, dict)
                or type(level.get("level")) is not int
                or not 1 <= level["level"] <= 10
            ):
                raise ValueError("Required native skill level in 1..10")
            refs = level.get("unlockRefs")
            if not isinstance(refs, list):
                raise ValueError(
                    "Required current skill unlockRefs array: " + skill["id"]
                )
            recipes = {row["id"]: row for row in level.get("recipes", [])}
            seen = set()
            for ref in refs:
                if not isinstance(ref, dict) or set(ref) != fields:
                    raise ValueError("Invalid current skill unlock reference fields")
                kind, item_id = (
                    ref["kind"],
                    _identity(ref["itemId"], "skill unlock item"),
                )
                if not QUALIFIED.fullmatch(item_id) or item_id not in items:
                    raise ValueError("Unresolved native skill unlock item: " + item_id)
                if kind == "recipe-output":
                    recipe_id = _identity(ref["recipeId"], "skill unlock recipe")
                    if (
                        ref["operationId"] is not None
                        or recipe_id not in recipes
                        or recipes[recipe_id]["outputItemId"] != item_id
                    ):
                        raise ValueError(
                            "Skill unlock recipe must reference its actual native output"
                        )
                    owner = recipe_id
                elif kind == "equipment-option":
                    operation_id = _identity(
                        ref["operationId"], "skill unlock operation"
                    )
                    if (
                        ref["recipeId"] is not None
                        or operation_id not in operation_index
                        or item_id not in equipment_ids
                        or item_id
                        not in operation_index[operation_id].get("targetIds", [])
                    ):
                        raise ValueError(
                            "Skill unlock option must reference its actual operation target"
                        )
                    owner = operation_id
                else:
                    raise ValueError("Unknown current skill unlock reference kind")
                expected = json.dumps(
                    [
                        "skill-level-unlock",
                        skill["id"],
                        level["level"],
                        kind,
                        owner,
                        item_id,
                    ],
                    ensure_ascii=False,
                    separators=(",", ":"),
                )
                if ref["id"] != expected or ref["id"] in seen:
                    raise ValueError(
                        "Invalid or duplicate stable skill unlock identity"
                    )
                seen.add(ref["id"])
                sources = ref["sourceRefs"]
                if (
                    not isinstance(sources, list)
                    or not sources
                    or any(
                        not isinstance(source, str) or not source for source in sources
                    )
                    or len(sources) != len(set(sources))
                ):
                    raise ValueError(
                        "Explicit skill unlock evidence references required"
                    )


def validate_item_held_effects(items):
    """Require one explicit nullable, native held-effect fact on every item."""

    def sources(value):
        return (
            isinstance(value, list)
            and bool(value)
            and all(
                isinstance(ref, str) and ref.strip() == ref and ref for ref in value
            )
            and len(value) == len(set(value))
        )

    for item in items:
        if "heldEffect" not in item:
            raise ValueError("Required explicit item heldEffect field: " + item["id"])
        held = item["heldEffect"]
        if held is None:
            continue
        if (
            not isinstance(held, dict)
            or set(held) != {"effects", "usageText", "sourceRefs"}
            or not isinstance(held["usageText"], str)
            or not held["usageText"].strip()
            or not sources(held["sourceRefs"])
            or not isinstance(held["effects"], list)
            or not held["effects"]
        ):
            raise ValueError("Complete native item heldEffect required: " + item["id"])
        identities = set()
        for effect in held["effects"]:
            if (
                not isinstance(effect, dict)
                or not {
                    "id",
                    "stat",
                    "value",
                    "unit",
                    "text",
                    "conditionText",
                    "sourceRefs",
                }
                <= effect.keys()
                or not isinstance(effect.get("id"), str)
                or not effect["id"]
                or effect["id"] in identities
                or not isinstance(effect.get("text"), str)
                or not effect["text"].strip()
                or not isinstance(effect.get("conditionText"), str)
                or not sources(effect.get("sourceRefs"))
                or effect.get("stat") is not None
                and not isinstance(effect["stat"], str)
                or effect.get("unit") is not None
                and not isinstance(effect["unit"], str)
                or effect.get("value") is not None
                and (
                    type(effect["value"]) not in (int, float)
                    or not math.isfinite(effect["value"])
                )
                or "requires" in effect
                and (
                    not isinstance(effect["requires"], list)
                    or len(effect["requires"]) != len(set(effect["requires"]))
                    or any(pack not in PACKS for pack in effect["requires"])
                )
            ):
                raise ValueError(
                    "Complete unique native held effect required: " + item["id"]
                )
            identities.add(effect["id"])


def compose(equipment, rules, *, profile, sources, evidence=None):
    """Return fresh complete facts, retaining only genuinely referenced items."""
    if profile not in ("vanilla", "modded"):
        raise ValueError("Unknown combat profile")
    if (
        not isinstance(equipment, dict)
        or not isinstance(rules, dict)
        or not isinstance(sources, list)
    ):
        raise ValueError("Explicit combat inputs required")
    coverage = validate_coverage(
        {"equipment": equipment.get("coverage"), "rules": rules.get("coverage")}
    )
    items = _records(equipment.get("items"), "items")
    validate_item_held_effects(equipment["items"])
    validate_placement_effects(equipment["items"])
    facts = {
        key: deepcopy(equipment.get(key) if key == "equipment" else rules.get(key))
        for key in GROUPS
    }
    indexes = {key: _records(values, key) for key, values in facts.items()}
    validate_entity_details(facts["monsters"], facts["equipment"], facts["skills"])
    validate_location_entries(facts["locations"])
    validate_enchantment_results(facts["operations"])
    validate_workshop_selections(facts["operations"], facts["skills"])
    validate_trinket_reforge(facts["operations"], items, facts["equipment"])
    validate_skill_unlocks(
        facts["skills"], items, facts["equipment"], facts["operations"]
    )
    _check_relations(facts, indexes)
    validate_drop_location_scopes(facts["drops"], indexes["locations"])
    references = _item_references(facts) | {
        item["id"]
        for item in items.values()
        if item["heldEffect"] is not None or item["placementEffect"] is not None
    }
    missing = references - items.keys()
    if missing:
        raise ValueError(
            "Unresolved combat item references: " + ", ".join(sorted(missing))
        )
    # Acquisitions may themselves refer to prerequisite items. Walk only those
    # reached from actual equipment, drops, operations and reward consumers.
    visited = set()
    while references - visited:
        pending = references - visited
        visited.update(pending)
        for identity in pending:
            if not QUALIFIED.fullmatch(identity):
                raise ValueError("Qualified native item ID required: " + identity)
            extra = _item_references(items[identity])
            missing = extra - items.keys()
            if missing:
                raise ValueError(
                    "Unresolved combat acquisition items: " + ", ".join(sorted(missing))
                )
            references.update(extra)
    for record in facts["equipment"]:
        if record["itemId"] not in items:
            raise ValueError("Equipment has no base item: " + record["id"])
    for operation in facts["operations"]:
        if operation.get("primaryView") not in (
            "forge",
            "enchant",
            "rings",
            "reforge",
            "workshop",
        ):
            raise ValueError("Invalid combat operation view: " + operation["id"])
        if not operation.get("results"):
            raise ValueError(
                "A combat operation needs its complete results: " + operation["id"]
            )
    return dict(
        profile=profile,
        sources=deepcopy(sources),
        evidence=deepcopy(evidence),
        items=[deepcopy(items[key]) for key in sorted(references)],
        **facts,
        coverage=deepcopy(coverage),
    )
