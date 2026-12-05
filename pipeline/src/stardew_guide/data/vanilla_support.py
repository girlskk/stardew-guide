"""Vanilla acquisition cases that aren't ordinary shop purchases."""

from stardew_guide.data.guide_context import asset


def crafting_cost(seed, objects):
    for name, recipe in asset("Data/CraftingRecipes").items():
        fields = recipe.split("/")
        if len(fields) < 3:
            continue
        output = fields[2].split()
        if not output or output[0] != seed:
            continue
        ingredients = fields[0].split()
        cost = 0
        for iid, count in zip(ingredients[::2], ingredients[1::2]):
            if iid not in objects:
                return None
            cost += objects[iid]["Price"] * int(count)
        return cost / (int(output[1]) if len(output) > 1 else 1)
    return None


def seed_cost(seed, objects):
    if seed == "251":
        return (
            None,
            "茶苗制作配方",
            "需卡洛琳2心茶房事件及次日配方信",
            "配方与材料另需获取；不把未知制作成本记为零。",
        )
    if seed == "885":
        return (
            crafting_cost(seed, objects),
            "莱纳斯特别订单",
            "需社区清理订单后的纤维种子配方",
            "材料与产量来自 Data/CraftingRecipes；按基础直售价折算；混合种子供应受限。",
        )
    if seed == "499":
        return (
            None,
            "博物馆／制种／旅行货车",
            "需古代种子捐赠或随机获取",
            "无稳定无限购种价；成本未知，不能当免费种子。",
        )
    if seed == "890":
        return (
            None,
            "齐先生特别订单",
            "齐瓜任务期间取得",
            "限时任务作物，不作为永久种植推荐。",
        )
    if seed == "745":
        return (
            100,
            "复活节商店",
            "春13日节日购买／提前留种",
            "春1整季模型需要已有种子；当年首次购种应选择春13日。",
        )
    if seed in ["347", "433"]:
        return (
            None,
            "旅行货车／掉落",
            "随机限量获取；保留后可扩繁",
            "没有稳定无限购种成本；不把随机商店价格当保证供应。",
        )
    if seed in [
        "CarrotSeeds",
        "SummerSquashSeeds",
        "BroccoliSeeds",
        "PowdermelonSeeds",
    ]:
        return (
            None,
            "种子斑点／浣熊商店／制种",
            "随机获取；商店另需解锁",
            "未设稳定金币购种价；不代表免费无限种子。",
        )
    return None, "获取条件待确认", "获取条件待确认", "没有可靠种苗成本，净利留空。"
