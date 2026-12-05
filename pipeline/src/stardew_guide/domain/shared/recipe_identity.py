"""Pure stable recipe identity shared by crop and processing consumers."""

import json


def route_identity(item, route, *, seed=None):
    steps = (
        [
            [
                step["machine"],
                step.get("rule"),
                step["output"],
                step.get("quality", 0),
                step["input"],
                step["count"],
                step["preserve"],
                step["flavorKind"],
                [[value["id"], value["expected"]] for value in step["requirements"]],
            ]
            for step in route["steps"]
        ]
        if route
        else None
    )
    return json.dumps([seed, item, steps], ensure_ascii=False, separators=(",", ":"))
