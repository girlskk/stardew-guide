"""Project selected-device facts with current names, times and content sources."""

from stardew_guide.data.content_packs_crops import route_packs
from stardew_guide.domain.crops.returns import require_kind_id
from stardew_guide.domain.shared.recipe_identity import route_identity
from stardew_guide.render.tables import format_device_days


def enrich_selected(methods, data, facts):
    for plant in data["plants"]:
        require_kind_id(plant)
    methods["selectionPlans"] = {}
    methods["selectionRoutes"] = {}
    methods["plantingMetadata"] = {
        p["seed"]: {
            key: p[key]
            for key in (
                "nativeSeedId",
                "harvestRuleId",
                "kind",
                "kindId",
                "growth",
                "regrow",
                "harvests",
                "cost",
                "seedCost",
                "seedPurchaseAvailable",
            )
        }
        for p in data["plants"]
    }
    for p in data["plants"]:
        plan = []
        for output in facts["selectionPlans"][p["seed"]]:
            iid = output["item"]
            obj = data["objects"][iid]
            plan.append(
                {
                    "item": iid,
                    "name": obj["name"],
                    "amount": output["amount"],
                    "raw": output["raw"],
                }
            )
            if iid in methods["selectionRoutes"]:
                continue
            routes = []
            for value in facts["selectionRoutes"][iid]:
                r = data["routes"][iid][value["routeIndex"]]
                times = []
                for step in r["steps"]:
                    mid = step["machine"]
                    days = step.get("days")
                    minutes = step.get("minutes") or 0
                    duration = format_device_days(days if days else minutes / 1600)
                    if step.get("bulk"):
                        duration += "（次日批量完成，非每件一天）"
                    elif days == 1:
                        duration += "（次日早晨）"
                    if mid == "Cornucopia_DryingRack":
                        duration += "；室外基准，室内耗时×2，雨天停机"
                    times.append(methods["machineNames"][mid] + "：" + duration)
                machines = value["machines"]
                selection_id = (
                    machines[0] if len(machines) == 1 else "chain:" + "|".join(machines)
                )
                routes.append(
                    {
                        "id": route_identity(iid, r),
                        "selectionId": selection_id,
                        "net": value["net"],
                        "path": r["path"],
                        "machines": machines,
                        "time": "；".join(times),
                        "work": value["work"],
                        "contentPacks": route_packs(r),
                        "coalUnits": value["coalUnits"],
                        "coalReferencePrice": value["coalReferencePrice"],
                        "batchDays": value["batchDays"],
                    }
                )
            methods["selectionRoutes"][iid] = routes
        methods["selectionPlans"][p["seed"]] = plan
    # The chooser owns complete ordered processing ways, rather than physical
    # devices that silently enable every combination containing those devices.
    # Include all real routes, including ways used only by woody plants.
    singles = {}
    chains = {}
    for candidates in data["routes"].values():
        for route in candidates:
            if route["disabled"] or route["conditionStatus"] != "unconditional":
                continue
            machines = list(route["machines"])
            chain = len(machines) > 1
            identifier = "chain:" + "|".join(machines) if chain else machines[0]
            (chains if chain else singles).setdefault(
                identifier,
                {
                    "id": identifier,
                    "name": " ＋ ".join(data["machines"][mid][0] for mid in machines),
                    "chain": chain,
                    "machines": machines,
                },
            )
    methods["selectionDevices"] = [
        {"id": "raw", "name": "直接出售（不加工）", "chain": False, "machines": []}
    ]
    methods["selectionDevices"] += [singles[mid] for mid in sorted(singles)]
    methods["selectionDevices"] += list(chains.values())
    return methods
