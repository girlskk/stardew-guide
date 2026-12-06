"""根据已求值的种植策略生成玩家可读的条件说明。"""


def cultivation_notes(policy):
    """按原生地点、照料和早收结论生成稳定顺序的说明。"""
    location_notes = {
        "unrestricted": [],
        "island-or-indoor": ["户外仅限姜岛；也可在温室等室内种植。"],
        "no-garden-pots": ["不能种在花盆中；可在农田或温室土壤种植。"],
        "winter-outdoors": ["仅冬季非姜岛的户外可种；温室及其他室内、姜岛均不可种。"],
        "indoor-except-greenhouse": ["仅室内可种，但普通温室除外；户外不可种。"],
    }
    notes = location_notes[policy["locationPolicy"]]
    if policy["raised"]:
        notes.append("搭架作物会阻挡通行，种植时应预留通道。")
    if not policy["needsWatering"]:
        notes.append("无需浇水。")
    if policy["isPaddy"]:
        notes.append(
            "周围横纵各3格内有水域时，可自动保持浇水并加快首次成熟；花盆不享受临水效果。"
        )
    if policy["earlyHarvest"] is not None:
        notes.append(
            "提前采收和成熟采收都能获得豆芽。成熟时还能收获可再次播种的绿豆，提前采收后植株会消失。"
        )
    return list(dict.fromkeys(notes))
