"""PC 源码、规则、组件及维护检查的声明。"""


def pc_source_checks(
    Check,
    p,
    n,
    workspace,
    domains,
):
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
            n("tests/model/check-comprehensive-catalogue-model.cjs"),
        ),
        Check(
            "comprehensive-catalogue-view",
            ("shell",),
            n("tests/integration/check-comprehensive-catalogue-view.cjs"),
            scope="component",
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
                workspace / "data_sources",
            ),
            scope="evidence",
        ),
        Check(
            "combat-model",
            ("combat",),
            n("tests/integration/check-combat-model.cjs"),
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
            domains,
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
            "fish-pack-filters",
            ("fish",),
            n("tests/model/check-fish-pack-filters.cjs"),
        ),
        Check(
            "fish-page-lifecycle",
            ("crops", "fish", "shell"),
            n("tests/integration/check-fish-page-lifecycle.cjs"),
            ("fish-page-state", "fish-pack-filters"),
            "component",
        ),
        Check(
            "fish-input-runtime",
            ("fish",),
            n("tests/integration/check-fish-input-runtime.cjs"),
            ("fish-page-lifecycle",),
            "component",
        ),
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
        Check(
            "page-startup",
            domains,
            n("tests/integration/check-page-startup.cjs"),
            scope="component",
        ),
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
        Check("page-inputs", domains, p("tests/model/test_page_inputs.py")),
        Check(
            "profession-catalogue-rules",
            domains,
            n("tests/model/check-profession-catalogue.cjs"),
        ),
        Check(
            "page-application-resources",
            domains,
            n("tests/integration/check-page-application-resources.cjs"),
            scope="component",
        ),
        Check(
            "content-pack-sources",
            ("crops", "fish", "animals", "cooking", "combat", "maintenance"),
            p("tests/model/test_content_pack_sources.py"),
            scope="source",
        ),
        Check(
            "crop-availability-rules",
            ("crops",),
            p("tests/model/test_crop_availability.py"),
        ),
        Check(
            "device-recipe-evidence",
            ("crops", "cooking", "maintenance"),
            p("tests/model/test_device_recipe_evidence.py"),
            scope="evidence",
        ),
        Check(
            "plant-acquisition-methods",
            ("crops", "maintenance"),
            p("tests/model/test_plant_acquisition_methods.py"),
        ),
        Check(
            "processing-professions",
            ("crops", "fish", "animals", "cooking"),
            p("tests/model/test_processing_professions.py"),
        ),
        Check(
            "season-transition",
            ("crops",),
            p("tests/model/test_season_transition.py"),
        ),
        Check(
            "fish-rendering",
            ("fish", "shell"),
            p("tests/integration/test_fish_render.py"),
        ),
        Check("page-rendering", domains, p("tests/integration/test_page_rendering.py")),
        Check("page-assembly", domains, p("tests/integration/test_page_assembly.py")),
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
    return result
