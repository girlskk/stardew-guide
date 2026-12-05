"""Explicit production inputs and fresh execution directories.

The caller supplies code, evidence and captured-data roots. This build adapter
does not infer inputs from file extensions or read previous generated reports.
"""

import json
import re
import shutil
from pathlib import Path

PC_FORMAL_ROOT = Path(".build/pc/current")
PC_TEMP_ROOT = Path(".build/pc/tmp")
PC_VALIDATION_ROOT = Path(".build/pc/validation")
PC_FORMAL_ACCEPTANCE_RECEIPT = Path("validation/pc-formal-acceptance.json")
PC_ENTITY_COVERAGE_RECEIPT = Path("validation/entity-coverage-validation.json")

# Mobile-only adapters/resources do not make PC delivery depend on mobile data.
MOBILE_INPUTS = (
    "pipeline/src/stardew_guide/data/mobile_fish.py",
    "pipeline/src/stardew_guide/data/mobile_crops.py",
    "pipeline/src/stardew_guide/data/mobile_seed_acquisition.py",
    "pipeline/src/stardew_guide/data/mobile_forage_sources.py",
    "pipeline/src/stardew_guide/data/mobile_forage.py",
    "pipeline/src/stardew_guide/data/mobile_equipment.py",
    "pipeline/src/stardew_guide/data/mobile_artisan.py",
    "pipeline/src/stardew_guide/data/mobile_plants.py",
    "pipeline/src/stardew_guide/data/mobile_devices.py",
    "pipeline/src/stardew_guide/data/mobile_animals.py",
    "pipeline/src/stardew_guide/data/mobile_planning_waters.py",
    "pipeline/src/stardew_guide/domain/plants/__init__.py",
    "pipeline/src/stardew_guide/domain/plants/rules.py",
    "pipeline/src/stardew_guide/domain/combat/equipment_values.py",
)
MOBILE_EVIDENCE = ("data_sources/icons/manifest.json",)
MOBILE_RULE_EVIDENCE = (
    "crop.harvest",
    "forage.ftm",
    "equipment.native",
    "trinket.localization",
    "plants.native",
)


def validate_mobile_inputs(code_root, evidence_root):
    """Validate mobile consumers against the same public evidence as PC."""
    from stardew_guide.data.public_evidence import evidence_files, read_evidence_json
    from stardew_guide.data.public_icons import read_catalogue

    paths = [Path(code_root) / relative for relative in MOBILE_INPUTS]
    paths += [Path(evidence_root) / relative for relative in MOBILE_EVIDENCE]
    missing = [str(path) for path in paths if not path.is_file()]
    if missing:
        raise FileNotFoundError(
            "Missing declared mobile input(s):\n" + "\n".join(missing)
        )
    read_catalogue(Path(evidence_root) / MOBILE_EVIDENCE[0])
    values = {
        identity: read_evidence_json(evidence_root, identity)
        for identity in MOBILE_RULE_EVIDENCE
    }
    if any(row.get("gameVersion") != "1.6.15.24356" for row in values.values()):
        raise ValueError("Current native public evidence version required")
    harvest = values["crop.harvest"]
    if not harvest.get("signature", "").startswith(
        "System.Boolean StardewValley.Crop::harvest("
    ) or not harvest.get("instructions"):
        raise ValueError("Current native crop harvest semantics required")
    forage = values["forage.ftm"]
    if (
        forage.get("modVersion") != "1.26.1"
        or len(forage.get("methods", [])) != 3
        or any(not row.get("instructions") for row in forage["methods"])
    ):
        raise ValueError("Current finite FTM forage semantics required")
    signatures = {
        "equipment.native": {
            "System.Int32 StardewValley.Tools.MeleeWeapon::getItemLevel()",
            "System.Int32 StardewValley.Tools.MeleeWeapon::salePrice(System.Boolean)",
            "System.Int32 StardewValley.Item::sellToStorePrice(System.Int64)",
        },
        "plants.native": {
            "System.Void StardewValley.TerrainFeatures.Tree::dayUpdate()",
            "System.Boolean StardewValley.TerrainFeatures.Tree::fertilize()",
            "System.Boolean StardewValley.TerrainFeatures.Tree::IsInSeason()",
            "System.Boolean StardewValley.TerrainFeatures.Bush::inBloom()",
            (
                "System.Boolean "
                "LeFauxMods.CustomBush.ModEntry/<>c::<OnDayStarted>b__2_0(StardewValley.GameLocation)"
            ),
        },
    }
    for identity, required in signatures.items():
        methods = values[identity].get("methods", [])
        if not required <= {row.get("signature", "") for row in methods} or any(
            not row.get("instructions") for row in methods
        ):
            raise ValueError("Incomplete native public method evidence: " + identity)
    localization = values["trinket.localization"]
    if (
        localization.get("locale") != "en"
        or len(localization.get("items", {})) != 8
        or any(
            not row.get("text") or not row.get("sourceRefs")
            for row in localization["items"].values()
        )
    ):
        raise ValueError("Current finite native English trinket localization required")
    plants = values["plants.native"]
    if len(plants.get("vanilla", {})) != 11 or len(plants.get("supplements", [])) != 5:
        raise ValueError("Current finite native woody-plant facts required")
    paths.extend(evidence_files(evidence_root, MOBILE_RULE_EVIDENCE))
    return tuple(str(path) for path in dict.fromkeys(paths))


