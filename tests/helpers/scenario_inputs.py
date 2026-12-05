"""Explicit same-scenario inputs for checks; never imported by product code.

Input: selected build directory and profile. Output: validated JSON/page data.
Dependencies: Python standard library and the generated profile bundle. Missing
or inconsistent inputs fail instead of falling back to source-adjacent caches.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

WORK = Path(__file__).resolve().parents[2]
PROFILES = ("vanilla", "modded")


class ScenarioInputs:
    def __init__(self, profile: str, build_root: Path):
        if profile not in PROFILES:
            raise ValueError("Unknown scenario: " + profile)
        self.profile = profile
        self.build_root = Path(build_root).resolve()
        self.work = self.build_root / profile / "work"
        self.data_profile = "vanilla" if profile == "vanilla" else "modded"
        self.bundle = self.read_json("profile-bundle.json")
        provenance = self.bundle.get("provenance", {})
        if provenance.get("profile") != self.data_profile or "susanBonus" in provenance:
            raise ValueError(
                f"Wrong scenario in {self.work / 'profile-bundle.json'}: expected {profile}"
            )

    def read_json(self, filename: str):
        path = self.work / filename
        if not path.is_file():
            raise FileNotFoundError(
                f"Missing {self.profile} build input: {path}; build the selected scenario first"
            )
        data = json.loads(path.read_text("utf8"))
        if isinstance(data, dict):
            for metadata in [
                data,
                data.get("provenance", {}),
                data.get("snapshot", {}),
            ]:
                if (
                    isinstance(metadata, dict)
                    and "profile" in metadata
                    and metadata["profile"] != self.data_profile
                ):
                    raise ValueError(
                        f"Wrong profile in {path}: expected {self.data_profile}, got {metadata['profile']}"
                    )
        return data

    def page(self, kind: str) -> str:
        try:
            return self.bundle["pages"][kind]
        except KeyError as error:
            raise ValueError(
                f"Missing {kind} page in {self.profile} profile bundle"
            ) from error


def scenario_inputs(description: str, *, default: str = "modded") -> ScenarioInputs:
    parser = argparse.ArgumentParser(description=description)
    parser.add_argument("--profile", choices=PROFILES, default=default)
    parser.add_argument(
        "--build-root",
        type=Path,
        required=True,
        help="Same-batch directory containing <profile>/work inputs",
    )
    args = parser.parse_args()
    inputs = ScenarioInputs(args.profile, args.build_root)
    loaded = sys.modules.get("stardew_guide.data.guide_context")
    if loaded and loaded.PROFILE != inputs.data_profile:
        raise ValueError(
            "Parse scenario inputs before importing modules that use guide_context"
        )
    os.environ["STARDEW_GUIDE_PROFILE"] = inputs.data_profile
    return inputs
