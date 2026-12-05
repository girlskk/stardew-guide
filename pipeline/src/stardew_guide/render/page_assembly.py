"""Declare lossless page fragments while their rendering inputs are available.

Layer: rendering. A caller supplies a source reader and explicitly declares
resource or data identities. Private temporary tokens survive normal string
composition; ``finish`` expands only those tokens into a complete document and
its ordered assembly contract. No completed HTML is parsed for resources.
"""

import re

KINDS = frozenset(("script", "style"))
INPUT_KINDS = frozenset(("data", "markup", "text"))
TOKEN_START = "\x1eGUIDE_FRAGMENT:"
TOKEN_END = "\x1f"
TOKEN = re.compile(
    re.escape(TOKEN_START) + r"([0-9]+):(ref|input):([^\x1f]+)" + re.escape(TOKEN_END)
)
LOCAL_ID = re.compile(r"f(?:0|[1-9][0-9]*)\Z")
INPUT_ID = re.compile(r"(?:data|view|text):[a-z0-9][a-z0-9:.-]*\Z")


def _text(value, label):
    if not isinstance(value, str) or TOKEN_START in value:
        raise ValueError("Invalid or reserved page assembly " + label)
    return value


def expand_assembly(assembly):
    """Validate and expand the sole current explicit fragment contract."""
    if (
        not isinstance(assembly, dict)
        or set(assembly) != {"definition", "inputs"}
        or not isinstance(assembly["definition"], dict)
        or set(assembly["definition"]) != {"parts", "fragments"}
        or not isinstance(assembly["definition"]["parts"], list)
        or not assembly["definition"]["parts"]
        or not isinstance(assembly["definition"]["fragments"], dict)
        or not isinstance(assembly["inputs"], dict)
    ):
        raise ValueError("Unsupported explicit page assembly")
    definition, inputs = assembly["definition"], assembly["inputs"]
    fragments = definition["fragments"]
    expected_ids = {"f" + str(index) for index in range(len(fragments))}
    if set(fragments) != expected_ids:
        raise ValueError("Invalid page assembly fragment identities")
    identities = set()
    for local_id, fragment in fragments.items():
        if (
            not LOCAL_ID.fullmatch(local_id)
            or not isinstance(fragment, dict)
            or set(fragment) != {"identity", "kind", "text"}
            or not isinstance(fragment["kind"], str)
            or fragment["kind"] not in KINDS
        ):
            raise ValueError("Invalid explicit page fragment: " + str(local_id))
        identity = _text(fragment["identity"], "identity")
        suffix = ".js" if fragment["kind"] == "script" else ".css"
        if (
            not identity.startswith("resource:")
            or not identity.endswith(suffix)
            or identity in identities
        ):
            raise ValueError("Duplicate or empty page fragment identity")
        identities.add(identity)
        _text(fragment["text"], "fragment text")
    for identity, value in inputs.items():
        if (
            not isinstance(identity, str)
            or not INPUT_ID.fullmatch(identity)
            or not isinstance(value, dict)
            or set(value) != {"kind", "text"}
            or not isinstance(value["kind"], str)
            or value["kind"] not in INPUT_KINDS
        ):
            raise ValueError("Invalid explicit page input")
        if (
            identity.split(":", 1)[0]
            != {"data": "data", "markup": "view", "text": "text"}[value["kind"]]
        ):
            raise ValueError("Explicit page input identity kind mismatch")
        _text(value["text"], "input text")
    output, used, used_inputs = [], set(), set()
    for part in definition["parts"]:
        if not isinstance(part, dict) or len(part) != 1:
            raise ValueError("Invalid ordered page assembly part")
        if set(part) == {"literal"}:
            output.append(_text(part["literal"], "literal"))
        elif set(part) == {"ref"}:
            local_id = part["ref"]
            if not isinstance(local_id, str) or local_id not in fragments:
                raise ValueError("Unknown page assembly fragment reference")
            used.add(local_id)
            output.append(fragments[local_id]["text"])
        elif set(part) == {"input"}:
            identity = part["input"]
            if not isinstance(identity, str) or identity not in inputs:
                raise ValueError("Unknown page assembly input reference")
            used_inputs.add(identity)
            output.append(inputs[identity]["text"])
        else:
            raise ValueError("Unknown ordered page assembly part")
    if used != set(fragments):
        raise ValueError("Unused explicit page assembly fragment")
    if used_inputs != set(inputs):
        raise ValueError("Unused explicit page assembly input")
    return "".join(output)


