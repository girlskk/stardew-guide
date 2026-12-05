"""Animal guide from verified profile assets, without reading any farm save.

Unknown semantics in a reachable processing rule fail the build rather than
silently becoming unconditional. Source assets already include patch ordering.
"""

import copy
import json
import re
from pathlib import Path

from stardew_guide.data.device_acquisition import _mod_source
from stardew_guide.data.fish_animal_content import item_pack, machine_pack, route_packs
from stardew_guide.data.guide_context import (
    PROFILE,
    SOURCE_W,
    asset,
    provenance,
    source_pack,
    vanilla_asset,
)
from stardew_guide.data.pig_planning import load as pig_planning_facts
from stardew_guide.domain.animals import routes as animal_routes
from stardew_guide.domain.shared.object_prices import rancher_applies

W = Path.cwd()

MACHINE_NAMES = {
    "12": "小桶",
    "15": "罐头瓶",
    "16": "压酪机",
    "17": "织布机",
    "19": "产油机",
    "24": "蛋黄酱机",
    "163": "木桶陈酿",
    "Dehydrator": "烘干机",
    "Cornucopia_Alembic": "蒸馏器（Cornucopia）",
    "Cornucopia_ButterChurn": "搅乳器（Cornucopia）",
    "Cornucopia_CompactMill": "小型磨粉机（Cornucopia）",
    "Cornucopia_DeluxeSmoker": "高级熏制机（Cornucopia）",
    "Cornucopia_DryingRack": "晾晒架（Cornucopia）",
    "Cornucopia_Extruder": "挤压机（Cornucopia）",
    "Cornucopia_WaxBarrel": "制蜡桶（Cornucopia）",
    "Cornucopia_YogurtJar": "酸奶罐（Cornucopia）",
    "Cornucopia_VinegarKeg": "醋桶（Cornucopia）",
    "Cornucopia_Juicer": "榨汁机（Cornucopia）",
    "FlashShifter.StardewValleyExpandedCP_Butter_Churner": "黄油搅拌器（SVE）",
    "FlashShifter.StardewValleyExpandedCP_Yarn_Spooler": "纺纱机（SVE）",
}
ANIMAL_NAMES = {
    "White Chicken": "白鸡",
    "Brown Chicken": "褐鸡",
    "Blue Chicken": "蓝鸡",
    "Void Chicken": "虚空鸡",
    "Golden Chicken": "金鸡",
    "Duck": "鸭",
    "Rabbit": "兔子",
    "Dinosaur": "恐龙",
    "White Cow": "白牛",
    "Brown Cow": "褐牛",
    "Goat": "山羊",
    "Sheep": "绵羊",
    "Pig": "猪",
    "Ostrich": "鸵鸟",
}
CONTENT_PACK_LABELS = {
    "V": "原版",
    "SVE": "SVE",
    "RSV": "山脊村",
    "ES": "East Scarp",
    "SNS": "剑与魔法",
    "BF": "熊家族",
    "MC": "更多作物",
    "MF": "更多花卉",
    "AM": "工匠设备",
}


def animal_content_pack(animal_id, vanilla_ids):
    """Resolve the current source from stable asset identity, never a label."""
    if (
        not isinstance(animal_id, str)
        or not animal_id
        or animal_id != animal_id.strip()
    ):
        raise ValueError("Animal content ownership requires a stable animal ID")
    if animal_id in vanilla_ids:
        return "V"
    owner = source_pack(animal_id, vanilla_ids)
    if owner not in CONTENT_PACK_LABELS or owner == "V":
        raise ValueError(
            "Animal needs an explicit supported content owner: " + animal_id
        )
    return owner


BUILDING_NAMES = {
    "Coop": "鸡舍",
    "Big Coop": "大鸡舍",
    "Deluxe Coop": "高级鸡舍",
    "Barn": "畜棚",
    "Big Barn": "大畜棚",
    "Deluxe Barn": "高级畜棚",
    "FlashShifter.StardewValleyExpandedCP_PremiumCoop": "SVE 顶级鸡舍",
    "FlashShifter.StardewValleyExpandedCP_PremiumBarn": "SVE 顶级畜棚",
}


def norm(value):
    return re.sub(r"^\([A-Za-z]+\)", "", str(value))