PYTHON_FILES = (
    "pipeline/src/stardew_guide/data/public_definitions.py",
    "pipeline/src/stardew_guide/data/public_assets.py",
    "pipeline/src/stardew_guide/data/public_evidence.py",
    "pipeline/src/stardew_guide/data/public_icons.py",
    "pipeline/src/stardew_guide/build/stages/analyze.py",
    "pipeline/src/stardew_guide/data/animal_data.py",
    "pipeline/src/stardew_guide/build/stages/bundle_profile.py",
    "pipeline/src/stardew_guide/build/stages/compute.py",
    "pipeline/src/stardew_guide/data/content_packs.py",
    "pipeline/src/stardew_guide/data/content_packs_crops.py",
    "pipeline/src/stardew_guide/domain/crops/unlock.py",
    "pipeline/src/stardew_guide/data/cooking_inputs.py",
    "pipeline/src/stardew_guide/data/processing_rule_owners.py",
    "pipeline/src/stardew_guide/data/device_acquisition.py",
    "pipeline/src/stardew_guide/render/farming_professions.py",
    "pipeline/src/stardew_guide/data/fish_animal_content.py",
    "pipeline/src/stardew_guide/render/fish_habitat_ui.py",
    "pipeline/src/stardew_guide/build/stages/fish_habitats.py",
    "pipeline/src/stardew_guide/build/stages/fish_ponds.py",
    "pipeline/src/stardew_guide/build/stages/fish_report_render.py",
    "pipeline/src/stardew_guide/data/fishing_sites.py",
    "pipeline/src/stardew_guide/data/guide_context.py",
    "pipeline/src/stardew_guide/render/guide_help.py",
    "pipeline/src/stardew_guide/data/habitat_extract.py",
    "pipeline/src/stardew_guide/data/machine_data.py",
    "pipeline/src/stardew_guide/data/plant_acquisition.py",
    "pipeline/src/stardew_guide/data/planting_acquisition.py",
    "pipeline/src/stardew_guide/render/planting_fertilizer.py",
    "pipeline/src/stardew_guide/render/planting_methods.py",
    "pipeline/src/stardew_guide/render/planting_selected.py",
    "pipeline/src/stardew_guide/build/stages/pond_extract.py",
    "pipeline/src/stardew_guide/render/priority_report.py",
    "pipeline/src/stardew_guide/data/processing_cornucopia_acquisition.py",
    "pipeline/src/stardew_guide/data/processing_mod_acquisition.py",
    "pipeline/src/stardew_guide/data/processing_planting_conditions.py",
    "pipeline/src/stardew_guide/data/processing_special_acquisition.py",
    "pipeline/src/stardew_guide/data/purchase_availability.py",
    "pipeline/src/stardew_guide/domain/processing/recipe_audit.py",
    "pipeline/src/stardew_guide/build/stages/report.py",
    "pipeline/src/stardew_guide/build/stages/render_profile.py",
    "pipeline/src/stardew_guide/build/stages/scan_all_fish.py",
    "pipeline/src/stardew_guide/domain/crops/season_transition.py",
    "pipeline/src/stardew_guide/render/seasonal_report.py",
    "pipeline/src/stardew_guide/data/transition_acquisition.py",
    "pipeline/src/stardew_guide/data/transition_special_acquisition.py",
    "pipeline/src/stardew_guide/data/vanilla_support.py",
    "pipeline/src/stardew_guide/data/woody_acquisition.py",
)
RESOURCE_FILES = (
    "web/core/domains/professions/catalogue.ts",
    ".build/pc/browser-runtime/professions.js",
    "web/core/domains/fish/sites.mjs",
    "web/core/domains/fish/pond.mjs",
    "web/core/domains/fish/smoking.mjs",
    "web/core/domains/fish/prices.ts",
    ".build/pc/browser-runtime/fish-prices.js",
    "web/pc/features/items/directory.js",
    "web/pc/features/catalogue/model.js",
    "web/pc/features/catalogue/state.js",
    "web/pc/features/catalogue/storage.js",
    "web/pc/features/catalogue/view.js",
    "web/pc/features/catalogue/runtime.js",
    "web/pc/features/catalogue/style.css",
    "web/pc/ui/dialog-chrome.js",
    "web/pc/ui/dialog-chrome.css",
    "pipeline/src/stardew_guide/data/shop_contexts.py",
    "pipeline/src/stardew_guide/data/content_ownership.py",
    "pipeline/src/stardew_guide/data/object_ownership_sources.py",
    "web/pc/features/items/model.js",
    "web/pc/features/items/facts.js",
    "web/pc/features/items/descriptor.js",
    "web/pc/features/professions/model.js",
    "web/pc/features/items/view.js",
    "web/pc/features/items/detail.css",
    "web/pc/features/items/client.js",
    "pipeline/src/stardew_guide/data/pig_planning.py",
    "pipeline/src/stardew_guide/domain/animals/planning.py",
    "pipeline/src/stardew_guide/data/combat_equipment.py",
    "pipeline/src/stardew_guide/data/combat_rules.py",
    "pipeline/src/stardew_guide/data/combat_monster_behaviors.py",
    "pipeline/src/stardew_guide/data/item_details.py",
    "pipeline/src/stardew_guide/data/combat_player_notes.py",
    "pipeline/src/stardew_guide/data/combat_sources.py",
    "pipeline/src/stardew_guide/domain/combat/catalogue.py",
    "pipeline/src/stardew_guide/render/combat_page.py",
    "pipeline/src/stardew_guide/render/templates/combat.html",
    "pipeline/src/stardew_guide/render/templates/combat-help.html",
    "web/pc/features/combat/definitions.js",
    "web/pc/features/combat/state.js",
    "web/pc/features/combat/content-model.js",
    "web/pc/features/combat/probability.js",
    "web/core/domains/equipment/comparison.js",
    "web/pc/features/combat/model.js",
    "web/pc/features/combat/application.js",
    "web/pc/features/combat/storage.js",
    "web/pc/features/combat/columns.js",
    "web/pc/features/combat/view.js",
    "web/pc/features/combat/runtime.js",
    "web/pc/features/combat/report.css",
    "pipeline/src/stardew_guide/domain/crops/season_calendar.py",
    "web/core/domains/crops/season-calendar.mjs",
    ".build/pc/browser-runtime/season-calendar.js",
    "pipeline/src/stardew_guide/data/processing_equipment.py",
    "pipeline/src/stardew_guide/data/source_json.py",
    "pipeline/src/stardew_guide/render/templates/processing-equipment.html",
    "web/pc/features/processing/equipment-view.js",
    "pipeline/src/stardew_guide/domain/shared/machine_routes.py",
    "pipeline/src/stardew_guide/domain/shared/flavored_prices.py",
    "pipeline/src/stardew_guide/data/fish_processing.py",
    "pipeline/src/stardew_guide/data/fishing_access.py",
    "web/pc/ui/processing-atlas-state.js",
    "web/pc/ui/processing-atlas-view.js",
    "web/pc/ui/processing-atlas.css",
    "web/pc/ui/search-text.js",
    "web/pc/ui/search-text.css",
    "web/pc/ui/search-choice.js",
    "web/pc/ui/search-choice.css",
    "web/pc/ui/comparison-panel.js",
    "web/pc/ui/comparison-panel.css",
    "web/pc/features/animals/processing-model.js",
    "web/pc/features/fish/processing-model.js",
    "web/pc/features/fish/processing-view.js",
    "web/pc/contracts/effective-input.js",
    "web/pc/features/crops/inputs.js",
    "web/pc/features/cooking/content-model.js",
    "pipeline/src/stardew_guide/data/price_events.py",
    "pipeline/src/stardew_guide/domain/shared/price_events.py",
    "pipeline/src/stardew_guide/render/page_assembly.py",
    "pipeline/src/stardew_guide/data/navigation_icons.py",
    "web/pc/ui/presentation.js",
    "web/pc/ui/presentation.css",
    "web/pc/features/crops/application.js",
    "web/pc/features/crops/detail-view.js",
    "web/pc/features/crops/details.js",
    "web/pc/features/crops/details.css",
    "pipeline/src/stardew_guide/render/templates/crop-detail-dialog.html",
    "web/pc/features/processing/application.js",
    "web/pc/features/fish/application.js",
    "web/pc/features/fish/details.js",
    "web/pc/features/fish/details.css",
    "web/pc/features/animals/application.js",
    "web/pc/features/cooking/application.js",
    "pipeline/src/stardew_guide/build/json_payload.py",
    "pipeline/src/stardew_guide/data/cooking_sources.py",
    "pipeline/src/stardew_guide/data/cooking_localization.py",
    "pipeline/src/stardew_guide/data/cooking_acquisition.py",
    "pipeline/src/stardew_guide/domain/cooking/rules.py",
    "pipeline/src/stardew_guide/render/cooking_model.py",
    "pipeline/src/stardew_guide/render/cooking_ingredient_sources.py",
    "pipeline/src/stardew_guide/render/cooking_page.py",
    "pipeline/src/stardew_guide/render/templates/cooking.html",
    "pipeline/src/stardew_guide/render/templates/cooking-help.html",
    "web/pc/contracts/cooking.js",
    "web/pc/platform/json-payload.js",
    "web/core/domains/meals/pairing.js",
    "web/pc/features/cooking/model.js",
    "web/pc/features/cooking/state.js",
    "web/pc/features/cooking/storage.js",
    "web/pc/features/cooking/columns.js",
    "web/pc/features/cooking/view.js",
    "web/pc/features/cooking/runtime.js",
    "web/pc/features/cooking/report.css",
    "pipeline/src/stardew_guide/domain/crops/aging.py",
    "pipeline/src/stardew_guide/domain/crops/object_queries.py",
    "pipeline/src/stardew_guide/domain/crops/shop_prices.py",
    "pipeline/src/stardew_guide/domain/crops/harvest.py",
    "pipeline/src/stardew_guide/domain/crops/returns.py",
    "pipeline/src/stardew_guide/domain/crops/planting_methods.py",
    "pipeline/src/stardew_guide/domain/crops/processing_work.py",
    "pipeline/src/stardew_guide/domain/crops/fertilizer.py",
    "pipeline/src/stardew_guide/data/planting_fertilizers.py",
    "pipeline/src/stardew_guide/domain/crops/cultivation.py",
    "pipeline/src/stardew_guide/domain/crops/processing_routes.py",
    "pipeline/src/stardew_guide/domain/animals/routes.py",
    "pipeline/src/stardew_guide/domain/fish/ponds.py",
    "pipeline/src/stardew_guide/domain/fish/habitats.py",
    "pipeline/src/stardew_guide/domain/fish/prices.py",
    "web/pc/features/animals/content-model.js",
    "web/pc/features/fish/content-model.js",
    "web/pc/features/fish/content-view.js",
    ".build/pc/browser-runtime/fish-smoking.js",
    "web/pc/features/fish/smoking.js",
    "web/pc/features/fish/ponds.js",
    "web/pc/features/processing/controls.js",
    "web/pc/features/processing/comparison.js",
    "web/pc/features/processing/device-acquisition.js",
    "web/pc/features/crops/controls.js",
    "web/pc/features/crops/workload-columns.js",
    "web/pc/features/crops/transition.js",
    "web/pc/features/crops/row-highlight.js",
    "web/core/domains/animals/planning.js",
    "web/pc/features/animals/presenter.js",
    "web/pc/features/animals/view.js",
    "web/pc/features/fish/columns.js",
    "web/pc/features/fish/habitats.js",
    ".build/pc/browser-runtime/fish-sites.js",
    "web/pc/features/fish/sites-presenter.js",
    "web/pc/features/fish/sites-view.js",
    "pipeline/src/stardew_guide/domain/crops/prices.py",
    "pipeline/src/stardew_guide/domain/crops/professions.py",
    "pipeline/src/stardew_guide/domain/processing/records.py",
    "web/pc/ui/table-autowidth.js",
    "web/pc/features/crops/content-model.js",
    "web/pc/features/crops/content-view.js",
    "web/pc/ui/column-order.js",
    "web/pc/ui/dialog-dismiss.js",
    "web/pc/platform/report-visibility.js",
    "web/pc/ui/table-sort.js",
    "web/pc/ui/table-toolbar.js",
    "web/pc/ui/table-pagination.js",
    "web/pc/ui/guide-help.js",
    "web/pc/shell/embedded-page.js",
    "web/pc/shell/page-startup.js",
    "web/pc/features/crops/acquisition.js",
    "web/pc/features/crops/season-filters.js",
    "web/pc/features/crops/panels.js",
    "web/pc/ui/semantic-columns.js",
    "web/pc/platform/page-lifecycle.js",
    "web/pc/features/fish/state.js",
    "web/pc/features/fish/storage.js",
    "web/pc/features/fish/runtime.js",
    "web/pc/features/fish/prices.js",
    "web/pc/features/fish/report.css",
    "web/pc/features/fish/habitats.css",
    "web/pc/features/processing/model.js",
    "web/pc/features/processing/state.js",
    "web/pc/features/processing/storage.js",
    "web/pc/features/processing/report.css",
    "web/pc/ui/device-picker.js",
    "web/pc/ui/device-picker.css",
    "web/pc/ui/tokens.css",
    "web/pc/ui/view-tabs.css",
    "web/pc/ui/report.css",
    "web/pc/ui/report-table.css",
    "web/pc/ui/plant-acquisition.css",
    "web/pc/ui/guide-help.css",
    "web/pc/ui/table-autowidth.css",
    "web/pc/ui/table-toolbar.css",
    "web/pc/ui/embedded-report.css",
    "web/pc/ui/crop-processing.css",
    "web/pc/features/crops/embedded.css",
    "web/pc/features/processing/embedded.css",
    "web/pc/features/fish/embedded.css",
    "web/pc/features/processing/device-acquisition.css",
    "web/pc/features/fish/columns.css",
    "web/pc/features/fish/ponds.css",
    "web/pc/features/fish/sites.css",
    "web/pc/features/crops/report.css",
    "web/pc/features/animals/report.css",
    "web/pc/shell/report.css",
    "web/pc/shell/layout.css",
    "web/core/domains/crops/processing-costs.mjs",
    ".build/pc/browser-runtime/processing-costs.js",
    "web/core/domains/crops/planting-model.mjs",
    ".build/pc/browser-runtime/planting-model.js",
    "web/pc/features/crops/planting-state.js",
    "web/pc/features/crops/storage.js",
    "web/pc/features/crops/columns.js",
    "web/pc/features/crops/runtime.js",
    "web/pc/features/animals/state.js",
    "web/pc/features/animals/storage.js",
    "web/pc/contracts/global-conditions.js",
    "web/pc/contracts/page-context.js",
    "web/pc/shell/page-bootstrap.js",
    "web/pc/shell/conditions-runtime.js",
    "web/pc/shell/conditions-panel.js",
    "web/pc/shell/conditions-panel.css",
    ".build/pc/browser-runtime/fish-pond.js",
    "web/pc/features/fish/season-query.js",
    "pipeline/src/stardew_guide/render/global_controls.py",
    "pipeline/src/stardew_guide/render/acquisition_cells.py",
    "pipeline/src/stardew_guide/render/crop_inputs.py",
    "pipeline/src/stardew_guide/render/page_assets.py",
    "pipeline/src/stardew_guide/render/tables.py",
    "pipeline/src/stardew_guide/render/crop_page.py",
    "pipeline/src/stardew_guide/render/fish_page.py",
    "pipeline/src/stardew_guide/render/processing_rows.py",
    "pipeline/src/stardew_guide/render/processing_page.py",
    "pipeline/src/stardew_guide/render/embedded_pages.py",
    "pipeline/src/stardew_guide/domain/shared/object_prices.py",
    "pipeline/src/stardew_guide/domain/shared/recipe_identity.py",
    "pipeline/src/stardew_guide/domain/crops/seed_costs.py",
    "pipeline/src/stardew_guide/data/semantic_evidence.py",
    "pipeline/src/stardew_guide/render/templates/global-controls.html",
    "pipeline/src/stardew_guide/render/templates/animals.html",
    "pipeline/src/stardew_guide/render/templates/fish-ponds.html",
    "pipeline/src/stardew_guide/render/templates/fish-smoking.html",
    "pipeline/src/stardew_guide/render/templates/fishing-sites.html",
    "pipeline/src/stardew_guide/render/templates/fish-page.html",
    "pipeline/src/stardew_guide/render/templates/fish-habitat-dialog.html",
    "pipeline/src/stardew_guide/render/templates/fish-pond-dialog.html",
    "pipeline/src/stardew_guide/render/templates/fishing-site-dialog.html",
    "pipeline/src/stardew_guide/render/templates/guide-help-animals.html",
    "pipeline/src/stardew_guide/render/templates/guide-help-animal-products.html",
    "pipeline/src/stardew_guide/render/templates/guide-help-crops.html",
    "pipeline/src/stardew_guide/render/templates/guide-help-environment.html",
    "pipeline/src/stardew_guide/render/templates/guide-help-fish.html",
    "pipeline/src/stardew_guide/render/templates/guide-help-fish-processing.html",
    "pipeline/src/stardew_guide/render/templates/guide-help-fish-smoking.html",
    "pipeline/src/stardew_guide/render/templates/unified-shell.html",
    "pipeline/src/stardew_guide/render/crop_layout.py",
    "pipeline/src/stardew_guide/render/templates/crop-season-standalone.html",
    "pipeline/src/stardew_guide/render/templates/crop-page.html",
    "pipeline/src/stardew_guide/render/templates/crop-season-embedded.html",
    "pipeline/src/stardew_guide/render/templates/crop-woody-embedded.html",
    "pipeline/src/stardew_guide/render/templates/processing-page.html",
    "pipeline/src/stardew_guide/render/templates/processing-section.html",
    "pipeline/src/stardew_guide/render/templates/processing-device-picker.html",
    "pipeline/src/stardew_guide/render/templates/processing-device-option.html",
    "pipeline/src/stardew_guide/render/templates/processing-help-processing.html",
    "pipeline/src/stardew_guide/render/templates/processing-help-time.html",
    "pipeline/src/stardew_guide/render/templates/processing-help-controls.html",
)
# Root-only presentation resources; six report page definitions remain separate.
SHELL_SCRIPT_FILES = (
    "web/pc/shell/page-reader.js",
    "web/pc/contracts/page-context.js",
    "web/pc/contracts/effective-input.js",
    "web/pc/features/items/model.js",
    "web/pc/features/items/descriptor.js",
    "web/pc/features/items/directory.js",
    "web/pc/features/professions/model.js",
    "web/pc/ui/search-text.js",
    "web/pc/ui/device-picker.js",
    "web/pc/ui/table-toolbar.js",
    "web/pc/ui/table-pagination.js",
    "web/pc/ui/table-sort.js",
    "web/pc/ui/column-order.js",
    "web/pc/ui/table-autowidth.js",
    "web/pc/features/catalogue/model.js",
    "web/pc/features/catalogue/state.js",
    "web/pc/features/catalogue/storage.js",
    "web/pc/features/catalogue/view.js",
    "web/pc/features/catalogue/runtime.js",
    "web/pc/features/items/view.js",
    "web/pc/shell/app.js",
)
SHELL_STYLE_FILES = (
    "web/pc/ui/report-table.css",
    "web/pc/ui/search-text.css",
    "web/pc/ui/device-picker.css",
    "web/pc/ui/table-toolbar.css",
    "web/pc/ui/table-autowidth.css",
    "web/pc/features/catalogue/style.css",
)

