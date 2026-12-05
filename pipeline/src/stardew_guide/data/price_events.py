"""Adapt explicit native object price/consumption patches into current event facts.

Inputs are already read source assets and (source reference, CP document)
pairs. The adapter performs no I/O and never replays arbitrary CP patches.
Prices are nonnegative integer g/item before quality and professions.
"""

from itertools import product


def from_sources(
    *,
    profile,
    objects,
    vanilla_objects,
    patches,
    vanilla_source_ref="Data/Objects:vanilla",
):
    if profile not in ("vanilla", "modded"):
        raise ValueError("Unknown object event profile")
    if profile == "vanilla":
        return {}
    prices, references, consumption = {}, [], []
    for source_ref, document in patches:
        if not isinstance(source_ref, str) or not source_ref:
            raise ValueError("Item event evidence requires its source reference")
        for index, change in enumerate(
            document.get("Changes", []) if isinstance(document, dict) else []
        ):
            conditions = change.get("When") or {}
            if not any(
                "5407917" in key and value is True for key, value in conditions.items()
            ):
                continue
            if (
                change.get("Action") != "EditData"
                or change.get("Target") != "Data/Objects"
            ):
                continue
            if (
                len(conditions) != 1
                or next(iter(conditions)).replace(" ", "").casefold()
                != "hasseenevent:anyplayer|contains=5407917"
            ):
                raise ValueError("Explicit native any-player Susan event required")
            target, entries = (
                change.get("TargetField") or [],
                change.get("Entries") or {},
            )
            if len(target) != 1:
                raise ValueError("Explicit native Susan object target required")
            native = str(target[0])
            if set(entries) == {"Price"} and native in {"303", "346", "459"}:
                base, active = vanilla_objects[native]["Price"], entries["Price"]
                if any(type(value) is not int or value < 0 for value in (base, active)):
                    raise ValueError(
                        "Event object prices require nonnegative integer g/item"
                    )
                if native in prices or objects[native]["Price"] not in (base, active):
                    raise ValueError(
                        "Conflicting/unverified Susan object price: " + native
                    )
                prices[native] = {"base": base, "active": active}
                references.extend(
                    (
                        source_ref + "#Changes/" + str(index) + "/Entries/Price",
                        vanilla_source_ref + "#" + native + "/Price",
                    )
                )
            elif native == "348" and set(entries) == {"Edibility"}:
                base, active = (
                    vanilla_objects[native]["Edibility"],
                    entries["Edibility"],
                )
                if (
                    base != 20
                    or active != 60
                    or objects[native]["Edibility"] not in (base, active)
                    or consumption
                ):
                    raise ValueError(
                        "Current native plain wine consumption evidence required"
                    )
                refs = [
                    source_ref + "#Changes/" + str(index) + "/Entries/Edibility",
                    vanilla_source_ref + "#348/Edibility",
                    "evidence:game.object#staminaRecoveredOnConsumption",
                    "evidence:game.object#healthRecoveredOnConsumption",
                ]
                consumption.append(
                    dict(
                        itemId="(O)348",
                        preserve=None,
                        baseEdibility=base,
                        activeEdibility=active,
                        sourceRefs=refs,
                    )
                )
            else:
                raise ValueError("Unsupported scoped native Susan object fields")
    if set(prices) != {"303", "346", "459"} or len(consumption) != 1:
        raise ValueError("Incomplete current Susan native item event facts")
    return {
        "susan": {
            "eventId": "5407917",
            "playerScope": "any-player",
            "contentPack": "SVE",
            "prices": prices,
            "consumption": consumption,
            "sourceRefs": list(dict.fromkeys(references)),
        }
    }


