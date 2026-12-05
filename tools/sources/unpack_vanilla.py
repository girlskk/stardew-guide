"""采集已声明的原版作物、物品、设备与商店资源。"""

from unpack_assets import main

ASSETS = (
    "Data/Crops",
    "Data/Objects",
    "Data/Machines",
    "Data/FruitTrees",
    "Data/Shops",
    "Data/Buildings",
    "Strings/Objects.zh-CN",
)

if __name__ == "__main__":
    raise SystemExit(main(ASSETS, __doc__))
