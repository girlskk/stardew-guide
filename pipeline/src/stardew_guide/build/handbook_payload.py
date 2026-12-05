"""Bind six common page definitions to explicit effective environment inputs.

Inputs are full pages and renderer-owned assemblies. Packaging validates their
exact equality and combines declared parts; it never extracts business data or
resources from a completed page.
"""

import re
from html.parser import HTMLParser

from stardew_guide.render.page_assembly import expand_assembly

SCENARIOS = ("vanilla", "modded")
PAGE_KINDS = ("planting", "processing", "fish", "animals", "cooking", "combat")
DESCRIPTOR_FIELDS = {"values", "bytes"}
PIECE_FIELDS = {"identity", "kind", "bytes"}
KINDS = {"literal", "script", "style", "data", "markup", "text"}
INPUT_KINDS = {"data", "markup", "text"}
PIECE_ID = re.compile(r"guide-piece-(0|[1-9][0-9]*)\Z")


def _profiles(profiles):
    if not isinstance(profiles, dict) or set(profiles) != set(SCENARIOS):
        raise ValueError("Handbook requires exactly two declared base profiles")
    for scene in SCENARIOS:
        profile = profiles[scene]
        if not isinstance(profile, dict) or set(profile.get("pages", {})) != set(
            PAGE_KINDS
        ):
            raise ValueError("Incomplete declared pages for " + scene)
        yield scene, profile


def _pool(profiles):
    pieces, sources, keys, packed, definitions, declared = {}, {}, {}, {}, {}, {}

    def store(identity, fragment_kind, text):
        if re.search(r"</noscript\b", text, re.I):
            raise ValueError("Fragment conflicts with native text carrier: " + identity)
        key = (fragment_kind, identity, text)
        if key not in keys:
            piece_id = "guide-piece-" + str(len(keys))
            keys[key] = piece_id
            pieces[piece_id] = {
                "identity": identity,
                "kind": fragment_kind,
                "bytes": len(text.encode("utf8")),
            }
            sources[piece_id] = text
        return keys[key]

    for scene, profile in _profiles(profiles):
        assemblies = profile.get("assemblies")
        if not isinstance(assemblies, dict) or set(assemblies) != set(PAGE_KINDS):
            raise ValueError("Missing explicit page assemblies: " + scene)
        inputs = {}
        for kind in PAGE_KINDS:
            source, assembly = profile["pages"][kind], assemblies[kind]
            if expand_assembly(assembly) != source:
                raise ValueError(
                    "Page assembly changed full source: " + scene + "/" + kind
                )
            definition = assembly["definition"]
            if kind in declared and declared[kind] != definition:
                raise ValueError(
                    "Environment changed the common page definition: "
                    + scene
                    + "/"
                    + kind
                )
            declared[kind] = definition
            parts = []
            for position, part in enumerate(definition["parts"]):
                if "literal" in part:
                    text, identity, fragment_kind = (
                        part["literal"],
                        "page:" + kind + ":literal:" + str(position),
                        "literal",
                    )
                elif "input" in part:
                    parts.append({"input": part["input"]})
                    continue
                else:
                    fragment = definition["fragments"][part["ref"]]
                    text, identity, fragment_kind = (
                        fragment["text"],
                        fragment["identity"],
                        fragment["kind"],
                    )
                parts.append({"ref": store(identity, fragment_kind, text)})
            current = {
                "parts": parts,
                "inputs": {
                    slot: value["kind"] for slot, value in assembly["inputs"].items()
                },
            }
            if kind in definitions and definitions[kind] != current:
                raise ValueError(
                    "Environment changed the common page definition: "
                    + scene
                    + "/"
                    + kind
                )
            definitions[kind] = current
            inputs[kind] = {
                "values": {
                    slot: store("input:" + slot, value["kind"], value["text"])
                    for slot, value in assembly["inputs"].items()
                },
                "bytes": len(source.encode("utf8")),
            }
        packed[scene] = {
            key: value
            for key, value in profile.items()
            if key not in ("pages", "assemblies")
        }
        packed[scene]["inputs"] = inputs
    return {
        "pieces": pieces,
        "definitions": definitions,
        "profiles": packed,
    }, sources


