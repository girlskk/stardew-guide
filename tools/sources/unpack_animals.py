"""采集已声明的原版农场动物资源。"""

from unpack_assets import main

ASSETS = ("Data/FarmAnimals", "Strings/FarmAnimals.zh-CN")

if __name__ == "__main__":
    raise SystemExit(main(ASSETS, __doc__))
