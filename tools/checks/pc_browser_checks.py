"""Windows Chrome 操作与显式性能采样的检查声明。"""

from pathlib import Path


def pc_browser_checks(
    args,
    Check,
    p,
    n,
    workspace,
    domains,
    performance_reference,
    navigation_budget,
    candidate,
    build,
    output,
):
    result = []
    if args.mode == "delivery" or args.browser:
        result.append(
            Check(
                "chrome-comprehensive-catalogue",
                ("shell",),
                n(
                    "tests/runtime/pc/entity-details.cjs",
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
                    "tests/runtime/pc/crop-honey-names.cjs",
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
                    "tests/runtime/pc/combat-location-copy.cjs",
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
                    "tests/runtime/pc/combat-query-clarity.cjs",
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
                    "tests/runtime/pc/processing-device-scopes.cjs",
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
                    "tests/runtime/pc/entity-details.cjs",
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
                    "fish-input-runtime",
                ),
                "browser",
            )
        )
        result.append(
            Check(
                "chrome-fish-query-details",
                ("fish", "shell"),
                n(
                    "tests/runtime/pc/fish-query-details.cjs",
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
                (
                    "input-set",
                    "actual-payload",
                    "fish-application",
                    "fish-input-runtime",
                ),
                "browser",
            )
        )
        result.append(
            Check(
                "chrome-animal-pig-planning",
                ("animals", "shell"),
                n(
                    "tests/runtime/pc/animal-equipment-control-layout.cjs",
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
                    "tests/runtime/pc/combat-forging-localization.cjs",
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
                    "tests/runtime/pc/trinket-reforge.cjs",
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
                    "tests/runtime/pc/forging-query-reading.cjs",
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
                    "tests/runtime/pc/workshop-clarity.cjs",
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
                        "tests/runtime/pc/forging-player-text-performance.cjs",
                        "--phase",
                        "after",
                        "--candidate",
                        candidate,
                        "--output",
                        output / "forging-player-text-performance-after.json",
                        "--baseline",
                        performance_reference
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
                    "tests/runtime/pc/combat-skill-experience.cjs",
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
                    "tests/runtime/pc/combat-player-information.cjs",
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
                        "tests/runtime/pc/combat-player-information-performance.cjs",
                        "--phase",
                        "after",
                        "--candidate",
                        candidate,
                        "--output",
                        output / "combat-player-information-performance-after.json",
                        "--baseline",
                        performance_reference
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
                        "tests/runtime/pc/planning-atlas-performance.cjs",
                        "--phase",
                        "after",
                        "--candidate",
                        candidate,
                        "--output",
                        output / "planning-atlas-performance-after.json",
                        "--baseline",
                        performance_reference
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
                domains,
                n(
                    "tests/runtime/pc/search-presentation.cjs",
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
                    domains,
                    n(
                        "tests/runtime/pc/search-presentation.cjs",
                        "--phase",
                        "after",
                        "--candidate",
                        candidate,
                        "--output",
                        output / "search-presentation-performance-after.json",
                        "--baseline",
                        performance_reference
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
                        "tests/runtime/pc/combat-monster-details-performance.cjs",
                        "--candidate",
                        candidate,
                        "--baseline",
                        performance_reference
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
                        "tests/runtime/pc/combat-equipment-performance.cjs",
                        "--phase",
                        "after",
                        "--candidate",
                        candidate,
                        "--output",
                        output / "combat-equipment-performance-after.json",
                        "--baseline",
                        performance_reference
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
                        "tests/runtime/pc/combat-readability-performance.cjs",
                        "--phase",
                        "after",
                        "--candidate",
                        candidate,
                        "--output",
                        output / "combat-readability-performance-after.json",
                        "--baseline",
                        performance_reference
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
                        "tests/runtime/pc/combat-performance.cjs",
                        "--phase",
                        "after",
                        "--candidate",
                        candidate,
                        "--output",
                        output / "combat-module-performance-after.json",
                        "--baseline",
                        performance_reference / "combat-module-performance-before.json",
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
                    "tests/runtime/pc/combat-module.cjs",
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
                    "tests/runtime/pc/combat-equipment-query.cjs",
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
                    "tests/runtime/pc/combat-search-details.cjs",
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
                            "tests/runtime/pc/home-navigation-performance.cjs",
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
        for check_id, check_domains, script in (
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
                    check_domains,
                    n(
                        "tests/runtime/pc/" + script,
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
                    "tests/runtime/pc/animal-equipment-control-layout.cjs",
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
                    "tests/runtime/pc/processing-navigation-help.cjs",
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
                    "tests/runtime/pc/table-presentation.cjs",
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
                    "tests/runtime/pc/home-modules.cjs",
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
                    "tests/runtime/pc/fish-location-alignment.cjs",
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
                    "tests/runtime/pc/processing-device-actions.cjs",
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
                    domains,
                    n(
                        "tests/runtime/pc/css-equivalence.cjs",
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
                    "tests/runtime/pc/processing-atlases-season-profit.cjs",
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
                    "tests/runtime/pc/query-controls.cjs",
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
                        "tests/runtime/pc/" + script,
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
                    "tests/runtime/pc/cooking-ingredient-overview.cjs",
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
                    "tests/runtime/pc/cooking-presets.cjs",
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
                    "tests/runtime/pc/cooking-comparison.cjs",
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
                    "tests/runtime/pc/cooking.cjs",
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
                    "tests/runtime/pc/planning-devices.cjs",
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
                    "tests/runtime/pc/global-features.cjs",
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
                n("tests/runtime/pc/r5-state-lifecycle.cjs", *browser_args),
                (
                    "actual-payload",
                    "actual-pages",
                    "processing-records",
                    "fish-input-runtime",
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
                    "tests/runtime/pc/r5-crops-animals.cjs",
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
                        "tests/runtime/pc/seed-values-notes.cjs",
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
                    n("tests/runtime/pc/current-interactions.cjs", *browser_args),
                    ("actual-payload", "actual-pages", "actual-animal-page"),
                    "browser",
                )
            )
        result.append(
            Check(
                "chrome-object-queries",
                ("crops", "fish", "animals", "shell"),
                n(
                    "tests/runtime/pc/object-queries.cjs",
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
        # 大范围定向诊断必须显式指定项目，普通交付或历史预算检查不会自动触发。
        if args.only == [check_id] and args.browser:
            result.append(
                Check(
                    check_id,
                    domains,
                    n(
                        "tests/runtime/pc/performance-refinement.cjs",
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
                domains,
                n(
                    "tests/runtime/pc/interaction-performance.cjs",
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
                    "tests/runtime/pc/catalogue-performance.cjs",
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
                ("current", workspace / "index.html", baseline_id, ("chrome-global",)),
                ("candidate", candidate, check_id, (baseline_id,)),
            ):
                result.append(
                    Check(
                        sample_id,
                        domains,
                        n(
                            "tests/runtime/pc/p0-baseline.cjs",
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
                    domains,
                    p(
                        "tools/checks/compare_browser_performance.py",
                        "--baseline",
                        measurements / "current/chrome-baseline.json",
                        "--policy",
                        navigation_budget,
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
                    "tests/runtime/pc/cooking-performance.cjs",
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
