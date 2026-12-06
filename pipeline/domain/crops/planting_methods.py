"""根据显式记录和价格条件计算种植方式事实。

售价及收益以金币计，数量以件计，工作量以设备天计。
路线索引引用每种物品的原始完整路线数组，包括已停用的条目。
名称、路径、时间、内容归属和序列化由适配器负责。
"""

import math
from typing import Literal, TypedDict

from pipeline.domain.crops import processing_work
from pipeline.domain.crops.prices import sell
from pipeline.domain.crops.returns import require_kind_id
from pipeline.domain.shared.object_prices import MODES, tiller_applies


class Method(TypedDict):
    id: str
    mode: Literal["best", "raw", "chain"]
    machines: tuple[str, ...]


def seasonal_raw_sales(plant, objects):
    """返回季节批次工时比较采用的明确参考售价。

    参考值采用原有的 epsilon 与农耕人阈值，现役职业售价使用独立矩阵。
    """
    require_kind_id(plant)
    return {
        item: math.floor(
            objects[item]["price"]
            * (1.1 if tiller_applies(objects[item]["category"]) else 1)
            + 1e-8
        )
        for item in plant["yields"]
    }


def seasonal_net(plant, selections, *, sequential=False):
    """根据消费者指定的求和方式计算一格作物的季节净利润，单位为金币。

    方式比较使用 Python 的 sum。季节比较单元格逐项累加各产出，
    sequential=True 保留这一累加顺序产生的浮点结果。
    """
    if type(sequential) is not bool:
        raise TypeError("Seasonal accumulation condition must be bool")
    require_kind_id(plant)
    if selections is None or plant["seedCost"] is None:
        return None
    seeds = 1 if plant["regrow"] > 0 else max(1, plant["harvests"])
    if sequential:
        per_harvest = 0
        for selection in selections:
            per_harvest += selection["amount"] * selection["unitNet"]
    else:
        per_harvest = sum(
            selection["amount"] * selection["unitNet"] for selection in selections
        )
    return plant["harvests"] * per_harvest - seeds * plant["seedCost"]


def evaluate(plants, objects, routes, *, profession, bear) -> dict:
    """生成完整的种植方式图鉴和一组数值选项。

    每种植物的 kindId 由来源声明。所有植物都可获得所选设备对应的投入方案，
    包括树木类植物。路线选择独立于当前设备拥有情况和植物类别译名。
    """
    if profession not in MODES:
        raise ValueError("Unknown planting price profession: " + str(profession))
    if type(bear) is not bool:
        raise TypeError("Planting bear knowledge must be bool")
    crop_ids = frozenset(
        plant["seed"] for plant in plants if require_kind_id(plant) == "crop"
    )
    plant_ids = [plant["seed"] for plant in plants]
    if len(set(plant_ids)) != len(plant_ids):
        raise ValueError("Planting methods require unique plants")
    sequences = sorted(
        {
            tuple(route["machines"])
            for plant in plants
            if plant["seed"] in crop_ids
            for item in plant["yields"]
            for route in routes.get(item, [])
            if not route["disabled"] and route["conditionStatus"] == "unconditional"
        },
        key=lambda sequence: (len(sequence), sequence),
    )
    methods = [
        {"id": "best", "mode": "best", "machines": ()},
        {"id": "raw", "mode": "raw", "machines": ()},
    ]
    methods += [
        {"id": "|".join(sequence), "mode": "chain", "machines": sequence}
        for sequence in sequences
    ]
    values, plans, selected_routes = {}, {}, {}
    for plant in plants:
        seed = plant["seed"]
        plan = []
        raw_sales = {}
        for item, amount in plant["yields"].items():
            obj = objects[item]
            raw = sell({"objects": objects}, item, obj["price"], profession, bear=bear)
            raw_sales[item] = raw
            plan.append({"item": item, "amount": amount, "raw": raw})
            if item in selected_routes:
                continue
            selected_routes[item] = []
            for index, route in enumerate(routes.get(item, [])):
                if route["disabled"] or route["conditionStatus"] != "unconditional":
                    continue
                work = processing_work.route_work(route, quantity=1)
                coal_units = (
                    sum(
                        count
                        for iid, count in route.get("extraCost", [])
                        if iid == "382"
                    )
                    / route["rawCount"]
                )
                selected_routes[item].append(
                    {
                        "routeIndex": index,
                        "net": route["net"],
                        "machines": list(route["machines"]),
                        "work": work["work"],
                        "coalUnits": coal_units,
                        "coalReferencePrice": objects["382"]["price"]
                        if coal_units
                        else 0,
                        "batchDays": work["batchDays"],
                    }
                )
        plans[seed] = plan
        if seed not in crop_ids:
            continue
        choices = {}
        for method in methods:
            selections = processing_work.select_routes(
                plant["yields"],
                routes,
                raw_sales,
                mode=method["mode"],
                machines=method["machines"],
            )
            if selections is None:
                continue
            if method["mode"] == "best":
                net = plant["seasonBestNet"]
            elif method["mode"] == "raw":
                net = plant["seasonRawNet"]
            else:
                net = seasonal_net(plant, selections)
            choices[method["id"]] = {"net": net, "selections": selections}
        values[seed] = choices
    return {
        "methods": methods,
        "plants": values,
        "selectionPlans": plans,
        "selectionRoutes": selected_routes,
    }
