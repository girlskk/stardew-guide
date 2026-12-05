// Read-only profession facts. Selection and all calculations remain with owners.
(function (root, factory) {
  "use strict";
  const api = factory(
    typeof module === "object" && module.exports
      ? require("../items/descriptor.js")
      : root.GuideEntityDescriptor,
  );
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.GuideProfessionModel = api;
  }
})(typeof window === "undefined" ? globalThis : window, (Descriptor) => {
  "use strict";
  function create({ skills, effects, sourceLabel }) {
    if (
      !Array.isArray(skills) ||
      !effects ||
      typeof sourceLabel !== "string" ||
      !sourceLabel.trim()
    ) {
      throw new TypeError("Explicit profession facts required");
    }
    const records = new Map();
    function add(skill, id, name, level, parentId) {
      if (
        !/^(?:[0-9]|[12][0-9])$/.test(id) ||
        records.has(id) ||
        typeof name !== "string" ||
        !name ||
        typeof effects[id] !== "string" ||
        !effects[id] ||
        !Number.isInteger(skill.nativeSkillId)
      ) {
        throw new TypeError("Native profession identity and effect required");
      }
      records.set(id, {
        id,
        name,
        skillId: skill.nativeSkillId,
        skillCode: skill.id,
        skillName: skill.name,
        skillSourceRef: skill.nativeSkillSourceRef,
        level,
        parentId,
        effect: effects[id],
      });
    }
    for (const skill of skills) {
      if (!Array.isArray(skill.branches)) {
        throw new TypeError("Explicit profession branches required");
      }
      for (const branch of skill.branches) {
        add(skill, branch.id, branch.name, 5, null);
        for (const [id, name] of branch.children) {
          add(skill, id, name, 10, branch.id);
        }
      }
    }
    if (records.size !== 30) {
      throw new TypeError("Complete current profession facts required");
    }
    function record(reference) {
      if (
        !reference ||
        Object.keys(reference).sort().join("|") !== "id|kind" ||
        reference.kind !== "profession" ||
        typeof reference.id !== "string"
      ) {
        throw new TypeError("Strict profession reference required");
      }
      return records.get(reference.id);
    }
    function describe(reference) {
      const row = record(reference);
      if (!row) {
        return Descriptor.unavailable();
      }
      const parent = records.get(row.parentId);
      return Descriptor.make({
        owner: "professions",
        nativeReference: { kind: "profession", id: row.id },
        item: {
          id: row.id,
          name: row.name,
          description: row.effect,
          contentPack: "V",
          sourceLabel,
        },
        brief: row.skillName + row.level + "级职业；" + row.effect,
        detailReference: { kind: "profession", id: row.id },
        roles: ["profession"],
        acquisition: {
          semantic: "learn",
          methodIds: ["level"],
          coverage: "known",
          summary:
            row.skillName +
            "达到" +
            row.level +
            "级时选择" +
            (parent ? "；前置职业：" + parent.name : ""),
        },
        coreFacts: "domain",
        evidenceSelectors: [
          "contracts/global-conditions.js#skills/nativeSkillId=" +
            row.skillId +
            "/profession/" +
            row.id,
          "contracts/global-conditions.js#professionEffects/" + row.id,
          row.skillSourceRef,
        ],
      });
    }
    function entityFacet(reference) {
      const row = record(reference);
      if (!row) {
        return { status: "unavailable" };
      }
      const current = describe(reference);
      const parent = records.get(row.parentId);
      const related = [...records.values()].filter(
        (value) => value.skillId === row.skillId && value.id !== row.id,
      );
      return {
        status: "ready",
        item: current.item,
        variants: [],
        selectedVariantId: null,
        sections: [
          {
            id: "profession-requirements",
            title: "技能与选择条件",
            facts: [
              { label: "所属技能", value: row.skillName },
              { label: "所需技能等级", value: row.level },
              ...(parent
                ? [
                    {
                      label: "前置职业",
                      value: {
                        type: "inline",
                        tokens: [
                          {
                            type: "link",
                            label: parent.name,
                            reference: { kind: "profession", id: parent.id },
                          },
                        ],
                      },
                    },
                  ]
                : []),
            ],
            paragraphs: [
              "5级选择基础职业，10级从对应的基础分支选择进阶职业；同层职业不能同时选择。",
            ],
          },
          {
            id: "profession-branches",
            title: row.skillName + "职业分支",
            links: related.map((value) => ({
              kind: "profession",
              id: value.id,
              label: value.level + "级 · " + value.name,
            })),
          },
        ],
      };
    }
    return Object.freeze({
      describe,
      entityFacet,
      entries: () => [...records.values()].map((row) => ({ ...row })),
    });
  }
  return Object.freeze({ create });
});
