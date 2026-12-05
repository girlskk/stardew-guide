"""对原生分类售价及熊的知识执行回归检查。"""

import argparse
import copy
import json
import math
import sys
from pathlib import Path

# 独立检查在导入本地模块前禁用字节码写入。
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))

from stardew_guide.domain.crops.prices import MODES, sale_price, sell  # noqa: E402
from stardew_guide.domain.processing import records as processing_records  # noqa: E402
from stardew_guide.render.farming_professions import enrich_professions  # noqa: E402

W = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(W / "pipeline/src"))
from stardew_guide.domain.shared.object_prices import rancher_applies  # noqa: E402


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--build-root",
        type=Path,
        required=True,
        help="Explicit same-batch scenario inputs",
    )
    args = parser.parse_args()
    # 农耕人适用性由原生类别决定。熊的知识乘数用于售价，CopyPrice 保持原值。
    assert [sale_price("402", -80, 50, mode) for mode in MODES] == [50, 55, 55, 50]
    assert [sale_price("418", -80, 60, mode) for mode in MODES] == [60, 66, 66, 60]
    assert [sale_price("410", -79, 20, mode) for mode in MODES] == [20, 22, 22, 20]
    assert [sale_price("410", -79, 20, mode, bear=True) for mode in MODES] == [
        60,
        66,
        66,
        60,
    ]
    assert sale_price("296", -79, 5, "artisan", bear=True) == 16  # 先合并倍率，再截断。
    assert sale_price("410", -79, 20, "bear:artisan", quality=4) == 132
    assert sale_price("DriedFruit", -26, 175, "artisan", bear=True) == 245
    # 植物来源的奶和蛋保留实际的奶和蛋类别。
    # 合法的牧场主职业对销售和作为辅助材料的蛋的机会成本各计价一次。
    assert sale_price("176", -5, 50, "rancher") == 60
    assert sale_price("Cornucopia_EgglessEgg", -5, 50, "rancher") == 60
    assert sale_price("Cornucopia_NutMilk", -6, 100, "rancher") == 120
    assert sale_price("402", -80, 50, "rancher") == 50
    assert sale_price("DriedFruit", -26, 175, "rancher") == 175
    # Object 使用原生英文 Name 子串判定，与动物来源或中文标签无关。
    # 适配器给出适用性字段，模型接收其布尔值。
    for internal, category in [
        ("Cheese", -26),
        ("Mayonnaise", -26),
        ("Cloth", -26),
        ("Wool", -26),
        ("Cornucopia_NutCheese", -26),
        ("Cornucopia_GarlicMayonnaise", -26),
        ("MAYONNAISE", -26),
        ("plant milk", -6),
    ]:
        assert rancher_applies(internal, category), (internal, category)
    for internal in ["Cornucopia_Butter", "DriedFruit", "奶酪", "蛋黄酱"]:
        assert not rancher_applies(internal, -26), internal
    fixture_prices = {
        "objects": {
            iid: {
                "name": "显示名称不参与判定",
                "category": -26,
                "rancherEligible": eligible,
            }
            for iid, eligible in [
                ("424", True),
                ("306", True),
                ("Cornucopia_NutCheese", True),
                ("Cornucopia_GarlicMayonnaise", True),
                ("DriedFruit", False),
            ]
        }
    }
    for iid, base, rancher, artisan in [
        ("424", 230, 276, 322),
        ("306", 190, 228, 266),
        ("Cornucopia_NutCheese", 150, 180, 210),
        ("Cornucopia_GarlicMayonnaise", 310, 372, 434),
        ("DriedFruit", 175, 175, 245),
    ]:
        assert sell(fixture_prices, iid, base, "rancher") == rancher, (iid, rancher)
        assert sell(fixture_prices, iid, base, "artisan") == artisan, (iid, artisan)
    assert sale_price("424", -26, 230, "rancher", rancher_eligible=True) == 276
    assert sale_price("424", -26, 230, "rancher", rancher_eligible=False) == 230
    # 若路线售卖浆果副产物且消耗浆果辅助材料，两项价值都须重算。
    # 成品复制的基础价保持原值。
    fixture = {
        "objects": {
            "410": {"price": 20, "category": -79, "name": "黑莓"},
            "DriedFruit": {"price": 1, "category": -26, "name": "果干"},
        },
        "machines": {"test": ["测试设备"]},
    }
    route = {
        "item": "410",
        "path": "果干",
        "rawCount": 1,
        "gross": 267,
        "extraCost": [("410", 2)],
        "steps": [
            {
                "machine": "test",
                "rule": "fixture:berry-coproduct",
                "input": 1,
                "count": 1,
                "output": "DriedFruit",
                "price": 175,
                "coproducts": [("410", 1)],
            }
        ],
    }
    normal_detail = processing_records.route_sale_details(fixture, route)
    bear_detail = processing_records.route_sale_details(fixture, route, bear=True)
    assert (
        normal_detail["salePrices"]["artisan"] == 267
        and bear_detail["salePrices"]["artisan"] == 311
    )
    assert (
        normal_detail["auxiliaryCosts"]["artisan"] == 44
        and bear_detail["auxiliaryCosts"]["artisan"] == 132
    )
    assert (
        route["steps"][0]["price"] == 175 and fixture["objects"]["410"]["price"] == 20
    )
    report = {}
    for profile in ["vanilla", "modded"]:
        folder = args.build_root / profile / "work"
        data = json.loads((folder / "results.json").read_text("utf8"))
        crops = json.loads((folder / "extracted.json").read_text("utf8"))["crops"]
        original = copy.deepcopy(data)
        assert data["objects"]["424"]["rancherEligible"] is True
        assert data["objects"]["306"]["rancherEligible"] is True
        if profile != "vanilla":
            assert data["objects"]["Cornucopia_NutCheese"]["rancherEligible"] is True
            assert (
                data["objects"]["Cornucopia_GarlicMayonnaise"]["rancherEligible"]
                is True
            )
            assert data["objects"]["Cornucopia_Butter"]["rancherEligible"] is False
        # 每条未变化的路线都须与其原始工匠总收入核对一致，事件还须保留设备输入。
        checked = 0
        for candidates in data["routes"].values():
            for route in candidates:
                regular = processing_records.route_sale_details(data, route)
                bear = processing_records.route_sale_details(data, route, bear=True)
                assert math.isclose(
                    regular["salePrices"]["artisan"], route["gross"] / route["rawCount"]
                )
                items = {s["output"] for s in route["steps"]} | {
                    i for s in route["steps"] for i, _ in s.get("coproducts", [])
                }
                if not items & {"296", "410"}:
                    assert regular["salePrices"] == bear["salePrices"]
                checked += 1

        methods = enrich_professions({}, data, crops)
        assert (
            not {"495", "496", "497", "498"}
            & methods["professions"]["none"]["selectionPlans"].keys()
        )
        for mode, patch in methods["bearProfessions"].items():
            normal = methods["professions"][mode]
            for key, mapping in patch.items():
                assert all(
                    value != normal[key][item] for item, value in mapping.items()
                ), "Bear payload must be sparse"
        assert data == original, (
            "Scenario generation must not mutate baseline objects or routes"
        )
        report[profile] = {
            "routesChecked": checked,
            "bearChanges": {
                mode: {key: len(value) for key, value in patch.items()}
                for mode, patch in methods["bearProfessions"].items()
            },
        }
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
