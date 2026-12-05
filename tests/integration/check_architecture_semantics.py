"""Exact current production assembly and complete declared domain regression.

The accepted same-format complete bundles are the comparison inputs. The
combat-addition resource substitutions ended with acceptance and are absent
from this routine current-baseline checker.
"""

import argparse
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tests/helpers"))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from handbook_content import decode_handbook
from stardew_guide.build.handbook_payload import (
    PAGE_KINDS,
    pack_profiles,
    render_template_groups,
)
from stardew_guide.build.inputs import (
    EXECUTION_INPUTS,
    REPORT_FILES,
    SHELL_SCRIPT_FILES,
    SHELL_STYLE_FILES,
)
from stardew_guide.build.json_payload import encode_json_payload
from stardew_guide.build.unified import build_catalogue
from stardew_guide.data.navigation_icons import read_icons
from stardew_guide.render.combat_page import render_page as render_combat
from stardew_guide.render.global_controls import assets as global_assets
from stardew_guide.render.global_controls import controls, script_source
from stardew_guide.render.page_assembly import PageAssembly
from stardew_guide.render.shell_page import render_shell

WORK = Path(__file__).resolve().parents[2]

MODELS = (
    "all-fish-audit.json",
    "all-fish-data.json",
    "animal-data.json",
    "cooking-data.json",
    "crop-page-model.json",
    "effective-machines.json",
    "extracted.json",
    "fish-habitat-audit.json",
    "fish-habitats.json",
    "fish-ponds.json",
    "fish-prices.json",
    "fishing-sites-data.json",
    "habitat-patches.json",
    "machine-patch-errors.json",
    "pond-extracted.json",
    "recipe-audit-summary.json",
    "results.json",
    "seasonal-check.json",
)


def compare_page(expected, actual):
    assert actual == expected, "Complete expected page source changed"


def current_shell(bundles, source_root, build_root):
    def read(relative):
        return (source_root / relative).read_text("utf8")

    initial, remaining = render_template_groups(bundles)
    scripts = "\n".join(
        (
            script_source(shell=True),
            *(read(relative) for relative in SHELL_SCRIPT_FILES),
        )
    )
    return render_shell(
        module_icons=read_icons(source_root / "data_sources/icons/manifest.json"),
        template=read("pipeline/src/stardew_guide/render/templates/unified-shell.html"),
        manifest=pack_profiles(bundles),
        catalogue=build_catalogue(build_root, source_root),
        initial_page_templates=initial,
        page_templates=remaining,
        global_controls=controls(),
        theme_style=read("web/pc/ui/tokens.css"),
        base_style=read("web/pc/shell/report.css"),
        global_style=read("web/pc/shell/conditions-panel.css")
        + read("web/pc/ui/presentation.css")
        + read("web/pc/ui/dialog-chrome.css"),
        layout_style="".join(read(relative) for relative in SHELL_STYLE_FILES)
        + read("web/pc/shell/layout.css")
        + read("web/pc/features/items/detail.css"),
        scripts=scripts,
    )


def icon_sources(html):
    values = {}
    for match in re.finditer(
        r'<button\b[^>]*data-domain="([^"]+)"[^>]*>(.*?)</button>', html, re.S
    ):
        image = re.search(r'<img\b[^>]*src="([^"]+)"', match[2])
        if match[1] == "catalogue":
            assert not image, (
                "Catalogue uses its code-owned book SVG, not a captured PNG"
            )
            assert re.search(
                (
                    '<svg\\b[^>]*class="app-module-icon app-catalogue-icon"[^>'
                    ']*viewBox="0 0 32 32"[^>]*aria-hidden="true"'
                ),
                match[2],
            ), "Explicit decorative catalogue SVG required"
            assert match[2].count("<path ") == 2 and "<image" not in match[2], (
                "Current two-path catalogue book icon required"
            )
            continue
        assert (
            match[1] in ("crops", "processing", "fish", "animals", "cooking", "combat")
            and image
        ), "Missing registered native module image"
        values[match[1]] = image[1]
    return values


