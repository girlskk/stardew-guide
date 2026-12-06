"""声明生产输入并准备全新的执行目录。

调用方提供源码、证据和采集数据的根目录。构建适配器只读取明确声明的输入，
文件扩展名和先前生成的报告均不作为输入来源。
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

# 手机专用的适配器和资源独立于 PC 交付所需数据。
MOBILE_INPUTS = (
    "pipeline/build/mobile_export_workers.py",
    "pipeline/build/mobile_input_delivery.py",
    "pipeline/data/mobile_catalogue_links.py",
    "pipeline/data/mobile_fish.py",
    "pipeline/data/mobile_crops.py",
    "pipeline/data/mobile_seed_acquisition.py",
    "pipeline/data/mobile_forage_sources.py",
    "pipeline/data/mobile_forage.py",
    "pipeline/data/mobile_equipment.py",
    "pipeline/data/mobile_artisan.py",
    "pipeline/data/mobile_artisan_codec.py",
    "pipeline/data/mobile_plants.py",
    "pipeline/data/mobile_devices.py",
    "pipeline/data/mobile_animals.py",
    "pipeline/data/mobile_planning_processing.py",
    "pipeline/data/mobile_planning_waters.py",
    "pipeline/domain/plants/__init__.py",
    "pipeline/domain/plants/rules.py",
    "pipeline/domain/combat/equipment_values.py",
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
    """依照与 PC 共用的公开证据校验手机端消费者。"""
    from pipeline.data.public_evidence import evidence_files, read_evidence_json
    from pipeline.data.public_icons import read_catalogue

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
    "pipeline/__init__.py",
    "pipeline/data/public_definitions.py",
    "pipeline/data/public_assets.py",
    "pipeline/data/public_evidence.py",
    "pipeline/data/public_icons.py",
    "pipeline/build/stages/analyze.py",
    "pipeline/data/animal_data.py",
    "pipeline/build/stages/compute.py",
    "pipeline/data/content_packs.py",
    "pipeline/data/content_packs_crops.py",
    "pipeline/domain/crops/unlock.py",
    "pipeline/data/cooking_inputs.py",
    "pipeline/data/content_patcher.py",
    "pipeline/data/cooking_content_packs.py",
    "pipeline/data/processing_rule_owners.py",
    "pipeline/data/device_acquisition.py",
    "pipeline/data/farming_professions.py",
    "pipeline/data/fish_animal_content.py",
    "pipeline/data/fish_habitat_projection.py",
    "pipeline/build/stages/fish_habitats.py",
    "pipeline/build/stages/fish_ponds.py",
    "pipeline/build/stages/fish_facts.py",
    "pipeline/data/fishing_sites.py",
    "pipeline/data/guide_context.py",
    "pipeline/data/habitat_extract.py",
    "pipeline/data/machine_data.py",
    "pipeline/data/plant_acquisition.py",
    "pipeline/data/planting_facts.py",
    "pipeline/data/world_access.py",
    "pipeline/data/native_content.py",
    "pipeline/data/item_acquisition.py",
    "pipeline/data/item_context.py",
    "pipeline/domain/shared/item_identity.py",
    "pipeline/domain/shared/game_numbers.py",
    "pipeline/data/planting_acquisition.py",
    "pipeline/data/planting_fertilizer.py",
    "pipeline/data/planting_methods.py",
    "pipeline/data/planting_selected.py",
    "pipeline/build/stages/pond_extract.py",
    "pipeline/data/processing_cornucopia_acquisition.py",
    "pipeline/data/processing_mod_acquisition.py",
    "pipeline/data/planting_conditions.py",
    "pipeline/data/cultivation_notes.py",
    "pipeline/data/processing_special_acquisition.py",
    "pipeline/data/purchase_availability.py",
    "pipeline/domain/processing/recipe_audit.py",
    "pipeline/build/stages/crop_facts.py",
    "pipeline/build/stages/profile_facts.py",
    "pipeline/build/stages/scan_all_fish.py",
    "pipeline/domain/crops/season_transition.py",
    "pipeline/data/transition_acquisition.py",
    "pipeline/data/transition_special_acquisition.py",
    "pipeline/data/vanilla_support.py",
    "pipeline/data/woody_acquisition.py",
    "pipeline/data/shop_contexts.py",
    "pipeline/data/content_ownership.py",
    "pipeline/data/object_ownership_sources.py",
    "pipeline/data/pig_planning.py",
    "pipeline/domain/animals/planning.py",
    "pipeline/data/combat_equipment.py",
    "pipeline/data/combat_rules.py",
    "pipeline/data/combat_monster_behaviors.py",
    "pipeline/data/item_details.py",
    "pipeline/data/combat_player_notes.py",
    "pipeline/data/combat_sources.py",
    "pipeline/domain/combat/catalogue.py",
    "pipeline/domain/crops/season_calendar.py",
    "pipeline/data/processing_equipment.py",
    "pipeline/data/source_json.py",
    "pipeline/domain/shared/machine_routes.py",
    "pipeline/domain/shared/flavored_prices.py",
    "pipeline/data/fish_processing.py",
    "pipeline/data/fishing_access.py",
    "pipeline/data/price_events.py",
    "pipeline/domain/shared/price_events.py",
    "pipeline/data/navigation_icons.py",
    "pipeline/build/json_payload.py",
    "pipeline/data/cooking_sources.py",
    "pipeline/data/native_localization.py",
    "pipeline/data/cooking_acquisition.py",
    "pipeline/domain/cooking/rules.py",
    "pipeline/data/cooking_catalogue.py",
    "pipeline/data/cooking_ingredient_sources.py",
    "pipeline/data/presentation_values.py",
    "pipeline/domain/crops/aging.py",
    "pipeline/domain/shared/object_queries.py",
    "pipeline/domain/crops/shop_prices.py",
    "pipeline/domain/crops/harvest.py",
    "pipeline/domain/crops/returns.py",
    "pipeline/domain/crops/planting_methods.py",
    "pipeline/domain/crops/processing_work.py",
    "pipeline/domain/crops/fertilizer.py",
    "pipeline/data/planting_fertilizers.py",
    "pipeline/domain/crops/cultivation.py",
    "pipeline/domain/crops/processing_routes.py",
    "pipeline/domain/animals/routes.py",
    "pipeline/domain/fish/ponds.py",
    "pipeline/domain/fish/habitats.py",
    "pipeline/domain/fish/prices.py",
    "pipeline/domain/crops/prices.py",
    "pipeline/domain/crops/professions.py",
    "pipeline/domain/processing/records.py",
    "pipeline/domain/shared/object_prices.py",
    "pipeline/domain/shared/recipe_identity.py",
    "pipeline/domain/crops/seed_costs.py",
    "pipeline/data/semantic_evidence.py",
)
RESOURCE_FILES = (
    "web/core/domains/professions/catalogue.ts",
    ".build/pc/browser-runtime/professions.js",
    "web/core/domains/fish/sites.mjs",
    "web/core/domains/fish/pond.mjs",
    "web/core/domains/fish/smoking.mjs",
    "web/core/domains/fish/prices.ts",
    "web/core/domains/items/sale-price.mjs",
    ".build/pc/browser-runtime/item-sale-price.js",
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
    "web/pc/features/items/model.js",
    "web/pc/features/items/facts.js",
    "web/pc/features/items/descriptor.js",
    "web/pc/features/professions/model.js",
    "web/pc/features/items/view.js",
    "web/pc/features/items/detail.css",
    "web/pc/features/items/client.js",
    "pipeline/render/templates/combat.html",
    "pipeline/render/templates/combat-help.html",
    "web/pc/features/combat/definitions.js",
    "web/pc/features/combat/state.js",
    "web/pc/features/combat/content-model.js",
    "web/pc/features/combat/probability.js",
    "web/core/domains/equipment/comparison.js",
    "web/pc/features/combat/validation.js",
    "web/pc/features/combat/reward-presentation.js",
    "web/pc/features/combat/model.js",
    "web/pc/features/combat/application.js",
    "web/pc/features/combat/storage.js",
    "web/pc/features/combat/columns.js",
    "web/pc/features/combat/view.js",
    "web/pc/features/combat/runtime.js",
    "web/pc/features/combat/report.css",
    "web/core/domains/crops/season-calendar.mjs",
    ".build/pc/browser-runtime/season-calendar.js",
    "pipeline/render/templates/processing-equipment.html",
    "web/pc/features/processing/equipment-view.js",
    "web/pc/features/processing/atlas-query.js",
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
    "web/pc/ui/presentation.js",
    "web/pc/ui/presentation.css",
    "web/pc/features/crops/application.js",
    "web/pc/features/crops/detail-view.js",
    "web/pc/features/crops/details.js",
    "web/pc/features/crops/details.css",
    "pipeline/render/templates/crop-detail-dialog.html",
    "web/pc/features/processing/application.js",
    "web/pc/features/fish/application.js",
    "web/pc/features/fish/details.js",
    "web/pc/features/fish/details.css",
    "web/pc/features/animals/application.js",
    "web/pc/features/cooking/application.js",
    "pipeline/render/templates/cooking.html",
    "pipeline/render/templates/cooking-help.html",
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
    "web/core/domains/processing/route-costs.mjs",
    ".build/pc/browser-runtime/processing-route-costs.js",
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
    "pipeline/render/templates/global-controls.html",
    "pipeline/render/templates/animals.html",
    "pipeline/render/templates/fish-ponds.html",
    "pipeline/render/templates/fish-smoking.html",
    "pipeline/render/templates/fishing-sites.html",
    "pipeline/render/templates/fish-page.html",
    "pipeline/render/templates/fish-habitat-dialog.html",
    "pipeline/render/templates/fish-pond-dialog.html",
    "pipeline/render/templates/fishing-site-dialog.html",
    "pipeline/render/templates/guide-help-animals.html",
    "pipeline/render/templates/guide-help-animal-products.html",
    "pipeline/render/templates/guide-help-crops.html",
    "pipeline/render/templates/guide-help-environment.html",
    "pipeline/render/templates/guide-help-fish.html",
    "pipeline/render/templates/guide-help-fish-processing.html",
    "pipeline/render/templates/guide-help-fish-smoking.html",
    "pipeline/render/templates/unified-shell.html",
    "pipeline/render/templates/crop-season-standalone.html",
    "pipeline/render/templates/crop-page.html",
    "pipeline/render/templates/crop-season-embedded.html",
    "pipeline/render/templates/crop-woody-embedded.html",
    "pipeline/render/templates/processing-page.html",
    "pipeline/render/templates/processing-section.html",
    "pipeline/render/templates/processing-device-picker.html",
    "pipeline/render/templates/processing-device-option.html",
    "pipeline/render/templates/processing-help-processing.html",
    "pipeline/render/templates/processing-help-time.html",
    "pipeline/render/templates/processing-help-controls.html",
)
# 这些展示资源仅供根入口使用，六个报告页仍有独立定义。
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
    "web/pc/features/items/query.js",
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

PC_SCENARIO_INPUTS = (
    "pipeline/render/fish_habitat_report.py",
    "pipeline/build/stages/fish_report_render.py",
    "pipeline/render/guide_help.py",
    "pipeline/render/priority_report.py",
    "pipeline/build/stages/report.py",
    "pipeline/render/seasonal_report.py",
    "pipeline/render/combat_page.py",
    "pipeline/render/page_assembly.py",
    "pipeline/render/cooking_page.py",
    "pipeline/render/global_controls.py",
    "pipeline/render/acquisition_cells.py",
    "pipeline/render/crop_inputs.py",
    "pipeline/render/page_assets.py",
    "pipeline/render/tables.py",
    "pipeline/render/crop_page.py",
    "pipeline/render/fish_page.py",
    "pipeline/render/processing_rows.py",
    "pipeline/render/processing_page.py",
    "pipeline/render/embedded_pages.py",
    "pipeline/render/crop_layout.py",
    "pipeline/build/stages/render_profile.py",
    "pipeline/build/stages/bundle_profile.py",
)
EXECUTION_INPUTS = PYTHON_FILES + PC_SCENARIO_INPUTS + RESOURCE_FILES
MOBILE_EXECUTION_INPUTS = PYTHON_FILES + MOBILE_INPUTS
ENTRY_INPUTS = (
    "tools/build_unified.py",
    "tools/fish_report.py",
    "tools/build_pc_runtime.cjs",
    "tools/cleanup_workspace.ps1",
    "pipeline/build/unified.py",
    "pipeline/build/cleanup.py",
    "pipeline/build/fish_report.py",
    "pipeline/build/validation.py",
    "pipeline/build/handbook_payload.py",
    "pipeline/build/inputs.py",
    "pipeline/build/scenarios.py",
    "pipeline/build/delivery.py",
    "pipeline/build/page_applications.cjs",
    "pipeline/build/catalogue_payload.cjs",
    "pipeline/render/shell_page.py",
    "web/pc/features/items/query.js",
    "web/pc/shell/app.js",
    "web/pc/shell/page-reader.js",
)
FISH_FACT_STEPS = (
    "pipeline.build.stages.scan_all_fish",
    "pipeline.data.habitat_extract",
    "pipeline.build.stages.fish_habitats",
    "pipeline.build.stages.pond_extract",
    "pipeline.build.stages.fish_ponds",
    "pipeline.build.stages.fish_facts",
)
FACT_STEPS = (
    "pipeline.build.stages.analyze",
    "pipeline.build.stages.compute",
    "pipeline.build.stages.crop_facts",
    *FISH_FACT_STEPS,
    "pipeline.data.animal_data",
    "pipeline.build.stages.profile_facts",
)
STEPS = (
    *FACT_STEPS,
    "pipeline.build.stages.report",
    "pipeline.build.stages.fish_report_render",
    "pipeline.build.stages.render_profile",
    "pipeline.build.stages.bundle_profile",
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
    """预检 PC 场景与单文件交付。"""
    required = validate_scenario_inputs(
        code_root, data_root, evidence_root, EXECUTION_INPUTS + ENTRY_INPUTS
    )
    if not shutil.which("node"):
        raise RuntimeError("Node.js is required for embedded JavaScript validation")
    return required


def validate_scenario_inputs(code_root, data_root, evidence_root, declared):
    """校验调用方声明的输入及共用来源。"""
    code_root, data_root, evidence_root = map(
        Path, (code_root, data_root, evidence_root)
    )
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
    from pipeline.data.public_evidence import evidence_files

    required.extend(evidence_files(evidence_root))
    from pipeline.data.public_assets import (
        evidence_files as asset_evidence_files,
    )
    from pipeline.data.public_assets import (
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
    from pipeline.data.combat_sources import (
        evidence_files as combat_evidence_files,
    )

    required.extend(combat_evidence_files(public_root)[1])
    missing = [str(path) for path in required if not path.is_file()]
    if missing:
        raise FileNotFoundError(
            "Missing declared build input(s):\n" + "\n".join(missing)
        )
    asset_manifest = json.loads((data_root / "manifest.json").read_text("utf-8-sig"))
    root = data_root.resolve()
    for relative in asset_manifest["files"]:
        target = (root / relative).resolve()
        if not target.is_relative_to(root) or not target.is_file():
            raise ValueError("Missing or escaping public source: " + relative)
    return tuple(str(path) for path in required)


def prepare_execution(build_root, name, code_root, declared=EXECUTION_INPUTS):
    """只复制已声明的源码到全新的空场景执行目录。"""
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
    for relative in declared:
        target = work / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(Path(code_root) / relative, target)
    return work