def pack_profiles(profiles):
    return _pool(profiles)[0]


def _markers(piece_id):
    prefix = "<!--guide-piece:" + piece_id + ":"
    return prefix + "start-->", prefix + "end-->"


def _host(piece_id, metadata, text):
    start, end = _markers(piece_id)
    if start in text or end in text:
        raise ValueError("Fragment conflicts with its source marker: " + piece_id)
    return (
        '<template id="'
        + piece_id
        + '" data-guide-piece="'
        + metadata["kind"]
        + '"><noscript data-guide-source>\n'
        + start
        + text
        + end
        + "\n</noscript></template>"
    )


def render_template_groups(profiles):
    """Keep default-page dependencies ahead of shell execution, then the rest."""
    payload, sources = _pool(profiles)
    initial = {
        part["ref"]
        for part in payload["definitions"]["planting"]["parts"]
        if "ref" in part
    }
    initial.update(
        payload["profiles"]["vanilla"]["inputs"]["planting"]["values"].values()
    )
    groups = ([], [])
    for piece_id, metadata in payload["pieces"].items():
        groups[0 if piece_id in initial else 1].append(
            _host(piece_id, metadata, sources[piece_id])
        )
    return tuple("\n".join(group) for group in groups)


def render_templates(profiles):
    return "\n".join(render_template_groups(profiles))


class _Templates(HTMLParser):
    def __init__(self, source):
        super().__init__(convert_charrefs=False)
        self.source, self.lines, self.stack, self.found = source, [0], [], {}
        self.lines.extend(match.end() for match in re.finditer("\n", source))

    def position(self):
        line, column = self.getpos()
        return self.lines[line - 1] + column

    def handle_starttag(self, tag, attrs):
        if tag == "noscript" and self.stack and self.stack[-1]:
            self.set_cdata_mode("noscript")
            return
        if tag != "template":
            return
        values, start = dict(attrs), self.position() + len(self.get_starttag_text())
        identity = values.get("id", "")
        if identity.startswith("guide-piece-"):
            if self.stack or identity in self.found or not PIECE_ID.fullmatch(identity):
                raise ValueError(
                    "Duplicate, nested or invalid fragment template: " + identity
                )
            self.stack.append((identity, values, start))
        else:
            self.stack.append(None)

    def handle_endtag(self, tag):
        if tag != "template":
            return
        if not self.stack:
            raise ValueError("Unexpected template closing tag")
        value = self.stack.pop()
        if value:
            identity, attrs, start = value
            self.found[identity] = attrs, self.source[start : self.position()]


