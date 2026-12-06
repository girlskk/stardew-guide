/* 由统一的应用维护有效事实、关联和结果缓存。 */
(function (root, factory) {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const api = factory(
    node ? require("./validation.js") : root.CombatValidation,
    node ? require("./model.js") : root.CombatModel,
    node ? require("./state.js") : root.CombatState,
    node ? require("./definitions.js") : root.CombatDefinitions,
    node
      ? require("../../contracts/effective-input.js")
      : root.GuideEffectiveInput,
    node ? require("../items/descriptor.js") : root.GuideEntityDescriptor,
    node
      ? require("../../../core/domains/equipment/comparison.js")
      : root.GuideEquipmentComparison,
  );
  if (node) {
    module.exports = api;
  } else {
    root.CombatApplication = api;
  }
})(
  typeof window === "undefined" ? globalThis : window,
  (Validation, Model, State, D, Input, Descriptor, EquipmentComparison) => {
    "use strict";
    const publicKinds = Object.freeze({
      "combat-item": "item",
      "combat-monster": "monster",
      "combat-location": "location",
      "combat-operation": "operation",
      "combat-skill": "skill",
    });
    function effectChoice(owner, effect) {
      const id = effect.stat || effect.id;
      const known = D.effectStatLabels[id];
      if (known) {
        return { id, label: known, title: known };
      }
      if (effect.name) {
        return { id, label: effect.name, title: Model.effectText([effect]) };
      }
      const text = effect.text.replace(/\s+/g, " ").trim();
      const characters = Array.from(text);
      const excerpt =
        characters.slice(0, 24).join("") + (characters.length > 24 ? "…" : "");
      return {
        id,
        label: owner.name + (excerpt ? " · " + excerpt : ""),
        title: owner.name + "：" + Model.effectText([effect]),
      };
    }
    function create({ input }) {
      Input.validate(input);
      const { data, visibleData } = input.facts;
      Validation.validate(data);
      Validation.validate(visibleData);
      const cache = new Map();
      const comparisons = new Map();
      let disposed = false;
      const active = () => {
        if (disposed) {
          throw new Error("Combat application disposed");
        }
      };
      function baseRows(role, category) {
        const tableId = D.tableId(role, category);
        if (!tableId || !D.tableIds.includes(tableId)) {
          return [];
        }
        let base = cache.get(tableId);
        if (!base) {
          base = Model.rows(visibleData, role, category);
          cache.set(tableId, base);
        }
        return base;
      }
      function comparisonRecord(category) {
        if (!D.equipment.some((value) => value.id === category)) {
          throw new TypeError("Native equipment category required");
        }
        if (!comparisons.has(category)) {
          comparisons.set(category, {
            selectedIds: [],
            active: false,
            highlightDifferences: false,
          });
        }
        return comparisons.get(category);
      }
      function comparison(category) {
        active();
        const value = comparisonRecord(category);
        const directory = Model.index(visibleData);
        const items = value.selectedIds.map((id) => {
          const item = directory.items.get(id);
          const equipment = directory.equipmentByItem.get(id);
          return Object.freeze({
            id,
            name: item?.name || equipment.name,
            icon: item?.icon || null,
          });
        });
        const differingColumnIds =
          value.active && value.highlightDifferences
            ? EquipmentComparison.comparisonDifferences(
                baseRows("equipment", category)
                  .filter((row) => value.selectedIds.includes(row.entityId))
                  .map((row) => row.record),
                D.columns("equipment:" + category).map((column) => column.id),
              )
            : [];
        return Object.freeze({
          category,
          selectedIds: Object.freeze([...value.selectedIds]),
          items: Object.freeze(items),
          active: value.active,
          highlightDifferences: value.highlightDifferences,
          differingColumnIds: Object.freeze(differingColumnIds),
          canCompare: value.selectedIds.length >= 2,
          limit: 4,
        });
      }
      function changeComparison({ category, action, itemId, enabled } = {}) {
        active();
        if (
          !["add", "remove", "start", "stop", "clear", "highlight"].includes(
            action,
          )
        ) {
          throw new TypeError("Explicit equipment comparison action required");
        }
        const value = comparisonRecord(category);
        let status = "success";
        if (action === "add" || action === "remove") {
          if (typeof itemId !== "string" || !itemId) {
            throw new TypeError("Native comparison item ID required");
          }
          if (action === "add") {
            const equipment =
              Model.index(visibleData).equipmentByItem.get(itemId);
            if (!equipment) {
              status = "not-found";
            } else if (equipment.categoryId !== category) {
              status = "wrong-category";
            } else if (value.selectedIds.includes(itemId)) {
              status = "already-selected";
            } else if (value.selectedIds.length === 4) {
              status = "limit";
            } else {
              value.selectedIds.push(itemId);
            }
          } else {
            value.selectedIds = value.selectedIds.filter((id) => id !== itemId);
            if (value.selectedIds.length < 2) {
              value.active = false;
            }
          }
        } else if (action === "highlight") {
          if (typeof enabled !== "boolean") {
            throw new TypeError(
              "Explicit comparison highlight boolean required",
            );
          }
          value.highlightDifferences = enabled;
        } else if (action === "start") {
          if (value.selectedIds.length < 2) {
            status = "not-enough";
          } else {
            value.active = true;
          }
        } else if (action === "stop") {
          value.active = false;
        } else {
          value.selectedIds = [];
          value.active = false;
          value.highlightDifferences = false;
        }
        return { status, comparison: comparison(category) };
      }
      function endComparisons() {
        active();
        for (const value of comparisons.values()) {
          value.active = false;
        }
      }
      function navigation() {
        active();
        return {
          defaultRoute: { role: "equipment", category: "melee" },
          roles: D.roles
            .filter((role) => role.id !== "skills" || visibleData.skills.length)
            .map((role) => ({
              ...role,
              categories: role.categories.filter((category) =>
                role.id === "equipment"
                  ? category.id === "melee" ||
                    visibleData.equipment.some(
                      (row) => row.categoryId === category.id,
                    )
                  : role.id === "forging"
                    ? category.id === "forge" ||
                      visibleData.operations.some(
                        (row) => row.primaryView === category.id,
                      )
                    : true,
              ),
            })),
        };
      }
      function resolveRoute(route = {}, preferences = null) {
        active();
        const state = State.normalize(data, preferences);
        const requestedRole = route.role || route.view || state.role;
        const role = navigation().roles.find(
          (value) => value.id === requestedRole,
        );
        if (!role) {
          return {
            route: { role: "equipment", category: "melee" },
            replace: true,
            reason: "当前显示内容不包含此页面",
          };
        }
        if (role.id === "info") {
          return {
            route: { role: "info", category: null },
            replace: !!route.category,
            reason: null,
          };
        }
        const category = route.category || state.categories[role.id];
        const valid = role.categories.some((value) => value.id === category);
        return {
          route: {
            role: role.id,
            category: valid
              ? category
              : role.id === "equipment"
                ? "melee"
                : role.id === "forging"
                  ? "forge"
                  : role.categories[0].id,
          },
          replace: !valid,
          reason: valid ? null : "当前显示内容不包含此分类",
        };
      }
      function query({
        role,
        category,
        preferences,
        rewardItemId = "",
        monsterId = "",
      }) {
        active();
        if (typeof rewardItemId !== "string") {
          throw new TypeError("Native single reward item ID required");
        }
        if (typeof monsterId !== "string") {
          throw new TypeError("Native single monster ID required");
        }
        const tableId = D.tableId(role, category);
        const state = State.normalize(data, preferences);
        if (!tableId || !D.tableIds.includes(tableId)) {
          return {
            role,
            category,
            tableId: null,
            rows: [],
            columns: [],
            emptyReason: null,
          };
        }
        const base = baseRows(role, category);
        const filters = {
          ...state.groups[tableId],
          rewardItemId: ["monsters:catalogue", "locations:catalogue"].includes(
            tableId,
          )
            ? rewardItemId
            : "",
          monsterId: ["monsters:catalogue", "locations:catalogue"].includes(
            tableId,
          )
            ? monsterId
            : "",
        };
        const selection =
          role === "equipment" ? comparisonRecord(category) : null;
        const filterKey = tableId + ":filter";
        const signature = selection?.active
          ? JSON.stringify(["comparison", selection.selectedIds])
          : JSON.stringify(filters);
        let filtered = cache.get(filterKey);
        if (!filtered || filtered.signature !== signature) {
          let rows = selection?.active
            ? base.filter((row) => selection.selectedIds.includes(row.entityId))
            : Model.filter(base, filters);
          if (
            tableId === "monsters:catalogue" &&
            filters.locationId !== "all" &&
            filters.rewardItemId
          ) {
            rows = rows.filter((row) =>
              Model.monsterLocationRewardSummary(
                visibleData,
                row.entityId,
                filters.locationId,
              )?.rewardItemIds.includes(filters.rewardItemId),
            );
          }
          if (
            tableId === "locations:catalogue" &&
            filters.monsterId &&
            filters.rewardItemId
          ) {
            rows = rows.filter((row) =>
              Model.monsterLocationRewardSummary(
                visibleData,
                filters.monsterId,
                row.entityId,
              )?.rewardItemIds.includes(filters.rewardItemId),
            );
          }
          filtered = { signature, rows };
          cache.set(filterKey, filtered);
        }
        const sortKey = tableId + ":sort";
        const sortSignature = JSON.stringify(state.sorts[tableId]);
        let sorted = cache.get(sortKey);
        const columns = D.columns(tableId);
        if (
          !sorted ||
          sorted.records !== filtered.rows ||
          sorted.signature !== sortSignature
        ) {
          sorted = {
            records: filtered.rows,
            signature: sortSignature,
            rows: Model.sort(filtered.rows, columns, state.sorts[tableId]),
          };
          cache.set(sortKey, sorted);
        }
        const presentationKey = tableId + ":presentation";
        const presentationSignature = JSON.stringify([
          signature,
          state.visibleColumns[tableId],
        ]);
        let presentation = cache.get(presentationKey);
        if (
          !presentation ||
          presentation.records !== sorted.rows ||
          presentation.signature !== presentationSignature
        ) {
          presentation = {
            records: sorted.rows,
            signature: presentationSignature,
            rows: sorted.rows.map((row) =>
              Model.queryOverviewRow(visibleData, row, {
                rewardItemId: filters.rewardItemId,
                monsterId: filters.monsterId,
                locationId:
                  tableId === "monsters:catalogue" ? filters.locationId : null,
                search: filters.search,
                visibleColumns: columns.filter((column) =>
                  state.visibleColumns[tableId].includes(column.id),
                ),
              }),
            ),
          };
          cache.set(presentationKey, presentation);
        }
        return {
          role,
          category,
          tableId,
          rows: presentation.rows,
          columns,
          total: base.length,
          emptyReason: presentation.rows.length
            ? null
            : base.length
              ? "filtered-empty"
              : "not-included",
          overview:
            role === "forging"
              ? Model.forgingOverview(visibleData, category)
              : null,
        };
      }
      function entity(kind, id) {
        active();
        const collection = {
          item: "items",
          monster: "monsters",
          location: "locations",
          operation: "operations",
          skill: "skills",
          slayer: "slayerRewards",
        }[kind];
        if (!collection) {
          return { status: "not-found", kind, id };
        }
        const record = Model.index(visibleData)[collection].get(id);
        if (!record) {
          return {
            status: Model.index(data)[collection].has(id)
              ? "excluded"
              : "not-found",
            kind,
            id,
          };
        }
        const result = {
          status: "found",
          kind,
          id,
          record,
          equipment:
            kind === "item"
              ? Model.index(visibleData).equipmentByItem.get(id) || null
              : null,
          heldEffect: kind === "item" ? record.heldEffect : null,
          information:
            kind === "monster"
              ? Model.monsterInformation(visibleData, id)
              : kind === "location"
                ? Model.locationInformation(visibleData, id)
                : null,
          acquisition: null,
          relations:
            kind === "monster"
              ? Model.monsterRelations(visibleData, id)
              : kind === "location"
                ? Model.locationRelations(visibleData, id)
                : null,
          data: visibleData,
        };
        if (kind === "skill") {
          Object.defineProperties(result, {
            progression: {
              enumerable: true,
              get: () => Model.skillProgression(visibleData, id),
            },
            experience: {
              enumerable: true,
              get: () => Model.skillExperience(visibleData, id),
            },
          });
        }
        if (kind === "item") {
          Object.defineProperties(result, {
            acquisition: {
              enumerable: true,
              get: () => Model.itemSources(visibleData, id),
            },
          });
        }
        return result;
      }
      function publicEntity(value) {
        if (!value || !publicKinds[value.kind]) {
          return { status: "not-found", kind: null, id: value?.id };
        }
        return entity(publicKinds[value.kind], value.id);
      }
      function describe(reference) {
        active();
        const related = reference.kind && reference.kind !== "item";
        const kind = related ? publicKinds[reference.kind] : "item";
        if (!kind) {
          return Descriptor.unavailable();
        }
        const directory = Model.index(visibleData);
        const collection = {
          item: "items",
          monster: "monsters",
          location: "locations",
          operation: "operations",
          skill: "skills",
        }[kind];
        const record = directory[collection].get(reference.id);
        if (!record) {
          return Descriptor.unavailable();
        }
        const equipment =
          kind === "item" ? directory.equipmentByItem.get(record.id) : null;
        const methodIds = [];
        const roles = related
          ? [
              {
                monster: "monster",
                location: "combat-area",
                operation: "combat-operation",
                skill: "skill",
              }[kind],
            ]
          : equipment
            ? ["equipment"]
            : [];
        const nativeReference = {
          kind: related ? reference.kind : "item",
          id: record.id,
        };
        let description = record.description || "";
        let semantic = "acquire";
        let brief = "";
        let summary = "";
        if (kind === "item") {
          const info = Model.itemSources(visibleData, record.id);
          const methods = {
            shop: "purchase",
            crafting: "crafting",
            tailoring: "crafting",
            "fishing-treasure": "fishing",
            "hidden-interaction": "collection",
          };
          for (const source of info.direct) {
            if (source.kind === "recipe-shop" || source.isRecipe === true) {
              continue;
            }
            if (!Object.hasOwn(methods, source.kind)) {
              throw new TypeError("Unregistered combat acquisition kind");
            }
            methodIds.push(methods[source.kind]);
          }
          if (info.drops.length) {
            methodIds.push("drop");
          }
          if (info.operations.length) {
            methodIds.push("crafting");
          }
          if (info.rewards.length) {
            methodIds.push("reward");
          }
        } else if (kind === "monster") {
          semantic = "appear";
          const appearance = Model.monsterAppearance(visibleData, record.id);
          if (appearance.spawns.length || appearance.locations.length) {
            methodIds.push("spawn");
          }
          const locations = appearance.locations.map((row) => row.name);
          summary = locations.length
            ? "出现于" + locations.join("、")
            : Descriptor.methodSummary(methodIds, semantic);
          brief =
            record.name +
            "；基础生命" +
            record.stats.health +
            "，基础伤害" +
            record.stats.damage +
            "。";
        } else if (kind === "location") {
          semantic = "enter";
          const info = Model.locationInformation(visibleData, record.id);
          description =
            description ||
            Model.join([
              info.areaText,
              info.floorText ? "楼层：" + info.floorText : "",
              info.entryText,
            ]);
          if (info.entryText) {
            methodIds.push("other");
          }
          summary =
            info.entryText || Descriptor.methodSummary(methodIds, semantic);
        } else if (kind === "skill") {
          semantic = "learn";
          methodIds.push("other");
          brief = record.levelingText.replace(/\s+/g, " ").trim();
          summary =
            record.unlockText || Descriptor.methodSummary(methodIds, semantic);
        } else {
          semantic = "not-applicable";
          const operation = record.results
            .flatMap((result) => [
              result.text,
              ...result.effects.map((effect) => effect.text),
            ])
            .filter(Boolean);
          brief =
            operation.length === 1
              ? operation[0]
              : record.facilities.length
                ? "在" +
                  record.facilities
                    .map((facility) => facility.name)
                    .join("、") +
                  "执行，包含" +
                  record.results.length +
                  "种结果或条件分支。"
                : "按指定投入和适用条件执行工艺。";
        }
        return Descriptor.make({
          owner: "combat",
          nativeReference,
          item: {
            id: record.id,
            contentPack: record.pack,
            name: record.name,
            description,
            sourceLabel: Model.sourceText(visibleData, equipment || record),
          },
          brief:
            brief ||
            description.replace(/\s+/g, " ").trim() ||
            record.name + "的基础属性与适用资料。",
          detailReference: related
            ? { kind: reference.kind, id: record.id }
            : { id: record.id },
          roles,
          acquisition: {
            semantic,
            methodIds,
            coverage: methodIds.length
              ? "known"
              : semantic === "not-applicable"
                ? "not-assessed"
                : "unknown",
            summary: summary || Descriptor.methodSummary(methodIds, semantic),
          },
          coreFacts:
            related ||
            equipment ||
            record.heldEffect ||
            record.nativeType === "T"
              ? "domain"
              : "basic",
          evidenceSelectors: [
            "combat-data.json#" + collection + "/" + record.id,
          ],
        });
      }
      function entityFacet(reference, conditions) {
        if (
          !reference ||
          Object.keys(reference).sort().join("|") !== "id|kind" ||
          ![
            "combat-monster",
            "combat-location",
            "combat-operation",
            "combat-skill",
          ].includes(reference.kind) ||
          typeof reference.id !== "string" ||
          !reference.id.trim()
        ) {
          throw new TypeError(
            "Explicit related combat kind and native ID required",
          );
        }
        const result = publicEntity(reference);
        if (result.status !== "found") {
          return { status: "unavailable" };
        }
        const { kind, record, data: facts } = result;
        const sections = [];
        const directory = Model.index(facts);
        const words = (...values) =>
          values.filter((value) => typeof value === "string" && value);
        const link = (kind, record) => ({
          kind,
          id: record.id,
          label: record.name,
        });
        const items = (ids) =>
          [...new Set(ids)].flatMap((id) =>
            directory.items.has(id)
              ? [link("item", directory.items.get(id))]
              : [],
          );
        const stats = (values) =>
          values.map((value) => ({
            label: D.statLabels[value.id] || D.equipmentStatLabel(value.id),
            value: Model.statText(value.value, value.unit),
          }));
        const add = (id, title, value = {}) =>
          sections.push({ id, title, ...value });
        function spawnSections(monsterId, locationId) {
          const scope = Model.monsterSpawnRules(facts, monsterId, locationId);
          if (!scope) {
            return;
          }
          const prefix = "combat-spawn:" + scope.id;
          const place = scope.location?.name || "地点资料待补充";
          add(prefix, scope.monster.name + " · " + place + " · 刷新规则", {
            paragraphs: words(scope.noteText),
            facts: [
              { label: "已收录规则", value: scope.ruleCount },
              { label: "刷新概览", value: scope.summaryProbabilityText },
            ],
            links: scope.location
              ? [link("combat-location", scope.location)]
              : [],
          });
          for (const group of scope.groups) {
            add(prefix + ":group:" + group.id, place + " · " + group.label, {
              paragraphs: words(group.noteText),
            });
            for (const row of group.rows) {
              const id = prefix + ":rule:" + row.id;
              add(id, row.title || group.label, {
                paragraphs: words(
                  row.noteText,
                  ...row.regionDetails.map(
                    (region) => region.label + "：" + region.text,
                  ),
                ),
                facts: [
                  { label: "适用条件", value: row.conditionText },
                  { label: "生成方式", value: row.methodText },
                  { label: "数量", value: row.quantityText },
                  { label: "生成时机", value: row.timingText },
                  { label: "刷新概率", value: row.probabilityText },
                  { label: "区域", value: row.regionText },
                ],
              });
              if (row.profiles.length) {
                add(id + ":profiles", "不同条件下的刷新概率", {
                  rows: {
                    columns: ["适用情况", "刷新概率"],
                    values: row.profiles.map((profile) => [
                      profile.conditionText,
                      profile.probabilityText,
                    ]),
                  },
                });
              }
              for (const [position, variant] of row.variants.entries()) {
                add(id + ":variant:" + position, "生成变体 " + (position + 1), {
                  paragraphs: words(variant.appearanceText),
                  facts: [
                    ...(variant.weight !== null
                      ? [{ label: "候选权重", value: variant.weight }]
                      : []),
                    ...Object.entries(variant.stats)
                      .filter(([, value]) => value !== null)
                      .map(([id, value]) => ({
                        label: D.statLabels[id] || id,
                        value: Model.statText(value, variant.statsUnits[id]),
                      })),
                  ],
                });
              }
            }
          }
        }
        function rewardSections(scope) {
          add("combat-rewards", "全部掉落奖励", {
            paragraphs: [
              "不同来源、判定与条件分别列示，各情况的概率不可直接相加。",
              ...(scope.rewardRows.length ? [] : words(scope.dropStatusText)),
            ],
          });
          for (const row of scope.rewardRows) {
            const projection = Model.rewardTablePresentation(facts, row, {
              kind,
              monsterId: kind === "monster" ? record.id : "",
              locationId: kind === "location" ? record.id : null,
            });
            const prefix = "combat-reward:" + row.id;
            const scopeLinks = (monsters, locations) => [
              ...monsters.map((value) => link("combat-monster", value)),
              ...locations.map((value) => link("combat-location", value)),
            ];
            add(prefix, row.name, {
              facts: [
                { label: "数量", value: projection.quantitySummary },
                { label: "概率", value: projection.probabilitySummary },
                { label: "判定条件", value: projection.conditionSummary },
              ],
              paragraphs: words(
                ...projection.inlineConditionParts,
                ...projection.inlineNoteParts,
                projection.hasRegional ? "包含区域独立奖励" : "",
                projection.hasUnlocated ? "部分地点资料待补充" : "",
              ),
              links: [
                ...(row.itemId ? items([row.itemId]) : []),
                ...scopeLinks(
                  projection.dropMonsters,
                  projection.dropLocations,
                ),
              ],
            });
            const rolls = (values) => ({
              columns: ["数量", "概率", "条件", "说明"],
              values: values.map((value) => [
                value.quantityText,
                value.probabilityText,
                value.conditionText,
                value.noteText,
              ]),
            });
            for (const entry of row.displayCases) {
              const id = prefix + ":roll-case:" + entry.id;
              add(id, row.name + " · " + entry.playerLabel, {
                paragraphs: words(entry.conditionText, entry.noteText),
                rows: rolls(entry.displayRolls),
                links: entry.locations.map((value) =>
                  link("combat-location", value),
                ),
              });
              if (entry.hasVariantDetails) {
                for (const variant of entry.variants) {
                  add(
                    id + ":variant:" + variant.id,
                    row.name + " · 各变体判定",
                    {
                      paragraphs: words(
                        variant.conditionText,
                        variant.noteText,
                      ),
                      rows: rolls(variant.displayRolls),
                      links: variant.locations.map((value) =>
                        link("combat-location", value),
                      ),
                    },
                  );
                }
              }
            }
            for (const group of projection.detailGroups) {
              const id = prefix + ":case:" + group.id;
              add(id, row.name + " · " + group.label, {
                facts: [
                  ...(group.quantityText !== null
                    ? [{ label: "数量", value: group.quantityText }]
                    : []),
                  ...(group.probabilityText !== null
                    ? [{ label: "概率", value: group.probabilityText }]
                    : []),
                ],
                paragraphs: words(
                  ...group.conditionParts,
                  ...group.noteParts,
                  group.mechanismText,
                  group.hasRegional ? "区域独立奖励" : "",
                  group.hasUnlocated ? "部分地点资料待补充" : "",
                ),
                links: scopeLinks(group.dropMonsters, group.dropLocations),
              });
              for (const [position, variant] of group.variantGroups.entries()) {
                add(
                  id + ":variant:" + variant.id,
                  row.name +
                    " · " +
                    group.label +
                    " · 变体差异 " +
                    (position + 1),
                  {
                    facts: [
                      ...(variant.quantityText !== null
                        ? [{ label: "数量", value: variant.quantityText }]
                        : []),
                      ...(variant.probabilityText !== null
                        ? [{ label: "概率", value: variant.probabilityText }]
                        : []),
                    ],
                    paragraphs: words(
                      ...variant.conditionParts,
                      ...variant.noteParts,
                      variant.mechanismText,
                    ),
                    links: variant.locations.map((value) =>
                      link("combat-location", value),
                    ),
                  },
                );
              }
            }
          }
        }
        if (kind === "monster") {
          const info = result.information;
          const scope = Model.monsterDetailQuery(facts, record.id);
          add("combat-monster-information", "基础属性与说明", {
            facts: [
              ...stats(info.basicStats),
              { label: "飞行单位", value: info.isGlider ? "是" : "否" },
            ],
            paragraphs: words(...info.notes, Model.effectText(info.effects)),
          });
          if (info.behaviorRules.length) {
            add("combat-monster-behaviors", "行动与战斗机制", {
              paragraphs: info.behaviorRules.map(
                (rule) => rule.label + "：" + rule.text,
              ),
            });
          }
          for (const variant of info.variants) {
            add("combat-monster-variant:" + variant.id, "怪物变体", {
              paragraphs: words(variant.conditionText, variant.text),
              facts: stats(variant.stats),
            });
          }
          add("combat-monster-locations", "全部出现地点", {
            paragraphs: scope.spawnRows.length
              ? []
              : words(scope.spawnStatusText),
            rows: {
              columns: ["地点", "已收录刷新规则", "刷新概率", "本地点奖励"],
              values: scope.spawnRows.map((row) => [
                row.location?.name || "地点资料待补充",
                row.ruleCount,
                row.summaryProbabilityText,
                row.rewardSummary.countText || row.rewardStatusText,
              ]),
            },
            links: result.relations.locations.map((value) =>
              link("combat-location", value),
            ),
          });
          for (const row of scope.spawnRows) {
            spawnSections(record.id, row.locationId);
          }
          rewardSections(scope);
          const goals = Model.monsterSlayerRows(facts, record.id);
          add("combat-monster-slayer", "相关讨伐目标", {
            paragraphs: goals.length
              ? []
              : ["已收录讨伐目标中没有包含此怪物的目标。"],
            rows: {
              columns: ["讨伐目标", "所需击杀", "奖励", "领取条件"],
              values: goals.map((row) => [
                row.name,
                row.requiredCount,
                row.record.rewardText,
                Model.join([row.record.unlockText, row.record.conditionText]),
              ]),
            },
            links: items(
              goals.flatMap((row) =>
                row.rewardItemId ? [row.rewardItemId] : [],
              ),
            ),
          });
        } else if (kind === "location") {
          const info = result.information;
          const scope = Model.locationDetailRelations(facts, record.id);
          add("combat-location-information", "地点资料", {
            facts: [
              { label: "进入条件", value: info.entryText },
              { label: "区域", value: info.areaText },
              { label: "楼层", value: info.floorText },
            ],
            paragraphs: words(
              info.conditionText,
              info.variantText,
              info.spawnContextText,
            ),
          });
          add("combat-location-monsters", "全部已收录怪物", {
            paragraphs: scope.monsterRows.length
              ? []
              : words(scope.spawnStatusText),
            rows: {
              columns: [
                "怪物",
                "生命值",
                "伤害",
                "防御",
                "本地点刷新",
                "本地点奖励",
              ],
              values: scope.monsterRows.map((row) => [
                row.name,
                Model.statText(row.stats.health),
                Model.statText(row.stats.damage),
                Model.statText(row.stats.defense),
                row.spawnScope?.summaryProbabilityText ||
                  "当前资料中未收录具体刷新规则",
                row.rewardSummary.countText || row.rewardStatusText,
              ]),
            },
            links: result.relations.monsters.map((value) =>
              link("combat-monster", value),
            ),
          });
          for (const monster of result.relations.monsters) {
            spawnSections(monster.id, record.id);
          }
          rewardSections(scope);
        } else if (kind === "operation") {
          const inputTokens = record.inputs.flatMap((entry, index) => [
            ...(index ? ["；"] : []),
            ...(entry.itemId
              ? [
                  ...(entry.quantity != null
                    ? [Model.statText(entry.quantity) + " × "]
                    : []),
                  {
                    type: "link",
                    label: Model.itemName(facts, entry.itemId),
                    reference: { id: entry.itemId },
                  },
                  ...(entry.text ? ["（" + entry.text + "）"] : []),
                  ...(entry.conditionText ? ["；" + entry.conditionText] : []),
                ]
              : [Model.itemQuantity(facts, entry)]),
          ]);
          const inputCell = inputTokens.length
            ? { type: "inline", tokens: inputTokens }
            : "固定投入材料未另列，候选要求见各组说明";
          const row = Model.operationRow(facts, record);
          const workshop = Model.workshopPresentation(facts, record.id);
          add("combat-operation-information", "工艺资料", {
            facts: [
              { label: "适用对象", value: row.targets },
              { label: "投入材料", value: inputCell },
              { label: "费用", value: row.costs },
              { label: "阶段与选择规则", value: record.stageText },
              { label: "保留与替换", value: record.retentionText },
              {
                label: "设施",
                value: Model.join(
                  record.facilities.map((value) =>
                    Model.join([value.name, value.conditionText]),
                  ),
                ),
              },
            ],
            paragraphs: words(record.conditionText, Model.variantText(record)),
            links: items(record.targetIds),
          });
          for (const entry of record.results) {
            add(
              "combat-operation-result:" + entry.id,
              entry.name || "完整结果",
              {
                paragraphs: words(
                  Model.resultText(facts, entry),
                  entry.targetText,
                  entry.effectText,
                ),
                links: items(entry.itemId ? [entry.itemId] : []),
              },
            );
          }
          const groups = workshop?.groups || record.inputGroups || [];
          for (const group of groups) {
            const prefix = "combat-operation-group:" + group.id;
            add(
              prefix,
              group.name +
                (group.optional ? "（可留空，任选一项）" : "（任选一项）"),
              {
                paragraphs: words(
                  group.text,
                  group.unlockRequirement?.text,
                  group.effectStatus?.text,
                ),
                links: group.unlockRequirement
                  ? [
                      link(
                        "combat-skill",
                        directory.skills.get(group.unlockRequirement.skillId),
                      ),
                    ]
                  : [],
              },
            );
            for (const choice of group.choices) {
              add(
                prefix + ":choice:" + choice.id,
                choice.itemId ? "材料选项" : choice.name,
                {
                  facts: [
                    ...(choice.itemId
                      ? [
                          {
                            label: "材料",
                            value: {
                              type: "inline",
                              tokens: [
                                {
                                  type: "link",
                                  label:
                                    choice.name ||
                                    Model.itemName(facts, choice.itemId),
                                  reference: { id: choice.itemId },
                                },
                              ],
                            },
                          },
                        ]
                      : []),
                    { label: "数量", value: choice.quantity ?? "未指定" },
                  ],
                  paragraphs: words(
                    choice.text,
                    choice.conditionText,
                    Model.effectText(choice.effects),
                    choice.unlockRequirement?.text,
                    choice.effectStatus?.text,
                    ...(choice.results || []).map(
                      (value) =>
                        "操作结果：" + Model.resultText(facts, value.result),
                    ),
                  ),
                  links: choice.unlockRequirement
                    ? [
                        link(
                          "combat-skill",
                          directory.skills.get(
                            choice.unlockRequirement.skillId,
                          ),
                        ),
                      ]
                    : [],
                },
              );
            }
          }
          if (record.reforge) {
            add("combat-reforge-common", "重铸共同规则", {
              paragraphs: words(record.reforge.commonText),
            });
            for (const target of record.reforge.targets) {
              const value = Model.itemReforge(facts, target.itemId);
              const presentation = Model.reforgeDetailPresentation(value);
              const prefix = "combat-reforge:" + value.id;
              add(prefix, value.item.name + " · 重铸资料", {
                facts: [{ label: "状态", value: value.statusText }],
                paragraphs: words(
                  value.reasonText,
                  value.conditionText,
                  value.changesText,
                  value.summaryText,
                  ...presentation.sharedNotes,
                ),
                links: items([target.itemId]),
              });
              const groups = presentation.groups.length
                ? presentation.groups
                : [
                    {
                      id: "all",
                      conditionText: "",
                      outcomes: presentation.outcomes,
                    },
                  ];
              for (const group of groups) {
                add(
                  prefix + ":group:" + group.id,
                  value.item.name + " · 各项重铸结果",
                  {
                    paragraphs: words(group.conditionText),
                    rows: {
                      columns: [
                        "结果",
                        "概率",
                        ...presentation.columns.map((column) => column.label),
                        "完整效果",
                        "条件与说明",
                      ],
                      values: group.outcomes.map((outcome) => [
                        outcome.name,
                        outcome.probability === null
                          ? "待补充"
                          : Model.statText(outcome.probability, "probability"),
                        ...presentation.columns.map(
                          (column) => outcome.parameters[column.id],
                        ),
                        outcome.resultText,
                        Model.join([
                          outcome.conditionText,
                          presentation.outcomeNotes[outcome.id],
                          outcome.appearance?.previewText,
                        ]),
                      ]),
                    },
                  },
                );
              }
            }
          }
        } else if (kind === "skill") {
          add("combat-skill-information", "技能资料", {
            facts: [
              { label: "解锁", value: record.unlockText },
              { label: "升级方式", value: record.levelingText },
            ],
            paragraphs: words(
              record.conditionText,
              Model.variantText(record),
              Model.effectText(record.effects),
            ),
          });
          const experience = result.experience;
          if (experience) {
            for (const source of [
              ...experience.spells,
              ...experience.books,
              ...experience.initial,
            ]) {
              add(
                "combat-skill-experience:" + source.id,
                source.name + " · 经验获取",
                {
                  facts: [
                    { label: "基础经验（XP）", value: source.experience },
                    ...(source.kind === "spell"
                      ? [
                          {
                            label: "成功额外经验（XP）",
                            value: source.additionalExperience,
                          },
                          {
                            label: "成功合计经验（XP）",
                            value: source.totalExperience,
                          },
                        ]
                      : []),
                  ],
                  paragraphs: words(
                    source.conditionText,
                    source.additionalConditionText,
                    source.noteText,
                  ),
                },
              );
            }
            for (const entry of experience.exclusions) {
              add(
                "combat-skill-experience-exclusion:" + entry.id,
                entry.name + " · 不提供本技能经验",
                { paragraphs: words(entry.text) },
              );
            }
          }
          for (const level of result.progression.levels) {
            add(
              "combat-skill-level:" + level.id,
              level.level + "级 · 逐级解锁",
              {
                facts: [
                  { label: "累计经验（XP）", value: level.totalExperience },
                  {
                    label: "本级所需经验（XP）",
                    value: level.requiredExperience,
                  },
                ],
                paragraphs: words(level.text, level.conditionText),
                links: [
                  ...items(level.unlockRefs.map((ref) => ref.itemId)),
                  ...new Set(
                    level.unlockRefs.flatMap((ref) =>
                      ref.operationId ? [ref.operationId] : [],
                    ),
                  ),
                ].map((value) =>
                  typeof value === "string"
                    ? link("combat-operation", directory.operations.get(value))
                    : value,
                ),
              },
            );
          }
          const branch = (value, parent = null, unlinked = false) => {
            add(
              "combat-skill-branch:" + value.id,
              value.level + "级 · " + value.name,
              {
                paragraphs: words(
                  unlinked ? "该分支的前置尚未收录" : "",
                  parent ? "前置职业：" + parent.name : "",
                  value.description,
                  value.conditionText,
                  Model.effectText(value.effects),
                ),
              },
            );
            for (const child of value.children) {
              branch(child, value);
            }
          };
          for (const value of result.progression.branches) {
            branch(value);
          }
          for (const value of result.progression.unlinkedBranches) {
            branch(value, null, true);
          }
        }
        return {
          status: "ready",
          item: {
            ...describe(reference).item,
            description: kind === "skill" ? "" : record.description || "",
          },
          variants: [],
          selectedVariantId: null,
          sections,
        };
      }
      function itemFacet(reference, conditions) {
        const result = entity("item", reference.id);
        if (result.status !== "found") {
          return { status: "unavailable" };
        }
        const { record, equipment, acquisition: info } = result;
        const sections = [];
        const link = (kind, value) => ({
          kind,
          id: value.id,
          label: value.name,
        });
        const paragraphs = (...values) => values.filter(Boolean);
        if (equipment) {
          sections.push({
            id: "combat-equipment",
            title: "装备属性与效果",
            facts: [
              {
                label: "分类",
                value: D.equipment.find(
                  (value) => value.id === equipment.categoryId,
                ).label,
              },
              {
                label: "槽位",
                value:
                  equipment.slotText ||
                  D.slotLabels[equipment.slot] ||
                  equipment.slot,
              },
              { label: "使用方式", value: equipment.usageSummary || "—" },
              ...Object.entries(equipment.stats)
                .filter(([, value]) => value != null)
                .map(([id, value]) => ({
                  label: D.equipmentStatLabel(id),
                  value:
                    Model.statText(
                      value,
                      equipment.statsUnits?.[id] || D.statUnits[id],
                    ) +
                    (equipment.statsUnitLabels?.[id]
                      ? " " + equipment.statsUnitLabels[id]
                      : ""),
                })),
            ],
            paragraphs: paragraphs(
              equipment.specialAction?.text,
              ...equipment.effects.map((effect) =>
                Model.join([effect.text, effect.conditionText]),
              ),
              equipment.effectSummary,
              equipment.effectStatusText,
              equipment.mechanismText,
              equipment.conditionText,
              Model.variantText(equipment),
            ),
          });
        }
        if (record.heldEffect) {
          sections.push({
            id: "combat-held-effects",
            title: "携带效果",
            paragraphs: paragraphs(
              record.heldEffect.usageText,
              ...record.heldEffect.effects.map((effect) =>
                Model.join([effect.text, effect.conditionText]),
              ),
            ),
          });
        }
        const clothing = Model.clothingInformation(equipment);
        if (clothing) {
          sections.push({
            id: "combat-clothing-appearance",
            title: "服饰特性",
            facts: clothing.traits.map((trait) => ({
              label: trait.label,
              value: trait.text,
            })),
          });
        }
        if (record.placementEffect) {
          sections.push({
            id: "combat-placement-effect",
            title: "放置用途",
            paragraphs: [record.placementEffect.text],
          });
        }
        if (record.nativeType === "T") {
          sections.push({
            id: "combat-tool",
            title: "工具资料",
            facts: [
              { label: "工具类型", value: record.toolTypeLabel },
              {
                label: "升级等级",
                value: record.nativeFields?.UpgradeLevel ?? "待补充",
              },
            ],
          });
        }
        const inline = (tokens) => ({ type: "inline", tokens });
        const itemToken = (id) => ({
          type: "link",
          label: Model.itemName(visibleData, id),
          reference: { id },
        });
        const acquisitions = info.direct
          .filter(
            (source) =>
              !["crafting", "tailoring", "recipe-shop"].includes(source.kind) &&
              source.isRecipe !== true,
          )
          .map((source) => {
            const { costText, quantityText, conditionText, ...entry } =
              Model.acquisitionPresentation(source);
            const purchase = source.purchase;
            let cost = costText;
            if (purchase?.tradeItemId) {
              const tokens = [];
              const price = purchase.quotedPrice;
              if (price === null && purchase.price !== null) {
                tokens.push("实际报价待核实；");
              } else if (price > 0) {
                tokens.push(
                  Model.statText(price) +
                    " " +
                    ({ 0: "g", 1: "星币", 2: "齐币", 4: "齐钻" }[
                      purchase.currency
                    ] || "（货币类型待核实）") +
                    "；",
                );
              }
              tokens.push(
                itemToken(purchase.tradeItemId),
                " × " + Model.statText(purchase.tradeAmount),
              );
              cost = inline(tokens);
            }
            return {
              ...entry,
              cost,
              quantity: quantityText,
              condition: conditionText,
            };
          });
        for (const source of info.direct.filter((source) =>
          ["crafting", "tailoring"].includes(source.kind),
        )) {
          const materials = source.materials || [];
          sections.push({
            id: "combat-acquisition:" + source.id,
            ...(source.kind === "crafting"
              ? { nativeRecipeId: source.nativeRecipeId }
              : {}),
            acquisitionStatus: "known",
            title: source.player.label,
            paragraphs: paragraphs(Model.acquisitionCondition(source)),
            rows: {
              columns: ["材料位置", "可用材料", "数量", "消耗"],
              values: materials.map((material, index) => [
                source.kind === "tailoring"
                  ? material.slot === "left"
                    ? "左槽"
                    : "右槽"
                  : "材料" + (index + 1),
                (material.itemIds?.length
                  ? material.itemIds
                  : [material.itemId].filter(Boolean)
                ).length
                  ? inline(
                      (material.itemIds?.length
                        ? material.itemIds
                        : [material.itemId].filter(Boolean)
                      ).flatMap((id, index) => [
                        ...(index ? ["／"] : []),
                        itemToken(id),
                      ]),
                    )
                  : material.text,
                material.count,
                material.consumed === false
                  ? "保留"
                  : material.consumed === true
                    ? "消耗"
                    : "按配方消耗",
              ]),
            },
            ...(source.outputCount != null
              ? {
                  facts: [
                    { label: "每次制作产出（件）", value: source.outputCount },
                  ],
                }
              : {}),
          });
        }
        if (info.rewards.length) {
          sections.push({
            id: "combat-slayer-rewards",
            acquisitionStatus: "known",
            title: "讨伐奖励获取",
            rows: {
              columns: ["讨伐目标", "所需击杀", "领取条件", "奖励"],
              values: info.rewards.map((reward) => [
                reward.name,
                reward.count,
                reward.unlockText,
                reward.rewardText,
              ]),
            },
            links: info.rewards.flatMap((reward) =>
              reward.monsterIds.map((id) =>
                link(
                  "combat-monster",
                  Model.index(visibleData).monsters.get(id),
                ),
              ),
            ),
          });
        }
        if (!info.direct.length && !info.rewards.length && info.statusText) {
          sections.push({
            id: "combat-acquisition-status",
            acquisitionStatus: "unknown",
            title: "已收录获取资料",
            paragraphs: [info.statusText],
          });
        }
        return {
          status: "ready",
          acquisitionStatus:
            info.direct.length ||
            info.drops.length ||
            info.operations.length ||
            info.rewards.length
              ? "known"
              : "unknown",
          item: describe(reference).item,
          variants: [],
          selectedVariantId: null,
          acquisitions,
          sections,
        };
      }
      function choices({
        role = "equipment",
        category = "melee",
        preferences = null,
      } = {}) {
        active();
        const state = State.normalize(data, preferences);
        const tableId = D.tableId(role, category);
        const filters = state.groups[tableId];
        const filterPolicy =
          role === "forging" ? D.forgingFilterPolicy(data, category) : null;
        const directory = new Map();
        for (const record of [
          ...data.equipment,
          ...data.equipment
            .filter((row) => row.vanilla)
            .map((row) => ({
              ...row.vanilla,
              name: row.vanilla.name || row.name,
            })),
          ...data.operations,
        ]) {
          for (const effect of [
            ...(record.effects || []),
            ...(record.results || []).flatMap((result) => result.effects || []),
            ...(record.inputGroups || []).flatMap((group) =>
              group.choices.flatMap((choice) => choice.effects || []),
            ),
          ]) {
            const option = effectChoice(record, effect);
            if (!directory.has(option.id)) {
              directory.set(option.id, option);
            }
          }
        }
        const statChoice = (id) => ({
          id,
          label: "基础属性 · " + D.equipmentStatLabel(id.slice(5)),
          title:
            "具有非零的" +
            D.equipmentStatLabel(id.slice(5)) +
            "，包含正值与负值；具体数值见表格或详情。",
        });
        const attributeChoices = {
          "attribute:none": {
            id: "attribute:none",
            label: "无额外属性",
            title: "未记录非零额外属性或特殊效果；共同机制不计入。",
          },
          "attribute:present": {
            id: "attribute:present",
            label: "有额外属性",
            title: "具有非零额外属性或特殊效果，包含负面效果；共同机制不计入。",
          },
        };
        const attributeIds =
          role === "equipment" && ["clothing", "hats"].includes(category)
            ? Object.keys(attributeChoices)
            : [];
        const counts = new Map();
        for (const row of role !== "skills" && filters
          ? Model.filter(baseRows(role, category), {
              ...filters,
              effect: "all",
            })
          : []) {
          for (const id of new Set(row.effectIds)) {
            counts.set(id, (counts.get(id) || 0) + 1);
          }
        }
        const optionFor = (id) =>
          attributeChoices[id] ||
          (id.startsWith("stat:") ? statChoice(id) : directory.get(id));
        const effects =
          filterPolicy && !filterPolicy.effect
            ? []
            : [...new Set([...attributeIds, ...counts.keys()])].map((id) => {
                const count = counts.get(id) || 0;
                const option = optionFor(id);
                return {
                  ...option,
                  label: option.label + (count ? "" : "（当前条件无匹配）"),
                  count,
                  unavailable: !count,
                };
              });
        if (
          filters?.effect !== "all" &&
          filters?.effect &&
          !effects.some((option) => option.id === filters.effect)
        ) {
          const option = optionFor(filters.effect);
          if (option) {
            effects.push({
              ...option,
              label: option.label + "（当前条件无匹配）",
              count: 0,
              unavailable: true,
            });
          }
        }
        const slotCounts = new Map();
        if (role === "equipment" && category === "clothing" && filters) {
          for (const row of Model.filter(baseRows(role, category), {
            ...filters,
            slotId: "all",
          })) {
            slotCounts.set(row.slotId, (slotCounts.get(row.slotId) || 0) + 1);
          }
        }
        const slots =
          role === "equipment" && category === "clothing"
            ? ["shirt", "pants"].map((id) => {
                const count = slotCounts.get(id) || 0;
                return {
                  id,
                  label: D.slotLabels[id] + (count ? "" : "（当前条件无匹配）"),
                  count,
                  unavailable: !count,
                };
              })
            : [];
        const typeCounts = new Map();
        if (role === "equipment" && category === "melee" && filters) {
          for (const row of Model.filter(baseRows(role, category), {
            ...filters,
            weaponTypeId: "all",
          })) {
            if (row.weaponTypeId !== null) {
              typeCounts.set(
                row.weaponTypeId,
                (typeCounts.get(row.weaponTypeId) || 0) + 1,
              );
            }
          }
        }
        const weaponTypes =
          role === "equipment" && category === "melee"
            ? D.weaponTypes.map((option) => {
                const count = typeCounts.get(option.id) || 0;
                return {
                  ...option,
                  count,
                  unavailable: !count,
                  label: option.label + (count ? "" : "（当前条件无匹配）"),
                };
              })
            : [];
        const rewardKey =
          role === "locations" ? "location-reward-choices" : "reward-choices";
        if (!cache.has(rewardKey)) {
          cache.set(
            rewardKey,
            role === "locations"
              ? Model.rewardChoices(
                  visibleData,
                  visibleData.locations.flatMap((location) => {
                    const relations = Model.locationRelations(
                      visibleData,
                      location.id,
                    );
                    return relations.dropItems.map((item) => ({
                      kind: "item",
                      itemId: item.id,
                    }));
                  }),
                )
              : Model.rewardChoices(visibleData),
          );
        }
        const monsterKey =
          role === "locations"
            ? "location-monster-choices"
            : role === "monsters" && category === "catalogue"
              ? "catalogue-monster-choices"
              : null;
        if (monsterKey && !cache.has(monsterKey)) {
          const ids =
            role === "locations"
              ? new Set(
                  visibleData.locations.flatMap((location) =>
                    Model.locationRelations(
                      visibleData,
                      location.id,
                    ).monsters.map((monster) => monster.id),
                  ),
                )
              : null;
          cache.set(
            monsterKey,
            Model.monsterChoices(
              visibleData,
              ids
                ? visibleData.monsters.filter((monster) => ids.has(monster.id))
                : visibleData.monsters,
            ),
          );
        }
        const visibleTargetKinds = new Set(
          role === "forging" ? D.forgingTargetKinds(visibleData, category) : [],
        );
        const targetKinds = filterPolicy?.targetKind
          ? D.forgingTargetKinds(data, category).map((id) => ({
              id,
              label:
                (D.targetKindLabels[id] || id) +
                (visibleTargetKinds.has(id) ? "" : "（当前游戏环境未收录）"),
              ...(!visibleTargetKinds.has(id) ? { unavailable: true } : {}),
            }))
          : [];
        if (
          role === "forging" &&
          filters?.targetKind !== "all" &&
          filters?.targetKind &&
          !targetKinds.some((option) => option.id === filters.targetKind)
        ) {
          targetKinds.push({
            id: filters.targetKind,
            label:
              (D.targetKindLabels[filters.targetKind] || filters.targetKind) +
              "（当前游戏环境未收录）",
            unavailable: true,
          });
        }
        const sourceIds =
          role === "forging"
            ? new Set(D.forgingSourceIds(data, category))
            : null;
        return {
          sources: (sourceIds
            ? data.sources.filter((source) => sourceIds.has(source.id))
            : visibleData.sources
          ).map((source) => ({ id: source.id, label: source.name })),
          filterPolicy,
          effects,
          slots,
          weaponTypes,
          rewards: cache.get(rewardKey),
          monsters: monsterKey ? cache.get(monsterKey) : [],
          locations: visibleData.locations.map((row) => ({
            id: row.id,
            label: row.name,
          })),
          targetKinds,
        };
      }
      function entries() {
        active();
        return Descriptor.enumerate(
          [
            ...visibleData.items.map((row) => ({ kind: "item", id: row.id })),
            ...[
              ["monsters", "combat-monster"],
              ["locations", "combat-location"],
              ["operations", "combat-operation"],
              ["skills", "combat-skill"],
            ].flatMap(([field, kind]) =>
              visibleData[field].map((row) => ({ kind, id: row.id })),
            ),
          ],
          describe,
        );
      }
      return Object.freeze({
        entries,
        query,
        navigation,
        resolveRoute,
        choices,
        comparison,
        changeComparison,
        endComparisons,
        entity,
        publicEntity,
        describe,
        itemFacet,
        entityFacet,
        item: (id) => entity("item", id),
        monster: (id) => entity("monster", id),
        location: (id) => entity("location", id),
        operation: (id) => entity("operation", id),
        skill: (id) => entity("skill", id),
        dispose() {
          disposed = true;
          cache.clear();
          comparisons.clear();
        },
      });
    }
    return Object.freeze({ create, publicKinds });
  },
);
