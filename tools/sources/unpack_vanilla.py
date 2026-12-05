"""Collect the declared vanilla crop, object, machine and shop assets."""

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
