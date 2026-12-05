"""Finite same-version map connections and vanilla quest evidence; no save reads.

Map bindings come from captured native Location/CreateOnLoad IDs and CP Load
targets. Retain only fishing locations and maps with an edge into that scope;
conditional source variants stay distinct, never treated as always accessible.
"""

import argparse
import json
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(
    0, str(Path(__file__).resolve().parents[2] / ".build/dependencies/pylibs")
)
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))

from stardew_guide.data.public_assets import read_asset, read_manifest
from stardew_guide.data.source_json import read_source_json

WORK = Path(__file__).resolve().parents[2]


SPECIAL_ORDER_ASSETS = (
    (
        "asset.game:Data/SpecialOrders",
        "Data/SpecialOrders",
        "vanilla-special-orders.json",
    ),
    (
        "asset.game:Strings/SpecialOrderStrings",
        "Strings/SpecialOrderStrings",
        "vanilla-special-order-strings.json",
    ),
    (
        "asset.game:Strings/SpecialOrderStrings.zh-CN",
        "Strings/SpecialOrderStrings.zh-CN",
        "vanilla-special-order-strings.zh-CN.json",
    ),
)


def native_text_assets(game, assets):
    """Read explicit string dictionaries without retaining unrelated content."""
    from pythonnet import load

    load("coreclr")
    import clr

    sys.path.append(str(game))
    clr.AddReference(str(game / "MonoGame.Framework.dll"))
    from Microsoft.Xna.Framework import GameServiceContainer
    from Microsoft.Xna.Framework.Content import ContentManager
    from System import Object
    from System.Diagnostics import FileVersionInfo

    version = str(
        FileVersionInfo.GetVersionInfo(str(game / "Stardew Valley.dll")).FileVersion
    )
    if version != "1.6.15.24356":
        raise ValueError("Same-version native text evidence required")
    content = ContentManager(GameServiceContainer(), str(game / "Content"))
    try:
        return {
            asset: {
                str(pair.Key): str(pair.Value) for pair in content.Load[Object](asset)
            }
            for asset in assets
        }
    finally:
        content.Dispose()


def _capture_destination(destination):
    destination = Path(destination).resolve()
    if (
        destination.parent != (WORK / ".build/source-capture").resolve()
        or destination.name != "entity-context"
    ):
        raise ValueError(
            "Detail evidence capture requires .build/source-capture/entity-context staging"
        )
    return destination


def capture_item_exchange_dialogue(game, destination):
    """Retain only six native item-acceptance keys in English and Chinese."""
    destination = _capture_destination(destination)
    npcs = ("Kent", "Gus", "Sandy", "George", "Wizard", "Willy")
    locales = ("en", "zh-CN")
    assets = tuple(
        "Characters/Dialogue/" + npc + (".zh-CN" if locale == "zh-CN" else "")
        for npc in npcs
        for locale in locales
    )
    dictionaries = native_text_assets(game, assets)
    records = []
    for npc in npcs:
        for locale in locales:
            asset = (
                "Characters/Dialogue/" + npc + (".zh-CN" if locale == "zh-CN" else "")
            )
            for item_id in range(864, 870):
                key = "accept_" + str(item_id)
                if key in dictionaries[asset]:
                    records.append(
                        dict(
                            npcId=npc,
                            asset=asset,
                            locale=locale,
                            key=key,
                            text=dictionaries[asset][key],
                        )
                    )
    manifest_path = destination / "manifest.json"
    manifest = json.loads(manifest_path.read_bytes())
    if (
        destination.parent != (WORK / ".build/source-capture").resolve()
        or destination.name != "entity-context"
        or manifest.get("schemaVersion") != 1
        or manifest.get("packageId") != destination.name
        or manifest.get("gameVersion") != "1.6.15.24356"
    ):
        raise ValueError("Current explicit detail evidence package required")
    payload = dict(
        schemaVersion=1, gameVersion=manifest["gameVersion"], records=records
    )
    filename, identity = (
        "vanilla-item-exchange-dialogue.json",
        "detail.content.vanilla-item-exchange-dialogue",
    )
    (destination / filename).write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n", "utf8"
    )
    manifest["entries"] = [
        entry for entry in manifest["entries"] if entry["id"] != identity
    ] + [
        dict(
            id=identity,
            path=filename,
            profiles=["vanilla"],
            consumer="pipeline/src/stardew_guide/data/item_details.py",
            unit=None,
        )
    ]
    manifest["scope"] = (
        "Current already-catalogued fishing locations and incoming "
        "static map links; conditional CP sources retained; "
        "no save or runtime progress. Vanilla quest and special-order "
        "definitions/strings and six native item-exchange "
        "dialogue keys only; item contexts are consumed only for "
        "existing entities, not a task or NPC directory."
    )
    manifest["itemExchangeDialogueCapturedAt"] = datetime.now(timezone.utc).isoformat()
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", "utf8"
    )
    return dict(records=len(records), keys=sorted({row["key"] for row in records}))


