/* Effective combat facts: explicit owner/dependencies, no patch interpreter. */
(function (root, factory) {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const api = factory(
    node
      ? require("../../contracts/effective-input.js")
      : root.GuideEffectiveInput,
  );
  if (node) {
    module.exports = api;
  } else {
    root.CombatContent = api;
  }
})(typeof window === "undefined" ? globalThis : window, (Input) => {
  "use strict";
  const arrays = [
    "items",
    "equipment",
    "monsters",
    "locations",
    "spawns",
    "drops",
    "operations",
    "skills",
    "slayerRewards",
  ];
  function resolve(data, context) {
    Input.assertEnvironment(context, data.profile);
    const allowed = (row) =>
      context.allows(row.pack) && context.requires(row.requires);
    const visibleData = { ...data };
    const effective = (row) =>
      row.modifiedBy?.length &&
      row.modifiedBy.every((pack) => !context.allows(pack))
        ? { ...row, ...row.vanilla }
        : row;
    const variants = (row) =>
      row.variantRules
        ? {
            ...row,
            variantRules: row.variantRules.filter((rule) =>
              context.requires(rule.requires),
            ),
          }
        : row;
    for (const key of arrays) {
      visibleData[key] = data[key].filter(allowed).map(effective).map(variants);
    }
    const restored = new Map(
      data.equipment
        .filter(
          (row) =>
            row.modifiedBy?.length &&
            row.modifiedBy.every((pack) => !context.allows(pack)),
        )
        .map((row) => [row.itemId, row.vanilla]),
    );
    visibleData.items = visibleData.items.map((item) =>
      restored.has(item.id)
        ? {
            ...item,
            name: restored.get(item.id).name,
            description: restored.get(item.id).description,
            sourceRefs: restored.get(item.id).sourceRefs,
          }
        : item,
    );
    const ids = (key) => new Set(visibleData[key].map((row) => row.id));
    const itemIds = ids("items");
    const monsterIds = ids("monsters");
    const locationIds = ids("locations");
    function acquisition(value) {
      if (!context.allows(value.pack) || !context.requires(value.requires)) {
        return null;
      }
      if (!value.materials) {
        return value.itemIds.every((id) => itemIds.has(id)) ? value : null;
      }
      const materials = value.materials.map((material) => ({
        ...material,
        ...(material.itemIds
          ? { itemIds: material.itemIds.filter((id) => itemIds.has(id)) }
          : {}),
      }));
      if (
        materials.some(
          (material, index) =>
            (material.itemId && !itemIds.has(material.itemId)) ||
            (value.materials[index].itemIds?.length &&
              !material.itemIds.length),
        )
      ) {
        return null;
      }
      return {
        ...value,
        itemIds: value.itemIds.filter((id) => itemIds.has(id)),
        materials,
      };
    }
    function details(row) {
      const projected = { ...row };
      if (row.heldEffect) {
        const effects = row.heldEffect.effects.filter((effect) =>
          context.requires(effect.requires),
        );
        projected.heldEffect = effects.length
          ? { ...row.heldEffect, effects }
          : null;
      }
      if (row.effects) {
        projected.effects = row.effects.filter((effect) =>
          context.requires(effect.requires || []),
        );
      }
      if (row.acquisitions) {
        projected.acquisitions = row.acquisitions
          .map(acquisition)
          .filter(Boolean);
        if (row.acquisitions.length && !projected.acquisitions.length) {
          projected.acquisitionStatusText = "当前显示内容未包含已收录获取渠道";
        }
      }
      if (row.ammoIds) {
        projected.ammoIds = row.ammoIds.filter((id) => itemIds.has(id));
      }
      if (row.ammoRules) {
        projected.ammoRules = row.ammoRules.filter(
          (rule) =>
            context.requires(rule.requires || []) &&
            (!rule.itemId || itemIds.has(rule.itemId)),
        );
      }
      return projected;
    }
    visibleData.items = visibleData.items.map(details);
    visibleData.equipment = visibleData.equipment.map(details);
    visibleData.equipment = visibleData.equipment.filter((row) =>
      itemIds.has(row.itemId),
    );
    visibleData.spawns = visibleData.spawns
      .map((row) => ({
        ...row,
        monsterIds: row.monsterIds.filter((id) => monsterIds.has(id)),
        locationIds: row.locationIds.filter((id) => locationIds.has(id)),
        choices: row.choices.filter((choice) =>
          monsterIds.has(choice.monsterId),
        ),
      }))
      .filter((row) => row.monsterIds.length && row.locationIds.length);
    visibleData.drops = visibleData.drops.flatMap((row) => {
      const locations = row.locationIds.filter((id) => locationIds.has(id));
      if (row.locationIds.length && !locations.length) {
        return [];
      }
      const rolls = row.rolls
        .filter((roll) => !roll.itemId || itemIds.has(roll.itemId))
        .flatMap((roll) => {
          const targets = roll.player.monsterIds.filter((id) =>
            monsterIds.has(id),
          );
          const allowedLocations = roll.player.locationIds.filter((id) =>
            locationIds.has(id),
          );
          if (
            (!targets.length &&
              (row.monsterIds.length || !row.locationIds.length)) ||
            (roll.player.locationScope === "only" && !allowedLocations.length)
          ) {
            return [];
          }
          return [
            targets.length === roll.player.monsterIds.length &&
            allowedLocations.length === roll.player.locationIds.length
              ? roll
              : {
                  ...roll,
                  player: {
                    ...roll.player,
                    monsterIds: targets,
                    locationIds: allowedLocations,
                  },
                },
          ];
        });
      const projected = {
        ...row,
        monsterIds: row.monsterIds.filter((id) => monsterIds.has(id)),
        locationIds: locations,
        rolls,
      };
      return (projected.monsterIds.length || projected.locationIds.length) &&
        (!row.rolls.length || rolls.length)
        ? [projected]
        : [];
    });
    const equipmentItemIds = new Set(
      visibleData.equipment.map((row) => row.itemId),
    );
    visibleData.operations = visibleData.operations
      .filter(
        (row) =>
          row.inputs.every(
            (input) => !input.itemId || itemIds.has(input.itemId),
          ) &&
          row.results.every(
            (result) => !result.itemId || itemIds.has(result.itemId),
          ),
      )
      .map((row) => ({
        ...row,
        ...(row.inputGroups
          ? {
              inputGroups: row.inputGroups.map((group) => ({
                ...group,
                choices: group.choices.filter((choice) =>
                  itemIds.has(choice.itemId),
                ),
              })),
            }
          : {}),
        ...(row.reforge !== null
          ? {
              reforge: {
                ...row.reforge,
                targets: row.reforge.targets.filter(
                  (target) =>
                    itemIds.has(target.itemId) &&
                    equipmentItemIds.has(target.itemId),
                ),
              },
              targetIds: row.targetIds.filter(
                (id) => itemIds.has(id) && equipmentItemIds.has(id),
              ),
            }
          : {}),
      }))
      .filter((row) =>
        (row.inputGroups || []).every(
          (group) => group.optional || group.choices.length,
        ),
      );
    const operationIds = ids("operations");
    visibleData.skills = visibleData.skills.map((skill) => ({
      ...skill,
      levels: skill.levels.map((level) => ({
        ...level,
        unlockRefs: level.unlockRefs.filter(
          (ref) =>
            itemIds.has(ref.itemId) &&
            (ref.operationId === null || operationIds.has(ref.operationId)),
        ),
      })),
    }));
    visibleData.slayerRewards = visibleData.slayerRewards
      .map((row) => ({
        ...row,
        monsterIds: row.monsterIds.filter((id) => monsterIds.has(id)),
      }))
      .filter(
        (row) =>
          row.monsterIds.length &&
          (!row.rewardItemId || itemIds.has(row.rewardItemId)),
      );
    visibleData.sources = data.sources.filter((source) =>
      context.allows(source.id),
    );
    return Input.define(context, { data, visibleData });
  }
  return Object.freeze({ resolve });
});