def obtainable_animals(animals):
    chosen = {
        key
        for key, animal in animals.items()
        if animal.get("PurchasePrice", -1) >= 0 or animal.get("EggItemIds")
    }
    for key in list(chosen):
        for alternate in animals[key].get("AlternatePurchaseTypes") or []:
            chosen.update(alternate.get("AnimalIds") or [])
    return {key: value for key, value in animals.items() if key in chosen}


def verified_mod_obtain(animals):
    """Translate verified unlock gates without treating public data as a save."""
    descriptions, sources, methods = {}, [], {}
    bear = "FlashShifter.StardewValleyExpandedCP_Bear"
    if bear in animals:
        current = animals[bear]
        assert current["UnlockCondition"] == "PLAYER_HAS_SEEN_EVENT Any 8402751"
        assert (
            current["RequiredBuilding"]
            == "FlashShifter.StardewValleyExpandedCP_PremiumBarn"
        )
        root = "Stardew Valley Expanded/[CP] Stardew Valley Expanded/"
        content, source = _mod_source(root + "code/OtherEvents/Other.json")
        key = "8402751/t 600 1700/e 2120303/m 5000000"
        matches = [
            patch for patch in content["Changes"] if key in patch.get("Entries", {})
        ]
        assert (
            len(matches) == 1 and matches[0]["Target"].lower() == "data/events/forest"
        )
        script = matches[0]["Entries"][key]
        labels, label_source = _mod_source(root + "i18n/zh.json")
        assert "Bear.Event.09" in script and "Bear.Event.11" in script
        assert all(
            isinstance(labels[key], str) and labels[key].strip()
            for key in ("Bear.Event.09", "Bear.Event.11")
        )
        methods[bear] = (
            "任一玩家看过熊拜访玛妮、把同伴加入牧场订单的剧情后，可向玛妮购买。"
        )
        descriptions[bear] = "需要SVE顶级畜棚；" + methods[bear]
        sources.extend([source + "#8402751", label_source + "#Bear.Event.09"])
    goats = ("LemurKat.EastScarp_VoidBilly", "LemurKat.EastScarp_VoidNanny")
    if any(key in animals for key in goats):
        root = "East Scarp REMASTERED/East Scarp NPCs/"
        content, source = _mod_source(root + "assets/Eyvinder.json")
        event = "57877008/f Eyvinder 2249/f George 1500/e 57877010/t 1000 1800"
        matches = [
            patch for patch in content["Changes"] if event in patch.get("Entries", {})
        ]
        assert len(matches) == 1 and matches[0]["Target"] == "Data/Events/Town"
        assert (
            "speak George" in matches[0]["Entries"][event]
            and "speak Eyvinder" in matches[0]["Entries"][event]
        )
        mail, mail_source = _mod_source(root + "assets/Data/Mail.json")
        triggers = [
            patch["Entries"]["EastScarp.MarnieSellsVoidGoats"]
            for patch in mail["Changes"]
            if patch.get("Target") == "Data/TriggerActions"
            and "EastScarp.MarnieSellsVoidGoats" in patch.get("Entries", {})
        ]
        assert len(triggers) == 1 and triggers[0]["Trigger"] == "DayEnding"
        assert triggers[0]["Condition"] == "PLAYER_HAS_SEEN_EVENT Host 57877008"
        assert triggers[0]["Action"] == "AddMail Current MarnieSellsVoidGoats Tomorrow"
        labels, label_source = _mod_source(root + "i18n/Zh/Mail.json")
        names, name_source = _mod_source(root + "i18n/Zh/Dispositions.json")
        character_name = names["Name.Eyvinder.true"]
        mail_title = labels["mail.MarnieSellsVoidGoats.name"]
        assert all(
            isinstance(value, str) and value.strip()
            for value in (character_name, mail_title)
        )
        for key in goats:
            if key not in animals:
                continue
            assert (
                animals[key]["UnlockCondition"]
                == "PLAYER_HAS_MAIL Host MarnieSellsVoidGoats"
            )
            assert animals[key]["RequiredBuilding"] == "Deluxe Barn"
            methods[key] = (
                "农场主看过"
                + character_name
                + "与乔治在镇上重逢的剧情，并收到次日寄来的玛妮“"
                + mail_title
                + "”信后，可向玛妮购买。"
            )
            descriptions[key] = "需要高级畜棚；" + methods[key]
        sources.extend(
            [
                source + "#57877008",
                mail_source + "#EastScarp.MarnieSellsVoidGoats",
                label_source + "#mail.MarnieSellsVoidGoats",
                name_source,
            ]
        )
    return descriptions, sources, methods