EXECUTION_INPUTS = PYTHON_FILES + RESOURCE_FILES
ENTRY_INPUTS = (
    "tools/build_unified.py",
    "tools/fish_report.py",
    "tools/build_core.cjs",
    "tools/cleanup_workspace.ps1",
    "pipeline/src/stardew_guide/build/unified.py",
    "pipeline/src/stardew_guide/build/cleanup.py",
    "pipeline/src/stardew_guide/build/fish_report.py",
    "pipeline/src/stardew_guide/build/validation.py",
    "pipeline/src/stardew_guide/build/handbook_payload.py",
    "pipeline/src/stardew_guide/build/inputs.py",
    "pipeline/src/stardew_guide/build/delivery.py",
    "pipeline/src/stardew_guide/build/page_applications.cjs",
    "pipeline/src/stardew_guide/build/catalogue_payload.cjs",
    "pipeline/src/stardew_guide/render/shell_page.py",
    "web/pc/shell/app.js",
    "web/pc/shell/page-reader.js",
)
STEPS = (
    "stardew_guide.build.stages.analyze",
    "stardew_guide.build.stages.compute",
    "stardew_guide.build.stages.report",
    "stardew_guide.build.stages.scan_all_fish",
    "stardew_guide.data.habitat_extract",
    "stardew_guide.build.stages.fish_habitats",
    "stardew_guide.build.stages.pond_extract",
    "stardew_guide.build.stages.fish_ponds",
    "stardew_guide.build.stages.fish_report_render",
    "stardew_guide.data.animal_data",
    "stardew_guide.build.stages.render_profile",
    "stardew_guide.build.stages.bundle_profile",
)

