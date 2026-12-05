"""Explicit native processing-rule providers and BigCraftable creators.

Rule providers use the current scoped cooking patches. Machine creation also
reads the declared base capture's BigCraftable definitions, since the cooking
package contains only its cooking-related patch subset. Existing native rules
and machines remain vanilla; edits never claim their creation. IDs, not names
or namespaces, join the effective records to manifest-backed definitions.
"""

import re
from functools import lru_cache
from pathlib import Path

from .content_ownership import CREATOR_PACKS
from .source_json import read_source_json


def rule_owners(sources):
    """Return added (bare machine ID, rule ID) -> content-provider sets."""
    owners = {}
    native_rules = {
        key.removeprefix("(BC)"): {
            rule["Id"] for rule in value.get("OutputRules") or []
        }
        for key, value in sources["vanilla"].get("Data/Machines", {}).items()
    }
    native_rules["Mill"] = {"Default_Wheat", "Default_Rice", "Default_Beet"}
    for mod in sources["mods"] if sources["profile"] != "vanilla" else []:
        pack = CREATOR_PACKS.get(mod["modId"].casefold())
        if pack is None:
            continue
        for change in (
            mod["data"].get("Changes", []) if isinstance(mod["data"], dict) else []
        ):
            target = str(change.get("Target", "")).replace("\\", "/")
            field = change.get("TargetField") or []
            values = change.get("Entries") or {}
            rules = []
            if (
                target == "Data/Machines"
                and len(field) == 2
                and field[1] == "OutputRules"
            ):
                rules = [
                    (field[0], value.get("Id", key))
                    for key, value in values.items()
                    if isinstance(value, dict)
                ]
            elif target == "Data/Machines" and not field:
                for machine, value in values.items():
                    if not isinstance(value, dict):
                        continue
                    outputs = value.get("OutputRules") or []
                    rules.extend(
                        (machine, row.get("Id", key))
                        for key, row in (
                            outputs.items()
                            if isinstance(outputs, dict)
                            else ((row.get("Id"), row) for row in outputs)
                        )
                        if isinstance(row, dict)
                    )
            elif target == "Data/Buildings" and field == ["Mill", "ItemConversions"]:
                rules = [
                    ("Mill", value.get("Id", key))
                    for key, value in values.items()
                    if isinstance(value, dict)
                ]
            for machine, rule in rules:
                machine = str(machine).removeprefix("(BC)")
                if rule not in native_rules.get(machine, set()):
                    owners.setdefault((machine, rule), set()).add(pack)
    return owners


def _creation_entries(mods):
    for mod in mods:
        pack = CREATOR_PACKS.get(mod["modId"].casefold())
        if pack is None or not isinstance(mod["data"], dict):
            continue
        for change in mod["data"].get("Changes", []):
            if (
                change.get("Action") != "EditData"
                or str(change.get("Target", "")).replace("\\", "/")
                != "Data/BigCraftables"
                or change.get("TargetField")
                or not isinstance(change.get("Entries"), dict)
            ):
                continue
            for native, definition in change["Entries"].items():
                if (
                    not isinstance(definition, dict)
                    or not isinstance(definition.get("Name"), str)
                    or type(definition.get("SpriteIndex")) is not int
                ):
                    continue
                native = re.sub(
                    r"\{\{modid\}\}", lambda _: mod["modId"], str(native), flags=re.I
                )
                yield native.removeprefix("(BC)"), pack


@lru_cache(None)
def _base_machine_definitions(source_root):
    root = Path(source_root) / "data_sources/assets"
    manifest = read_source_json(root / "manifest.json")
    files = [
        relative
        for relative in manifest["files"]
        if relative.startswith("mods/") and relative.endswith(".json")
    ]
    manifests = {}
    for relative in files:
        if relative.endswith("/manifest.json"):
            definition = read_source_json(root / relative)
            if isinstance(definition, dict) and isinstance(
                definition.get("UniqueID"), str
            ):
                manifests[relative.rsplit("/", 1)[0]] = definition["UniqueID"]
    mods = []
    for relative in files:
        if "/i18n/" in relative or relative.endswith(
            ("/manifest.json", "/config.json")
        ):
            continue
        path = root / relative
        if "BigCraftables" not in path.read_text("utf-8-sig"):
            continue
        containers = [
            (folder, creator)
            for folder, creator in manifests.items()
            if relative.startswith(folder + "/")
        ]
        if containers:
            _, creator = max(containers, key=lambda value: len(value[0]))
            mods.append(dict(modId=creator, data=read_source_json(path)))
    return tuple(_creation_entries(mods))


def machine_owners(sources):
    """Return effective bare BigCraftable ID -> declared creator, or OTHER.

    Native Name/SpriteIndex fields prove a whole definition; their values do
    not infer identity or ownership. Ambiguous creation claims are rejected.
    """
    current = sources["assets"].get("Data/BigCraftables", {})
    vanilla = sources["vanilla"].get("Data/BigCraftables", {})
    if sources["profile"] == "vanilla":
        return {native: "V" if native in vanilla else "OTHER" for native in current}
    root = sources["sourceRoot"].parent
    claims = {}
    for native, pack in (
        *_base_machine_definitions(str(root.resolve())),
        *_creation_entries(sources["mods"]),
    ):
        if native in current and native not in vanilla:
            claims.setdefault(native, set()).add(pack)
    result = {}
    for native in current:
        if native in vanilla:
            result[native] = "V"
        elif len(claims.get(native, ())) == 1:
            result[native] = next(iter(claims[native]))
        elif len(claims.get(native, ())) > 1:
            raise ValueError("Unresolved native BigCraftable creator claims: " + native)
        else:
            result[native] = "OTHER"
    return result
