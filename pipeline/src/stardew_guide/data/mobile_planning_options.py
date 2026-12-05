"""Project the shared processing choices from the same delivered native routes."""


def processing_ways(planting, processing):
    ways = {}

    def add(machines, names, packs):
        if not machines:
            return
        key = tuple(machines)
        option = ways.setdefault(
            key,
            {
                "machines": list(machines),
                "label": " → ".join(names[machine] for machine in machines),
                "requires": set(),
            },
        )
        option["requires"].add(
            frozenset(pack for pack in packs if pack and pack != "V")
        )

    plant_methods = planting["methods"]
    for way in plant_methods["selectionDevices"]:
        machines = way["machines"]
        add(
            machines,
            plant_methods["machineNames"],
            (planting["machinePacks"].get(machine) for machine in machines),
        )

    for route in processing["routes"]:
        machines = [step["machine"] for step in route["steps"]]
        packs = [route["owner"], *route["packs"]]
        if route["group"] == "animal":
            for owner in route["owners"]:
                add(
                    machines,
                    processing["machines"],
                    [*packs, processing["animals"][owner]["pack"]],
                )
        else:
            add(machines, processing["machines"], packs)

    result = []
    for option in ways.values():
        requirements = option["requires"]
        minimal = [
            sorted(packs)
            for packs in requirements
            if not any(other < packs for other in requirements)
        ]
        result.append({**option, "requires": sorted(minimal)})
    return dict(profile=planting["profile"], ways=result)
