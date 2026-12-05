"""Chinese method and time projection from one explicit set of planting facts."""

from stardew_guide.domain.crops import planting_methods as method_rules
from stardew_guide.domain.shared.recipe_identity import route_identity


def build(data, *, profession, bear, times):
    facts = method_rules.evaluate(
        data["plants"],
        data["objects"],
        data["routes"],
        profession=profession,
        bear=bear,
    )
    values = {}
    for seed, choices in facts["plants"].items():
        values[seed] = {}
        for identifier, choice in choices.items():
            if identifier == "raw":
                path, time = "直接出售", "无需加工"
            else:
                selected = {}
                raw_items = []
                for selection in choice["selections"]:
                    item = selection["item"]
                    if selection["routeIndex"] is None:
                        raw_items.append(item)
                        continue
                    route = data["routes"][item][selection["routeIndex"]]
                    selected.setdefault(route_identity(item, route, seed=seed), route)
                path = (
                    "；".join(
                        [route["path"] for route in selected.values()]
                        + [
                            data["objects"][item]["name"] + "直接出售"
                            for item in raw_items
                        ]
                    )
                    if selected
                    else "直接出售"
                )
                time = (
                    "；".join(
                        dict.fromkeys(times(route) for route in selected.values())
                    )
                    if selected
                    else "—"
                )
            values[seed][identifier] = {
                "net": choice["net"],
                "path": path,
                "time": time,
            }
    return {"plants": values}, facts
