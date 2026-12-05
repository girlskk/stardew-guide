"""Collect the declared vanilla fish, location and pond assets."""

from unpack_assets import main

ASSETS = ("Data/Fish", "Data/Locations", "Strings/Locations.zh-CN", "Data/FishPondData")

if __name__ == "__main__":
    raise SystemExit(main(ASSETS, __doc__))
