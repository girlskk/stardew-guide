"""Use the selected final pond and object assets; never reconstruct CP precedence."""

import json
import re
from pathlib import Path

from stardew_guide.data.guide_context import IS_VANILLA, PROFILE, asset, provenance

W = Path.cwd()
objects = asset("Data/Objects")
rules = asset("Data/FishPondData")
zh = asset("Strings/Objects.zh-CN")
names = {}
for iid, o in objects.items():
    s = o.get("DisplayName", o["Name"])
    match = re.fullmatch(r"\[LocalizedText Strings\\Objects:([^\]]+)\]", s)
    names[iid] = zh.get(match[1], o["Name"]) if match else s
source = "原版 Data/FishPondData" if IS_VANILLA else "模组运行时 Data/FishPondData"
for r in rules:
    r["_source"] = source
out = dict(
    rules=rules,
    objects=objects,
    names=names,
    patches=[],
    profile=PROFILE,
    provenance=provenance(),
)
(W / "pond-extracted.json").write_text(
    json.dumps(out, ensure_ascii=False, indent=2), "utf8"
)
print("Verified profile", PROFILE, "pond rules", len(rules))
