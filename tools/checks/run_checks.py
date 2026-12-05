"""Run explicit quick, domain, delivery or mobile checks against one declared batch.

This maintenance entry never builds or publishes, installs dependencies, changes
product rules, or substitutes source into the candidate. Performance is optional.
Missing dependencies fail; prerequisite failures leave dependents skipped.
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import time
from dataclasses import dataclass
from pathlib import Path
from uuid import uuid4

# Disable bytecode writes before importing local modules from the checkout.
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tests/helpers"))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))

from check_environment import discover_installed_chrome  # noqa: E402
from compare_browser_performance import operation_ids  # noqa: E402
from handbook_content import decode_handbook  # noqa: E402
from stardew_guide.build.inputs import (  # noqa: E402
    PC_FORMAL_ROOT,
    PC_VALIDATION_ROOT,
    REPORT_FILES,
)

WORK = Path(__file__).resolve().parents[2]
ROOT = WORK
MOBILE_OUTPUT = WORK / ".build/mobile"
PC_CHECK_RESULTS = WORK / PC_VALIDATION_ROOT
PC_PERFORMANCE_REFERENCE = PC_CHECK_RESULTS / "performance-reference"
NAVIGATION_BUDGET = WORK / "tests/performance/navigation-budget.json"

SCENARIOS = ("vanilla", "modded")
DOMAINS = ("crops", "fish", "animals", "cooking", "combat", "shell", "maintenance")
TARGETS = (
    "pc",
    "maintenance",
    "mobile-data",
    "mobile-product",
    "mobile-artifact",
    "mobile-h5",
)


@dataclass(frozen=True)
class Check:
    id: str
    domains: tuple[str, ...]
    command: tuple[str, ...]
    requires: tuple[str, ...] = ()
    scope: str = "model"
    target: str = "pc"


def arguments(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--mode", required=True, choices=("quick", "domain", "delivery", "mobile")
    )
    parser.add_argument("--domain", choices=DOMAINS)
    for name in (
        "candidate",
        "build-root",
        "output",
        "temporary-root",
        "playwright",
        "chrome",
    ):
        parser.add_argument("--" + name, type=Path)
    parser.add_argument("--node", default=shutil.which("node"))
    parser.add_argument(
        "--browser",
        action="store_true",
        help="Run actual Windows Chrome in domain mode; delivery always requires it",
    )
    parser.add_argument(
        "--performance",
        action="store_true",
        help="Explicitly collect navigation samples and compare the unchanged budget",
    )
    parser.add_argument(
        "--interaction-performance",
        action="store_true",
        help=(
            "Explicit isolated interaction baseline; requires domain shell, "
            "browser and only interaction-performance"
        ),
    )
    parser.add_argument(
        "--interaction-operations",
        type=operation_ids,
        help="Explicit measured interaction IDs; original predecessors remain untimed setup",
    )
    parser.add_argument(
        "--css-equivalence",
        action="store_true",
        help=(
            "Explicit costly two-delivery computed-style comparison; "
            "requires domain, browser and both baseline inputs"
        ),
    )
    parser.add_argument(
        "--list", action="store_true", help="List selection without executing checks"
    )
    parser.add_argument(
        "--only",
        action="append",
        default=[],
        help="Focused registered check ID; delivery cannot use --only",
    )
    parser.add_argument(
        "--baseline",
        type=Path,
        help="Explicit baseline handbook index.html; domain comparison only",
    )
    parser.add_argument(
        "--baseline-build-root",
        type=Path,
        help="Same-batch build root for the declared baseline index",
    )
    args = parser.parse_args(argv)
    if args.mode == "domain" and not args.domain:
        parser.error("--mode domain requires --domain")
    if args.mode != "domain" and args.domain:
        parser.error("--domain only applies to --mode domain")
    if args.mode == "quick" and any(
        (
            args.candidate,
            args.build_root,
            args.browser,
            args.performance,
        )
    ):
        parser.error(
            "quick checks have no generated-input or browser scope; use domain or delivery"
        )
    if args.baseline and args.mode != "domain":
        parser.error("--baseline is a domain comparison, not a delivery or quick check")
    if args.baseline_build_root and not args.baseline:
        parser.error("--baseline-build-root requires explicit --baseline")
    if args.mode == "mobile" and any((args.candidate, args.build_root)):
        parser.error(
            "mobile checks read .build/mobile; PC candidate/build/report inputs do not apply"
        )
    if (
        args.mode in ("domain", "delivery")
        and not args.list
        and not all((args.candidate, args.build_root))
    ):
        parser.error("domain/delivery require explicit --candidate and --build-root")
    if args.mode == "delivery" and args.only:
        parser.error("delivery cannot be narrowed with --only; use domain")
    if "cooking-performance" in args.only and not (
        args.mode == "domain"
        and args.domain == "cooking"
        and args.browser
        and args.only == ["cooking-performance"]
    ):
        parser.error(
            (
                "isolated cooking-performance requires domain cooking --browser "
                "--only cooking-performance"
            )
        )
    if "query-refinement-measurement" in args.only and not (
        args.mode == "domain"
        and args.domain == "shell"
        and args.browser
        and args.only == ["query-refinement-measurement"]
    ):
        parser.error(
            (
                "query-refinement-measurement requires isolated domain shell "
                "--browser --only query-refinement-measurement"
            )
        )
    if args.performance and args.mode != "delivery":
        parser.error("--performance requires delivery")
    if (
        args.performance
        and not args.list
        and args.candidate.resolve() == (WORK / "index.html").resolve()
    ):
        parser.error(
            "--performance requires a candidate distinct from the formal index"
        )
    if args.browser and args.mode == "domain" and args.domain == "maintenance":
        parser.error(
            (
                "--browser applies to an application domain; choose crops, fish, "
                "animals, cooking or shell"
            )
        )
    if args.css_equivalence and not (
        args.mode == "domain"
        and args.browser
        and args.baseline
        and args.baseline_build_root
    ):
        parser.error(
            (
                "--css-equivalence requires domain --browser with --baseline and "
                "--baseline-build-root"
            )
        )
    if args.interaction_performance and not (
        args.mode == "domain"
        and args.domain == "shell"
        and args.browser
        and args.only == ["interaction-performance"]
        and not any((args.performance, args.css_equivalence, args.baseline))
    ):
        parser.error(
            (
                "--interaction-performance requires domain shell --browser "
                "--only interaction-performance without other comparison scopes"
            )
        )
    if args.interaction_operations is not None and not args.interaction_performance:
        parser.error("--interaction-operations requires --interaction-performance")
    if args.mode == "mobile":
        if args.chrome is None:
            chrome = os.environ.get("CHROME_PATH")
            args.chrome = (
                Path(chrome) if chrome is not None else discover_installed_chrome()
            )
        args.playwright = args.playwright or ROOT / "node_modules/playwright"
    if args.chrome is not None:
        args.chrome = args.chrome.resolve()
    if args.playwright is not None:
        args.playwright = args.playwright.resolve()
    if args.mode == "mobile":
        args.mobile_h5_results = (
            args.output.resolve().parent
            if args.output
            else MOBILE_OUTPUT / "h5/validation"
        )
        default_output = MOBILE_OUTPUT / "validation/mobile-check-run.json"
        default_temporary = WORK / ".build/tests/mobile/check-run"
    else:
        default_output = PC_CHECK_RESULTS / "check-run.json"
        default_temporary = WORK / ".build/tests/pc/check-run"
    args.output = (args.output or default_output).resolve()
    args.temporary_root = (args.temporary_root or default_temporary).resolve()
    return args


def registry(args) -> list[Check]:
    """Small explicit command registry; no fixture source extraction or discovery."""
    py = (sys.executable, "-B", "-X", "utf8")
    node = args.node or "node"

    def p(file, *flags):
        return (*py, str(WORK / file), *map(str, flags))

    def n(file, *flags):
        return (node, str(WORK / file), *map(str, flags))

    if args.mode == "mobile":
        # These scripts consume only the current independent mobile product.
        # WeChat file inspection does not claim a developer-tools runtime result.
        return [
            Check(
                "mobile-input-set",
                ("mobile",),
                (),
                scope="mobile-input",
                target="mobile-data",
            ),
            Check(
                "mobile-data-model",
                ("mobile",),
                p("tests/model/test_mobile_fish_export.py"),
                target="mobile-data",
            ),
            Check(
                "mobile-crop-data-model",
                ("mobile",),
                p("tests/model/test_mobile_crops_export.py"),
                target="mobile-data",
            ),
            Check(
                "mobile-forage-data-model",
                ("mobile",),
                p("tests/model/test_mobile_forage_export.py"),
                target="mobile-data",
            ),
            Check(
                "mobile-equipment-data-model",
                ("mobile",),
                p("tests/model/test_mobile_equipment_export.py"),
                target="mobile-data",
            ),
            Check(
                "mobile-trinkets-data-model",
                ("mobile",),
                p("tests/model/test_mobile_trinkets_export.py"),
                target="mobile-data",
            ),
            Check(
                "mobile-artisan-data-model",
                ("mobile",),
                p("tests/model/test_mobile_artisan_export.py"),
                target="mobile-data",
            ),
            Check(
                "mobile-plants-data-model",
                ("mobile",),
                p("tests/model/test_mobile_plants_export.py"),
                target="mobile-data",
            ),
            Check(
                "mobile-animals-data-model",
                ("mobile",),
                p("tests/model/test_mobile_animals_export.py"),
                target="mobile-data",
            ),
            Check(
                "mobile-cooking-data-model",
                ("mobile",),
                p("tests/model/test_mobile_cooking_export.py"),
                ("mobile-input-set",),
                target="mobile-data",
            ),
            Check(
                "mobile-monsters-data-model",
                ("mobile",),
                p("tests/model/test_mobile_monsters_export.py"),
                ("mobile-input-set",),
                target="mobile-data",
            ),
            Check(
                "mobile-planting-planning-model",
                ("mobile",),
                n("tests/integration/check-mobile-planting-planning.cjs"),
                ("mobile-input-set",),
                target="mobile-data",
            ),
            Check(
                "mobile-waters-planning-model",
                ("mobile",),
                n("tests/model/check-mobile-water-planning.cjs"),
                ("mobile-input-set",),
                target="mobile-data",
            ),
            Check(
                "mobile-quality",
                ("mobile",),
                n("tools/mobile.mjs", "check"),
                (
                    "mobile-input-set",
                    "mobile-data-model",
                    "mobile-crop-data-model",
                    "mobile-forage-data-model",
                    "mobile-equipment-data-model",
                    "mobile-trinkets-data-model",
                    "mobile-artisan-data-model",
                    "mobile-plants-data-model",
                    "mobile-animals-data-model",
                ),
                "mobile-product",
                target="mobile-product",
            ),
            Check(
                "mobile-artifacts",
                ("mobile",),
                n("tests/integration/check-mobile-artifacts.cjs"),
                ("mobile-input-set",),
                "mobile-artifact",
                target="mobile-artifact",
            ),
            Check(
                "mobile-settings-presentation",
                ("mobile",),
                n(
                    "tests/browser/check-mobile-settings-presentation.cjs",
                    "--chrome",
                    args.chrome,
                    "--playwright",
                    args.playwright,
                    "--output",
                    args.mobile_h5_results
                    / "mobile-settings-presentation-browser.json",
                ),
                ("mobile-quality", "mobile-artifacts"),
                "browser",
                target="mobile-h5",
            ),
            Check(
                "mobile-planning",
                ("mobile",),
                n(
                    "tests/browser/check-mobile-planning.cjs",
                    "--chrome",
                    args.chrome,
                    "--playwright",
                    args.playwright,
                    "--output",
                    args.mobile_h5_results / "mobile-planning-browser.json",
                ),
                (
                    "mobile-quality",
                    "mobile-artifacts",
                    "mobile-planting-planning-model",
                    "mobile-waters-planning-model",
                ),
                "browser",
                target="mobile-h5",
            ),
            Check(
                "mobile-list-ui",
                ("mobile",),
                n(
                    "tests/browser/check-mobile-list-ui.cjs",
                    "--chrome",
                    args.chrome,
                    "--playwright",
                    args.playwright,
                    "--output",
                    args.mobile_h5_results / "mobile-list-ui-browser.json",
                ),
                ("mobile-quality", "mobile-artifacts"),
                "browser",
                target="mobile-h5",
            ),
            Check(
                "mobile-h5",
                ("mobile",),
                n(
                    "tests/browser/check-mobile-h5.cjs",
                    "--chrome",
                    args.chrome,
                    "--playwright",
                    args.playwright,
                    "--output",
                    args.mobile_h5_results / "mobile-h5-browser.json",
                ),
                ("mobile-quality", "mobile-artifacts"),
                "browser",
                target="mobile-h5",
            ),
            Check(
                "mobile-catalogue-counts",
                ("mobile",),
                n(
                    "tests/browser/check-mobile-catalogue-counts.cjs",
                    "--chrome",
                    args.chrome,
                    "--playwright",
                    args.playwright,
                    "--output",
                    args.mobile_h5_results / "mobile-catalogue-counts-browser.json",
                ),
                ("mobile-quality", "mobile-artifacts"),
                "browser",
                target="mobile-h5",
            ),
            Check(
                "mobile-catalogue-icons",
                ("mobile",),
                n(
                    "tests/browser/check-mobile-catalogue-icons.cjs",
                    "--chrome",
                    args.chrome,
                    "--playwright",
                    args.playwright,
                    "--output",
                    args.mobile_h5_results / "mobile-catalogue-icons-browser.json",
                ),
                ("mobile-quality", "mobile-artifacts"),
                "browser",
                target="mobile-h5",
            ),
            Check(
                "mobile-fish-detail",
                ("mobile",),
                n(
                    "tests/browser/check-mobile-fish-detail.cjs",
                    "--chrome",
                    args.chrome,
                    "--playwright",
                    args.playwright,
                    "--output",
                    args.mobile_h5_results / "mobile-fish-detail-browser.json",
                ),
                ("mobile-quality", "mobile-artifacts"),
                "browser",
                target="mobile-h5",
            ),
            Check(
                "mobile-forage",
                ("mobile",),
                n(
                    "tests/browser/check-mobile-forage.cjs",
                    "--chrome",
                    args.chrome,
                    "--playwright",
                    args.playwright,
                    "--output",
                    args.mobile_h5_results / "mobile-forage-browser.json",
                ),
                ("mobile-quality", "mobile-artifacts"),
                "browser",
                target="mobile-h5",
            ),
            Check(
                "mobile-seeds",
                ("mobile",),
                n(
                    "tests/browser/check-mobile-seeds.cjs",
                    "--chrome",
                    args.chrome,
                    "--playwright",
                    args.playwright,
                    "--output",
                    args.mobile_h5_results / "mobile-seeds-browser.json",
                ),
                ("mobile-quality", "mobile-artifacts"),
                "browser",
                target="mobile-h5",
            ),
            Check(
                "mobile-equipment",
                ("mobile",),
                n(
                    "tests/browser/check-mobile-equipment.cjs",
                    "--chrome",
                    args.chrome,
                    "--playwright",
                    args.playwright,
                    "--output",
                    args.mobile_h5_results / "mobile-equipment-browser.json",
                ),
                ("mobile-quality", "mobile-artifacts"),
                "browser",
                target="mobile-h5",
            ),
            Check(
                "mobile-trinkets",
                ("mobile",),
                n(
                    "tests/browser/check-mobile-trinkets.cjs",
                    "--chrome",
                    args.chrome,
                    "--playwright",
                    args.playwright,
                    "--output",
                    args.mobile_h5_results / "mobile-trinkets-browser.json",
                ),
                ("mobile-quality", "mobile-artifacts"),
                "browser",
                target="mobile-h5",
            ),
            Check(
                "mobile-artisan",
                ("mobile",),
                n(
                    "tests/browser/check-mobile-artisan.cjs",
                    "--chrome",
                    args.chrome,
                    "--playwright",
                    args.playwright,
                    "--output",
                    args.mobile_h5_results / "mobile-artisan-browser.json",
                ),
                ("mobile-quality", "mobile-artifacts"),
                "browser",
                target="mobile-h5",
            ),
            Check(
                "mobile-plants",
                ("mobile",),
                n(
                    "tests/browser/check-mobile-plants.cjs",
                    "--chrome",
                    args.chrome,
                    "--playwright",
                    args.playwright,
                    "--output",
                    args.mobile_h5_results / "mobile-plants-browser.json",
                ),
                ("mobile-quality", "mobile-artifacts"),
                "browser",
                target="mobile-h5",
            ),
            Check(
                "mobile-devices",
                ("mobile",),
                n(
                    "tests/browser/check-mobile-devices.cjs",
                    "--chrome",
                    args.chrome,
                    "--playwright",
                    args.playwright,
                    "--output",
                    args.mobile_h5_results / "mobile-devices-browser.json",
                ),
                ("mobile-quality", "mobile-artifacts"),
                "browser",
                target="mobile-h5",
            ),
            Check(
                "mobile-cooking",
                ("mobile",),
                n(
                    "tests/browser/check-mobile-cooking.cjs",
                    "--chrome",
                    args.chrome,
                    "--playwright",
                    args.playwright,
                    "--output",
                    args.mobile_h5_results / "mobile-cooking-browser.json",
                ),
                ("mobile-quality", "mobile-artifacts", "mobile-cooking-data-model"),
                "browser",
                target="mobile-h5",
            ),
            Check(
                "mobile-monsters",
                ("mobile",),
                n(
                    "tests/browser/check-mobile-monsters.cjs",
                    "--chrome",
                    args.chrome,
                    "--playwright",
                    args.playwright,
                    "--output",
                    args.mobile_h5_results / "mobile-monsters-browser.json",
                ),
                ("mobile-quality", "mobile-artifacts", "mobile-monsters-data-model"),
                "browser",
                target="mobile-h5",
            ),
            Check(
                "mobile-honey",
                ("mobile",),
                n(
                    "tests/browser/check-mobile-honey.cjs",
                    "--chrome",
                    args.chrome,
                    "--playwright",
                    args.playwright,
                    "--output",
                    args.mobile_h5_results / "mobile-honey-browser.json",
                ),
                ("mobile-quality", "mobile-artifacts"),
                "browser",
                target="mobile-h5",
            ),
            Check(
                "mobile-animals",
                ("mobile",),
                n(
                    "tests/browser/check-mobile-animals.cjs",
                    "--chrome",
                    args.chrome,
                    "--playwright",
                    args.playwright,
                    "--output",
                    args.mobile_h5_results / "mobile-animals-browser.json",
                ),
                ("mobile-quality", "mobile-artifacts"),
                "browser",
                target="mobile-h5",
            ),
        ]
    result = [
        Check(
            "item-details",
            ("crops", "fish", "animals", "cooking", "combat", "shell"),
            n("tests/model/check-item-details.cjs"),
        ),
        Check(
            "ordinary-item-facts",
            ("cooking", "shell", "maintenance"),
            p("tests/model/test_item_details.py"),
        ),
        Check(
            "combat-entity-details",
            ("combat", "shell"),
            n("tests/model/check-combat-entity-details.cjs"),
        ),
        Check(
            "profession-details",
            ("shell",),
            n("tests/model/check-profession-details.cjs"),
        ),
        Check(
            "entity-descriptor",
            ("crops", "fish", "animals", "cooking", "combat", "shell", "maintenance"),
            n("tests/model/check-entity-descriptor.cjs"),
        ),
        Check(
            "entity-directory", ("shell",), n("tests/model/check-entity-directory.cjs")
        ),
        Check(
            "comprehensive-catalogue-model",
            ("shell",),
            n("tests/model/check-comprehensive-catalogue.cjs"),
        ),
        Check(
            "comprehensive-catalogue-view",
            ("shell",),
            n("tests/integration/check-comprehensive-catalogue.cjs"),
        ),
        Check(
            "price-event-projection",
            ("crops", "fish", "cooking", "shell"),
            p("tests/model/test_price_event_projection.py"),
        ),
        Check(
            "item-detail-client",
            ("crops", "fish", "animals", "cooking", "combat", "shell"),
            n("tests/integration/check-item-detail-client.cjs"),
        ),
        Check(
            "item-detail-preview",
            ("crops", "fish", "animals", "cooking", "combat", "shell"),
            n("tests/integration/check-item-detail-preview.cjs"),
        ),
        Check(
            "table-pagination",
            ("crops", "fish", "animals", "cooking", "combat", "shell"),
            n("tests/integration/check-table-pagination.cjs"),
        ),
        Check(
            "equipment-pagination",
            ("crops", "shell"),
            n("tests/integration/check-equipment-pagination.cjs"),
        ),
        Check(
            "public-assets", ("maintenance",), p("tests/model/test_public_assets.py")
        ),
        Check("public-icons", ("maintenance",), p("tests/model/test_public_icons.py")),
        Check(
            "public-asset-import",
            ("maintenance",),
            p("tests/integration/test_public_asset_import.py"),
        ),
        Check(
            "public-evidence-import",
            ("maintenance",),
            p("tests/integration/test_public_evidence.py"),
        ),
        Check(
            "public-definitions",
            ("maintenance",),
            p("tests/model/test_public_definitions.py"),
        ),
        Check(
            "combat-catalogue",
            ("combat", "maintenance"),
            p("tests/model/test_combat_catalogue.py"),
        ),
        Check(
            "combat-equipment",
            ("combat", "maintenance"),
            p("tests/model/test_combat_equipment.py"),
        ),
        Check(
            "combat-rules",
            ("combat", "maintenance"),
            p("tests/model/test_combat_rules.py"),
        ),
        Check(
            "combat-equipment-evidence",
            ("combat", "maintenance"),
            p(
                "tests/model/check_combat_equipment_evidence.py",
                "--package",
                WORK / "data_sources",
            ),
            scope="evidence",
        ),
        Check(
            "combat-model",
            ("combat",),
            n(
                "tests/integration/check-combat-model.cjs",
                *(
                    ["--combat-build-root=" + str(args.build_root)]
                    if args.build_root
                    else []
                ),
            ),
        ),
        Check(
            "combat-search-presentation",
            ("combat",),
            n("tests/model/check-combat-search-presentation.cjs"),
        ),
        Check(
            "combat-probability",
            ("combat",),
            n("tests/model/check-combat-probability.cjs"),
        ),
        Check(
            "combat-spawn-rules",
            ("combat",),
            n("tests/model/check-combat-spawn-rules.cjs"),
        ),
        Check(
            "combat-unified-rewards",
            ("combat",),
            n("tests/model/check-combat-unified-rewards.cjs"),
        ),
        Check(
            "combat-view",
            ("combat", "shell"),
            n("tests/integration/check-combat-view.cjs"),
        ),
        Check(
            "combat-runtime",
            ("combat", "shell"),
            n("tests/integration/check-combat-runtime.cjs"),
        ),
        Check(
            "forging-filter-state",
            ("combat", "shell"),
            n("tests/integration/check-forging-filter-state.cjs"),
        ),
        Check(
            "combat-renderer",
            ("combat", "shell"),
            p("tests/integration/check_combat_renderer.py"),
        ),
        Check(
            "effective-input",
            ("crops", "fish", "animals", "cooking", "shell"),
            n("tests/model/check-effective-input.cjs"),
        ),
        Check("cooking-model", ("cooking",), n("tests/model/check-cooking-model.cjs")),
        Check(
            "cooking-application",
            ("cooking",),
            n("tests/model/check-cooking-application.cjs"),
        ),
        Check(
            "cooking-comparison",
            ("cooking",),
            n("tests/model/check-cooking-comparison.cjs"),
        ),
        Check(
            "cooking-table",
            ("cooking", "shell"),
            n("tests/integration/check-cooking-table.cjs"),
        ),
        Check(
            "cooking-view",
            ("cooking", "shell"),
            n("tests/integration/check-cooking-view.cjs"),
        ),
        Check(
            "crop-detail-view",
            ("crops", "processing"),
            n("tests/model/check-crop-detail-reuse.cjs"),
        ),
        Check(
            "shell-source-navigation",
            ("shell",),
            n("tests/integration/check-handbook-shell.cjs", "--source-navigation"),
        ),
        Check(
            "crop-applications",
            ("crops",),
            n("tests/model/check-crop-applications.cjs"),
        ),
        Check(
            "fish-application", ("fish",), n("tests/model/check-fish-application.cjs")
        ),
        Check(
            "animal-application",
            ("animals",),
            n("tests/model/check-animal-application.cjs"),
        ),
        Check(
            "pig-planning",
            ("animals", "maintenance"),
            p("tests/model/test_pig_planning.py"),
        ),
        Check("cooking-rules", ("cooking",), p("tests/model/test_cooking_rules.py")),
        Check(
            "cooking-input-states",
            ("cooking", "maintenance"),
            p("tests/model/test_cooking_inputs.py"),
        ),
        Check(
            "processing-rule-owners",
            ("cooking", "maintenance"),
            p("tests/model/test_processing_rule_owners.py"),
        ),
        Check(
            "cooking-catalogue",
            ("cooking",),
            p("tests/model/test_cooking_catalogue.py"),
        ),
        Check(
            "ingredient-sources",
            ("cooking",),
            p("tests/model/test_cooking_ingredient_sources.py"),
        ),
        Check(
            "cooking-machine-branches",
            ("cooking",),
            p("tests/model/test_cooking_machine_branches.py"),
        ),
        Check(
            "json-payload-encoding",
            ("cooking", "combat"),
            p("tests/model/test_json_payload.py"),
        ),
        Check(
            "json-payload-decoding",
            ("cooking", "combat"),
            n("tests/model/check-cooking-payload.cjs"),
        ),
        Check(
            "dom-helpers",
            ("maintenance", "shell"),
            n("tests/integration/test_dom_helpers.cjs"),
        ),
        Check(
            "dialog-dismiss",
            ("shell",),
            n("tests/integration/check-dialog-dismiss.cjs"),
        ),
        Check(
            "dialog-chrome",
            ("shell", "crops", "fish", "animals", "cooking", "combat"),
            n("tests/integration/check-dialog-chrome.cjs"),
        ),
        Check(
            "comparison-panel",
            ("cooking", "combat", "shell"),
            n("tests/integration/check-comparison-panel.cjs"),
        ),
        Check(
            "guide-help",
            ("shell", "crops", "fish", "animals", "cooking"),
            n("tests/integration/check-guide-help.cjs"),
        ),
        Check(
            "dynamic-columns",
            ("shell", "crops"),
            n("tests/integration/check-column-order-dynamic.cjs"),
        ),
        Check(
            "search-presentation",
            DOMAINS,
            n("tests/integration/check-search-presentation.cjs"),
        ),
        Check(
            "semantic-columns",
            ("shell", "fish", "crops"),
            n("tests/integration/check-semantic-columns.cjs"),
        ),
        Check(
            "processing-state", ("crops",), n("tests/model/check-processing-state.cjs")
        ),
        Check(
            "processing-equipment",
            ("crops", "fish", "animals"),
            n("tests/model/check-processing-equipment.cjs"),
        ),
        Check(
            "processing-equipment-facts",
            ("crops", "fish", "animals", "maintenance"),
            p("tests/model/test_processing_equipment.py"),
        ),
        Check(
            "processing-atlas-facts",
            ("fish", "animals", "maintenance"),
            p("tests/model/test_processing_atlases.py"),
        ),
        Check(
            "processing-atlas",
            ("fish", "animals"),
            n("tests/model/check-processing-atlas.cjs"),
        ),
        Check(
            "processing-device-scopes",
            ("crops", "fish", "animals", "shell"),
            n("tests/model/check-processing-device-scopes.cjs"),
        ),
        Check(
            "processing-device-view",
            ("crops", "fish", "animals", "shell"),
            n("tests/integration/check-processing-device-view.cjs"),
        ),
        Check(
            "source-json",
            ("cooking", "crops", "maintenance"),
            p("tests/model/test_source_json.py"),
        ),
        Check(
            "entity-coverage-inventory",
            ("maintenance",),
            p("tests/model/test_entity_coverage_inventory.py"),
            target="maintenance",
        ),
        Check(
            "season-calendar-rules",
            ("crops", "maintenance"),
            p("tests/model/test_season_calendar_rules.py"),
        ),
        Check(
            "season-calendar", ("crops",), n("tests/model/check-season-calendar.cjs")
        ),
        Check(
            "crop-season-application",
            ("crops",),
            n("tests/model/check-crop-season-application.cjs"),
        ),
        Check(
            "seasonal-report-calendar",
            ("crops", "maintenance"),
            p("tests/model/test_seasonal_report_calendar.py"),
        ),
        Check("fish-page-state", ("fish",), n("tests/model/check-fish-page-state.cjs")),
        Check(
            "table-width-contracts",
            ("shell",),
            n("tests/integration/check-table-autowidth.js"),
        ),
        Check(
            "table-width-rendering",
            ("shell",),
            n("tests/integration/check-table-autowidth.cjs"),
        ),
        Check(
            "handbook-codec-reader",
            ("maintenance", "shell"),
            n("tests/integration/check-handbook-reader.cjs"),
        ),
        Check(
            "global-conditions",
            ("shell",),
            n("tests/model/check-global-conditions.cjs"),
        ),
        Check("page-context", ("shell",), n("tests/model/check-page-context.cjs")),
        Check("page-startup", DOMAINS, n("tests/integration/check-page-startup.cjs")),
        Check(
            "shared-fish-animal-rules",
            ("fish", "animals"),
            n("tests/model/check-global-fish-animals.cjs"),
        ),
        Check(
            "crop-processing-costs",
            ("crops",),
            n("tests/model/check-crop-processing-costs.cjs"),
        ),
        Check("planting-model", ("crops",), n("tests/model/check-planting-model.cjs")),
        Check(
            "crop-content", ("crops", "shell"), n("tests/model/check-crop-content.cjs")
        ),
        Check(
            "crop-page-state", ("crops",), n("tests/model/check-crop-page-state.cjs")
        ),
        Check(
            "crop-object-seasons",
            ("crops",),
            n("tests/integration/check-crop-object-seasons.cjs"),
        ),
        Check(
            "fish-assumptions", ("fish",), n("tests/model/check-fish-assumptions.cjs")
        ),
        Check(
            "fish-season-query", ("fish",), n("tests/model/check-fish-season-query.cjs")
        ),
        Check("seed-costs", ("crops",), p("tests/model/test_seed_costs.py")),
        Check(
            "cultivation-rules",
            ("crops", "maintenance"),
            p("tests/model/test_cultivation_rules.py"),
        ),
        Check(
            "detail-domain-fields",
            ("crops", "fish", "processing", "maintenance"),
            p("tests/model/test_detail_domain_fields.py"),
        ),
        Check(
            "fish-pond-rules",
            ("fish", "maintenance"),
            p("tests/model/test_fish_pond_rules.py"),
        ),
        Check(
            "fish-capture-rules",
            ("fish", "maintenance"),
            p("tests/model/test_fish_capture_rules.py"),
        ),
        Check(
            "fish-price-rules",
            ("fish", "maintenance"),
            p("tests/model/test_fish_price_rules.py"),
        ),
        Check(
            "crop-route-rules",
            ("crops", "maintenance"),
            p("tests/model/test_crop_route_rules.py"),
        ),
        Check(
            "animal-route-rules",
            ("animals", "maintenance"),
            p("tests/model/test_animal_route_rules.py"),
        ),
        Check(
            "animal-product-prices",
            ("animals", "mobile", "maintenance"),
            p("tests/model/test_animal_product_prices.py"),
        ),
        Check(
            "planting-method-rules",
            ("crops", "maintenance"),
            p("tests/model/test_planting_method_rules.py"),
        ),
        Check(
            "fertilizer-rules",
            ("crops", "maintenance"),
            p("tests/model/test_fertilizer_rules.py"),
        ),
        Check(
            "processing-work",
            ("crops", "maintenance"),
            p("tests/model/test_processing_work.py"),
        ),
        Check(
            "crop-harvest-rules",
            ("crops", "maintenance"),
            p("tests/model/test_harvest_rules.py"),
        ),
        Check(
            "crop-return-rules",
            ("crops", "maintenance"),
            p("tests/model/test_returns_rules.py"),
        ),
        Check(
            "shop-price-rules",
            ("crops", "maintenance"),
            p("tests/model/test_shop_prices.py"),
        ),
        Check(
            "object-query-rules",
            ("crops", "maintenance"),
            p("tests/model/test_object_queries.py"),
        ),
        Check(
            "crop-aging-rules",
            ("crops", "maintenance"),
            p("tests/model/test_aging_rules.py"),
        ),
        Check("page-inputs", DOMAINS, p("tests/model/test_page_inputs.py")),
        Check(
            "fish-rendering",
            ("fish", "shell"),
            p("tests/integration/test_fish_render.py"),
        ),
        Check("page-rendering", DOMAINS, p("tests/integration/test_page_rendering.py")),
        Check("page-assembly", DOMAINS, p("tests/integration/test_page_assembly.py")),
        Check(
            "handbook-pool",
            ("maintenance", "shell"),
            p("tests/integration/test_handbook_pool.py"),
        ),
        Check(
            "shell-tables-rendering",
            ("maintenance", "shell", "crops", "fish"),
            p("tests/integration/test_shell_tables.py"),
        ),
        Check(
            "environment-inputs",
            ("maintenance",),
            p("tests/integration/test_environment_inputs.py"),
            target="maintenance",
        ),
        Check(
            "semantic-inputs",
            ("maintenance",),
            p("tests/integration/test_semantic_evidence_inputs.py"),
            target="maintenance",
        ),
        Check(
            "handbook-reader",
            ("maintenance",),
            p("tests/integration/test_handbook_content.py"),
            target="maintenance",
        ),
        Check(
            "source-tool-inputs",
            ("maintenance",),
            p("tests/integration/test_source_tool_inputs.py"),
            target="maintenance",
        ),
        Check(
            "check-runner",
            ("maintenance",),
            p("tests/integration/test_check_runner.py"),
            target="maintenance",
        ),
        Check(
            "performance-coverage",
            ("maintenance", "shell", "crops"),
            n("tests/integration/test_performance_coverage.cjs"),
        ),
        Check(
            "performance-comparison",
            ("maintenance", "shell"),
            p("tests/integration/test_browser_performance.py"),
        ),
        Check(
            "http-listener",
            ("maintenance", "shell"),
            n("tests/integration/test_http_listener.cjs"),
        ),
        Check(
            "build-boundaries",
            ("maintenance",),
            p("tests/integration/test_build_boundaries.py"),
            target="maintenance",
        ),
        Check(
            "handbook-export",
            ("maintenance",),
            p("tests/integration/test_handbook_export.py"),
            target="maintenance",
        ),
        Check("animal-state", ("animals",), n("tests/model/check-animal-state.cjs")),
        Check(
            "animal-page",
            ("animals", "shell"),
            n("tests/integration/check-animal-page.cjs"),
        ),
    ]
    if args.mode == "quick":
        return result
    candidate = args.candidate or Path("<candidate>")
    build = args.build_root or Path("<build-root>")
    output = args.output.parent
    result += [
        Check("input-set", DOMAINS, (), scope="input"),
        Check(
            "forging-presentation",
            ("combat",),
            n("tests/model/check-forging-presentation.cjs", "--build-root", build),
            ("input-set",),
            "artifact",
        ),
        Check(
            "actual-combat",
            ("combat", "shell"),
            n(
                "tests/integration/check-combat-artifacts.cjs",
                "--candidate",
                candidate,
                "--build-root",
                build,
                "--output",
                output / "combat-artifact-validation.json",
            ),
            ("input-set", "combat-model"),
            "artifact",
        ),
        Check(
            "actual-item-content",
            ("crops", "fish", "cooking", "combat", "shell"),
            n(
                "tests/integration/check-item-detail-content.cjs",
                "--candidate",
                candidate,
                "--build-root",
                build,
                "--output",
                output / "item-detail-content-validation.json",
            ),
            ("input-set", "item-details"),
            "artifact",
        ),
        Check(
            "actual-cooking",
            ("cooking", "shell"),
            n(
                "tests/integration/check-cooking-artifacts.cjs",
                "--candidate",
                candidate,
                "--build-root",
                build,
                "--output",
                output,
            ),
            ("input-set", "cooking-model"),
            "artifact",
        ),
        Check(
            "actual-payload",
            DOMAINS,
            n(
                "tests/integration/check-handbook-payload.cjs",
                "--candidate",
                candidate,
                "--build-root",
                build,
                "--output",
                output / "handbook-payload-validation.json",
            ),
            ("input-set",),
            "artifact",
        ),
        Check(
            "actual-pages",
            DOMAINS,
            p(
                "tests/integration/check_global_feature_artifacts.py",
                "--candidate",
                candidate,
                "--build-root",
                build,
                "--changes",
                "acquisition-details",
                "--output",
                output / "artifact-validation.json",
            ),
            ("input-set",),
            "artifact",
        ),
        Check(
            "actual-shell",
            ("shell",),
            n("tests/integration/check-handbook-shell.cjs"),
            ("input-set",),
            "artifact",
        ),
        Check(
            "processing-records",
            ("crops", "maintenance"),
            p(
                "tests/integration/check_processing_records.py",
                candidate,
                "--output",
                output / "processing-records-validation.json",
            ),
            ("input-set",),
            "artifact",
        ),
        Check(
            "actual-crop-model",
            ("crops",),
            n("tests/model/check-planting-model.cjs", "--candidate", candidate),
            ("input-set",),
            "artifact",
        ),
        Check(
            "crop-semantic-columns",
            ("crops", "shell"),
            p(
                "tests/integration/check_crop_semantic_columns.py",
                "--build-root",
                build,
            ),
            ("input-set",),
            "scenario",
        ),
        Check(
            "actual-fish-assumptions",
            ("fish",),
            n(
                "tests/model/check-fish-assumptions.cjs",
                "--build-root",
                build,
                "--output",
                output / "fish-assumptions-model-check.json",
            ),
            ("input-set",),
            "artifact",
        ),
        Check(
            "crop-regressions",
            ("crops",),
            p("tests/model/check_crop_models.py", "--build-root", build),
            ("input-set",),
            "scenario",
        ),
        Check(
            "crop-calendars",
            ("crops",),
            p("tests/model/check-planting-fertilizer.py", "--build-root", build),
            ("input-set",),
            "scenario",
        ),
        Check(
            "crop-availability",
            ("crops",),
            p("tests/model/check-planting-availability.py", "--build-root", build),
            ("input-set",),
            "scenario",
        ),
        Check(
            "crop-workload",
            ("crops",),
            p("tests/model/check-planting-workload.py", "--build-root", build),
            ("input-set",),
            "scenario",
        ),
        Check(
            "recipe-evidence",
            ("crops",),
            p("tests/model/check-recipe-audit.py", "--build-root", build),
            ("input-set",),
            "scenario",
        ),
        Check(
            "crop-captured-evidence",
            ("crops",),
            p(
                "tests/model/check-vanilla.py",
                "--build-root",
                build,
                "--profile",
                "vanilla",
            ),
            ("input-set",),
            "artifact",
        ),
        Check(
            "farming-price-rules",
            ("crops",),
            p("tests/model/check_farming_prices.py", "--build-root", build),
            ("input-set",),
            "artifact",
        ),
        Check(
            "fish-captured-rules",
            ("fish",),
            p("tests/model/check-fish-profiles.py", "--build-root", build),
            ("input-set",),
            "scenario",
        ),
        Check(
            "pond-probability",
            ("fish",),
            p("tests/model/check-fish-ponds.py", "--build-root", build),
            ("input-set",),
            "scenario",
        ),
        Check(
            "pond-capacity",
            ("fish",),
            p("tests/model/check-pond-expansion.py", "--build-root", build),
            ("input-set",),
            "scenario",
        ),
        Check(
            "fishing-probability",
            ("fish",),
            n("tests/model/check-fishing-rules.cjs", "--build-root", build),
            ("input-set",),
            "artifact",
        ),
        Check(
            "pond-quantity-sorting",
            ("fish",),
            n("tests/integration/check-pond-quantity-sort.cjs"),
            ("input-set",),
            "artifact",
        ),
        Check(
            "pond-season-queries",
            ("fish",),
            n("tests/integration/check-pond-season-query.cjs"),
            ("input-set", "fish-season-query"),
            "artifact",
        ),
        Check(
            "fish-site-columns",
            ("fish", "shell"),
            n("tests/integration/check-fish-site-columns.cjs"),
            ("input-set",),
            "component",
        ),
        Check(
            "animal-captured-rules",
            ("animals",),
            p("tests/model/check_animals_verified.py", "--build-root", build),
            ("input-set",),
            "scenario",
        ),
        Check(
            "animal-model-rules",
            ("animals",),
            n("tests/model/check-animals-verified.cjs", "--build-root", build),
            ("input-set",),
            "artifact",
        ),
        Check(
            "fish-animal-content",
            ("fish", "animals"),
            n("tests/model/check-fish-animal-content.cjs", "--build-root", build),
            ("input-set",),
            "artifact",
        ),
        Check(
            "metadata-rendering",
            DOMAINS,
            p("tests/integration/check_guide_metadata.py"),
            ("input-set",),
            "source",
        ),
        Check(
            "page-unions",
            ("crops",),
            n("tests/integration/check-page-unions.cjs"),
            ("input-set",),
            "artifact",
        ),
        Check(
            "current-views",
            ("crops", "shell"),
            n("tests/integration/check-current-views.cjs"),
            ("input-set",),
            "artifact",
        ),
        Check(
            "actual-animal-page",
            ("animals", "shell"),
            n("tests/integration/check-animal-page.cjs", "--candidate", candidate),
            ("input-set",),
            "artifact",
        ),
        Check(
            "crop-integration",
            ("crops",),
            p(
                "tests/integration/check_global_crop_processing.py",
                "--candidate",
                candidate,
                "--build-root",
                build,
            ),
            (
                "input-set",
                "processing-records",
                "crop-regressions",
                "crop-calendars",
                "crop-availability",
                "crop-workload",
                "recipe-evidence",
                "farming-price-rules",
            ),
            "artifact",
        ),
    ]
    if args.baseline and args.baseline_build_root:
        result.append(
            Check(
                "architecture-semantics",
                DOMAINS,
                p(
                    "tests/integration/check_architecture_semantics.py",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--baseline",
                    args.baseline,
                    "--baseline-build-root",
                    args.baseline_build_root,
                    "--output",
                    output / "architecture-semantics-validation.json",
                ),
                ("input-set",),
                "comparison",
            )
        )
    if args.mode == "domain" and (
        "functional-content" in args.only
        or (args.baseline and not args.baseline_build_root)
    ):
        result.append(
            Check(
                "functional-content",
                DOMAINS,
                p(
                    "tests/integration/check_performance_content.py",
                    "--candidate",
                    candidate,
                    "--baseline",
                    args.baseline or WORK / "index.html",
                    "--baseline-build-root",
                    args.baseline_build_root or WORK / PC_FORMAL_ROOT,
                    "--output",
                    output / "performance-content-validation.json",
                ),
                ("input-set",),
                "comparison",
            )
        )
    if args.mode == "delivery" or args.browser:
        result.append(
            Check(
                "chrome-comprehensive-catalogue",
                ("shell",),
                n(
                    "tests/browser/entity-details.cjs",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--output",
                    output / "comprehensive-catalogue-browser.json",
                    "--temp",
                    args.temporary_root / "comprehensive-catalogue-browser",
                    "--visual-output",
                    args.temporary_root / "comprehensive-catalogue-visual",
                    "--visual-topics",
                    "catalogue-main,catalogue-filtered,catalogue-wine-effect,catalogue-cloth-price",
                    "--cases",
                    "catalogue-native-universe,"
                    "catalogue-query-table,"
                    "catalogue-native-details,"
                    "catalogue-content-lifecycle,"
                    "catalogue-load-recovery,"
                    "catalogue-effect-summary",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                ),
                (
                    "input-set",
                    "actual-payload",
                    "entity-directory",
                    "comprehensive-catalogue-model",
                    "comprehensive-catalogue-view",
                ),
                "browser",
            )
        )
        result.append(
            Check(
                "chrome-crop-honey-names",
                ("crops", "shell"),
                n(
                    "tests/browser/crop-honey-names.cjs",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--output",
                    output / "crop-honey-names-browser.json",
                    "--temp",
                    args.temporary_root / "crop-honey-names-browser",
                    "--visual-output",
                    args.temporary_root / "crop-honey-names-visual",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                ),
                ("input-set", "actual-payload", "crop-applications"),
                "browser",
            )
        )
        result.append(
            Check(
                "chrome-combat-location-copy",
                ("combat", "shell"),
                n(
                    "tests/browser/combat-location-copy.cjs",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--output",
                    output / "location-player-copy-browser.json",
                    "--temp",
                    args.temporary_root / "location-player-copy-browser",
                    "--visual-output",
                    args.temporary_root / "location-player-copy-visual",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                ),
                ("input-set", "actual-payload", "actual-combat"),
                "browser",
            )
        )
        result.append(
            Check(
                "chrome-combat-query-clarity",
                ("combat", "shell"),
                n(
                    "tests/browser/combat-query-clarity.cjs",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--output",
                    output / "combat-query-clarity-browser.json",
                    "--temp",
                    args.temporary_root / "combat-query-clarity-browser",
                    "--visual-output",
                    args.temporary_root / "combat-query-clarity-visual",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                ),
                (
                    "input-set",
                    "actual-payload",
                    "actual-combat",
                    "combat-view",
                    "combat-runtime",
                ),
                "browser",
            )
        )
        result.append(
            Check(
                "chrome-processing-device-scopes",
                ("crops", "fish", "animals", "shell"),
                n(
                    "tests/browser/processing-device-scopes.cjs",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--output",
                    output / "processing-device-scopes-browser.json",
                    "--temp",
                    args.temporary_root / "processing-device-scopes",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                ),
                (
                    "input-set",
                    "actual-payload",
                    "processing-device-scopes",
                    "processing-device-view",
                ),
                "browser",
            )
        )
        result.append(
            Check(
                "chrome-entity-details",
                ("crops", "fish", "animals", "cooking", "combat", "shell"),
                n(
                    "tests/browser/entity-details.cjs",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--output",
                    output / "entity-details-browser.json",
                    "--temp",
                    args.temporary_root / "entity-details",
                    "--visual-output",
                    args.temporary_root / "entity-details-visual",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                ),
                (
                    "input-set",
                    "actual-payload",
                    "item-details",
                    "item-detail-client",
                    "fish-application",
                    "fish-page-state",
                ),
                "browser",
            )
        )
        result.append(
            Check(
                "chrome-fish-query-details",
                ("fish", "shell"),
                n(
                    "tests/browser/fish-query-details.cjs",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--output",
                    output / "fish-query-details-browser.json",
                    "--temp",
                    args.temporary_root / "fish-query-details",
                    "--visual-output",
                    args.temporary_root / "fish-query-details-visual",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                ),
                ("input-set", "actual-payload", "fish-application", "fish-page-state"),
                "browser",
            )
        )
        result.append(
            Check(
                "chrome-animal-pig-planning",
                ("animals", "shell"),
                n(
                    "tests/browser/animal-equipment-control-layout.cjs",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--output",
                    output / "animal-pig-planning-browser.json",
                    "--temp",
                    args.temporary_root / "animal-pig-planning",
                    "--views",
                    "pig-planning",
                    "--devices",
                    "pc1366,pc1920",
                    "--visual-output",
                    args.temporary_root / "animal-pig-planning-visual",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                ),
                (
                    "input-set",
                    "actual-payload",
                    "actual-animal-page",
                    "animal-model-rules",
                    "pig-planning",
                ),
                "browser",
            )
        )
        result.append(
            Check(
                "chrome-combat-forging-localization",
                ("combat", "shell"),
                n(
                    "tests/browser/combat-forging-localization.cjs",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--output",
                    output / "forging-player-text-browser.json",
                    "--temp",
                    args.temporary_root / "forging-player-text-browser",
                    "--visual-output",
                    args.temporary_root / "forging-player-text-visual",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                ),
                ("input-set", "actual-payload", "actual-combat", "combat-view"),
                "browser",
            )
        )
        result.append(
            Check(
                "chrome-combat-trinket-reforge",
                ("combat", "shell"),
                n(
                    "tests/browser/trinket-reforge.cjs",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--output",
                    output / "trinket-reforge-browser.json",
                    "--temp",
                    args.temporary_root / "trinket-reforge-browser",
                    "--visual-output",
                    args.temporary_root / "trinket-reforge-visual",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                ),
                (
                    "input-set",
                    "actual-payload",
                    "actual-combat",
                    "combat-view",
                    "combat-runtime",
                ),
                "browser",
            )
        )
        result.append(
            Check(
                "chrome-forging-query-reading",
                ("combat", "shell"),
                n(
                    "tests/browser/forging-query-reading.cjs",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--output",
                    output / "forging-query-reading-browser.json",
                    "--temp",
                    args.temporary_root / "forging-query-reading-browser",
                    "--visual-output",
                    args.temporary_root / "forging-query-reading-visual",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                ),
                (
                    "input-set",
                    "actual-payload",
                    "actual-combat",
                    "combat-view",
                    "combat-runtime",
                    "forging-filter-state",
                    "forging-presentation",
                ),
                "browser",
            )
        )
        result.append(
            Check(
                "chrome-combat-workshop-clarity",
                ("combat", "shell"),
                n(
                    "tests/browser/workshop-clarity.cjs",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--output",
                    output / "workshop-clarity-browser.json",
                    "--temp",
                    args.temporary_root / "workshop-clarity-browser",
                    "--visual-output",
                    args.temporary_root / "workshop-clarity-visual",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                ),
                ("input-set", "actual-payload", "actual-combat", "combat-view"),
                "browser",
            )
        )
        if args.only == ["forging-player-text-performance"]:
            result.append(
                Check(
                    "forging-player-text-performance",
                    ("combat", "shell"),
                    n(
                        "tests/browser/forging-player-text-performance.cjs",
                        "--phase",
                        "after",
                        "--candidate",
                        candidate,
                        "--output",
                        output / "forging-player-text-performance-after.json",
                        "--baseline",
                        PC_PERFORMANCE_REFERENCE
                        / "forging-player-text-performance-before.json",
                        "--temp",
                        args.temporary_root / "forging-player-text-performance",
                        "--playwright",
                        args.playwright or Path("<playwright>"),
                        "--chrome",
                        args.chrome or Path("<chrome>"),
                    ),
                    ("input-set",),
                    "performance",
                )
            )
        result.append(
            Check(
                "chrome-combat-skill-experience",
                ("combat", "shell"),
                n(
                    "tests/browser/combat-skill-experience.cjs",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--output",
                    output / "combat-skill-experience-browser.json",
                    "--temp",
                    args.temporary_root / "combat-skill-experience-browser",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                ),
                (
                    "input-set",
                    "actual-payload",
                    "actual-combat",
                    "combat-view",
                    "combat-runtime",
                ),
                "browser",
            )
        )
        result.append(
            Check(
                "chrome-combat-player-information",
                ("combat", "shell"),
                n(
                    "tests/browser/combat-player-information.cjs",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--output",
                    output / "combat-player-information-browser.json",
                    "--temp",
                    args.temporary_root / "combat-player-information-browser",
                    "--visual-output",
                    args.temporary_root / "combat-player-information-visual",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                ),
                (
                    "input-set",
                    "actual-payload",
                    "actual-combat",
                    "combat-view",
                    "combat-runtime",
                ),
                "browser",
            )
        )
        if args.only == ["combat-player-information-performance"]:
            result.append(
                Check(
                    "combat-player-information-performance",
                    ("combat", "shell"),
                    n(
                        "tests/browser/combat-player-information-performance.cjs",
                        "--phase",
                        "after",
                        "--candidate",
                        candidate,
                        "--output",
                        output / "combat-player-information-performance-after.json",
                        "--baseline",
                        PC_PERFORMANCE_REFERENCE
                        / "combat-player-information-performance-before.json",
                        "--temp",
                        args.temporary_root / "combat-player-information-performance",
                        "--playwright",
                        args.playwright or Path("<playwright>"),
                        "--chrome",
                        args.chrome or Path("<chrome>"),
                    ),
                    ("input-set",),
                    "performance",
                )
            )
        if args.only == ["planning-atlas-performance"]:
            result.append(
                Check(
                    "planning-atlas-performance",
                    ("crops", "fish", "animals", "shell"),
                    n(
                        "tests/browser/planning-atlas-performance.cjs",
                        "--phase",
                        "after",
                        "--candidate",
                        candidate,
                        "--output",
                        output / "planning-atlas-performance-after.json",
                        "--baseline",
                        PC_PERFORMANCE_REFERENCE
                        / "planning-atlas-performance-before.json",
                        "--temp",
                        args.temporary_root / "planning-atlas-performance",
                        "--playwright",
                        args.playwright or Path("<playwright>"),
                        "--chrome",
                        args.chrome or Path("<chrome>"),
                    ),
                    ("input-set",),
                    "performance",
                )
            )
        result.append(
            Check(
                "chrome-search-presentation",
                DOMAINS,
                n(
                    "tests/browser/search-presentation.cjs",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--output",
                    output / "search-presentation-browser.json",
                    "--temp",
                    args.temporary_root / "search-presentation-browser",
                    "--visual-output",
                    args.temporary_root / "search-presentation-visual",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                ),
                ("input-set", "actual-payload", "search-presentation"),
                "browser",
            )
        )
        if args.only == ["search-presentation-performance"]:
            result.append(
                Check(
                    "search-presentation-performance",
                    DOMAINS,
                    n(
                        "tests/browser/search-presentation.cjs",
                        "--phase",
                        "after",
                        "--candidate",
                        candidate,
                        "--output",
                        output / "search-presentation-performance-after.json",
                        "--baseline",
                        PC_PERFORMANCE_REFERENCE
                        / "search-presentation-performance-before.json",
                        "--temp",
                        args.temporary_root / "search-presentation-performance",
                        "--playwright",
                        args.playwright or Path("<playwright>"),
                        "--chrome",
                        args.chrome or Path("<chrome>"),
                    ),
                    ("input-set",),
                    "performance",
                )
            )
        if (
            args.mode == "domain"
            and args.browser
            and args.only == ["combat-monster-details-performance"]
        ):
            result.append(
                Check(
                    "combat-monster-details-performance",
                    ("combat", "shell"),
                    n(
                        "tests/browser/combat-monster-details-performance.cjs",
                        "--candidate",
                        candidate,
                        "--baseline",
                        PC_PERFORMANCE_REFERENCE
                        / "combat-filter-monster-performance-before.json",
                        "--output",
                        output / "combat-filter-monster-performance-after.json",
                        "--temp",
                        args.temporary_root / "combat-monster-details-performance",
                        "--playwright",
                        args.playwright or Path("<playwright>"),
                        "--chrome",
                        args.chrome or Path("<chrome>"),
                    ),
                    ("input-set",),
                    "performance",
                )
            )
        if args.only == ["combat-equipment-performance"]:
            result.append(
                Check(
                    "combat-equipment-performance",
                    ("combat", "shell"),
                    n(
                        "tests/browser/combat-equipment-performance.cjs",
                        "--phase",
                        "after",
                        "--candidate",
                        candidate,
                        "--output",
                        output / "combat-equipment-performance-after.json",
                        "--baseline",
                        PC_PERFORMANCE_REFERENCE
                        / "combat-equipment-performance-before.json",
                        "--temp",
                        args.temporary_root / "combat-equipment-performance",
                        "--playwright",
                        args.playwright or Path("<playwright>"),
                        "--chrome",
                        args.chrome or Path("<chrome>"),
                    ),
                    ("input-set",),
                    "performance",
                )
            )
        if args.only == ["combat-readability-performance"]:
            result.append(
                Check(
                    "combat-readability-performance",
                    ("combat", "shell"),
                    n(
                        "tests/browser/combat-readability-performance.cjs",
                        "--phase",
                        "after",
                        "--candidate",
                        candidate,
                        "--output",
                        output / "combat-readability-performance-after.json",
                        "--baseline",
                        PC_PERFORMANCE_REFERENCE
                        / "combat-readability-performance-before.json",
                        "--temp",
                        args.temporary_root / "combat-readability-performance",
                        "--playwright",
                        args.playwright or Path("<playwright>"),
                        "--chrome",
                        args.chrome or Path("<chrome>"),
                    ),
                    ("input-set",),
                    "performance",
                )
            )
        if args.only == ["combat-performance"]:
            result.append(
                Check(
                    "combat-performance",
                    ("combat", "shell"),
                    n(
                        "tests/browser/combat-performance.cjs",
                        "--phase",
                        "after",
                        "--candidate",
                        candidate,
                        "--output",
                        output / "combat-module-performance-after.json",
                        "--baseline",
                        PC_PERFORMANCE_REFERENCE
                        / "combat-module-performance-before.json",
                        "--temporary-root",
                        args.temporary_root / "combat-performance",
                        "--playwright",
                        args.playwright or Path("<playwright>"),
                        "--chrome",
                        args.chrome or Path("<chrome>"),
                    ),
                    ("input-set",),
                    "performance",
                )
            )
        result.append(
            Check(
                "chrome-combat-module",
                ("combat", "shell"),
                n(
                    "tests/browser/combat-module.cjs",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--output",
                    output / "combat-browser-validation.json",
                    "--temp",
                    args.temporary_root / "combat-browser",
                    "--visual-output",
                    args.temporary_root / "combat-visual",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                ),
                ("input-set", "actual-payload", "actual-combat"),
                "browser",
            )
        )
        result.append(
            Check(
                "chrome-combat-equipment-query",
                ("combat", "shell"),
                n(
                    "tests/browser/combat-equipment-query.cjs",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--output",
                    output / "combat-equipment-query-browser.json",
                    "--temp",
                    args.temporary_root / "combat-equipment-query-browser",
                    "--visual-output",
                    args.temporary_root / "combat-equipment-query-visual",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                ),
                ("input-set", "actual-payload", "actual-combat"),
                "browser",
            )
        )
        result.append(
            Check(
                "chrome-combat-search-details",
                ("combat", "shell"),
                n(
                    "tests/browser/combat-search-details.cjs",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--output",
                    output / "combat-search-details-browser.json",
                    "--temp",
                    args.temporary_root / "combat-search-details-browser",
                    "--visual-output",
                    args.temporary_root / "combat-search-details-visual",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                ),
                (
                    "input-set",
                    "actual-payload",
                    "actual-combat",
                    "combat-model",
                    "combat-view",
                    "combat-runtime",
                    "search-presentation",
                ),
                "browser",
            )
        )
        for check_id, flow in (
            ("home-navigation-performance", "navigation"),
            ("home-load-performance", "home"),
        ):
            if args.only == [check_id]:
                result.append(
                    Check(
                        check_id,
                        ("shell",),
                        n(
                            "tests/browser/home-navigation-performance.cjs",
                            "--phase",
                            "after",
                            "--flow",
                            flow,
                            "--candidate",
                            candidate,
                            "--output",
                            output,
                            "--temporary-root",
                            args.temporary_root / "home-performance",
                            "--playwright",
                            args.playwright or Path("<playwright>"),
                            "--chrome",
                            args.chrome or Path("<chrome>"),
                        ),
                        ("input-set",),
                        "performance",
                    )
                )
        for check_id, domains, script in (
            (
                "chrome-crop-planning-clarity",
                ("crops", "shell"),
                "crop-planning-clarity.cjs",
            ),
            (
                "chrome-control-groups",
                ("fish", "animals", "shell"),
                "control-groups.cjs",
            ),
        ):
            result.append(
                Check(
                    check_id,
                    domains,
                    n(
                        "tests/browser/" + script,
                        "--candidate",
                        candidate,
                        "--build-root",
                        build,
                        "--output",
                        output / (check_id + ".json"),
                        "--temp",
                        args.temporary_root / check_id,
                        "--playwright",
                        args.playwright or Path("<playwright>"),
                        "--chrome",
                        args.chrome or Path("<chrome>"),
                    ),
                    ("input-set", "actual-payload"),
                    "browser",
                )
            )
        result.append(
            Check(
                "chrome-animal-equipment-layout",
                ("animals", "fish", "shell"),
                n(
                    "tests/browser/animal-equipment-control-layout.cjs",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--output",
                    output / "animal-equipment-layout-browser.json",
                    "--temp",
                    args.temporary_root / "animal-equipment-layout-chrome",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                ),
                ("input-set", "actual-payload", "actual-animal-page"),
                "browser",
            )
        )
        result.append(
            Check(
                "chrome-processing-navigation-help",
                ("shell", "crops", "animals", "fish"),
                n(
                    "tests/browser/processing-navigation-help.cjs",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--output",
                    output / "processing-navigation-help-browser.json",
                    "--temp",
                    args.temporary_root / "processing-navigation-help-chrome",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                ),
                ("input-set", "actual-payload", "actual-shell"),
                "browser",
            )
        )
        result.append(
            Check(
                "chrome-table-presentation",
                ("shell", "crops", "fish", "animals", "cooking", "combat"),
                n(
                    "tests/browser/table-presentation.cjs",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--output",
                    output / "table-presentation-browser.json",
                    "--temp",
                    args.temporary_root / "table-presentation-chrome",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                ),
                ("input-set", "actual-payload", "actual-shell"),
                "browser",
            )
        )
        result.append(
            Check(
                "chrome-module-home",
                ("shell",),
                n(
                    "tests/browser/home-modules.cjs",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--output",
                    output / "module-home-browser.json",
                    "--temp",
                    args.temporary_root / "module-home-chrome",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                    "--presentations",
                    "desktop",
                ),
                ("input-set", "actual-payload", "actual-shell"),
                "browser",
            )
        )
        result.append(
            Check(
                "fish-location-alignment",
                ("fish", "shell"),
                n(
                    "tests/browser/fish-location-alignment.cjs",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--output",
                    output / "fish-location-alignment-browser",
                    "--temp",
                    args.temporary_root / "fish-location-alignment-chrome",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                ),
                ("input-set", "actual-payload"),
                "browser",
            )
        )
        result.append(
            Check(
                "processing-device-actions",
                ("crops", "shell"),
                n(
                    "tests/browser/processing-device-actions.cjs",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--output",
                    output / "processing-device-actions-browser.json",
                    "--temp",
                    args.temporary_root / "processing-device-actions",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                ),
                ("input-set", "actual-payload"),
                "browser",
            )
        )
        if args.css_equivalence:
            result.append(
                Check(
                    "chrome-css-equivalence",
                    DOMAINS,
                    n(
                        "tests/browser/css-equivalence.cjs",
                        "--baseline",
                        args.baseline / "index.html",
                        "--candidate",
                        candidate,
                        "--baseline-build",
                        args.baseline_build_root,
                        "--candidate-build",
                        build,
                        "--output",
                        args.temporary_root / "css-equivalence",
                        "--temp",
                        args.temporary_root / "css-equivalence-temp",
                        "--playwright",
                        args.playwright or Path("<playwright>"),
                        "--chrome",
                        args.chrome or Path("<chrome>"),
                    ),
                    (
                        "input-set",
                        "actual-payload",
                        "actual-pages",
                        "architecture-semantics",
                    ),
                    "browser",
                )
            )
        browser_args = (
            "--candidate",
            candidate,
            "--output",
            args.temporary_root / "browser",
            "--temp",
            args.temporary_root / "chrome",
            "--playwright",
            args.playwright or Path("<playwright>"),
            "--chrome",
            args.chrome or Path("<chrome>"),
        )
        result.append(
            Check(
                "processing-atlases-season-profit",
                ("crops", "fish", "animals", "shell"),
                n(
                    "tests/browser/processing-atlases-season-profit.cjs",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--output",
                    output / "processing-atlases-season-profit-browser.json",
                    "--temp",
                    args.temporary_root / "processing-atlases-season-profit-chrome",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                ),
                ("input-set", "actual-payload", "actual-pages"),
                "browser",
            )
        )
        result.append(
            Check(
                "chrome-query-controls",
                ("crops", "fish", "animals", "cooking", "shell"),
                n(
                    "tests/browser/query-controls.cjs",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--output",
                    args.temporary_root / "query-controls-browser",
                    "--temp",
                    args.temporary_root / "query-controls-chrome",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                ),
                (
                    "input-set",
                    "actual-payload",
                    "actual-pages",
                    "actual-cooking",
                    "actual-animal-page",
                ),
                "browser",
            )
        )
        for identity, script, cases, dependencies in (
            (
                "chrome-pc-filter-controls",
                "pc-filter-controls.cjs",
                "desktop-columns,desktop-direct-filters",
                ("input-set", "actual-payload", "actual-pages", "actual-animal-page"),
            ),
            (
                "chrome-pc-table-settings",
                "pc-table-settings.cjs",
                "pc-columns",
                (
                    "input-set",
                    "actual-payload",
                    "actual-pages",
                    "actual-cooking",
                    "actual-animal-page",
                ),
            ),
            (
                "chrome-pc-table-density",
                "pc-table-density.cjs",
                "desktop-geometry",
                (
                    "input-set",
                    "actual-payload",
                    "actual-pages",
                    "actual-animal-page",
                    "actual-cooking",
                ),
            ),
        ):
            result.append(
                Check(
                    identity,
                    ("crops", "fish", "animals", "cooking", "shell"),
                    n(
                        "tests/browser/" + script,
                        "--candidate",
                        candidate,
                        "--build-root",
                        build,
                        "--output",
                        args.temporary_root / identity,
                        "--temp",
                        args.temporary_root / (identity + "-chrome"),
                        "--cases",
                        cases,
                        "--playwright",
                        args.playwright or Path("<playwright>"),
                        "--chrome",
                        args.chrome or Path("<chrome>"),
                    ),
                    dependencies,
                    "browser",
                    target="pc",
                )
            )
        result.append(
            Check(
                "chrome-cooking-ingredient-overview",
                ("cooking", "shell"),
                n(
                    "tests/browser/cooking-ingredient-overview.cjs",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--output",
                    output / "cooking-ingredient-overview-browser.json",
                    "--temp",
                    args.temporary_root / "cooking-ingredient-overview-browser",
                    "--visual-output",
                    args.temporary_root / "cooking-ingredient-overview-visual",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                ),
                (
                    "input-set",
                    "actual-payload",
                    "actual-cooking",
                    "cooking-model",
                    "cooking-application",
                ),
                "browser",
            )
        )
        result.append(
            Check(
                "chrome-cooking-presets",
                ("cooking", "shell"),
                n(
                    "tests/browser/cooking-presets.cjs",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--output",
                    output / "cooking-duration-presets-browser.json",
                    "--temp",
                    args.temporary_root / "cooking-presets-browser",
                    "--visual-output",
                    args.temporary_root / "cooking-presets-visual",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                ),
                (
                    "input-set",
                    "actual-payload",
                    "actual-cooking",
                    "cooking-application",
                    "cooking-view",
                ),
                "browser",
            )
        )
        result.append(
            Check(
                "chrome-cooking-comparison",
                ("cooking", "combat", "shell"),
                n(
                    "tests/browser/cooking-comparison.cjs",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--output",
                    output / "cooking-comparison-browser.json",
                    "--temp",
                    args.temporary_root / "cooking-comparison-browser",
                    "--visual-output",
                    args.temporary_root / "cooking-comparison-visual",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                ),
                (
                    "input-set",
                    "actual-payload",
                    "comparison-panel",
                    "cooking-comparison",
                ),
                "browser",
            )
        )
        result.append(
            Check(
                "chrome-cooking",
                ("cooking", "shell"),
                n(
                    "tests/browser/cooking.cjs",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--output",
                    args.temporary_root / "cooking-browser",
                    "--temp",
                    args.temporary_root / "cooking-chrome",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                ),
                ("actual-payload", "actual-cooking"),
                "browser",
            )
        )
        result.append(
            Check(
                "chrome-planning-devices",
                ("shell", "fish", "animals", "cooking", "crops"),
                n(
                    "tests/browser/planning-devices.cjs",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--output",
                    args.temporary_root / "planning-devices-browser.json",
                    "--temp",
                    args.temporary_root / "planning-devices-chrome",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                ),
                ("input-set", "actual-payload", "actual-pages"),
                "browser",
            )
        )
        result.append(
            Check(
                "chrome-global",
                ("shell", "fish", "animals", "crops"),
                n(
                    "tests/browser/global-features.cjs",
                    *browser_args,
                    "--build-root",
                    build,
                ),
                ("actual-payload", "actual-pages"),
                "browser",
            )
        )
        result.append(
            Check(
                "chrome-r5-state-lifecycle",
                ("shell", "fish", "crops"),
                n("tests/browser/r5-state-lifecycle.cjs", *browser_args),
                (
                    "actual-payload",
                    "actual-pages",
                    "processing-records",
                    "fish-page-state",
                    "processing-state",
                    "semantic-columns",
                ),
                "browser",
            )
        )
        result.append(
            Check(
                "chrome-r5-crops-animals",
                ("shell", "crops", "animals"),
                n(
                    "tests/browser/r5-crops-animals.cjs",
                    *browser_args,
                    "--build-root",
                    build,
                ),
                (
                    "actual-payload",
                    "actual-pages",
                    "crop-page-state",
                    "actual-animal-page",
                    "semantic-columns",
                ),
                "browser",
            )
        )
        if args.mode == "delivery" or args.domain == "crops":
            result.append(
                Check(
                    "chrome-crops",
                    ("crops",),
                    n(
                        "tests/browser/seed-values-notes.cjs",
                        *browser_args,
                        "--build-root",
                        build,
                        "--focus",
                        "crop-profit-notes",
                        "--width",
                        "1920",
                    ),
                    ("actual-payload", "actual-pages", "crop-integration"),
                    "browser",
                )
            )
        if args.mode == "delivery" or args.domain in ("animals", "shell"):
            result.append(
                Check(
                    "chrome-current-interactions",
                    ("animals", "shell"),
                    n("tests/browser/current-interactions.cjs", *browser_args),
                    ("actual-payload", "actual-pages", "actual-animal-page"),
                    "browser",
                )
            )
        result.append(
            Check(
                "chrome-object-queries",
                ("crops", "fish", "animals", "shell"),
                n(
                    "tests/browser/object-queries.cjs",
                    *browser_args,
                    "--build-root",
                    build,
                ),
                (
                    "actual-payload",
                    "actual-pages",
                    "crop-object-seasons",
                    "pond-season-queries",
                    "actual-animal-page",
                ),
                "browser",
            )
        )
    for check_id, phase in (
        ("chrome-query-refinement", "functional"),
        ("query-refinement-measurement", "measure"),
    ):
        # Large targeted diagnostics run only by explicit identity, never as an
        # incidental addition to ordinary delivery or historical budgets.
        if args.only == [check_id] and args.browser:
            result.append(
                Check(
                    check_id,
                    DOMAINS,
                    n(
                        "tests/browser/performance-refinement.cjs",
                        "--candidate",
                        candidate,
                        "--build-root",
                        build,
                        "--output",
                        args.temporary_root / check_id,
                        "--temp",
                        args.temporary_root / (check_id + "-temp"),
                        "--playwright",
                        args.playwright or Path("<playwright>"),
                        "--chrome",
                        args.chrome or Path("<chrome>"),
                        "--phase",
                        phase,
                    ),
                    ("input-set",),
                    "browser" if phase == "functional" else "performance",
                )
            )
    if args.interaction_performance:
        result.append(
            Check(
                "interaction-performance",
                DOMAINS,
                n(
                    "tests/browser/interaction-performance.cjs",
                    "--candidate",
                    candidate,
                    "--output",
                    args.temporary_root / "interaction-performance",
                    "--temp",
                    args.temporary_root / "interaction-chrome",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                    *(
                        ["--operations", ",".join(args.interaction_operations)]
                        if args.interaction_operations is not None
                        else []
                    ),
                ),
                ("input-set",),
                "performance",
            )
        )
    if args.performance or args.only == ["catalogue-performance"]:
        result.append(
            Check(
                "catalogue-performance",
                ("shell",),
                n(
                    "tests/browser/catalogue-performance.cjs",
                    "--candidate",
                    candidate,
                    "--build-root",
                    build,
                    "--output",
                    output / "comprehensive-catalogue-catalogue-performance.json",
                    "--temp",
                    args.temporary_root / "catalogue-performance",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                ),
                ("input-set",),
                "performance",
            )
        )
    if args.performance:
        for name, kinds in (
            ("planting-animals", "planting,animals"),
            ("fish-processing", "fish,processing"),
        ):
            check_id = "navigation-performance-" + name
            baseline_id = "navigation-baseline-" + name
            measurements = args.temporary_root / f"navigation-{name}"
            for sample, artifact, sample_id, prerequisites in (
                ("current", WORK / "index.html", baseline_id, ("chrome-global",)),
                ("candidate", candidate, check_id, (baseline_id,)),
            ):
                result.append(
                    Check(
                        sample_id,
                        DOMAINS,
                        n(
                            "tests/browser/p0-baseline.cjs",
                            "--candidate",
                            artifact,
                            "--output",
                            measurements / sample,
                            "--temporary-root",
                            measurements / (sample + "-chrome"),
                            "--playwright",
                            args.playwright or Path("<playwright>"),
                            "--chrome",
                            args.chrome or Path("<chrome>"),
                            "--conditions-v1",
                            "true",
                            "--performance-only",
                            "true",
                            "--repetitions",
                            "5",
                            "--width",
                            "1366",
                            "--kinds",
                            kinds,
                        ),
                        prerequisites,
                        "performance",
                    )
                )
            result.append(
                Check(
                    "performance-budget-" + name,
                    DOMAINS,
                    p(
                        "tools/checks/compare_browser_performance.py",
                        "--baseline",
                        measurements / "current/chrome-baseline.json",
                        "--policy",
                        NAVIGATION_BUDGET,
                        "--candidate",
                        measurements / "candidate/chrome-baseline.json",
                        "--output",
                        output / ("cooking-navigation-" + name + ".json"),
                    ),
                    (check_id,),
                    "performance",
                )
            )
    if args.performance or args.only == ["cooking-performance"]:
        result.append(
            Check(
                "cooking-performance",
                ("cooking", "shell"),
                n(
                    "tests/browser/cooking-performance.cjs",
                    "--candidate",
                    candidate,
                    "--output",
                    args.temporary_root / "cooking-performance",
                    "--temp",
                    args.temporary_root / "cooking-performance-temp",
                    "--playwright",
                    args.playwright or Path("<playwright>"),
                    "--chrome",
                    args.chrome or Path("<chrome>"),
                ),
                ("input-set",),
                "performance",
            )
        )
    return result


def select_checks(checks, args) -> set[str]:
    lookup = {check.id: check for check in checks}
    if len(lookup) != len(checks):
        raise ValueError("Duplicate registered check ID")
    unknown = set(args.only) - lookup.keys()
    if unknown:
        raise ValueError("Unknown check IDs: " + ", ".join(sorted(unknown)))
    if args.mode == "domain" and any(
        args.domain not in lookup[id].domains for id in args.only
    ):
        raise ValueError("Requested check is outside the declared domain")
    selected = (
        set(args.only)
        if args.only
        else {
            check.id
            for check in checks
            if args.mode != "domain" or args.domain in check.domains
        }
    )
    pending = list(selected)
    while pending:
        for dependency in lookup[pending.pop()].requires:
            if dependency not in lookup:
                raise ValueError("Unknown prerequisite: " + dependency)
            if dependency not in selected:
                selected.add(dependency)
                pending.append(dependency)
    validate_selection(checks, args.mode, selected)
    return selected


def validate_selection(checks, mode, selected):
    """Keep PC, maintenance and independent mobile checks within their declared scope."""
    allowed = set(TARGETS) - {"pc"} if mode == "mobile" else {"pc", "maintenance"}
    for check in checks:
        if check.id not in selected:
            continue
        if check.target not in allowed:
            raise ValueError(
                "Check target is outside the declared product scope: " + check.id
            )


def selection_contracts():
    """Read current selection and targets without running checks or writing files."""
    result = {}
    for mode in ("quick", "delivery", "mobile"):
        args = arguments(["--mode", mode, "--list"])
        checks = registry(args)
        selected = select_checks(checks, args)
        result[mode] = [
            {
                "id": check.id,
                "target": check.target,
                "scope": check.scope,
                "domains": list(check.domains),
                "command": list(check.command),
            }
            for check in checks
            if check.id in selected
        ]
    return result


def verify_inputs(args):
    """Bind the index and require all direct reports from the declared build."""
    candidate, build = (
        args.candidate.resolve(),
        args.build_root.resolve(),
    )
    profiles = decode_handbook(candidate.read_text("utf8"))
    if set(profiles) != set(SCENARIOS):
        raise ValueError("Candidate must contain exactly two supported base profiles")
    checked = []
    for scenario in SCENARIOS:
        bundle = build / scenario / "work/profile-bundle.json"
        complete = {
            key: value
            for key, value in json.loads(bundle.read_text("utf8")).items()
            if key != "assemblies"
        }
        if complete != profiles[scenario]:
            raise ValueError(
                "Candidate differs from declared build bundle: " + scenario
            )
        for filename in REPORT_FILES:
            source = build / scenario / "outputs" / filename
            text = source.read_text("utf-8-sig").strip()
            if source.suffix == ".html":
                valid = text.lower().startswith(
                    "<!doctype html>"
                ) and text.lower().endswith("</html>")
            else:
                valid = text.startswith("# ")
            if not valid:
                raise ValueError(
                    "Incomplete report from declared build: " + str(source)
                )
            checked.append(str(source))
    return {
        "candidate": str(candidate),
        "buildRoot": str(build),
        "reportPaths": checked,
        "scenarios": list(SCENARIOS),
        "reportFiles": list(REPORT_FILES),
        "reportCount": len(checked),
    }


def verify_mobile_inputs():
    datasets = json.loads((ROOT / "web/mobile/datasets.json").read_text("utf8"))
    data_root = MOBILE_OUTPUT / "inputs/current/data"
    standard_files = {}
    packed_files = {}
    for name, contract in datasets.items():
        standard = data_root / f"{name}.json"
        standard_files[name] = standard
        if "packed" in (contract["h5"], contract["weapp"]):
            packed_files[name] = data_root / f"{name}.packed.json"

    sizes = {}
    for file in (*standard_files.values(), *packed_files.values()):
        if not file.is_file():
            raise FileNotFoundError(
                "Missing current mobile data; run npm run mobile:data: " + str(file)
            )
        sizes[file] = file.stat().st_size

    profile_fields = {"profiles": dict}
    catalogue_fields = {"provenance": dict, "contentPacks": list, "items": list}
    special_fields = {
        "crops": {**profile_fields, "cropAlternatives": list},
        "planting-planning": {**profile_fields, "annualAlternatives": list},
        "monsters": {**catalogue_fields, "commonDropIndex": list},
        "monster-rewards": {**catalogue_fields, "groups": list, "locations": list},
    }
    for name, file in standard_files.items():
        document = json.loads(file.read_text("utf8"))
        error = f"Invalid current mobile {file.name}"
        fields = special_fields.get(name, profile_fields)
        if (
            not isinstance(document, dict)
            or set(document) != set(fields)
            or any(not isinstance(document[key], kind) for key, kind in fields.items())
        ):
            raise ValueError(f"{error}: expected fields {', '.join(sorted(fields))}")
        if datasets[name]["profiles"]:
            profiles = document["profiles"]
            if set(profiles) != set(SCENARIOS) or any(
                not isinstance(profile, dict) for profile in profiles.values()
            ):
                raise ValueError(f"{error}: expected vanilla and modded profiles")

    for name, file in packed_files.items():
        document = json.loads(file.read_text("utf8"))
        if (
            not isinstance(document, dict)
            or set(document) != {"encoding", "jsonBytes", "data"}
            or document["encoding"] != "gzip-base64"
            or type(document["jsonBytes"]) is not int
            or document["jsonBytes"] != sizes[standard_files[name]]
            or not isinstance(document["data"], str)
            or not document["data"]
            or len(document["data"]) % 4 != 0
        ):
            raise ValueError(
                f"Invalid current mobile {file.name}: expected gzip-base64 carrier metadata"
            )

    return {
        "productRoot": str(MOBILE_OUTPUT),
        "data": [{"path": str(file), "bytes": size} for file, size in sizes.items()],
    }


def execute(check, args, env):
    if check.id == "mobile-input-set":
        return verify_mobile_inputs()
    if check.id == "input-set":
        return verify_inputs(args)
    if check.scope == "browser" or check.scope == "performance":
        if sys.platform != "win32":
            raise ValueError("Browser scope requires Windows Chrome")
        if (
            not args.chrome
            or not args.chrome.is_file()
            or not args.playwright
            or not (args.playwright / "package.json").is_file()
        ):
            raise FileNotFoundError(
                "Browser scope requires explicit existing --chrome and --playwright"
            )
    commands = [check.command]
    if check.scope == "scenario":
        commands = [(*check.command, "--profile", scenario) for scenario in SCENARIOS]
    exits = []
    for command in commands:
        run = subprocess.run(
            command,
            cwd=ROOT,
            env=env,
            capture_output=True,
            text=True,
            encoding="utf8",
            errors="replace",
        )
        exits.append(run.returncode)
        if run.returncode:
            error = RuntimeError(
                f"Exit {run.returncode}: " + (run.stderr or run.stdout)[-2400:]
            )
            error.exit_code = run.returncode
            raise error
    return {"exitCodes": exits}


def run(args):
    run_started = time.perf_counter()
    checks = registry(args)
    selected = select_checks(checks, args)
    report = {
        "schemaVersion": 1,
        "mode": args.mode,
        "domain": args.domain,
        "status": "passed",
        "checks": [],
        "scope": (
            "actual declared batch; no build, publication, source overlays "
            "or dependency installation"
        ),
        "performanceRequested": args.performance,
        "browserRequested": args.mode in ("delivery", "mobile") or args.browser,
    }
    if args.mode == "mobile":
        report.update(
            productRoot=str(MOBILE_OUTPUT),
            wechatRuntime="not-run; this mode inspects WeChat artifacts only",
        )
    report["interactionPerformanceRequested"] = args.interaction_performance
    report["interactionOperationsRequested"] = args.interaction_operations
    if args.list:
        report["status"] = "not-run"
        report["checks"] = [
            {
                "id": check.id,
                "scope": check.scope,
                "target": check.target,
                "domains": list(check.domains),
                "requires": list(check.requires),
                "selected": check.id in selected,
                "command": list(check.command),
            }
            for check in checks
        ]
        return report
    report["runId"] = str(uuid4())
    env = dict(os.environ, PYTHONDONTWRITEBYTECODE="1", PYTHONIOENCODING="utf-8")
    if args.candidate:
        env["GUIDE_CHECK_CANDIDATE"] = str(args.candidate.resolve())
    env["GUIDE_CHECK_OUTPUT"] = str(args.output.parent)
    env["PYTHONPATH"] = os.pathsep.join(
        [
            str(WORK),
            str(WORK / "pipeline/src"),
            str(WORK / "tests/helpers"),
            env.get("PYTHONPATH", ""),
        ]
    )
    states = {}
    for check in checks:
        item = {
            "id": check.id,
            "scope": check.scope,
            "target": check.target,
            "domains": list(check.domains),
            "requires": list(check.requires),
        }
        if check.id not in selected:
            item.update(status="skipped", reason="outside requested scope")
        elif any(states.get(required) != "passed" for required in check.requires):
            item.update(status="skipped", reason="prerequisite did not pass")
            report["status"] = "failed"
        else:
            check_started = time.perf_counter()
            try:
                item.update(status="passed", **execute(check, args, env))
            except Exception as error:
                item.update(status="failed", error=str(error))
                report["status"] = "failed"
            item["seconds"] = round(time.perf_counter() - check_started, 3)
        states[check.id] = item["status"]
        report["checks"].append(item)
        print(item["status"].upper() + ": " + check.id, flush=True)
    report["counts"] = {
        status: sum(item["status"] == status for item in report["checks"])
        for status in ("passed", "failed", "skipped")
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    # Publish the new execution identity before checking references to a reused
    # result path. Auditing the previous file would miss a superseded citation.
    args.output.write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n", "utf8"
    )
    try:
        report["documentation"] = audit_documentation(ROOT)
        if report["documentation"].get("status") != "passed":
            report["status"] = "failed"
    except Exception as error:
        report["documentation"] = {"status": "failed", "error": str(error)}
        report["status"] = "failed"
    print("DOCUMENTATION: " + report["documentation"]["status"].upper(), flush=True)
    report["seconds"] = round(time.perf_counter() - run_started, 3)
    args.output.write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n", "utf8"
    )
    return report


def audit_documentation(root):
    """Use the same read-only audit as the standalone documentation command."""
    from check_docs import audit

    return audit(root)


def main(argv=None):
    args = arguments(argv)
    report = run(args)
    print(
        json.dumps(
            report
            if args.list
            else {
                "status": report["status"],
                "counts": report["counts"],
                "output": str(args.output),
            },
            ensure_ascii=False,
        )
    )
    return 1 if report["status"] == "failed" else 0


if __name__ == "__main__":
    raise SystemExit(main())