FISH_REPORT_FILES = ("星露谷Mod鱼类价格.html", "星露谷Mod鱼类价格.md")

REPORT_FILES = (
    "星露谷Mod四季收益排名.md",
    "星露谷Mod收益全表.html",
    "星露谷Mod收益分析.md",
    *FISH_REPORT_FILES,
    "星露谷四季加工优先级.html",
)


def validate_inputs(code_root, data_root, evidence_root):
    """Check the complete declared input set before any scenario executes."""
    code_root, data_root, evidence_root = map(
        Path, (code_root, data_root, evidence_root)
    )
    declared = EXECUTION_INPUTS + ENTRY_INPUTS
    if len(declared) != len(set(declared)):
        raise ValueError("Duplicate production input declaration")
    for relative in declared:
        path = Path(relative)
        if (
            path.drive
            or path.is_absolute()
            or ".." in path.parts
            or path.name.startswith(("check", "test"))
        ):
            raise ValueError("Invalid production input: " + relative)
    required = [code_root / relative for relative in declared]
    public_root = evidence_root / "data_sources"
    required.extend(
        (
            data_root / "manifest.json",
            evidence_root / "data_sources/assets/manifest.json",
            public_root / "catalogues/cooking.json",
            public_root / "icons/manifest.json",
            evidence_root / ".build/dependencies/pylibs/json5/__init__.py",
        )
    )
    from stardew_guide.data.public_evidence import evidence_files

    required.extend(evidence_files(evidence_root))
    from stardew_guide.data.public_assets import (
        evidence_files as asset_evidence_files,
    )
    from stardew_guide.data.public_assets import (
        source_path,
    )

    required.extend(asset_evidence_files(data_root)[1])
    cooking = public_root / "catalogues/cooking.json"
    if cooking.is_file():
        document = json.loads(cooking.read_text("utf-8-sig"))
        if (
            document.get("schemaVersion") != 2
            or document.get("packageId") != "public-data"
        ):
            raise ValueError("Invalid public cooking source index")
        identities = set()
        for entry in document["entries"]:
            identity = (entry["origin"], entry["id"])
            path = source_path(public_root, entry)
            if (
                identity in identities
                or not path.is_relative_to(public_root.resolve())
                or not entry.get("consumer")
            ):
                raise ValueError(
                    "Invalid public cooking source entry: " + repr(identity)
                )
            identities.add(identity)
            required.append(path)
    from stardew_guide.data.combat_sources import (
        evidence_files as combat_evidence_files,
    )

    required.extend(combat_evidence_files(public_root)[1])
    missing = [str(path) for path in required if not path.is_file()]
    if missing:
        raise FileNotFoundError(
            "Missing declared build input(s):\n" + "\n".join(missing)
        )
    if not shutil.which("node"):
        raise RuntimeError("Node.js is required for embedded JavaScript validation")
    return tuple(str(path) for path in required)


def prepare_execution(build_root, name, code_root):
    """Copy only declared code into a new, empty scenario execution space."""
    if not re.fullmatch(r"[A-Za-z0-9_-]+", name):
        raise ValueError("Invalid scenario execution name")
    base = Path(build_root).resolve()
    scenario = base / name
    if not scenario.resolve().is_relative_to(base):
        raise ValueError("Scenario execution path is outside the declared build root")
    if scenario.exists() and any(scenario.iterdir()):
        raise FileExistsError(
            "Build execution directory must be empty: " + str(scenario)
        )
    work = scenario / "work"
    work.mkdir(parents=True, exist_ok=False)
    (scenario / "outputs").mkdir(exist_ok=False)
    for relative in EXECUTION_INPUTS:
        target = work / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(Path(code_root) / relative, target)
    return work
