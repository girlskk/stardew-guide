"""从一组明确的种植事实投影中文种植方式与时间。"""

from pipeline.data.presentation_values import format_number
from pipeline.domain.crops import planting_methods as method_rules
from pipeline.domain.shared.recipe_identity import route_identity


def route_time(route, machines):
    if not route:
        return "—"

    def duration(step):
        if step.get("bulk"):
            return "1天（次日批量完成；非逐件设备日）"
        if step.get("days"):
            return (
                format_number(step["days"])
                + "天"
                + ("（次日早晨）" if step["days"] == 1 else "")
            )
        days = (step.get("minutes") or 0) / 1600
        note = (
            "；室外基准，室内耗时×2，雨天停机"
            if step["machine"] == "Cornucopia_DryingRack"
            else ""
        )
        return ("<0.1" if 0 < days < 0.1 else format_number(days)) + "天" + note

    return "；".join(
        machines.get(step["machine"], [step["machine"]])[0] + "：" + duration(step)
        for step in route["steps"]
    )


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