def current_combat(data, scene, source_root):
    def read(relative):
        return (source_root / relative).read_text("utf8")

    assembly = PageAssembly(read)
    markup = render_combat(
        data,
        assembly.source,
        global_assets=global_assets(
            embedded=True, profile=scene, source=assembly.source, assembly=assembly
        ),
        assembly=assembly,
        encoded_payload=encode_json_payload(data, format="stardew-combat-data-gzip"),
    )
    return assembly.finish(markup)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("candidate", "build-root", "baseline-build-root", "output"):
        parser.add_argument("--" + key, type=Path, required=True)
    parser.add_argument("--baseline", type=Path, required=True)
    parser.add_argument("--source-root", type=Path, default=WORK)
    parser.add_argument(
        "--verify-execution-copies",
        action="store_true",
        help="Before cleanup only: explicitly read every current frozen production copy.",
    )
    args = parser.parse_args()
    candidate_source = args.candidate.read_text("utf8")
    profiles = decode_handbook(candidate_source)
    bundles = {
        scene: json.loads(
            (args.build_root / scene / "work/profile-bundle.json").read_text("utf8")
        )
        for scene in ("vanilla", "modded")
    }
    assert (
        current_shell(bundles, args.source_root.resolve(), args.build_root)
        == candidate_source
    ), "Complete current source assembly differs from actual candidate"
    baseline_source = (
        (args.baseline / "index.html").read_text("utf8")
        if args.baseline.is_dir()
        else args.baseline.read_text("utf8")
    )
    baseline_profiles = decode_handbook(baseline_source)
    for key, icon in icon_sources(baseline_source).items():
        assert icon_sources(candidate_source)[key] == icon, (
            "Existing native icon changed",
            key,
        )
    result = {
        "status": "running",
        "candidate": str(args.candidate.resolve()),
        "buildRoot": str(args.build_root.resolve()),
        "baselineBuildRoot": str(args.baseline_build_root.resolve()),
        "scope": (
            "Current-format full business facts, complete pages/reports, "
            "baseline/index binding and current source assembly; no "
            "former-cohort substitutions or old-format reader."
        ),
        "models": [],
        "pages": [],
        "reports": [],
        "frozenInputs": 0,
        "negativeCases": 0,
    }
    for scene in ("vanilla", "modded"):
        old = args.baseline_build_root / scene / "work"
        new = args.build_root / scene / "work"
        baseline = json.loads((old / "profile-bundle.json").read_text("utf8"))
        assert {
            key: value for key, value in baseline.items() if key != "assemblies"
        } == baseline_profiles[scene], "Baseline index and complete bundle differ"
        combat = current_combat(
            json.loads((new / "combat-data.json").read_text("utf8")),
            scene,
            args.source_root,
        )
        compare_page(combat["html"], profiles[scene]["pages"]["combat"])
        assert combat["assembly"] == bundles[scene]["assemblies"]["combat"], (
            "Complete combat production template/assembly binding"
        )
        damaged = profiles[scene]["pages"]["combat"].replace(
            'id="combat-detail-dialog"', 'id="corrupt-detail-host"', 1
        )
        assert damaged != combat["html"]
        try:
            compare_page(combat["html"], damaged)
        except AssertionError:
            result["negativeCases"] += 1
        else:
            raise AssertionError("Changed combat literal host accepted")
        for assembly in bundles[scene]["assemblies"].values():
            for fragment in assembly["definition"]["fragments"].values():
                relative = fragment["identity"].removeprefix("resource:")
                assert relative in EXECUTION_INPUTS
                assert fragment["text"] == (args.source_root / relative).read_text(
                    "utf8"
                ), ("Full declared resource binding", scene, relative)
        if args.verify_execution_copies:
            for relative in EXECUTION_INPUTS:
                assert (new / relative).read_bytes() == (
                    args.source_root / relative
                ).read_bytes(), ("Frozen current source differs", scene, relative)
                result["frozenInputs"] += 1
        models = (*MODELS, "combat-data.json")
        for name in models:
            old_bytes = (old / name).read_bytes()
            assert old_bytes == (new / name).read_bytes(), (
                scene,
                name,
                "Full existing model changed",
            )
            result["models"].append(
                {"profile": scene, "name": name, "bytes": len(old_bytes)}
            )
        assert (
            set(profiles[scene]["pages"]) == set(baseline["pages"]) == set(PAGE_KINDS)
        ), "Current six-module scope required"
        for kind in baseline["pages"]:
            expected = baseline["pages"][kind]
            actual = profiles[scene]["pages"][kind]
            compare_page(expected, actual)
            result["pages"].append(
                {"profile": scene, "kind": kind, "bytes": len(actual.encode("utf8"))}
            )
            for broken in (
                actual + "<!--unexpected-->",
                actual.replace("application/json", "application/invalid", 1),
            ):
                try:
                    compare_page(expected, broken)
                except AssertionError:
                    result["negativeCases"] += 1
                else:
                    raise AssertionError("Changed old-domain page was accepted")
        for name in REPORT_FILES:
            old_bytes = (old.parent / "outputs" / name).read_bytes()
            actual = new.parent / "outputs" / name
            assert old_bytes == actual.read_bytes(), (
                "Complete report changed",
                scene,
                name,
            )
            result["reports"].append(
                {"profile": scene, "name": name, "bytes": actual.stat().st_size}
            )
        for key in ("provenance", "contentPacks"):
            assert profiles[scene][key] == baseline[key], (scene, key)
    result["status"] = "passed"
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(
        json.dumps(result, ensure_ascii=False, indent=2) + "\n", "utf8"
    )
    print(
        "PASS complete current assembly and domain regression:",
        len(result["models"]),
        "full models,",
        len(result["pages"]),
        "complete pages,",
        result["negativeCases"],
        "negative cases",
    )


if __name__ == "__main__":
    main()