def detail_from_sources(*, profile, objects, vanilla_objects, mods, base_source_ref):
    """Two explicit SVE event families, isolated from table/global pricing.

    The only include paths, predicates and fields accepted here are the native
    Morgan/Marnie evidence. This is not a Content Patcher replay engine.
    """
    if profile == "vanilla":
        return {"events": [], "items": []}
    mod_id = "FlashShifter.StardewValleyExpandedCP"
    documents = {}
    for source in mods:
        if source["modId"] != mod_id:
            continue
        for key, suffix in [
            ("content", "/content.json"),
            ("morgan", "/code/npcs/morgan.json"),
            ("marnie", "/code/npcs/marnie.json"),
        ]:
            if source["path"].casefold().endswith(suffix):
                if key in documents:
                    raise ValueError(
                        "Duplicate scoped SVE detail event evidence: " + key
                    )
                documents[key] = source
    if not documents:
        return {"events": [], "items": []}
    if set(documents) != {"content", "morgan", "marnie"}:
        raise ValueError("Incomplete scoped SVE detail event evidence")

    def ref(source, index):
        return "public-data:modded:mod:" + source["path"][5:] + "#Changes/" + str(index)

    order = {}
    for index, change in enumerate(documents["content"]["data"]["Changes"]):
        if change.get("Action") != "Include":
            continue
        paths = [value.strip().casefold() for value in change["FromFile"].split(",")]
        for key in ("morgan", "marnie"):
            if "code/npcs/" + key + ".json" in paths:
                if key in order or change.get("When") or change.get("Priority"):
                    raise ValueError("Unsupported SVE detail include ordering")
                order[key] = index
    if set(order) != {"morgan", "marnie"} or order["morgan"] >= order["marnie"]:
        raise ValueError("Expected explicit Morgan-before-Marnie native include order")
    ordering_refs = [
        ref(documents["content"], order[key]) for key in ("morgan", "marnie")
    ]
    event_definitions = [
        dict(
            id="morganAnimalGoods",
            nativeEventId="5978939",
            playerScope="any-player",
            label="摩根畜产品奖励（任意玩家完成）",
            description="农场任意玩家已完成对应事件；仅用于本次详情试算。",
        ),
        dict(
            id="morganAnimalGoodsCurrent",
            nativeEventId="5978939",
            playerScope="current-player",
            label="摩根畜产品奖励（当前玩家完成）",
            description="当前玩家完成也表示农场已有玩家完成；部分原生对象只读取当前玩家。",
        ),
        dict(
            id="marnieCheese",
            nativeEventId="1000026",
            playerScope="any-player",
            label="玛妮奶酪奖励（任意玩家完成）",
            description="农场任意玩家已完成对应事件；仅用于本次详情试算。",
        ),
    ]
    known_ids = {
        "176",
        "180",
        "174",
        "182",
        "442",
        "107",
        "305",
        "184",
        "186",
        "436",
        "438",
        "424",
        "426",
        "306",
        "307",
        "308",
        "807",
        "440",
        "428",
        "430",
        "432",
    }
    entries = []
    for key in ("morgan", "marnie"):
        source = documents[key]
        for index, change in enumerate(source["data"]["Changes"]):
            if change.get("Target") != "Data/Objects":
                continue
            when = change.get("When") or {}
            if not any(
                "5978939" in str(value) or "1000026" in str(value)
                for pair in when.items()
                for value in pair
            ):
                continue
            target = change.get("TargetField")
            fields = change.get("Entries")
            if (
                change.get("Action") != "EditData"
                or change.get("Priority")
                or not isinstance(target, list)
                or len(target) != 1
                or not isinstance(fields, dict)
                or not fields
                or set(fields) - {"Price", "DisplayName", "Description", "Edibility"}
            ):
                raise ValueError("Unsupported scoped SVE native object event patch")
            native = str(target[0])
            if native not in known_ids:
                raise ValueError(
                    "Unexpected native item in scoped SVE detail event: " + native
                )
            predicates = {}
            for query, value in when.items():
                compact = query.replace(" ", "")
                if (
                    compact == "HasSeenEvent:anyPlayer|contains=5978939"
                    and value is True
                ):
                    predicates["morganAnimalGoods"] = True
                elif (
                    compact == "HasSeenEvent:anyPlayer|contains=1000026"
                    and value is True
                ):
                    predicates["marnieCheese"] = True
                elif query == "HasSeenEvent" and value == "5978939":
                    predicates["morganAnimalGoodsCurrent"] = True
                else:
                    raise ValueError("Unsupported scoped SVE native event predicate")
            if any(
                type(fields[field]) is not int
                for field in set(fields) & {"Price", "Edibility"}
            ):
                raise ValueError("Native event price/edibility must be integers")
            entries.append(
                dict(
                    native=native,
                    when=predicates,
                    fields=fields,
                    sourceRefs=[ref(source, index)],
                )
            )
    if {entry["native"] for entry in entries} != known_ids or len(entries) != 25:
        raise ValueError("Incomplete Morgan/Marnie native detail event scope")
    result = []
    for native in sorted(known_ids):
        rules = [entry for entry in entries if entry["native"] == native]
        event_ids = sorted({event for entry in rules for event in entry["when"]})
        states = [
            dict(zip(event_ids, values))
            for values in product((False, True), repeat=len(event_ids))
            if not (
                "morganAnimalGoods" in event_ids
                and "morganAnimalGoodsCurrent" in event_ids
                and values[event_ids.index("morganAnimalGoodsCurrent")]
                and not values[event_ids.index("morganAnimalGoods")]
            )
        ]
        base = dict(objects[native])
        for field in {"Price", "Edibility", "DisplayName", "Description"}:
            base[field] = vanilla_objects[native][field]
        cases = []
        for state in states:
            current = dict(base)
            refs = [base_source_ref + "#" + native, *ordering_refs]
            for entry in rules:
                if all(
                    state[event] == expected
                    for event, expected in entry["when"].items()
                ):
                    current.update(entry["fields"])
                    refs.extend(entry["sourceRefs"])
            cases.append(
                dict(when=state, native=current, sourceRefs=list(dict.fromkeys(refs)))
            )
        result.append(dict(id="(O)" + native, eventIds=event_ids, cases=cases))
    for event in event_definitions:
        event["itemIds"] = [
            item["id"] for item in result if event["id"] in item["eventIds"]
        ]
        event["sourceRefs"] = list(
            dict.fromkeys(
                [
                    *ordering_refs,
                    *[
                        reference
                        for entry in entries
                        if event["id"] in entry["when"]
                        for reference in entry["sourceRefs"]
                    ],
                ]
            )
        )
    return dict(events=event_definitions, items=result)
