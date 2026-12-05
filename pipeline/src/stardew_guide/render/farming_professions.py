"""Assemble canonical planting methods for explicit profession scenarios."""

from stardew_guide.domain.crops import professions as profession_rules
from stardew_guide.render.tables import format_device_days


def enrich_professions(methods, data, crops):
    from stardew_guide.render.planting_fertilizer import enrich_fertilizer
    from stardew_guide.render.planting_methods import build
    from stardew_guide.render.planting_selected import enrich_selected

    names = data["machines"]

    def times(route):
        if not route:
            return "—"

        def duration(step):
            days = step.get("days") or (step.get("minutes") or 0) / 1600
            if step.get("bulk"):
                note = "（次晨批量完成；非逐件设备日）"
            elif step.get("days") == 1:
                note = "（次晨）"
            else:
                note = ""
            return (
                format_device_days(days)
                + note
                + (
                    "；室外基准，室内耗时×2，雨天停机"
                    if step["machine"] == "Cornucopia_DryingRack"
                    else ""
                )
            )

        return "；".join(
            names[s["machine"]][0] + "：" + duration(s) for s in route["steps"]
        )

    def method_values(variant):
        values, facts = build(
            variant,
            profession=variant["farmingProfession"],
            bear=variant["bearKnowledge"],
            times=times,
        )
        enrich_fertilizer(values, variant, crops, facts)
        enrich_selected(values, variant, facts)
        return {
            key: values[key] for key in ["plants", "selectionPlans", "selectionRoutes"]
        }

    regular = {
        mode: method_values(variant)
        for mode, variant in profession_rules.scenarios(data).items()
    }
    bear_regular = {
        mode: method_values(variant)
        for mode, variant in profession_rules.scenarios(data, bear=True).items()
    }
    if data.get("priceEvents"):

        def attach_event(target, active, event_id):
            for mode, baseline in target.items():
                for seed, plan in baseline["selectionPlans"].items():
                    alternatives = {
                        value["item"]: value
                        for value in active[mode]["selectionPlans"][seed]
                    }
                    if set(alternatives) != {value["item"] for value in plan}:
                        raise ValueError("Price event changed native planting outputs")
                    for value in plan:
                        changed = alternatives[value["item"]]["raw"]
                        if changed != value["raw"]:
                            value.setdefault("eventValues", {})[event_id] = {
                                "raw": changed
                            }
                for item, routes in baseline["selectionRoutes"].items():
                    alternatives = {
                        value["id"]: value
                        for value in active[mode]["selectionRoutes"][item]
                    }
                    if set(alternatives) != {value["id"] for value in routes}:
                        raise ValueError("Price event changed native planting routes")
                    for value in routes:
                        changed = alternatives[value["id"]]["net"]
                        if changed != value["net"]:
                            value.setdefault("eventValues", {})[event_id] = {
                                "net": changed
                            }

        for event_id in data["priceEvents"]:
            events = {event_id: True}
            active = {
                mode: method_values(variant)
                for mode, variant in profession_rules.scenarios(
                    data, events=events
                ).items()
            }
            active_bear = {
                mode: method_values(variant)
                for mode, variant in profession_rules.scenarios(
                    data, bear=True, events=events
                ).items()
            }
            attach_event(regular, active, event_id)
            attach_event(bear_regular, active_bear, event_id)
    methods["professions"] = regular
    methods["bearProfessions"] = {}
    for mode, values in bear_regular.items():
        baseline = methods["professions"][mode]
        difference = {
            key: {
                item: value
                for item, value in mapping.items()
                if value != baseline[key][item]
            }
            for key, mapping in values.items()
        }
        methods["bearProfessions"][mode] = {
            key: mapping for key, mapping in difference.items() if mapping
        }
    return methods