class PageAssembly:
    """Own one rendering operation's explicit resource and data declarations."""

    def __init__(self, reader):
        if not callable(reader):
            raise TypeError("Page assembly requires an explicit source reader")
        self.reader = reader
        self.fragments = {}
        self.identities = {}
        self.inputs = {}
        self.token_scope = str(id(self))
        self.finished = False

    def declare(self, identity, text, *, kind):
        if self.finished:
            raise ValueError("Page assembly has already finished")
        identity = _text(identity, "identity")
        text = _text(text, "fragment text")
        suffix = ".js" if kind == "script" else ".css"
        if (
            not identity.startswith("resource:")
            or not identity.endswith(suffix)
            or not isinstance(kind, str)
            or kind not in KINDS
        ):
            raise ValueError("Invalid explicit page fragment declaration")
        fragment = {"identity": identity, "kind": kind, "text": text}
        if identity in self.identities:
            local_id = self.identities[identity]
            if self.fragments[local_id] != fragment:
                raise ValueError("Conflicting explicit page fragment: " + identity)
        else:
            local_id = "f" + str(len(self.fragments))
            self.identities[identity] = local_id
            self.fragments[local_id] = fragment
        return TOKEN_START + self.token_scope + ":ref:" + local_id + TOKEN_END

    def parameter(self, identity, text, *, kind):
        """Bind one explicitly owned environment input to the common definition."""
        if self.finished:
            raise ValueError("Page assembly has already finished")
        identity = _text(identity, "input identity")
        text = _text(text, "input text")
        if (
            not INPUT_ID.fullmatch(identity)
            or not isinstance(kind, str)
            or kind not in INPUT_KINDS
            or identity.split(":", 1)[0]
            != {"data": "data", "markup": "view", "text": "text"}[kind]
        ):
            raise ValueError("Invalid explicit page input declaration")
        value = {"kind": kind, "text": text}
        if identity in self.inputs and self.inputs[identity] != value:
            raise ValueError("Conflicting explicit page input: " + identity)
        self.inputs[identity] = value
        return TOKEN_START + self.token_scope + ":input:" + identity + TOKEN_END

    def source(self, relative):
        """Read a declared path; only explicit JS/CSS inputs become resources."""
        if not isinstance(relative, str) or not relative:
            raise ValueError("Invalid explicit page resource path")
        text = _text(self.reader(relative), "source text")
        if relative.endswith((".js", ".css")):
            return self.declare(
                "resource:" + relative,
                text,
                kind="script" if relative.endswith(".js") else "style",
            )
        return text

    def finish(self, markup):
        """Return complete HTML and its precise literal/reference sidecar."""
        if self.finished or not isinstance(markup, str) or not markup:
            raise ValueError("Invalid or already finished page assembly")
        parts, start = [], 0
        for match in TOKEN.finditer(markup):
            if match.start() > start:
                parts.append(
                    {"literal": _text(markup[start : match.start()], "literal")}
                )
            if (
                match[1] != self.token_scope
                or match[2] == "ref"
                and match[3] not in self.fragments
                or match[2] == "input"
                and match[3] not in self.inputs
            ):
                raise ValueError("Unknown private page assembly token")
            parts.append({match[2]: match[3]})
            start = match.end()
        if start < len(markup):
            parts.append({"literal": _text(markup[start:], "literal")})
        assembly = {
            "definition": {
                "parts": parts,
                "fragments": {
                    local_id: dict(fragment)
                    for local_id, fragment in self.fragments.items()
                },
            },
            "inputs": {
                identity: dict(value) for identity, value in self.inputs.items()
            },
        }
        html = expand_assembly(assembly)
        self.finished = True
        return {"html": html, "assembly": assembly}
