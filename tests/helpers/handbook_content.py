"""Shared published-content comparison using only the Python standard library.

Only JSON object-key order and fishing prerequisite event order are ignored.
All other arrays, complete page markup, scripts and markup remain
significant. Inputs are handbook strings/profiles; outputs describe differences.
"""

import json
import re

from cooking_payload import decode_cooking_payload
from json_payload import decode_combat_payload

PAYLOAD = re.compile(
    r'<script id="app-payload" type="application/json">(.*?)</script>', re.S
)
JSON_SCRIPT = re.compile(r"<script\b([^>]*)>(.*?)</script>", re.S)
SHELL_SCRIPTS = [
    ".build/pc/browser-runtime/professions.js",
    "web/pc/contracts/global-conditions.js",
    "web/pc/shell/conditions-runtime.js",
    "web/pc/shell/conditions-panel.js",
    "web/pc/shell/page-reader.js",
    "web/pc/contracts/page-context.js",
    "web/pc/shell/app.js",
]


def decode_handbook(source):
    """Read only the current plain-HTML delivery, including acceptance references."""
    match = PAYLOAD.search(source)
    if not match:
        raise ValueError("Handbook app-payload is missing")
    raw = json.loads(match[1])
    import sys
    from pathlib import Path

    work = Path(__file__).resolve().parents[2] / "pipeline/src"
    if str(work) not in sys.path:
        sys.path.insert(0, str(work))
    from stardew_guide.build.handbook_payload import unpack_profiles

    return unpack_profiles(raw, source)


def read_bound_handbook(index, build_root):
    """Read an accepted index with the complete profile bundles from its build."""
    from stardew_guide.build.handbook_payload import SCENARIOS
    from stardew_guide.build.validation import validate_handbook_profiles

    source = index.read_text("utf8")
    profiles = {
        scenario: json.loads(
            (build_root / scenario / "work/profile-bundle.json").read_text("utf8")
        )
        for scenario in SCENARIOS
    }
    return source, validate_handbook_profiles(profiles, source)


def normalize_page(source):
    blocks = {}

    def replace(match):
        attrs, body = match.groups()
        identity = re.search(r'\bid="([^"]+)"', attrs)
        if (
            identity
            and identity[1] in ("cooking-data", "combat-data")
            and not re.search(r'(?:^|\s)type="application/json"(?:\s|$)', attrs)
        ):
            raise ValueError("Current " + identity[1] + " must use application/json")
        if "application/json" not in attrs:
            return match[0]
        if not identity:
            return match[0]
        key = identity[1]
        if key in blocks:
            raise ValueError("Duplicate JSON block: " + key)
        readers = {
            "cooking-data": decode_cooking_payload,
            "combat-data": decode_combat_payload,
        }
        value = readers[key](body) if key in readers else json.loads(body)
        if key == "fishing-sites-data":
            for site in value.get("sites", []):
                for entry in site.get("entries", []):
                    entry["events"] = sorted(entry.get("events", []))
        canonical = json.dumps(
            value, ensure_ascii=False, sort_keys=True, separators=(",", ":")
        )
        blocks[key] = canonical
        return "<script" + attrs + ">" + canonical + "</script>"

    return JSON_SCRIPT.sub(replace, source), blocks


def compare_profiles(before, after):
    differences, pages = [], []
    if before.keys() != after.keys():
        differences.append("scenario names changed")
    for profile in sorted(before.keys() & after.keys()):
        old, new = before[profile], after[profile]
        if {k: v for k, v in old.items() if k != "pages"} != {
            k: v for k, v in new.items() if k != "pages"
        }:
            differences.append(profile + ": metadata changed")
        if old["pages"].keys() != new["pages"].keys():
            differences.append(profile + ": page names changed")
        for kind in sorted(old["pages"].keys() & new["pages"].keys()):
            old_html, new_html = old["pages"][kind], new["pages"][kind]
            old_normal, old_blocks = normalize_page(old_html)
            new_normal, new_blocks = normalize_page(new_html)
            changed_blocks = sorted(
                key
                for key in old_blocks.keys() | new_blocks.keys()
                if old_blocks.get(key) != new_blocks.get(key)
            )
            same = old_normal == new_normal
            if not same:
                differences.append(profile + "/" + kind + ": page content changed")
            pages.append(
                {
                    "profile": profile,
                    "page": kind,
                    "bytesBefore": len(old_html.encode("utf8")),
                    "bytesAfter": len(new_html.encode("utf8")),
                    "bytesEqual": old_html == new_html,
                    "jsonBlockCount": len(old_blocks),
                    "jsonBlockIds": sorted(old_blocks),
                    "normalizedDataEqual": old_blocks == new_blocks,
                    "normalizedWholePageEqual": same,
                    "changedBlockIds": changed_blocks,
                }
            )
    return {
        "passed": not differences,
        "differences": differences,
        "pages": pages,
        "scope": (
            "Complete profile metadata and page HTML/JSON, including full "
            "markup and ordered processing records. JSON object keys and "
            "fishing prerequisite events are normalized; all other array "
            "order is preserved. No file fingerprints or browser timing "
            "claims."
        ),
    }


def compare_handbooks(before_source, after_source):
    report = compare_profiles(
        decode_handbook(before_source), decode_handbook(after_source)
    )
    report["outerShellEqual"] = PAYLOAD.sub(
        "<payload />", before_source
    ) == PAYLOAD.sub("<payload />", after_source)
    if not report["outerShellEqual"]:
        report["differences"].append("outer shell changed")
        report["passed"] = False
    return report
