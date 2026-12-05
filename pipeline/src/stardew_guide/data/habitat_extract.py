import collections
import json
import re
import sys
from functools import lru_cache
from pathlib import Path

from stardew_guide.data.guide_context import (
    IS_VANILLA,
    MODS_ROOT,
    SOURCE_W,
    read_json,
)

W = Path.cwd()
ROOT = MODS_ROOT


@lru_cache(None)
def read(p):
    try:
        return read_json(p)
    except ValueError:
        # Some installed CP files use JSON5 syntax beyond comments/trailing commas.
        sys.path.insert(0, str(SOURCE_W / ".build/dependencies/pylibs"))
        import json5

        return json5.loads(p.read_text("utf-8-sig"))


manifests = (
    {} if IS_VANILLA else {p.parent: read(p) for p in ROOT.rglob("manifest.json")}
)
for m in manifests.values():
    m["UniqueID"] = m.get("UniqueID", m.get("UniqueId"))


def owner(p):
    return next((q for q in p.parents if q in manifests), None)


uids = {m["UniqueID"].lower() for m in manifests.values()}


def static_ok(when, root):
    config = read(root / "config.json") if (root / "config.json").exists() else {}
    schema = (
        read(root / "content.json").get("ConfigSchema", {})
        if (root / "content.json").exists()
        else {}
    )
    for k, v in when.items():
        key = k.lower().replace(" ", "")
        if key == "hasmod" and str(v).lower() not in uids:
            return False
        if key.startswith("hasmod|contains="):
            yes = any(i.strip().lower() in uids for i in k.split("=", 1)[1].split(","))
            if yes != (str(v).lower() == "true"):
                return False
        if k in config or k in schema:
            cv = config.get(k, schema.get(k, {}).get("Default"))
            if str(cv).lower() not in [x.strip().lower() for x in str(v).split(",")]:
                return False
    return True


included = collections.defaultdict(list)


def visit(f, root, conditions, trail=()):
    if f in trail or not f.exists():
        return
    included[f].append(conditions)
    try:
        changes = read(f).get("Changes", [])
    except ValueError:
        # Ignore malformed unrelated includes; relevant fishing files are read strictly below.
        return
    for c in changes:
        if c.get("Action") != "Include" or not static_ok(c.get("When", {}), root):
            continue
        for part in c.get("FromFile", "").split(","):
            path = root / part.strip()
            if "{{" not in str(path):
                visit(path, root, {**conditions, **c.get("When", {})}, (*trail, f))


for root in manifests:
    if (root / "content.json").exists():
        visit(root / "content.json", root, {})
patches = []
for f in [] if IS_VANILLA else ROOT.rglob("*.json"):
    if "i18n" in f.parts:
        continue
    s = f.read_text("utf-8-sig")
    if not re.search(r"Data[/\\]+Fish\b", s):
        continue
    root = owner(f)
    if root is None or f not in included:
        continue
    uid = manifests[root]["UniqueID"]
    d = read(f)
    for c in d.get("Changes", []):
        target = c.get("Target", "").replace("\\", "/").lower()
        # Final Locations already comes from the verified asset profile. Only retain
        # Fish's conditional variants here; never recreate CP's location merge.
        if target != "data/fish" or c.get("Action") != "EditData":
            continue
        if f not in included or not static_ok(c.get("When", {}), root):
            continue
        c = json.loads(json.dumps(c).replace("{{ModID}}", uid))
        c["When"] = {**included[f][0], **c.get("When", {})}
        patches.append(dict(c, source=str(f), root=str(root), modid=uid))
if __name__ == "__main__":
    (W / "habitat-patches.json").write_text(
        json.dumps(patches, ensure_ascii=False, indent=2), "utf8"
    )
    for c in patches:
        print(
            Path(c["source"]).relative_to(ROOT),
            c["Target"],
            str(c.get("When", {})),
            "TargetField=" + str(c.get("TargetField", "")),
            "entries=" + str(list(c.get("Entries", {})))[:180],
            "fields=" + str(list(c.get("Fields", {})))[:180],
        )
