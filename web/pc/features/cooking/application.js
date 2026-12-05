(function (root, factory) {
  "use strict";
  const api =
    typeof module === "object" && module.exports
      ? factory(
          require("./model.js"),
          require("./state.js"),
          require("../../contracts/global-conditions.js"),
          require("../../contracts/effective-input.js"),
          require("../../ui/semantic-columns.js"),
          require("../items/descriptor.js"),
          require("../items/facts.js"),
          require("../../../core/domains/fish/pond.mjs"),
        )
      : factory(
          root.GuideCookingModel,
          root.CookingState,
          root.GuideConditions,
          root.GuideEffectiveInput,
          root.GuideSemanticColumns,
          root.GuideEntityDescriptor,
          root.GuideItemFacts,
          root.FishPondModel,
        );
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.GuideCookingApplication = api;
  }
})(
  typeof window === "undefined" ? globalThis : window,
  (
    Model,
    State,
    Conditions,
    Input,
    Presentation,
    Descriptor,
    ItemFacts,
    ObjectPrice,
  ) => {
    "use strict";
    const itemEvents = new Map([
      ["(O)Book_Artifact", { eventId: "artifactGuide", title: "阅读后的作用" }],
      [
        "(O)GoldenAnimalCracker",
        { eventId: "goldenCracker", title: "使用作用" },
      ],
    ]);
    const acquisitionMethods = {
      shop: "purchase",
      "recipe-shop": null,
      recipe: "crafting",
      crafting: "crafting",
      machine: "machine",
      animal: "animal",
      fish: "fishing",
      planting: "planting",
      reward: "reward",
    };
    const deviceReference = (source) =>
      source.machineId === "Mill"
        ? { kind: "processing-device", id: "Mill" }
        : { id: source.machineId };
    // Compare proved machine behavior, not native record aliases or translated
    // paragraphs. Source identities remain in the catalogue for evidence/query.
    const semanticValue = (value) =>
      Array.isArray(value)
        ? value.map(semanticValue)
        : value && typeof value === "object"
          ? Object.fromEntries(
              Object.keys(value)
                .sort()
                .filter(
                  (key) =>
                    ![
                      "sourceRefs",
                      "outputName",
                      "inputContentPack",
                      "outputContentPack",
                      "contentPacks",
                      "ruleId",
                      "triggerId",
                      "outputId",
                      "slotId",
                    ].includes(key),
                )
                .map((key) => [key, semanticValue(value[key])]),
            )
          : value;
    const pendingOutput = (output) => ({
      ...Object.fromEntries(
        [
          "Quality",
          "CopyQuality",
          "CopyPrice",
          "PreserveId",
          "PreserveType",
          "PriceModifiers",
          "PriceModifierMode",
          "StackModifiers",
          "StackModifierMode",
          "QualityModifiers",
          "QualityModifierMode",
        ].map((key) => [key, output[key]]),
      ),
      inheritPreserveId:
        output.CustomData?.["selph.ExtraMachineConfig.InheritPreserveId"] ??
        null,
    });
    const machineBehavior = (source) =>
      JSON.stringify(
        semanticValue({
          machineId: source.machineId,
          itemId: source.itemId,
          ingredients: source.ingredients.map(
            ({ requiredItemId, count, candidateItemIds, qualityIds }) => ({
              requiredItemId,
              count,
              candidateItemIds,
              qualityIds,
            }),
          ),
          count: source.count,
          maxCount: source.maxCount,
          minutes: source.minutes,
          days: source.days,
          onlyCompleteOvernight: source.condition.onlyCompleteOvernight,
          outputMethod: source.condition.outputMethod,
          extraOutputs: source.condition.extraOutputs,
          cases: source.condition.machineCases,
        }),
      );
    function create({ input }) {
      Input.validate(input);
      const {
        context,
        facts: { data, visibleData },
      } = input;
      Model.validate(data);
      const stages = new Map();
      const emptyRows = [];
      const comparisonState = {
        selectedIds: [],
        active: false,
        highlightDifferences: false,
      };
      let visible = null;
      let choices = null;
      let ingredientIds = null;
      let disposed = false;
      let sortedVersions = new WeakMap();
      function active() {
        if (disposed) {
          throw new Error("Cooking application disposed");
        }
      }
      function content() {
        active();
        if (!visible) {
          const catalogue = Model.catalogue(visibleData);
          visible = visibleData;
          choices = catalogue;
          ingredientIds = new Set(
            catalogue.ingredientItems.map((item) => item.id),
          );
        }
        return visible;
      }
      // Each stage owns one current dependency tuple. Results contain facts only;
      // focus, pages, expanded content and other mutable view state stay outside.
      function memo(id, dependencies, calculate) {
        const previous = stages.get(id);
        if (
          previous &&
          dependencies.length === previous.dependencies.length &&
          dependencies.every(
            (value, index) => value === previous.dependencies[index],
          )
        ) {
          return previous.value;
        }
        const value = calculate();
        stages.set(id, { dependencies, value });
        return value;
      }
      const normalize = (preferences) => {
        content();
        return State.normalize(data, preferences);
      };
      function currentData(conditions) {
        content();
        const snapshot = context.conditions(conditions);
        const derived = {
          ...Conditions.derive(snapshot),
          susan: snapshot.events.susan,
          bearKnowledge: snapshot.events.bearKnowledge,
        };
        return {
          derived,
          data: memo("event-data", [derived.susan], () =>
            Model.withEvents(visible, { susan: derived.susan }),
          ),
        };
      }
      function comparison(preferences, conditions) {
        const current = currentData(conditions);
        const state = normalize(preferences);
        const selected = new Set(comparisonState.selectedIds);
        const priceKey = JSON.stringify([
          current.derived.farmingMode,
          current.derived.rancher,
          current.derived.tapper,
          current.derived.susan,
          current.derived.bearKnowledge,
        ]);
        const records =
          comparisonState.active && comparisonState.highlightDifferences
            ? memo("catalogue-facts", [priceKey], () =>
                Model.catalogueRows(current.data, current.derived),
              ).filter((row) => selected.has(row.variant.id))
            : [];
        const items = comparisonState.selectedIds.map((id) => {
          for (const item of visible.items) {
            const facts = item.variants.find((value) => value.id === id);
            if (facts) {
              return Object.freeze({
                id,
                name: Model.variantName(visible, item, facts),
                icon: facts.iconDataUrl || item.iconDataUrl || null,
              });
            }
          }
          throw new Error("Unknown selected cooking variant");
        });
        return Object.freeze({
          selectedIds: Object.freeze([...comparisonState.selectedIds]),
          items: Object.freeze(items),
          active: comparisonState.active,
          highlightDifferences: comparisonState.highlightDifferences,
          differingColumnIds: Object.freeze(
            records.length
              ? Model.comparisonDifferences(
                  records,
                  State.columnDefinitions(data, "catalogue"),
                )
              : [],
          ),
          canCompare: items.length >= 2,
          limit: 4,
        });
      }
      function changeComparison({ action, variantId, enabled } = {}) {
        content();
        if (
          !["add", "remove", "start", "stop", "clear", "highlight"].includes(
            action,
          )
        ) {
          throw new TypeError("Explicit cooking comparison action required");
        }
        let status = "success";
        if (action === "add" || action === "remove") {
          if (typeof variantId !== "string" || !variantId) {
            throw new TypeError("Native cooking variant ID required");
          }
          if (action === "add") {
            if (
              !visible.items.some((item) =>
                item.variants.some((value) => value.id === variantId),
              )
            ) {
              status = "not-found";
            } else if (comparisonState.selectedIds.includes(variantId)) {
              status = "already-selected";
            } else if (comparisonState.selectedIds.length === 4) {
              status = "limit";
            } else {
              comparisonState.selectedIds.push(variantId);
            }
          } else {
            comparisonState.selectedIds = comparisonState.selectedIds.filter(
              (id) => id !== variantId,
            );
            if (comparisonState.selectedIds.length < 2) {
              comparisonState.active = false;
            }
          }
        } else if (action === "highlight") {
          if (typeof enabled !== "boolean") {
            throw new TypeError(
              "Explicit comparison highlight boolean required",
            );
          }
          comparisonState.highlightDifferences = enabled;
        } else if (action === "start") {
          if (comparisonState.selectedIds.length < 2) {
            status = "not-enough";
          } else {
            comparisonState.active = true;
          }
        } else if (action === "stop") {
          comparisonState.active = false;
        } else {
          comparisonState.selectedIds = [];
          comparisonState.active = false;
          comparisonState.highlightDifferences = false;
        }
        return { status };
      }
      function endComparison() {
        active();
        comparisonState.active = false;
      }
      function ordered(kind, records, state) {
        const sortKey = JSON.stringify(state.sorts[kind]);
        const version = kind + ":" + sortKey;
        if (sortedVersions.get(records) === version) {
          return records;
        }
        const value = memo("sort:" + kind, [records, sortKey], () =>
          Model.sortRows(visible, records, kind, state.sorts[kind]),
        );
        sortedVersions.set(value, version);
        return value;
      }
      function project(preferences, conditions) {
        const state = normalize(preferences);
        const current = currentData(conditions);
        const derived = current.derived;
        const eventData = current.data;
        const priceKey = JSON.stringify([
          derived.farmingMode,
          derived.rancher,
          derived.tapper,
          derived.susan,
          derived.bearKnowledge,
        ]);
        const facts = memo("catalogue-facts", [priceKey], () =>
          Model.catalogueRows(eventData, derived),
        );
        const filtered = memo(
          "catalogue-filter",
          [facts, JSON.stringify(state.filters)],
          () => Model.filterRows(eventData, facts, state.filters),
        );
        const catalogueRows = comparisonState.active
          ? memo(
              "catalogue-comparison",
              [facts, JSON.stringify(comparisonState.selectedIds)],
              () =>
                facts.filter((row) =>
                  comparisonState.selectedIds.includes(row.variant.id),
                ),
            )
          : filtered;
        const orderedRows = ordered("catalogue", catalogueRows, state);
        const search = comparisonState.active ? "" : state.filters.search;
        const rows = memo(
          "catalogue-presentation",
          [
            orderedRows,
            eventData,
            search,
            JSON.stringify(state.visibleColumns.catalogue),
          ],
          () =>
            search.trim()
              ? orderedRows.map((row) =>
                  Model.searchPresentation(
                    eventData,
                    row,
                    search,
                    state.visibleColumns.catalogue,
                    "catalogue",
                  ),
                )
              : orderedRows,
        );
        let ingredientRows = emptyRows;
        if (ingredientIds.has(state.recipe.ingredientId)) {
          const productions = memo("productions", [eventData], () =>
            Model.productionRows(eventData),
          );
          const uses = memo(
            "ingredient-uses",
            [state.recipe.ingredientId, productions],
            () =>
              Model.ingredientUses(
                eventData,
                state.recipe.ingredientId,
                productions,
              ),
          );
          const membership = memo("allowed-variants", [filtered], () =>
            JSON.stringify(filtered.map((row) => row.variant.id)),
          );
          const matched = memo("ingredient-filter", [uses, membership], () => {
            const allowed = new Set(filtered.map((row) => row.variant.id));
            return uses.filter((row) => allowed.has(row.variant.id));
          });
          const searchSources = memo(
            "variant-search-text",
            [facts],
            () => new Map(facts.map((row) => [row.variant.id, row.searchText])),
          );
          const sortedUses = ordered("ingredients", matched, state);
          ingredientRows = memo(
            "ingredient-presentation",
            [
              sortedUses,
              eventData,
              searchSources,
              state.filters.search,
              JSON.stringify(state.visibleColumns.ingredients),
            ],
            () =>
              state.filters.search.trim()
                ? sortedUses.map((row) =>
                    Model.searchPresentation(
                      eventData,
                      row,
                      state.filters.search,
                      state.visibleColumns.ingredients,
                      "ingredients",
                      searchSources.get(row.variant.id),
                    ),
                  )
                : sortedUses,
          );
        }
        return memo("projection", [rows, ingredientRows, eventData], () => ({
          data: eventData,
          rows,
          ingredientRows,
          catalogue: choices,
        }));
      }
      function combinations(preferences, conditions) {
        const state = normalize(preferences);
        const { sources, kinds } = state.filters;
        const key = JSON.stringify([sources, kinds, state.pairing]);
        const base = memo("combination-facts", [key], () => {
          const value = Model.findCombinations(visible, {
            ...state.pairing,
            filters: { sources, kinds },
            sort: state.sorts.pairingCandidates,
          });
          sortedVersions.set(
            value.rows,
            "pairingCandidates:" +
              JSON.stringify(state.sorts.pairingCandidates),
          );
          return value;
        });
        const rows = ordered("pairingCandidates", base.rows, state);
        return memo("combination-result", [rows], () => ({ rows }));
      }
      function sort(kind, records, preferences, conditions) {
        return ordered(kind, records, normalize(preferences));
      }
      function item(id, variantId, preferences, conditions) {
        const current = currentData(conditions);
        const entity = Model.index(current.data).items.get(id);
        return entity
          ? Model.row(current.data, entity, variantId, current.derived)
          : null;
      }
      function recipe(id, variantId, preferences, conditions) {
        const current = currentData(conditions).data;
        const entity = Model.index(current).recipes.get(id);
        return entity && (!variantId || entity.variantIds.includes(variantId))
          ? Model.recipeRow(current, entity, variantId)
          : null;
      }
      function acquisition(id, variantId, preferences, conditions) {
        const current = currentData(conditions).data;
        const entity = Model.index(current).acquisition.get(id);
        return entity && (!variantId || entity.variantIds.includes(variantId))
          ? Model.acquisitionRow(current, entity, variantId)
          : null;
      }
      function ingredientSources(itemId, preferences, conditions) {
        const current = currentData(conditions).data;
        if (!Object.hasOwn(current.ingredientSources, itemId)) {
          return null;
        }
        const i = Model.index(current);
        const item = i.ingredients.get(itemId) || i.items.get(itemId);
        return item
          ? {
              itemId,
              name: item.name,
              description: item.description,
              sources: current.ingredientSources[itemId],
            }
          : null;
      }
      function describe(reference) {
        active();
        if (
          !reference ||
          (reference.kind && reference.kind !== "item") ||
          typeof reference.id !== "string"
        ) {
          return Descriptor.unavailable();
        }
        const directory = Model.index(visibleData);
        const cooked = directory.items.get(reference.id);
        const edible = cooked || directory.detailItems.get(reference.id);
        const base = edible || directory.ingredients.get(reference.id);
        if (!base) {
          return Descriptor.unavailable();
        }
        const native = directory.ingredients.get(reference.id);
        const sceneFacts = ItemFacts.get(
          visibleData.itemFacts,
          reference.id,
        )?.scene;
        const scene = native?.sceneObject
          ? {
              ...native.sceneObject,
              appearance: sceneFacts.appearance,
              sourceRefs: sceneFacts.sourceRefs,
            }
          : null;
        const matches = (value) =>
          (reference.variantId === undefined ||
            value.id === reference.variantId) &&
          (reference.quality === undefined ||
            Number(value.qualityId) === reference.quality) &&
          (reference.preserve === undefined ||
            (value.preservedItemId || null) === reference.preserve);
        const selected = edible?.variants.find(
          reference.variantId !== undefined ||
            reference.quality !== undefined ||
            reference.preserve !== undefined
            ? matches
            : (value) => value.qualityId === "0" && !value.preservedItemId,
        );
        const roles = scene
          ? ["world-object", "scene:" + scene.kind]
          : cooked
            ? [
                cooked.kindId === "drink"
                  ? "drink"
                  : cooked.kindId === "medicine"
                    ? "medicine"
                    : "cooking",
              ]
            : [];
        const methods = new Set();
        const evidence = new Set([
          ...(base.sourceRefs || []),
          ...(native?.sourceRefs || []),
        ]);
        let partial = false;
        if (scene) {
          for (const ref of scene.sourceRefs) {
            evidence.add(ref);
          }
          return Descriptor.make({
            owner: "cooking",
            nativeReference: { kind: "item", id: native.id },
            item: {
              id: native.id,
              name: native.name,
              description: native.description,
              contentPack: native.contentPack,
              sourceLabel:
                directory.sources.get(native.contentPack)?.label || "",
            },
            brief: scene.brief,
            detailReference: Object.fromEntries(
              ["id", "variantId", "quality", "preserve"]
                .filter((key) => Object.hasOwn(reference, key))
                .map((key) => [key, reference[key]]),
            ),
            roles,
            nativeType: native.nativeType,
            nativeCategory: native.nativeCategory,
            acquisition: { semantic: "appear", ...scene.appearance },
            coreFacts: scene.kind === "unverified-litter" ? "basic" : "domain",
            evidenceSelectors: [...evidence],
          });
        }
        for (const id of cooked?.recipeIds || []) {
          const recipe = directory.recipes.get(id);
          if (!recipe) {
            throw new TypeError("Missing native cooking recipe description");
          }
          methods.add("crafting");
          partial ||= recipe.isValid === false;
          for (const source of recipe.sourceRefs) {
            evidence.add(source);
          }
        }
        const sources = [
          ...(cooked?.acquisitionIds || []).map((id) =>
            directory.acquisition.get(id),
          ),
          ...(visibleData.ingredientSources[reference.id] || []),
        ];
        if (itemEvents.has(base.id)) {
          evidence.add(
            "web/pc/contracts/global-conditions.js#events/" +
              itemEvents.get(base.id).eventId,
          );
        }
        for (const source of sources) {
          if (!source) {
            throw new TypeError(
              "Missing native cooking acquisition description",
            );
          }
          if (source.kind === "recipe-shop" || source.isRecipe === true) {
            continue;
          }
          const method = acquisitionMethods[source.kind];
          if (method) {
            methods.add(method);
          }
          partial ||=
            source.outputVariants === null ||
            source.production?.status === "unresolved" ||
            source.condition?.machineCases?.some(
              (value) => value.status === "unresolved",
            ) === true;
          for (const selector of source.sourceRefs || []) {
            evidence.add(selector);
          }
        }
        const own = ItemFacts.describe(visibleData.itemFacts, reference.id);
        for (const method of own.methodIds) {
          methods.add(method);
        }
        for (const selector of own.evidenceSelectors) {
          evidence.add(selector);
        }
        const detailReference = Object.fromEntries(
          ["id", "variantId", "quality", "preserve"]
            .filter((key) => Object.hasOwn(reference, key))
            .map((key) => [key, reference[key]]),
        );
        const text = selected?.description ?? base.description;
        return Descriptor.make({
          owner: "cooking",
          nativeReference: { kind: "item", id: base.id },
          item: {
            id: base.id,
            name: selected?.name || base.name,
            description: text,
            contentPack: base.contentPack,
            sourceLabel: directory.sources.get(base.contentPack)?.label || "",
          },
          brief: text.replace(/\s+/g, " ").trim(),
          detailReference,
          roles,
          nativeType: native?.nativeType ?? null,
          nativeCategory: native?.nativeCategory ?? null,
          acquisition: {
            semantic: "acquire",
            methodIds: [...methods],
            coverage: partial
              ? "partial"
              : methods.size
                ? "known"
                : "not-assessed",
            summary: Descriptor.methodSummary([...methods]),
          },
          coreFacts:
            edible || itemEvents.has(base.id) || own.hasOwnFacts
              ? "domain"
              : "basic",
          evidenceSelectors: [...evidence],
        });
      }
      // Entity facets use explicit identity and global conditions only. Table and
      // planning preferences never enter this projection, including hidden providers.
      function itemFacet(reference, conditions, preview = { events: {} }) {
        const description = describe(reference);
        if (description.status !== "ready") {
          return { status: "unavailable" };
        }
        const baseline = context.conditions(conditions);
        const snapshot = {
          ...baseline,
          events: { ...baseline.events, ...preview.events },
        };
        const current = currentData(snapshot);
        const local = Model.detailEvents(current.data, reference, preview);
        const facts = local.data;
        const directory = Model.index(facts);
        const cooked = directory.items.get(reference.id);
        const edible = cooked || directory.detailItems.get(reference.id);
        const base = edible || directory.ingredients.get(reference.id);
        if (!base) {
          return { status: "unavailable" };
        }
        const sections = [];
        const acquisitionRecords = [];
        const acquisitionNotes = [];
        const priceControls = [...local.controls];
        const number = (value, unit = null) =>
          value == null ? "待补充" : Presentation.formatNumber(value, unit);
        const time = Model.effectTime;
        const qualityName = (id) => facts.labels.qualities[id];
        const linkedEvent = itemEvents.get(reference.id);
        const scene = directory.ingredients.get(reference.id)?.sceneObject;
        const ownFacts = ItemFacts.get(facts.itemFacts, reference.id);
        if (scene) {
          const appearance = ownFacts.scene.appearance;
          sections.push(
            {
              id: "scene-object",
              title: "场景交互",
              facts: ownFacts.scene.toolLabel
                ? [{ label: "工具", value: ownFacts.scene.toolLabel }]
                : [],
              paragraphs: [ownFacts.scene.interaction],
            },
            {
              id: "scene-object-appearance",
              title: "出现方式",
              acquisitionStatus:
                appearance.coverage === "known" ? "known" : "unknown",
              paragraphs: [appearance.summary],
            },
          );
          return {
            status: "ready",
            item: description.item,
            variants: [],
            selectedVariantId: null,
            sections,
            acquisitionStatus:
              appearance.coverage === "known" ? "known" : "unknown",
            acquisitions: [],
            acquisitionNotes: [],
          };
        }
        const susanRule = facts.itemEventRules.susan;
        if (linkedEvent) {
          const event = Conditions.events.find(
            (value) => value.id === linkedEvent.eventId,
          );
          if (typeof event?.description !== "string" || !event.description) {
            throw new TypeError(
              "Missing current global item effect description",
            );
          }
          sections.push({
            id: "item-effect:" + event.id,
            title: linkedEvent.title,
            paragraphs: [event.description],
          });
        }
        const randomSupply = () => {
          if (!acquisitionNotes.length) {
            acquisitionNotes.push({
              id: "shop-random-supply",
              text: "随机售卖，不保证每次出现。各供货方式独立判定，所列条件概率不是本物品的出现率。",
            });
          }
        };
        const flavorLabel = (value) => {
          if (!value.preservedItemId) {
            return "原味";
          }
          const ingredient =
            directory.ingredients.get(value.preservedItemId) ||
            directory.items.get(value.preservedItemId);
          if (!ingredient) {
            throw new TypeError(
              "Missing native cooking flavor ingredient: " +
                value.preservedItemId,
            );
          }
          return ingredient.name;
        };
        const inline = (tokens) => ({ type: "inline", tokens });
        const linkToken = (label, reference) => ({
          type: "link",
          label,
          reference,
        });
        const tokensOf = (value) =>
          value && typeof value === "object" ? value.tokens : [String(value)];
        const joinCells = (cells, separator) =>
          inline(
            cells.flatMap((value, index) => [
              ...(index ? [separator] : []),
              ...tokensOf(value),
            ]),
          );
        const ingredientCell = (slot) => {
          const id = slot.requiredItemId;
          if (id === null || !slot.candidateItemIds.includes(id)) {
            return slot.label;
          }
          const target =
            directory.items.get(id) ||
            directory.detailItems.get(id) ||
            directory.ingredients.get(id);
          if (!target) {
            return slot.label;
          }
          const references = slot.candidateReferences || [];
          const preserves = [
            ...new Set(references.map((value) => value.preserve)),
          ];
          const qualities = [
            ...new Set(references.map((value) => value.quality)),
          ];
          const reference = {
            id,
            ...(preserves.length === 1 ? { preserve: preserves[0] } : {}),
            ...(qualities.length === 1
              ? { quality: qualities[0] }
              : slot.qualityIds?.length === 1
                ? { quality: Number(slot.qualityIds[0]) }
                : {}),
          };
          return inline([linkToken(slot.label, reference)]);
        };
        const purchaseCost = (source) => {
          const tokens = [];
          const trade = source.tradeItemCount != null;
          const price =
            source.price === null
              ? "按商店实际报价"
              : source.price === 0 && trade
                ? ""
                : number(source.price) + " " + source.priceCurrencyLabel;
          if (price) {
            tokens.push(price);
          }
          if (trade) {
            if (tokens.length) {
              tokens.push("；");
            }
            tokens.push(number(source.tradeItemCount) + " × ");
            tokens.push(
              source.tradeItemId
                ? linkToken(source.tradeItemLabel, { id: source.tradeItemId })
                : source.tradeItemLabel,
            );
          }
          return tokens.length ? inline(tokens) : "";
        };
        const learningLabels = (recipe) =>
          recipe.unlockIds.flatMap((unlockId) => {
            const unlock = directory.unlocks.get(unlockId);
            const purchases = unlock.acquisitionIds.map((id) =>
              directory.acquisition.get(id),
            );
            return purchases.length
              ? purchases.map((source) => {
                  if (source.condition.randomSelection) {
                    randomSupply();
                  }
                  return inline([
                    source.label,
                    "；配方费用：",
                    ...tokensOf(purchaseCost(source)),
                    ...[source.stockLabel, source.conditionLabel]
                      .filter(Boolean)
                      .map((value) => "；" + value),
                  ]);
                })
              : [
                  [unlock.label, unlock.conditionLabel]
                    .filter(Boolean)
                    .join("；"),
                ];
          });
        const actionText = (action, variant) =>
          action.label ||
          (action.kind === "restore-full"
            ? (action.resource === "health" ? "生命" : "体力") + "恢复至上限"
            : action.kind === "remove-buff"
              ? "移除" +
                (action.buffId === "25"
                  ? "恶心状态"
                  : "指定状态（" + action.buffId + "）")
              : action.kind === "clear-status"
                ? "清除指定异常状态"
                : action.kind === "warp"
                  ? action.destinationId === "Farm"
                    ? "传送回农场"
                    : "传送至指定地点"
                  : action.kind === "apply-buff"
                    ? "施加" +
                      (variant.buffs.find((buff) => buff.id === action.buffId)
                        ?.label || "指定状态（" + action.buffId + "）")
                    : "食用后的特殊作用");
        const variants = edible
          ? edible.variants.map((value) => {
              const quality = Number(value.qualityId);
              const preserve = value.preservedItemId || null;
              const generic =
                value.id ===
                JSON.stringify([
                  "item-variant",
                  reference.id,
                  quality,
                  preserve,
                ]);
              return {
                id: value.id,
                label: generic
                  ? qualityName(value.qualityId) +
                    (preserve ? " · " + flavorLabel(value) : "")
                  : Model.variantName(facts, edible, value),
                flavorLabel: flavorLabel(value),
                quality,
                preserve,
              };
            })
          : [];
        const matches = (value) =>
          (reference.variantId === undefined ||
            value.id === reference.variantId) &&
          (reference.quality === undefined ||
            Number(value.qualityId) === reference.quality) &&
          (reference.preserve === undefined ||
            (value.preservedItemId || null) === reference.preserve);
        const selected = edible
          ? reference.variantId !== undefined ||
            reference.quality !== undefined ||
            reference.preserve !== undefined
            ? edible.variants.find(matches)
            : edible.variants.find(
                (value) => value.qualityId === "0" && !value.preservedItemId,
              )
          : null;
        if (
          selected &&
          susanRule &&
          facts.sources.some((source) => source.id === susanRule.contentPack) &&
          (Object.hasOwn(susanRule.prices, reference.id.slice(3)) ||
            susanRule.consumption.some(
              (entry) =>
                entry.itemId === reference.id &&
                (selected.preservedItemId ?? null) === entry.preserve,
            ))
        ) {
          priceControls.push({
            id: "event:susan",
            kind: "event",
            eventId: "susan",
            label: "苏珊发酵法",
            checked: current.derived.susan,
          });
        }
        if (selected?.bearSalePrices) {
          priceControls.push({
            id: "event:bearKnowledge",
            kind: "event",
            eventId: "bearKnowledge",
            label: "熊的知识",
            checked: current.derived.bearKnowledge,
          });
        }
        if (edible && !selected) {
          sections.push({
            id: "cooking-unavailable-variant",
            title: "所选品质与口味",
            paragraphs: ["所选品质或口味资料未收录，请选择已收录变体。"],
          });
        }
        if (edible && selected) {
          const family = Model.itemDetailFamily(
            facts,
            edible,
            selected,
            current.derived,
          );
          const recovery = (row, resource) =>
            row.variant.isEdible === false
              ? "不可食用"
              : row.actions.some(
                    (action) =>
                      action.kind === "restore-full" &&
                      action.resource === resource,
                  )
                ? "恢复至上限"
                : row[resource];
          const commonAttributes = facts.attributes.filter((attribute) =>
            family.every(
              (row) =>
                row.attributes[attribute.id] ===
                family[0].attributes[attribute.id],
            ),
          );
          const varyingAttributes = facts.attributes.filter(
            (attribute) => !commonAttributes.includes(attribute),
          );
          const resources = ["healthPerSecond", "energyPerSecond"];
          const commonRegen = resources.filter((id) =>
            family.every((row) => row.regen[id] === family[0].regen[id]),
          );
          const varyingRegen = resources.filter(
            (id) => !commonRegen.includes(id),
          );
          const effectGroups = new Map();
          const effect = (identity, text, row) => {
            let group = effectGroups.get(identity);
            if (!group) {
              group = { text, variantIds: new Set(), qualityIds: new Set() };
              effectGroups.set(identity, group);
            }
            group.variantIds.add(row.variant.id);
            group.qualityIds.add(row.variant.qualityId);
          };
          for (const row of family) {
            for (const duration of row.ordinaryDurations) {
              effect(
                JSON.stringify([
                  "ordinary",
                  duration.buffId,
                  duration.duration,
                ]),
                "普通效果持续时间：" + time(duration.duration),
                row,
              );
            }
            for (const buff of row.specialEffects) {
              effect(
                JSON.stringify([
                  "special",
                  buff.id,
                  buff.duration,
                  buff.isDebuff === true,
                ]),
                buff.label + "：" + time(buff.duration),
                row,
              );
            }
            for (const action of row.variant.actions) {
              const { label, sourceRefs, ...native } = action;
              effect(
                JSON.stringify(["action", native]),
                actionText(action, row.variant),
                row,
              );
            }
          }
          const ownPrice = edible.priceSource !== "fish";
          const paragraphs = [
            ...[...effectGroups.values()].map(
              (group) =>
                (group.variantIds.size === family.length
                  ? ""
                  : Array.from(group.qualityIds, qualityName).join("／") +
                    "：") + group.text,
            ),
            ...(family.some((row) => Object.hasOwn(row.variant, "priceCases"))
              ? [
                  "售价随实际投入原料的属性变化；当前物品引用无法确定唯一售价，已知食用效果仍按各品质列出。",
                ]
              : []),
            ...(!ownPrice
              ? [
                  "售价由鱼类／鱼类加工资料按当前职业和适用事件计算；本表仅列食用效果。",
                ]
              : []),
          ];
          const consumption = {
            id: "cooking-consumption",
            title: ownPrice ? "食用与售价" : "食用",
            ...(ownPrice ? { priceItemIds: [reference.id] } : {}),
            controls: priceControls,
            facts: [
              { label: "口味", value: flavorLabel(selected) },
              ...commonAttributes
                .filter((attribute) => family[0].attributes[attribute.id] !== 0)
                .map((attribute) => ({
                  label:
                    attribute.label +
                    (attribute.unit === "pixels" ? "（像素）" : ""),
                  value: family[0].attributes[attribute.id],
                })),
              ...commonRegen
                .filter((id) => family[0].regen[id] !== 0)
                .map((id) => ({
                  label:
                    id === "healthPerSecond"
                      ? facts.labels.healthRegen
                      : facts.labels.energyRegen,
                  value: family[0].regen[id],
                })),
            ],
            paragraphs,
            rows: {
              columns: [
                "品质",
                "恢复体力",
                "恢复生命",
                ...(ownPrice ? ["售价（g）"] : []),
                ...varyingAttributes.map(
                  (attribute) =>
                    attribute.label +
                    (attribute.unit === "pixels" ? "（像素）" : ""),
                ),
                ...varyingRegen.map((id) =>
                  id === "healthPerSecond"
                    ? facts.labels.healthRegen
                    : facts.labels.energyRegen,
                ),
              ],
              values: family.map((row) => [
                qualityName(row.variant.qualityId),
                recovery(row, "energy"),
                recovery(row, "health"),
                ...(ownPrice ? [row.price] : []),
                ...varyingAttributes.map(
                  (attribute) => row.attributes[attribute.id],
                ),
                ...varyingRegen.map((id) => row.regen[id]),
              ]),
            },
          };
          sections.push(
            reference.id === "(O)879" ||
              family.every((row) => row.variant.isEdible === false)
              ? {
                  id: "cooking-detail-event-prices",
                  title: "售价",
                  priceItemIds: [reference.id],
                  controls: priceControls,
                  facts: [{ label: "口味", value: flavorLabel(selected) }],
                  paragraphs: family.some((row) =>
                    Object.hasOwn(row.variant, "priceCases"),
                  )
                    ? [
                        "售价随实际投入原料的属性变化，当前口味不能确定唯一售价。",
                      ]
                    : [],
                  rows: {
                    columns: ["品质", "售价（g）"],
                    columnKinds: ["enum", "number"],
                    values: family.map((row) => [
                      qualityName(row.variant.qualityId),
                      row.price,
                    ]),
                  },
                }
              : consumption,
          );
          const productionTable = (productions) => ({
            columns: ["成品品质", "原料", "数量", "原料品质与说明"],
            columnKinds: ["enum", "text", "number", "text"],
            values: Model.itemDetailIngredients(productions).map(
              ({ slot, qualityIds }) => [
                qualityIds.map(qualityName).join("／"),
                ingredientCell(slot),
                slot.count === null ? "数量待补充" : slot.count,
                [
                  slot.copyQualityInput
                    ? "复制主投入品质；辅助原料不参与复制"
                    : "",
                  slot.qualityIds?.map(qualityName).join("、") ||
                    "不另限原料品质",
                  slot.countUnit === "craft" ? "每次制作计数" : "",
                ]
                  .filter(Boolean)
                  .join("；"),
              ],
            ),
          });
          const recipes = new Map();
          const acquisitions = new Map();
          for (const row of family) {
            for (const id of row.recipeIds) {
              if (!recipes.has(id)) {
                recipes.set(id, []);
              }
              recipes
                .get(id)
                .push(
                  Model.recipeRow(
                    facts,
                    directory.recipes.get(id),
                    row.variant.id,
                  ),
                );
            }
            for (const id of row.acquisitionIds) {
              if (!acquisitions.has(id)) {
                acquisitions.set(id, []);
              }
              acquisitions
                .get(id)
                .push(
                  Model.acquisitionRow(
                    facts,
                    directory.acquisition.get(id),
                    row.variant.id,
                  ),
                );
            }
          }
          for (const [id, productions] of recipes) {
            const recipe = productions[0].recipe;
            const slots = Model.itemDetailIngredients(productions).map(
              (group) => group.slot,
            );
            sections.push({
              id: "cooking-recipe:" + id,
              title: "制作配方",
              acquisitionStatus: "known",
              facts: [{ label: "每次产出（份）", value: recipe.outputCount }],
              paragraphs: [
                ...(!recipe.isValid
                  ? ["原始配方缺少原料数量，不能据此完整制作。"]
                  : []),
                ...(slots.some((slot) => slot.countUnit === "craft")
                  ? ["额外调味原料按每次制作计，不乘每次产出数量。"]
                  : []),
                ...(recipe.unlockIds.length ? [] : ["配方学习途径暂未收录。"]),
                ...learningLabels(recipe),
              ],
              rows: productionTable(productions),
            });
          }
          const shownMachineBehaviors = new Set();
          for (const [id, productions] of acquisitions) {
            const source = productions[0].acquisitionFact;
            if (source.kind === "recipe-shop") {
              continue;
            }
            if (source.kind === "machine") {
              const key = machineBehavior(source);
              if (shownMachineBehaviors.has(key)) {
                continue;
              }
              shownMachineBehaviors.add(key);
            }
            if (source.kind === "shop") {
              if (source.condition.randomSelection) {
                randomSupply();
              }
              acquisitionRecords.push({
                id: JSON.stringify([
                  "shop-acquisition",
                  reference.id,
                  source.id,
                ]),
                kind: "shop",
                label:
                  source.shopLabel +
                  "（" +
                  [...new Set(productions.map((row) => row.variant.qualityId))]
                    .map(qualityName)
                    .join("／") +
                  "）",
                cost: purchaseCost(source),
                quantity: [
                  source.stockLabel,
                  ...(source.count !== 1
                    ? [
                        source.count === null
                          ? "数量待补充"
                          : "每次获得 " +
                            source.count +
                            (source.maxCount != null &&
                            source.maxCount !== source.count
                              ? "～" + source.maxCount
                              : "") +
                            " 份",
                      ]
                    : []),
                ]
                  .filter(Boolean)
                  .map(String)
                  .join("；"),
                condition: source.conditionLabel,
                ...(source.offerId
                  ? {
                      identities: [
                        {
                          kind: "shop",
                          shopId: source.shopId,
                          offerId: source.offerId,
                        },
                      ],
                    }
                  : {}),
              });
              continue;
            }
            sections.push({
              id: "cooking-acquisition:" + id,
              ...(source.craftingRecipeId
                ? { nativeRecipeId: source.craftingRecipeId }
                : {}),
              title: source.machineId
                ? "设备制作"
                : "成品获取 · " + source.label,
              acquisitionStatus: "known",
              paragraphs: [source.conditionLabel].filter(Boolean),
              facts: [
                ...(source.machineId
                  ? [
                      {
                        label: "设备",
                        value: inline([
                          linkToken(
                            source.machineLabel,
                            deviceReference(source),
                          ),
                        ]),
                      },
                    ]
                  : []),
                {
                  label: "产出品质",
                  value: [
                    ...new Set(productions.map((row) => row.variant.qualityId)),
                  ]
                    .map(qualityName)
                    .join("／"),
                },
                {
                  label: "每次获得（份）",
                  value:
                    source.count === null
                      ? "数量待补充"
                      : String(source.count) +
                        (source.maxCount != null &&
                        source.maxCount !== source.count
                          ? "～" + source.maxCount
                          : ""),
                },
                ...(source.price != null
                  ? [
                      {
                        label: "报价（" + source.priceCurrencyLabel + "）",
                        value: source.price,
                      },
                    ]
                  : []),
                ...(source.tradeItemCount != null
                  ? [
                      {
                        label: "兑换物品",
                        value: inline([
                          number(source.tradeItemCount) + " × ",
                          source.tradeItemId
                            ? linkToken(source.tradeItemLabel, {
                                id: source.tradeItemId,
                              })
                            : source.tradeItemLabel,
                        ]),
                      },
                    ]
                  : []),
                ...(source.minutes != null
                  ? [
                      {
                        label: "制作时间",
                        value: Presentation.formatDeviceDays(
                          source.minutes / 1600,
                        ),
                      },
                    ]
                  : []),
                ...(source.days != null
                  ? [
                      {
                        label: "制作时间",
                        value: Presentation.formatDeviceDays(source.days),
                      },
                    ]
                  : []),
              ],
              rows: productionTable(productions),
            });
          }
        }
        if (cooked && selected) {
          const devices = new Map();
          for (const id of cooked.acquisitionIds) {
            const source = directory.acquisition.get(id);
            if (source.kind !== "machine" || source.variantIds.length) {
              continue;
            }
            let group = devices.get(source.machineId);
            if (!group) {
              group = { source, branches: new Map() };
              devices.set(source.machineId, group);
            }
            const condition = source.condition;
            const key = JSON.stringify([
              machineBehavior(source),
              semanticValue({
                input: condition.inputRequirement,
                output: pendingOutput(condition.output),
                query: condition.query,
                outputCondition: condition.outputCondition,
                perItemCondition: condition.perItemCondition,
                extraInputRequirements: condition.extraInputRequirements,
              }),
            ]);
            if (!group.branches.has(key)) {
              group.branches.set(key, source);
            }
          }
          for (const [machineId, { source, branches }] of devices) {
            sections.push({
              id:
                "cooking-pending-machine:" +
                JSON.stringify([reference.id, machineId]),
              title: "设备制作资料待核实",
              facts: [
                {
                  label: "设备",
                  value: inline([
                    linkToken(source.machineLabel, deviceReference(source)),
                  ]),
                },
              ],
              paragraphs: [
                "以下原生制作要求已收录，具体原料状态或产出数值仍待核实。",
              ],
              rows: {
                columns: [
                  "原料",
                  "产出品质",
                  "每次获得（份）",
                  "制作时间",
                  "条件",
                ],
                columnKinds: ["text", "enum", "number", "text", "text"],
                values: [...branches.values()].map((value) => {
                  const output = value.condition.output;
                  return [
                    value.ingredients.length
                      ? joinCells(
                          value.ingredients.map((slot) =>
                            inline([
                              ...tokensOf(ingredientCell(slot)),
                              slot.qualityIds?.length
                                ? "（" +
                                  slot.qualityIds
                                    .map((id) => qualityName(String(id)))
                                    .join("／") +
                                  "）"
                                : "",
                              " × " +
                                (slot.count === null
                                  ? "数量待补充"
                                  : number(slot.count)),
                            ]),
                          ),
                          "；",
                        )
                      : "具体原料待核实",
                    output.CopyQuality
                      ? "随主投入品质"
                      : output.Quality >= 0
                        ? qualityName(String(output.Quality))
                        : "待核实",
                    value.count === null
                      ? "待补充"
                      : value.maxCount != null && value.maxCount !== value.count
                        ? number(value.count) + "～" + number(value.maxCount)
                        : value.count,
                    value.minutes != null
                      ? Presentation.formatDeviceDays(value.minutes / 1600)
                      : value.days != null
                        ? Presentation.formatDeviceDays(value.days)
                        : "待补充",
                    [
                      value.condition.query,
                      value.condition.outputCondition,
                      value.condition.perItemCondition,
                    ].some(Boolean)
                      ? value.conditionLabel
                      : "—",
                  ];
                }),
              },
            });
          }
        }
        const sourceScope = {
          quality: selected
            ? Number(selected.qualityId)
            : (reference.quality ?? 0),
          preserve: selected?.preservedItemId ?? reference.preserve ?? null,
        };
        const sourceScopeKnown =
          !!selected ||
          reference.variantId === undefined ||
          reference.variantId ===
            JSON.stringify([
              "item-variant",
              reference.id,
              sourceScope.quality,
              sourceScope.preserve,
            ]);
        const ingredientSources = (
          facts.ingredientSources[reference.id] || []
        ).filter(
          (source) =>
            !["planting", "fish"].includes(source.kind) &&
            !(edible && !selected) &&
            !(
              cooked &&
              ["recipe", "shop", "machine", "crafting", "reward"].includes(
                source.kind,
              )
            ) &&
            !(
              source.kind === "shop" &&
              (!sourceScopeKnown ||
                !source.itemVariant ||
                source.itemVariant.preserve !== sourceScope.preserve)
            ) &&
            !(
              source.kind === "machine" &&
              source.outputVariants !== null &&
              !source.outputVariants.some(
                (value) => value.preserve === sourceScope.preserve,
              )
            ),
        );
        const ownRecipeIds = new Set(
          (ownFacts?.crafting || []).map((recipe) => recipe.nativeRecipeId),
        );
        const ownShopIds = new Set(
          (ownFacts?.shops || [])
            .filter((shop) => !shop.isRecipe)
            .map((shop) => JSON.stringify([shop.shopId, shop.offerId])),
        );
        const detailSources = ingredientSources.filter(
          (source) =>
            !(source.kind === "crafting" && ownRecipeIds.size) &&
            !(
              source.kind === "shop" &&
              ownShopIds.has(JSON.stringify([source.shopId, source.offerId]))
            ),
        );
        if (detailSources.length) {
          const groups = Model.ingredientSourceGroups(detailSources);
          const detailText = (detail) =>
            detail.id === "price"
              ? detail.amount === null
                ? "按商店实际报价"
                : number(detail.amount) + " " + detail.currencyLabel
              : detail.value;
          const cell = (group, ids) => {
            const contents = group.sources.map((source) =>
              source.details
                .filter((detail) => ids.includes(detail.id))
                .map(
                  (detail) =>
                    (["price", "stock"].includes(detail.id)
                      ? ""
                      : detail.label + "：") + detailText(detail),
                )
                .join("；"),
            );
            if (!contents.some(Boolean)) {
              return "";
            }
            if (contents.every((value) => value === contents[0])) {
              return contents[0];
            }
            return contents
              .map((value, index) =>
                value
                  ? (group.sources.length > 1
                      ? "供货方式" + (index + 1) + "："
                      : "") + value
                  : "",
              )
              .filter(Boolean)
              .join(String.fromCharCode(10));
          };
          for (const group of groups) {
            const source = group.sources[0];
            const qualities = [
              ...new Set(
                group.sources.flatMap((source) =>
                  source.kind === "shop" ? [source.itemVariant.quality] : [],
                ),
              ),
            ];
            const identities = group.sources
              .filter((source) => source.kind === "shop" && source.offerId)
              .map((source) => ({
                kind: "shop",
                shopId: source.shopId,
                offerId: source.offerId,
              }));
            const excluded = [
              "item",
              "availability",
              "price",
              "trade",
              "drawCount",
              "maxItems",
              "stock",
              "count",
              "output",
              "shopIdentity",
              "shopMessage",
            ];
            if (group.kind === "machine" && source.outputVariants === null) {
              sections.push({
                id: "cooking-pending-source:" + group.id,
                title: "设备制作资料待核实",
                paragraphs: [
                  inline([linkToken(source.label, deviceReference(source))]),
                  ...source.details.map((detail) => detailText(detail)),
                ],
              });
              continue;
            }
            let cost = cell(group, ["price", "trade"]);
            let quantity = cell(group, ["stock", "count", "output"]);
            let condition = cell(
              group,
              source.details
                .filter((detail) => !excluded.includes(detail.id))
                .map((detail) => detail.id),
            );
            if (group.kind === "shop") {
              const costs = group.sources.map((source) => {
                const price = source.details.find(
                  (detail) => detail.id === "price",
                );
                const trade = source.details.find(
                  (detail) => detail.id === "trade",
                );
                const tokens = [];
                if (price && !(price.amount === 0 && trade)) {
                  tokens.push(detailText(price));
                }
                if (source.tradeItemId && source.tradeItemCount !== null) {
                  if (tokens.length) {
                    tokens.push("；");
                  }
                  const target =
                    directory.ingredients.get(source.tradeItemId) ||
                    directory.items.get(source.tradeItemId) ||
                    directory.detailItems.get(source.tradeItemId);
                  tokens.push(
                    number(source.tradeItemCount) + " × ",
                    linkToken(target.name, { id: source.tradeItemId }),
                  );
                } else if (trade?.value) {
                  if (tokens.length) {
                    tokens.push("；");
                  }
                  tokens.push(trade.value);
                }
                return tokens.length ? inline(tokens) : "";
              });
              cost = joinCells(
                [
                  ...new Map(
                    costs.map((value) => [JSON.stringify(value), value]),
                  ).values(),
                ],
                String.fromCharCode(10),
              );
              condition = cell(group, ["conditions"]);
              if (
                group.sources.some((source) => source.supplyKind === "random")
              ) {
                randomSupply();
              }
            }
            if (group.kind === "machine" && source.production) {
              const p = source.production;
              const inputs = [
                ...new Set(
                  group.sources.flatMap(
                    (source) => source.production.inputQualityIds,
                  ),
                ),
              ].sort((a, b) => Number(a) - Number(b));
              const amount =
                p.outputCount !== null
                  ? number(p.outputCount)
                  : p.minCount !== null && p.maxCount !== null
                    ? number(p.minCount) + "～" + number(p.maxCount)
                    : "数量待补充";
              quantity =
                p.outputName +
                "（" +
                qualityName(p.outputQualityId) +
                "）× " +
                amount;
              condition = inline([
                "投入：",
                p.inputItemId
                  ? linkToken(p.inputName, {
                      id: p.inputItemId,
                      ...(Object.hasOwn(p, "inputPreserve")
                        ? { preserve: p.inputPreserve }
                        : {}),
                      ...(inputs.length === 1
                        ? { quality: Number(inputs[0]) }
                        : {}),
                    })
                  : p.inputName,
                (inputs.length
                  ? "（" + inputs.map(qualityName).join("／") + "）"
                  : "") +
                  (p.inputCount === null ? "" : " × " + number(p.inputCount)),
                ...(cell(
                  group,
                  source.details
                    .filter(
                      (detail) =>
                        !excluded.includes(detail.id) &&
                        ![
                          "input",
                          "inputs",
                          "quality",
                          "copy-quality",
                        ].includes(detail.id),
                    )
                    .map((detail) => detail.id),
                )
                  ? [
                      "；" +
                        cell(
                          group,
                          source.details
                            .filter(
                              (detail) =>
                                !excluded.includes(detail.id) &&
                                ![
                                  "input",
                                  "inputs",
                                  "quality",
                                  "copy-quality",
                                ].includes(detail.id),
                            )
                            .map((detail) => detail.id),
                        ),
                    ]
                  : []),
              ]);
            }
            const links = [
              ...new Map(
                group.sources
                  .flatMap((source) =>
                    source.kind === "machine"
                      ? [
                          source.machineId === "Mill"
                            ? {
                                kind: "processing-device",
                                id: source.machineId,
                                label: source.label,
                              }
                            : {
                                kind: "item",
                                id: source.machineId,
                                label: source.label,
                                reference: deviceReference(source),
                              },
                        ]
                      : [],
                  )
                  .map((value) => [
                    JSON.stringify([value.kind, value.id]),
                    value,
                  ]),
              ).values(),
            ];
            acquisitionRecords.push({
              id:
                group.kind === "animal"
                  ? JSON.stringify([
                      "animal-source",
                      source.animalId,
                      source.productItemId,
                    ])
                  : JSON.stringify([
                      "ingredient-acquisition",
                      reference.id,
                      group.id,
                    ]),
              kind:
                group.kind === "shop" ||
                group.kind === "animal" ||
                group.kind === "machine"
                  ? group.kind
                  : "other",
              label:
                group.label +
                (group.kind === "shop"
                  ? "（" +
                    qualities.map((id) => qualityName(String(id))).join("／") +
                    "）"
                  : ""),
              cost,
              quantity,
              condition,
              links,
              ...(group.kind === "machine"
                ? { reference: deviceReference(source) }
                : {}),
              ...(identities.length
                ? {
                    identities: [
                      ...new Map(
                        identities.map((value) => [
                          JSON.stringify(value),
                          value,
                        ]),
                      ).values(),
                    ],
                  }
                : {}),
            });
          }
        }
        const nativeObject = directory.ingredients.get(reference.id);
        const pricePreview =
          !edible &&
          nativeObject?.nativeType === "Arch" &&
          ownFacts &&
          ownFacts.baseSalePrice !== null
            ? {
                value: ObjectPrice.salePrice(
                  {
                    id: reference.id.slice(3),
                    type: nativeObject.nativeType,
                    category: nativeObject.nativeCategory,
                    salePrice: ownFacts.baseSalePrice,
                  },
                  { artifactGuide: snapshot.events.artifactGuide },
                ),
                controls: [
                  {
                    id: "event:artifactGuide",
                    kind: "event",
                    eventId: "artifactGuide",
                    label: Conditions.events.find(
                      (event) => event.id === "artifactGuide",
                    ).name,
                    checked: snapshot.events.artifactGuide,
                  },
                ],
              }
            : null;
        const own = ItemFacts.project(facts.itemFacts, reference.id, {
          pricePreview,
          lookup: (id) =>
            directory.items.get(id) ||
            directory.detailItems.get(id) ||
            directory.ingredients.get(id),
          number,
          reference: {
            id: reference.id,
            quality: selected
              ? Number(selected.qualityId)
              : (reference.quality ?? 0),
            preserve: selected?.preservedItemId ?? reference.preserve ?? null,
          },
          showPrice: !edible,
          excludedRecipes: sections
            .filter((section) => section.nativeRecipeId)
            .map((section) => section.nativeRecipeId),
          excludedShops: acquisitionRecords.flatMap(
            (source) => source.identities || [],
          ),
        });
        sections.push(...own.sections);
        acquisitionRecords.push(...own.acquisitions);
        for (const note of own.acquisitionNotes) {
          if (!acquisitionNotes.some((value) => value.id === note.id)) {
            acquisitionNotes.push(note);
          }
        }
        if (
          Object.hasOwn(facts.ingredientSources, reference.id) &&
          !facts.ingredientSources[reference.id].length &&
          !own.acquisitions.length &&
          !own.sections.some((section) => section.acquisitionStatus === "known")
        ) {
          sections.push({
            id: "cooking-ingredient-source-status",
            title: "料理原料获取资料",
            acquisitionStatus: "unknown",
            paragraphs: ["料理原料来源中暂未收录获取途径。"],
          });
        }
        return {
          status: "ready",
          item: local.controls.length
            ? {
                ...description.item,
                name: base.name,
                description: base.description,
              }
            : description.item,
          variants,
          selectedVariantId: selected?.id || null,
          sections,
          acquisitions: acquisitionRecords,
          acquisitionNotes,
        };
      }
      function entries() {
        const current = content();
        return Descriptor.enumerate(
          [
            ...current.ingredientItems,
            ...current.items,
            ...current.detailItems,
          ].map((item) => ({ kind: "item", id: item.id })),
          describe,
        );
      }
      return Object.freeze({
        project,
        combinations,
        sort,
        item,
        recipe,
        acquisition,
        ingredientSources,
        describe,
        entries,
        itemFacet,
        comparison,
        changeComparison,
        endComparison,
        dispose() {
          disposed = true;
          comparisonState.selectedIds = [];
          comparisonState.active = false;
          stages.clear();
          visible = choices = ingredientIds = sortedVersions = null;
        },
      });
    }
    return Object.freeze({ create });
  },
);