def capture_event_item_context(game, destination, ilspy, stage):
    """Retain native Beach event13 and the three reviewed item-context members."""
    destination = _capture_destination(destination)
    assets = ("Data/Events/Beach", "Data/Events/Beach.zh-CN")
    dictionaries = native_text_assets(game, assets)
    records = []
    for asset, locale in zip(assets, ("en", "zh-CN")):
        selected = [
            (key, script)
            for key, script in dictionaries[asset].items()
            if key.split("/", 1)[0] == "13"
        ]
        if len(selected) != 1 or "/playerControl haleyBeach/" not in selected[0][1]:
            raise ValueError(
                "Current native Beach event13 item-context command required"
            )
        key, script = selected[0]
        records.append(
            dict(asset=asset, locale=locale, eventId="13", eventKey=key, script=script)
        )
    if (
        not ilspy.is_file()
        or not stage.is_relative_to(
            (WORK / ".build/detail-completeness/capture").resolve()
        )
        or stage.exists()
    ):
        raise ValueError(
            "Explicit ILSpy tool and fresh same-batch event capture directory required"
        )
    subprocess.run(
        [
            "dotnet",
            str(ilspy),
            "-t",
            "StardewValley.Event",
            str(game / "Stardew Valley.dll"),
            "-o",
            str(stage),
        ],
        capture_output=True,
        check=True,
    )
    lines = (stage / "StardewValley.Event.decompiled.cs").read_text("utf8").splitlines()
    parts = []
    for name, owner in (
        ("setUpPlayerControlSequence", "StardewValley.Event"),
        ("receiveActionPress", "StardewValley.Event"),
        ("AddObject", "StardewValley.Event.DefaultCommands"),
    ):
        begin = next(
            i
            for i, line in enumerate(lines)
            if re.match(r"\s*public ", line) and re.search(r"\b" + name + r"\(", line)
        )
        indent = re.match(r"\s*", lines[begin])[0]
        end = next(i for i in range(begin + 1, len(lines)) if lines[i] == indent + "}")
        parts.append(
            "// " + owner + "." + name + "\n" + "\n".join(lines[begin : end + 1])
        )
    manifest_path = destination / "manifest.json"
    manifest = json.loads(manifest_path.read_bytes())
    if (
        destination.parent != (WORK / ".build/source-capture").resolve()
        or destination.name != "entity-context"
        or manifest.get("schemaVersion") != 1
        or manifest.get("packageId") != destination.name
        or manifest.get("gameVersion") != "1.6.15.24356"
    ):
        raise ValueError("Current explicit detail evidence package required")
    filename, identity = (
        "vanilla-event-item-context.json",
        "detail.content.vanilla-event-item-context",
    )
    payload = dict(
        schemaVersion=1, gameVersion=manifest["gameVersion"], records=records
    )
    (destination / filename).write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n", "utf8"
    )
    # Captures stay in explicit staging. Import the registered native ID after
    # reviewing the complete members; normal reads never consult staging.
    (destination / "Event.ItemContext.cs").write_text(
        "// Exact native Stardew Valley 1.6.15.24356 members; official ILSpyCmd 8.2.0.7535.\n"
        + "\n\n".join(parts)
        + "\n",
        "utf8",
    )
    semantic_id = "game.event-item-context"
    manifest["entries"] = [
        entry for entry in manifest["entries"] if entry["id"] != semantic_id
    ] + [
        dict(
            id=semantic_id,
            path="Event.ItemContext.cs",
            format="csharp-source",
            consumer="pipeline/src/stardew_guide/data/item_details.py",
        )
    ]
    manifest["entries"] = [
        entry for entry in manifest["entries"] if entry["id"] != identity
    ] + [
        dict(
            id=identity,
            path=filename,
            profiles=["vanilla"],
            consumer="pipeline/src/stardew_guide/data/item_details.py",
            unit=None,
        )
    ]
    manifest["scope"] = (
        "Current already-catalogued fishing locations and incoming "
        "static map links; conditional CP sources retained; "
        "no save or runtime progress. Vanilla quest and special-order "
        "definitions/strings, six native item-exchange "
        "dialogue keys and Beach event13 only; item contexts are "
        "consumed only for existing entities, not a task, NPC or event "
        "directory."
    )
    manifest["eventItemContextCapturedAt"] = datetime.now(timezone.utc).isoformat()
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", "utf8"
    )
    return dict(records=len(records), members=3)