def unpack_profiles(payload, templates_markup):
    """Restore exact page text from the current explicit fragment reference graph."""
    if not isinstance(payload, dict) or set(payload) != {
        "pieces",
        "definitions",
        "profiles",
    }:
        raise ValueError("Unsupported plaintext handbook format")
    pieces = payload["pieces"]
    if not isinstance(pieces, dict) or not pieces:
        raise ValueError("Missing current fragment catalogue")
    templates = _Templates(templates_markup)
    templates.feed(templates_markup)
    templates.close()
    if templates.stack or set(templates.found) != set(pieces):
        raise ValueError("Unclosed, missing or unexpected fragment templates")
    contents = {}
    for piece_id, metadata in pieces.items():
        if (
            not PIECE_ID.fullmatch(piece_id)
            or not isinstance(metadata, dict)
            or set(metadata) != PIECE_FIELDS
        ):
            raise ValueError("Invalid fragment descriptor: " + piece_id)
        if (
            not isinstance(metadata["identity"], str)
            or not metadata["identity"]
            or metadata["kind"] not in KINDS
        ):
            raise ValueError("Invalid fragment identity or kind: " + piece_id)
        if type(metadata["bytes"]) is not int or metadata["bytes"] < 0:
            raise ValueError("Invalid fragment byte count: " + piece_id)
        attrs, carrier = templates.found[piece_id]
        if (
            set(attrs) != {"id", "data-guide-piece"}
            or attrs["data-guide-piece"] != metadata["kind"]
        ):
            raise ValueError("Invalid fragment template attributes: " + piece_id)
        start, end = _markers(piece_id)
        prefix, suffix = "<noscript data-guide-source>\n" + start, end + "\n</noscript>"
        if (
            not carrier.startswith(prefix)
            or not carrier.endswith(suffix)
            or carrier.count(start) != 1
            or carrier.count(end) != 1
        ):
            raise ValueError("Invalid native carrier or fragment markers: " + piece_id)
        text = carrier[len(prefix) : -len(suffix)]
        if len(text.encode("utf8")) != metadata["bytes"]:
            raise ValueError("Fragment source length mismatch: " + piece_id)
        contents[piece_id] = text
    definitions = payload["definitions"]
    if not isinstance(definitions, dict) or set(definitions) != set(PAGE_KINDS):
        raise ValueError("Exactly five common page definitions are required")
    if not isinstance(payload["profiles"], dict) or set(payload["profiles"]) != set(
        SCENARIOS
    ):
        raise ValueError("Exactly two effective environments are required")
    profiles, used = {}, set()
    for kind, definition in definitions.items():
        if (
            not isinstance(definition, dict)
            or set(definition) != {"parts", "inputs"}
            or not isinstance(definition["parts"], list)
            or not definition["parts"]
            or not isinstance(definition["inputs"], dict)
            or not definition["inputs"]
        ):
            raise ValueError("Invalid common page definition: " + kind)
        slots = set()
        for slot, slot_kind in definition["inputs"].items():
            if not isinstance(slot, str) or not slot or slot_kind not in INPUT_KINDS:
                raise ValueError("Invalid common page input declaration")
        for part in definition["parts"]:
            if not isinstance(part, dict) or len(part) != 1:
                raise ValueError("Invalid ordered common page part")
            if "input" in part:
                if (
                    not isinstance(part["input"], str)
                    or part["input"] not in definition["inputs"]
                ):
                    raise ValueError("Unknown common page input slot")
                slots.add(part["input"])
            elif "ref" in part:
                ref = part["ref"]
                if (
                    not isinstance(ref, str)
                    or ref not in contents
                    or pieces[ref]["kind"] not in {"literal", "script", "style"}
                ):
                    raise ValueError("Invalid public page definition reference")
                used.add(ref)
            else:
                raise ValueError("Unknown ordered common page part")
        if slots != set(definition["inputs"]):
            raise ValueError("Unused common page input declaration")
    for scene, profile in payload["profiles"].items():
        if (
            not isinstance(profile, dict)
            or "pages" in profile
            or "assemblies" in profile
            or set(profile.get("inputs", {})) != set(PAGE_KINDS)
        ):
            raise ValueError("Invalid effective environment input catalogue")
        pages = {}
        for kind in PAGE_KINDS:
            descriptor = profile["inputs"][kind]
            if not isinstance(descriptor, dict) or set(descriptor) != DESCRIPTOR_FIELDS:
                raise ValueError("Invalid page inputs: " + scene + "/" + kind)
            values, definition = descriptor["values"], definitions[kind]
            if not isinstance(values, dict) or set(values) != set(definition["inputs"]):
                raise ValueError("Missing or unexpected effective page input")
            for slot, ref in values.items():
                if (
                    not isinstance(ref, str)
                    or ref not in contents
                    or pieces[ref]["kind"] != definition["inputs"][slot]
                ):
                    raise ValueError("Invalid effective page input kind or reference")
                used.add(ref)
            if type(descriptor["bytes"]) is not int or descriptor["bytes"] < 0:
                raise ValueError("Invalid page source byte count")
            source = "".join(
                contents[part["ref"] if "ref" in part else values[part["input"]]]
                for part in definition["parts"]
            )
            if len(source.encode("utf8")) != descriptor["bytes"]:
                raise ValueError(
                    "Original page source length mismatch: " + scene + "/" + kind
                )
            pages[kind] = source
        profiles[scene] = {
            **{key: value for key, value in profile.items() if key != "inputs"},
            "pages": pages,
        }
    if used != set(pieces):
        raise ValueError("Unused fragment source")
    return profiles
