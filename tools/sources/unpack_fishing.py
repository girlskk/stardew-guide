"""采集已声明的原版鱼类、地点和鱼塘资源。"""

from unpack_assets import main

ASSETS = ("Data/Fish", "Data/Locations", "Strings/Locations.zh-CN", "Data/FishPondData")

if __name__ == "__main__":
    raise SystemExit(main(ASSETS, __doc__))