def capture_special_orders(game, destination, stage):
    """Append three raw vanilla assets for existing native quest-item details."""
    destination = _capture_destination(destination)
    from unpack_assets import collect_assets

    manifest_path = destination / "manifest.json"
    manifest = json.loads(manifest_path.read_bytes())
    if (
        destination.parent != (WORK / ".build/source-capture").resolve()
        or destination.name != "entity-context"
        or manifest.get("schemaVersion") != 1
        or manifest.get("packageId") != destination.name
        or manifest.get("gameVersion") != "1.6.15.24356"
    ):
        raise ValueError("Current explicit detail evidence package required")
    if (
        not stage.is_relative_to(
            (WORK / ".build/detail-completeness/capture").resolve()
        )
        or stage.exists()
    ):
        raise ValueError(
            "Explicit fresh same-batch special-order capture directory required"
        )
    collect_assets(game, stage, tuple(asset for _, asset, _ in SPECIAL_ORDER_ASSETS))
    from System.Diagnostics import FileVersionInfo

    if (
        str(
            FileVersionInfo.GetVersionInfo(str(game / "Stardew Valley.dll")).FileVersion
        )
        != manifest["gameVersion"]
    ):
        raise ValueError("Same-version native special-order evidence required")
    records = {}
    for identity, asset, filename in SPECIAL_ORDER_ASSETS:
        value = json.loads((stage / (asset.replace("/", "_") + ".json")).read_bytes())
        if not isinstance(value, dict):
            raise ValueError("Native special-order dictionary required: " + asset)
        records[identity] = value
    for identity, _, filename in SPECIAL_ORDER_ASSETS:
        (destination / filename).write_text(
            json.dumps(records[identity], ensure_ascii=False, indent=2) + "\n", "utf8"
        )
    identities = {identity for identity, _, _ in SPECIAL_ORDER_ASSETS}
    manifest["entries"] = [
        entry for entry in manifest["entries"] if entry["id"] not in identities
    ] + [
        dict(
            id=identity,
            path=filename,
            profiles=["vanilla"],
            consumer="pipeline/src/stardew_guide/data/item_details.py",
            unit=None,
        )
        for identity, _, filename in SPECIAL_ORDER_ASSETS
    ]
    manifest["scope"] = (
        "Current already-catalogued fishing locations and incoming "
        "static map links; conditional CP sources retained; "
        "no save or runtime progress. Vanilla quest and special-order definitions/strings only; "
        "special orders are consumed only for existing native quest items, not a task directory."
    )
    manifest["specialOrdersCapturedAt"] = datetime.now(timezone.utc).isoformat()
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", "utf8"
    )
    return {identity: len(records[identity]) for identity, _, _ in SPECIAL_ORDER_ASSETS}


def event_transitions(source, file_manifest, location_ids):
    """Keep only authored event map switches into already catalogued sites."""
    result = []
    for relative in file_manifest:
        if not relative.startswith("mods/") or not relative.endswith(".json"):
            continue
        raw = (source / relative).read_bytes()
        text = raw.decode(
            "utf-16" if raw.startswith((b"\xff\xfe", b"\xfe\xff")) else "utf-8-sig"
        )
        relevant = [
            identity
            for identity in location_ids
            if "changeLocation " + identity in text
        ]
        if not relevant:
            continue
        document = read_source_json(source / relative)
        if not isinstance(document, dict):
            continue
        for index, change in enumerate(document.get("Changes") or []):
            if not isinstance(change, dict) or not str(
                change.get("Target", "")
            ).lower().startswith("data/events/"):
                continue
            for key, script in (change.get("Entries") or {}).items():
                if not isinstance(script, str):
                    continue
                for identity in relevant:
                    if re.search(
                        r"(?:^|/)changeLocation " + re.escape(identity) + r"(?:/|$)",
                        script,
                    ):
                        result.append(
                            dict(
                                locationId=identity,
                                source=relative
                                + "#Changes/"
                                + str(index)
                                + "/Entries/"
                                + key,
                                eventKey=key,
                                eventLocationId=change["Target"][len("Data/Events/") :],
                                when=change.get("When") or {},
                            )
                        )
    return result


