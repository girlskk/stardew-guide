"""Current native object creator evidence shared by all generation adapters.

Layer: evidence adaptation. Reads only declared captured JSON patches and their
own manifest UniqueID; passes native definitions to the pure ownership resolver.
No generated catalogue, ID-prefix heuristic or installed Mod scan is used.
"""

from functools import lru_cache
from pathlib import Path

from .content_ownership import declared_owners, object_owners
from .source_json import read_source_json


@lru_cache(None)
def _evidence(source_root):
    base = Path(source_root).resolve()
    base_manifest = read_source_json(base / "manifest.json")
    packages = [
        (
            base,
            [
                path
                for path in base_manifest["files"]
                if path.startswith("mods/") and path.endswith(".json")
            ],
        )
    ]
    definitions = []
    for package, files in packages:
        manifests = {}
        for relative in files:
            if relative.endswith("/manifest.json"):
                definition = read_source_json(package / relative)
                if isinstance(definition, dict) and isinstance(
                    definition.get("UniqueID"), str
                ):
                    manifests[relative.rsplit("/", 1)[0]] = definition["UniqueID"]
        for relative in files:
            if "/i18n/" in relative or relative.endswith(
                ("/manifest.json", "/config.json")
            ):
                continue
            # This is evidence selection, not ownership inference. The actual
            # native Target and complete Entries are validated below.
            path = package / relative
            text = path.read_text("utf-8-sig")
            if "Objects" not in text:
                continue
            raw = read_source_json(path)
            containers = [
                (folder, uid)
                for folder, uid in manifests.items()
                if relative.startswith(folder + "/")
            ]
            if not containers or not isinstance(raw, dict):
                continue
            _, creator = max(containers, key=lambda pair: len(pair[0]))
            for change in raw.get("Changes", []):
                if (
                    isinstance(change, dict)
                    and change.get("Action") == "EditData"
                    and str(change.get("Target", "")).replace("\\", "/")
                    == "Data/Objects"
                    and not change.get("TargetField")
                    and isinstance(change.get("Entries"), dict)
                ):
                    definitions.append((creator, change["Entries"]))
    internal_manifest = read_source_json(base / "mods/ExtraMachineConfig/manifest.json")
    if internal_manifest["UniqueID"] != "selph.ExtraMachineConfig":
        raise ValueError("Current internal object creator evidence required")
    internal = ({"id": "(O)selph.ExtraMachineConfig.Holder", "contentPack": "EMC"},)
    return declared_owners(base_manifest), definitions, internal


def load_object_owners(source_root, objects, vanilla_objects):
    declarations, definitions, internal = _evidence(str(Path(source_root).resolve()))
    return object_owners(objects, vanilla_objects, declarations, definitions, internal)