def equipment_ids():
    """Actual animal route machines; read-only, no generated file dependency."""
    objects, machines, craftables = (
        asset("Data/Objects"),
        asset("Data/Machines"),
        asset("Data/BigCraftables"),
    )
    animals = obtainable_animals(asset("Data/FarmAnimals"))
    products = list(
        dict.fromkeys(
            norm(value["ItemId"])
            for animal in animals.values()
            for field in ("ProduceItemIds", "DeluxeProduceItemIds")
            for value in animal.get(field) or []
        )
    )
    selected = {
        norm(key): value
        for key, value in machines.items()
        if norm(key) in MACHINE_NAMES and norm(key) in craftables
    }
    routes = animal_routes.evaluate(objects, selected, products)
    return sorted(
        {
            step["machine"]
            for qualities in routes.values()
            for rows in qualities.values()
            for route in rows
            for step in route["steps"]
        }
    )


def build():
    objects = asset("Data/Objects")
    machines = asset("Data/Machines")
    animals = obtainable_animals(asset("Data/FarmAnimals"))
    vanilla_animal_ids = frozenset(vanilla_asset("Data/FarmAnimals"))
    strings = asset("Strings/Objects.zh-CN", default={})

    def item_name(i):
        value = objects[i].get("DisplayName") or objects[i]["Name"]
        match = re.fullmatch(r"\[LocalizedText Strings[\\/]Objects:([^\]]+)\]", value)
        return strings.get(match[1], objects[i]["Name"]) if match else value

    def product_list(values):
        result = []
        for original in values or []:
            value = copy.deepcopy(original)
            value["ItemId"] = norm(value["ItemId"])
            condition = value.get("Condition")
            if not condition:
                value["conditionProbability"] = 1
            elif re.fullmatch(r"RANDOM\s+[0-9.]+", condition):
                value["conditionProbability"] = float(condition.split()[1])
            else:
                raise ValueError(f"Unmodelled animal produce condition: {condition}")
            result.append(value)
        return result

    extras = {
        "Blue Chicken": "谢恩8心事件后，普通鸡购买/孵化的蓝色变种",
        "Void Chicken": "虚空蛋孵化；科罗布斯售蛋或女巫事件",
        "Golden Chicken": "达成完美度后获取金蛋并孵化",
        "Dinosaur": "恐龙蛋放入鸡舍孵化器",
        "Ostrich": "姜岛鸵鸟蛋＋鸵鸟孵化器（岛屿田野办事处捐赠奖励）",
        "LemurKat.EastScarp_GoldenPheasantCock": "雄性雉鸡蛋＋畜棚内鸵鸟孵化器；雉鸡蛋可在东斯卡普拾荒获得",
        "LemurKat.EastScarp_GoldenPheasantHen": "雌性雉鸡蛋＋畜棚内鸵鸟孵化器；雉鸡蛋可在东斯卡普拾荒获得",
    }
    mod_obtain, obtain_sources, obtain_methods = verified_mod_obtain(animals)
    extras.update(mod_obtain)
    allanimals = []
    product_animal_ids = {}
    for key, original in animals.items():
        animal = copy.deepcopy(original)
        content_pack = animal_content_pack(key, vanilla_animal_ids)
        animal.update(
            id=key,
            name=ANIMAL_NAMES.get(key, animal["DisplayName"]),
            pack=CONTENT_PACK_LABELS[content_pack],
            count=None,
            contentPack=content_pack,
        )
        animal["building"] = BUILDING_NAMES.get(
            animal.get("RequiredBuilding"),
            BUILDING_NAMES.get(animal["House"], animal["House"]),
        )
        animal["obtain"] = extras.get(key, "玛妮购买；需要" + animal["building"])
        animal["acquisition"] = dict(
            methodLabel=obtain_methods.get(key, extras.get(key, "玛妮购买")),
            requiredBuildingId=animal.get("RequiredBuilding") or animal["House"],
            buildingLabel=animal["building"],
        )
        baseprice = animal.get("PurchasePrice", -1)
        if key in ("Brown Chicken", "Blue Chicken"):
            baseprice = animals["White Chicken"]["PurchasePrice"]
        elif key == "Brown Cow":
            baseprice = animals["White Cow"]["PurchasePrice"]
        animal["buy"] = baseprice * 2 if baseprice >= 0 else None
        for field in ("ProduceItemIds", "DeluxeProduceItemIds"):
            animal[field] = product_list(animal.get(field))
            for product in animal[field]:
                product_animal_ids.setdefault(product["ItemId"], []).append(
                    animal["id"]
                )
        allanimals.append(animal)

    selected_machines = {
        norm(mid): machine
        for mid, machine in machines.items()
        if norm(mid) in MACHINE_NAMES and norm(mid) in asset("Data/BigCraftables")
    }
    numerical_routes = animal_routes.evaluate(
        objects, selected_machines, list(product_animal_ids)
    )
    needed = set(product_animal_ids) | {"766", "557", "680", "413", "437", "439", "857"}
    routes = {}
    for raw, qualities in numerical_routes.items():
        routes[raw] = {}
        for quality, values in qualities.items():
            results = []
            for value in values:
                pathsteps = value["steps"]
                needed.add(value["output"])
                needed.update(i for i, n in value["fuels"])
                needed.update(
                    step["preserve"]
                    for step in pathsteps
                    if step["preserve"] is not None
                )
                path = " → ".join(
                    item_name(step["output"])
                    + {0: "", 1: "（银星）", 2: "（金星）", 4: "（铱星）"}[
                        step["quality"]
                    ]
                    for step in pathsteps
                )
                results.append(
                    dict(
                        machines=[step["machine"] for step in pathsteps],
                        path=path,
                        contentPacks=route_packs(raw, pathsteps, value["fuels"]),
                        output=value["output"],
                        price=value["price"],
                        quality=value["quality"],
                        preserve=pathsteps[-1]["preserve"],
                        amount=value["amount"],
                        fuels=value["fuels"],
                        work=value["work"],
                        steps=[
                            dict(
                                machine=step["machine"],
                                inputItemId=raw
                                if index == 0
                                else pathsteps[index - 1]["output"],
                                outputItemId=step["output"],
                                outputQuality=step["quality"],
                                input=step["input"],
                                count=step["count"],
                                days=step["days"],
                                minutes=step["minutes"],
                                calendarDays=step["calendarDays"],
                                preserve=step["preserve"],
                                source="Data/Machines:(BC)" + step["machine"],
                                rule=step["rule"],
                            )
                            for index, step in enumerate(pathsteps)
                        ],
                    )
                )
            routes[raw][quality] = results
    info = provenance()
    data = dict(
        animals=allanimals,
        routes=routes,
        pigPlanning=pig_planning_facts(SOURCE_W),
        products=[
            dict(
                id=i,
                contentPack=item_pack(i),
                name=item_name(i),
                animalIds=list(dict.fromkeys(animal_ids)),
            )
            for i, animal_ids in product_animal_ids.items()
        ],
        objects={
            i: dict(
                name=item_name(i),
                internal=objects[i]["Name"],
                price=objects[i]["Price"],
                contentPack=item_pack(i),
                category=objects[i].get("Category"),
                type=objects[i].get("Type"),
                rancherEligible=rancher_applies(
                    objects[i]["Name"], objects[i].get("Category")
                ),
                isBar=i in {"334", "335", "336", "337", "910"},
            )
            for i in sorted(needed)
        },
        machines={i: MACHINE_NAMES[i] for i in selected_machines},
        machinePacks={i: machine_pack(i) for i in selected_machines},
        profile=PROFILE,
        provenance=info,
        snapshot=dict(public=True, pigPlanning="annual-season-average"),
        sources=[
            info.get("environmentLabel", PROFILE),
            "本次取证 Data/FarmAnimals、Data/Objects、Data/Machines；包含未解锁的可获得动物，排除场景装饰动物",
            (
                "动物与加工程序语义：当前安装 "
                "FarmAnimal、Object、Cask、MachineDataUtility、ItemQueryResolver、SlimeHutch"
            ),
            "公共情景不读取任何农场存档；猪采用全年平均单季觅食规划，职业与条件可自行调整",
        ]
        + obtain_sources,
    )
    (W / "animal-data.json").write_text(
        json.dumps(data, ensure_ascii=False, indent=2), "utf8"
    )
    print(
        "Animals",
        len(allanimals),
        "products",
        len(product_animal_ids),
        "routes",
        sum(len(rs) for qs in routes.values() for rs in qs.values()),
    )
    return data


if __name__ == "__main__":
    build()
