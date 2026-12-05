"""Validate explicit native-ID ownership declarations shared by source adapters.

Layer: pure data adaptation. No files, names, namespaces or display labels are
used to infer a content owner. Missing IDs remain missing for the caller.
"""

CONTENT_PACKS = frozenset(
    {"V", "MC", "MF", "AM", "CR", "SVE", "RSV", "ES", "SNS", "BF"}
)

# Exact creator UniqueIDs from the current captured manifests. Object ID text
# is never used to infer an owner.
CREATOR_PACKS = {
    "cornucopia.cookingrecipes": "CR",
    "cornucopia.morecrops": "MC",
    "cornucopia.moreflowers": "MF",
    "cornucopia.artisanmachines": "AM",
    "flashshifter.stardewvalleyexpandedcp": "SVE",
    "rafseazz.rsvcp": "RSV",
    "lemurkat.eastscarp": "ES",
    "lemurkat.eastscarpnpcs": "ES",
    "dn.sns": "SNS",
    "maddog.hashtagbearfam": "BF",
}


def object_owners(
    objects, vanilla_objects, declarations, definitions, internal_items=()
):
    """Resolve raw O IDs from explicit creation patches and creator evidence.

    Definitions are (creator UniqueID, native Entries) pairs, selected by the
    source adapter from top-level Data/Objects patches. A patch to an existing
    object's fields cannot claim its creation. Explicit capture declarations
    resolve shared/fallback definitions; unresolved conflicts fail visibly.
    """
    import re

    claims = {}
    for creator, entries in definitions:
        pack = CREATOR_PACKS.get(creator.casefold())
        if pack is None:
            continue
        for raw, definition in entries.items():
            native = re.sub(r"\{\{modid\}\}", lambda _: creator, raw, flags=re.I)
            if (
                native in objects
                and native not in vanilla_objects
                and isinstance(definition, dict)
                and isinstance(definition.get("Name"), str)
                and "Type" in definition
            ):
                claims.setdefault(native, set()).add(pack)
    owners = {}
    for native in objects:
        if native in vanilla_objects:
            owners[native] = "V"
        elif native in declarations:
            owners[native] = declarations[native]
        elif len(claims.get(native, ())) == 1:
            owners[native] = next(iter(claims[native]))
        elif len(claims.get(native, ())) > 1:
            raise ValueError("Unresolved native object creator claims: " + native)
        else:
            owners[native] = "OTHER"
    for record in internal_items:
        native = record["id"].removeprefix("(O)")
        if native in objects:
            owners[native] = record["contentPack"]
    return owners


def declared_owners(manifest):
    """Return the current manifest's complete, validated native-ID mapping."""
    entries = manifest.get("itemPacks") if isinstance(manifest, dict) else None
    if not isinstance(entries, dict):
        raise ValueError("Explicit current native item ownership mapping required")
    for native, pack in entries.items():
        if (
            not isinstance(native, str)
            or not native
            or native.strip() != native
            or native.startswith("(")
            or any(ord(char) < 32 or ord(char) == 127 for char in native)
            or not isinstance(pack, str)
            or pack not in CONTENT_PACKS
        ):
            raise ValueError(
                "Invalid native item ownership declaration: " + str(native)
            )
    return dict(entries)
