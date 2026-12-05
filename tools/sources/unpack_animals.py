"""Collect the declared vanilla farm animal assets."""

from unpack_assets import main

ASSETS = ("Data/FarmAnimals", "Strings/FarmAnimals.zh-CN")

if __name__ == "__main__":
    raise SystemExit(main(ASSETS, __doc__))