def capture_exclusions(errors, locations, scoped):
    assets = {
        identity: row["CreateOnLoad"]["MapPath"].replace("\\", "/")
        for records in locations.values()
        for identity, row in records.items()
        if identity in set().union(*scoped.values())
        and row.get("CreateOnLoad")
        and row["CreateOnLoad"].get("MapPath")
    }
    result = []
    for error in errors:
        affected = [
            identity
            for identity, asset in assets.items()
            if asset in error.get("mapTargets", [])
        ]
        if error.get("inFishingScope"):
            affected.append(error["locationId"])
        result.append(
            dict(
                source=error["source"],
                scope="current fishing-site map access only",
                affectedFishingLocationIds=sorted(set(affected)),
                reason=(
                    "Unresolved dynamic spouse-patio exit on a non-fishing interior; "
                    "no current fishing site uses this exit."
                    if "rawWarp" in error
                    else "Malformed authored file; its declared map targets do not match "
                    "any current fishing-site map asset."
                ),
                mapAssets=error.get("mapTargets", []),
                locationId=error.get("locationId"),
            )
        )
    return result


def capture(game, accepted, destination, ilspy):
    destination = _capture_destination(destination)
    source = WORK / "data_sources/assets"
    captured = read_manifest(source)
    from pythonnet import load

    load("coreclr")
    import clr

    sys.path.append(str(game))
    for assembly in ("MonoGame.Framework", "xTile"):
        clr.AddReference(str(game / (assembly + ".dll")))
    from Microsoft.Xna.Framework import GameServiceContainer
    from Microsoft.Xna.Framework.Content import ContentManager
    from System import Object
    from System.Diagnostics import FileVersionInfo
    from xTile.Format import FormatManager

    version = str(
        FileVersionInfo.GetVersionInfo(str(game / "Stardew Valley.dll")).FileVersion
    )
    if version != "1.6.15.24356":
        raise ValueError("Same-version native detail evidence required")
    content = ContentManager(GameServiceContainer(), str(game / "Content"))
    locations = {
        profile: read_asset(source, "Data/Locations", content=profile == "modded")
        for profile in ("vanilla", "modded")
    }
    # Farm is a native game-created location; it has no CreateOnLoad record.
    for values in locations.values():
        values["Farm"] = dict(CreateOnLoad=dict(MapPath="Maps/Farm"))
    scoped = {
        profile: {
            row["locationId"]
            for row in json.loads(
                (accepted / profile / "work/fishing-sites-data.json").read_bytes()
            )["sites"]
        }
        for profile in ("vanilla", "modded")
    }
    loads, errors, edits, farm_bindings = {}, [], [], []
    for relative in captured["files"]:
        if not relative.startswith("mods/") or not relative.endswith(".json"):
            continue
        raw_bytes = (source / relative).read_bytes()
        raw_text = raw_bytes.decode(
            "utf-16"
            if raw_bytes.startswith((b"\xff\xfe", b"\xfe\xff"))
            else "utf-8-sig"
        )
        if not re.search(
            r'"Action"\s*:\s*"(?:Load|EditMap)"', raw_text
        ) or not re.search(r'"Target"\s*:\s*"Maps[\\/]', raw_text):
            continue
        try:
            document = read_source_json(source / relative)
        except ValueError as error:
            targets = re.findall(r'"Target"\s*:\s*"(Maps[^"\r\n]+)"', raw_text)
            errors.append(
                dict(
                    source=relative, reason=str(error), mapTargets=sorted(set(targets))
                )
            )
            continue
        if not isinstance(document, dict):
            continue
        for index, location in enumerate(document.get("CustomLocations") or []):
            identity, filename = location["Name"], location["FromMapFile"]
            parent = (source / relative).parent
            while parent != source and not (parent / "manifest.json").is_file():
                parent = parent.parent
            mod_relative = parent.relative_to(source / "mods")
            file = game / "Mods" / mod_relative / filename
            if not file.is_file():
                raise FileNotFoundError(file)
            loads.setdefault(("Maps/" + identity).casefold(), []).append(
                dict(
                    file=file,
                    source="mods/"
                    + mod_relative.as_posix()
                    + "/"
                    + filename.replace("\\", "/"),
                    when=location.get("When") or {},
                    patchRef=relative + "#CustomLocations/" + str(index),
                )
            )
        for index, change in enumerate(document.get("Changes") or []):
            if (
                isinstance(change, dict)
                and change.get("Action") == "EditData"
                and str(change.get("Target", "")).casefold() == "data/additionalfarms"
            ):
                for rule_id, farm in (change.get("Entries") or {}).items():
                    if (
                        isinstance(farm, dict)
                        and isinstance(farm.get("ID"), str)
                        and isinstance(farm.get("MapName"), str)
                    ):
                        farm_bindings.append(
                            dict(
                                locationId="Farm",
                                farmTypeId=farm["ID"],
                                mapAsset="Maps/" + farm["MapName"],
                                source=relative
                                + "#Changes/"
                                + str(index)
                                + "/Entries/"
                                + rule_id,
                            )
                        )
            if not isinstance(change, dict) or change.get("Action") not in (
                "Load",
                "EditMap",
            ):
                continue
            for target in str(change.get("Target", "")).replace("\\", "/").split(","):
                target = target.strip()
                if not target.startswith("Maps/") or "{{" in target:
                    continue
                if change["Action"] == "EditMap":
                    warps = change.get("AddWarps") or []
                    properties = change.get("MapProperties") or {}
                    actions = [
                        value
                        for tile in change.get("MapTiles") or []
                        for key, value in (tile.get("SetProperties") or {}).items()
                        if key in ("Action", "TouchAction") and isinstance(value, str)
                    ]
                    patch_file = None
                    filename = change.get("FromFile")
                    if (
                        isinstance(filename, str)
                        and "{{" not in filename
                        and not change.get("FromArea")
                        and filename.lower().endswith((".tmx", ".tbin"))
                    ):
                        parent = (source / relative).parent
                        while (
                            parent != source
                            and not (parent / "manifest.json").is_file()
                        ):
                            parent = parent.parent
                        patch_file = (
                            game
                            / "Mods"
                            / parent.relative_to(source / "mods")
                            / filename
                        )
                        if not patch_file.is_file():
                            raise FileNotFoundError(patch_file)
                    if (
                        warps
                        or properties.get("Warp")
                        or actions
                        or patch_file is not None
                    ):
                        edits.append(
                            dict(
                                asset=target,
                                warps=list(warps),
                                properties={
                                    key: value
                                    for key, value in properties.items()
                                    if key in ("Warp", "Doors")
                                },
                                actions=actions,
                                file=patch_file,
                                source=relative,
                                patchRef=relative + "#Changes/" + str(index),
                                when=change.get("When") or {},
                            )
                        )
                    continue
                template = str(change.get("FromFile", ""))
                filename = re.sub(
                    r"\{\{targetWithoutPath\}\}",
                    target.rsplit("/", 1)[-1],
                    template,
                    flags=re.I,
                )
                if "{{" in filename or not filename.lower().endswith((".tmx", ".tbin")):
                    continue
                parent = (source / relative).parent
                while parent != source and not (parent / "manifest.json").is_file():
                    parent = parent.parent
                if parent == source:
                    raise ValueError(
                        "CP map needs its declared package root: " + relative
                    )
                mod_relative = parent.relative_to(source / "mods")
                original_manifest = read_source_json(parent / "manifest.json")
                current_manifest = read_source_json(
                    game / "Mods" / mod_relative / "manifest.json"
                )
                if (original_manifest["UniqueID"], original_manifest["Version"]) != (
                    current_manifest["UniqueID"],
                    current_manifest["Version"],
                ):
                    raise ValueError(
                        "Map mod version differs from current source snapshot: "
                        + str(mod_relative)
                    )
                file = game / "Mods" / mod_relative / filename
                if not file.is_file():
                    raise FileNotFoundError(file)
                loads.setdefault(target.casefold(), []).append(
                    dict(
                        file=file,
                        source="mods/"
                        + mod_relative.as_posix()
                        + "/"
                        + filename.replace("\\", "/"),
                        when=change.get("When") or {},
                        patchRef=relative + "#Changes/" + str(index),
                    )
                )

    def properties_and_actions(file=None, asset=None):
        if file is not None and file.suffix.lower() == ".tmx":
            xml = ET.parse(file).getroot()
            props = {
                node.attrib["name"]: node.attrib.get("value", node.text or "")
                for node in xml.findall("./properties/property")
                if node.attrib.get("name") in ("Warp", "Doors")
            }
            actions = [
                node.attrib.get("value", node.text or "")
                for node in xml.findall(".//property")
                if node.attrib.get("name") in ("Action", "TouchAction")
            ]
            return props, sorted(set(actions))
        map_value = (
            FormatManager.Instance.LoadMap(str(file))
            if file is not None
            else content.Load[Object](asset)
        )
        props = {
            str(entry.Key): str(entry.Value)
            for entry in map_value.Properties
            if str(entry.Key) in ("Warp", "Doors")
        }
        actions = set()
        for layer in map_value.Layers:
            for x in range(layer.LayerWidth):
                for y in range(layer.LayerHeight):
                    tile = layer.Tiles[x, y]
                    if tile is None:
                        continue
                    for entry in tile.Properties:
                        if str(entry.Key) in ("Action", "TouchAction"):
                            actions.add(str(entry.Value))
        return props, sorted(actions)

    def edges_from(props, actions):
        edges = []
        warp = props.get("Warp", "").split()
        if len(warp) % 5:
            raise ValueError("Native Warp property needs five-token records")
        for offset in range(0, len(warp), 5):
            if int(warp[offset]) <= -10 or int(warp[offset + 1]) <= -10:
                continue
            edges.append(dict(destinationId=warp[offset + 2], kind="warp"))
        for action in actions:
            parts = action.split()
            if len(parts) >= 4 and parts[0] in ("Warp", "MagicWarp", "LockedDoorWarp"):
                if parts[1].lstrip("-").isdigit() and parts[2].lstrip("-").isdigit():
                    edges.append(dict(destinationId=parts[3], kind="action"))
                elif parts[2].lstrip("-").isdigit() and parts[3].lstrip("-").isdigit():
                    edges.append(dict(destinationId=parts[1], kind="action"))
            elif (
                len(parts) >= 4
                and parts[0] == "LoadMap"
                and parts[2].lstrip("-").isdigit()
                and parts[3].lstrip("-").isdigit()
            ):
                edges.append(dict(destinationId=parts[1], kind="action"))
        return list(
            {(entry["destinationId"], entry["kind"]): entry for entry in edges}.values()
        )

    rows = []
    for profile in ("vanilla", "modded"):
        bindings = [
            (identity, location["CreateOnLoad"]["MapPath"].replace("\\", "/"), {})
            for identity, location in locations[profile].items()
            if location.get("CreateOnLoad") and location["CreateOnLoad"].get("MapPath")
        ]
        if profile == "modded":
            bindings.extend(
                (row["locationId"], row["mapAsset"], {"FarmType": row["farmTypeId"]})
                for row in farm_bindings
            )
        for identity, asset, binding_when in bindings:
            candidates = loads.get(asset.casefold(), []) if profile == "modded" else []
            if not candidates and (game / "Content" / (asset + ".xnb")).is_file():
                candidates = [
                    dict(
                        file=None,
                        source=asset,
                        when={},
                        patchRef="Data/Locations#" + identity + "/CreateOnLoad",
                    )
                ]
            for candidate in candidates:
                try:
                    props, actions = properties_and_actions(candidate["file"], asset)
                except Exception as error:
                    errors.append(
                        dict(
                            profile=profile,
                            locationId=identity,
                            source=candidate["source"],
                            reason=str(error),
                        )
                    )
                    continue
                edges = edges_from(props, actions)
                if identity not in scoped[profile] and not any(
                    edge["destinationId"] in scoped[profile] for edge in edges
                ):
                    continue
                rows.append(
                    dict(
                        id=json.dumps(
                            [profile, identity, candidate["source"], candidate["when"]],
                            ensure_ascii=False,
                            sort_keys=True,
                        ),
                        profile=profile,
                        locationId=identity,
                        mapAsset=asset,
                        source=candidate["source"],
                        patchRef=candidate["patchRef"],
                        when={**binding_when, **candidate["when"]},
                        properties=props,
                        actions=actions,
                        edges=edges,
                    )
                )
            if profile == "modded":
                for edit in (
                    value
                    for value in edits
                    if value["asset"].casefold() == asset.casefold()
                ):
                    props = {**edit["properties"]}
                    props["Warp"] = " ".join(
                        [props.get("Warp") or "", *edit["warps"]]
                    ).strip()
                    if "{{" in props["Warp"]:
                        errors.append(
                            dict(
                                source=edit["patchRef"],
                                locationId=identity,
                                inFishingScope=identity in scoped[profile],
                                reason="Dynamic map Warp token is not an unconditional connection",
                                rawWarp=props["Warp"],
                            )
                        )
                        continue
                    try:
                        actions = list(edit["actions"])
                        if edit["file"] is not None:
                            _, patch_actions = properties_and_actions(edit["file"])
                            actions.extend(patch_actions)
                        edges = edges_from(props, actions)
                    except ValueError as error:
                        raise ValueError(
                            edit["patchRef"] + ": " + repr(props)
                        ) from error
                    if identity not in scoped[profile] and not any(
                        edge["destinationId"] in scoped[profile] for edge in edges
                    ):
                        continue
                    rows.append(
                        dict(
                            id=json.dumps(
                                [profile, identity, edit["patchRef"]],
                                ensure_ascii=False,
                            ),
                            profile=profile,
                            locationId=identity,
                            mapAsset=asset,
                            source=edit["source"],
                            patchRef=edit["patchRef"],
                            when={**binding_when, **edit["when"]},
                            properties=props,
                            actions=sorted(set(actions)),
                            edges=edges,
                        )
                    )
    quests = content.Load[Object]("Data/Quests")
    quest_data = {str(pair.Key): str(pair.Value) for pair in quests}
    localized_quests = content.Load[Object]("Data/Quests.zh-CN")
    localized_quest_data = {str(pair.Key): str(pair.Value) for pair in localized_quests}
    content.Dispose()
    semantic = []
    selected = {
        "BusStop": ("checkAction", "answerDialogue"),
        "BoatTunnel": ("checkAction", "answerDialogue"),
        "Submarine": ("checkAction", "answerDialogueAction", "canFishHere"),
    }
    if not ilspy.is_file():
        raise FileNotFoundError("Explicit official ILSpyCmd tool required")
    stage = WORK / ".build/detail-completeness/capture/location-access"
    for short, members in selected.items():
        typename = "StardewValley.Locations." + short
        subprocess.run(
            [
                "dotnet",
                str(ilspy),
                "-t",
                typename,
                str(game / "Stardew Valley.dll"),
                "-o",
                str(stage),
            ],
            capture_output=True,
            check=True,
        )
        lines = (stage / (typename + ".decompiled.cs")).read_text("utf8").splitlines()
        if short in ("BoatTunnel", "BusStop"):
            semantic.append(
                "// "
                + typename
                + "\n"
                + next(line for line in lines if "public int TicketPrice" in line)
            )
        for member in members:
            begin = next(
                i
                for i, line in enumerate(lines)
                if re.match(r"\s*(?:public|private|protected|internal) ", line)
                and re.search(r"\b" + member + r"\(", line)
            )
            indent = re.match(r"\s*", lines[begin])[0]
            end = next(
                i for i in range(begin + 1, len(lines)) if lines[i] == indent + "}"
            )
            semantic.append(
                "// "
                + typename
                + "."
                + member
                + "\n"
                + "\n".join(lines[begin : end + 1])
            )
    sns_assembly = (
        game / "Mods/Sword & Sorcery/[SMAPI] Sword & Sorcery/SwordAndSorcerySMAPI.dll"
    )
    if str(FileVersionInfo.GetVersionInfo(str(sns_assembly)).FileVersion) != "2.3.9.0":
        raise ValueError("Current declared SnS source version required")
    sns_type = "SwordAndSorcerySMAPI.Framework.Abilities.Spells"
    subprocess.run(
        ["dotnet", str(ilspy), "-t", sns_type, str(sns_assembly), "-o", str(stage)],
        capture_output=True,
        check=True,
    )
    sns_lines = (stage / (sns_type + ".decompiled.cs")).read_text("utf8").splitlines()
    start = next(
        i
        for i, line in enumerate(sns_lines)
        if re.match(r"\s*public .*\bPocketDimension\(", line)
    )
    end = next(i for i in range(start + 1, len(sns_lines)) if sns_lines[i] == "\t}")
    pocket = (
        "// Exact SnS 2.3.9.0 native PocketDimension member; official ILSpyCmd 8.2.0.7535.\n"
        + "\n".join(sns_lines[start : end + 1])
        + "\n"
    )
    destination.mkdir(exist_ok=True)
    transitions = event_transitions(source, captured["files"], scoped["modded"])
    (destination / "map-connections.json").write_text(
        json.dumps(
            dict(
                schemaVersion=1,
                maps=rows,
                farmBindings=farm_bindings,
                events=transitions,
                errors=errors,
            ),
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        "utf8",
    )
    (destination / "vanilla-quests.json").write_text(
        json.dumps(quest_data, ensure_ascii=False, indent=2) + "\n", "utf8"
    )
    (destination / "vanilla-quests.zh-CN.json").write_text(
        json.dumps(localized_quest_data, ensure_ascii=False, indent=2) + "\n", "utf8"
    )
    (destination / "native-location-access.cs").write_text(
        "// Exact native same-version access members; official ILSpyCmd 8.2.0.7535.\n"
        + "\n\n".join(semantic)
        + "\n",
        "utf8",
    )
    (destination / "sns-pocket-dimension.cs").write_text(pocket, "utf8")
    manifest = dict(
        schemaVersion=1,
        packageId=destination.name,
        capturedAt=datetime.now(timezone.utc).isoformat(),
        gameVersion=version,
        contentVersions={"SNS": "2.3.9.0"},
        scope="Current already-catalogued fishing locations and incoming "
        "static map links; conditional CP sources retained; no save or "
        "runtime progress. Vanilla quest definitions only.",
        captureExclusions=capture_exclusions(errors, locations, scoped),
        entries=[
            dict(
                id="detail.content.map-connections",
                path="map-connections.json",
                profiles=["vanilla", "modded"],
                consumer="pipeline/src/stardew_guide/data/fishing_access.py",
                unit=None,
            ),
            dict(
                id="asset.game:Data/Quests",
                path="vanilla-quests.json",
                profiles=["vanilla"],
                consumer="pipeline/src/stardew_guide/data/item_details.py",
                unit=None,
            ),
            dict(
                id="asset.game:Data/Quests.zh-CN",
                path="vanilla-quests.zh-CN.json",
                profiles=["vanilla"],
                consumer="pipeline/src/stardew_guide/data/item_details.py",
                unit=None,
            ),
            dict(
                id="detail.content.native-location-access",
                path="native-location-access.cs",
                profiles=["vanilla", "modded"],
                consumer="pipeline/src/stardew_guide/data/fishing_access.py",
                unit=None,
            ),
            dict(
                id="detail.content.sns-pocket-dimension",
                path="sns-pocket-dimension.cs",
                profiles=["modded"],
                consumer="pipeline/src/stardew_guide/data/fishing_access.py",
                unit=None,
            ),
        ],
    )
    (destination / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", "utf8"
    )
    special_order_counts = capture_special_orders(
        game,
        destination,
        (
            WORK
            / ".build/detail-completeness/capture"
            / (
                "special-orders-"
                + datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S%f")
            )
        ).resolve(),
    )
    exchange = capture_item_exchange_dialogue(game, destination)
    event_context = capture_event_item_context(
        game,
        destination,
        ilspy,
        (
            WORK
            / ".build/detail-completeness/capture"
            / ("event-items-" + datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S%f"))
        ).resolve(),
    )
    return dict(
        maps=len(rows),
        vanillaQuests=len(quest_data),
        specialOrderAssets=special_order_counts,
        itemExchangeDialogue=exchange,
        eventItemContext=event_context,
        errors=errors,
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--game-root", type=Path, required=True)
    parser.add_argument("--accepted-build", type=Path, required=True)
    parser.add_argument(
        "--package",
        type=Path,
        required=True,
        help="Explicit .build/source-capture/entity-context staging",
    )
    parser.add_argument("--ilspy-tool", type=Path, required=True)
    args = parser.parse_args()
    print(
        json.dumps(
            capture(
                args.game_root.resolve(),
                args.accepted_build.resolve(),
                args.package.resolve(),
                args.ilspy_tool.resolve(),
            ),
            ensure_ascii=False,
        )
    )
