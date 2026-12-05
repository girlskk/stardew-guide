"use strict";
const assert = require("node:assert/strict");
const D = require("../../web/pc/features/items/descriptor.js");
let checks = 0;
function test(action) {
  action();
  checks++;
}
const item = (id = "(O)167", patch = {}) =>
  D.make({
    owner: "fixture",
    nativeReference: { kind: "item", id },
    item: {
      id,
      name: "原生物品",
      description: "",
      contentPack: "V",
      sourceLabel: "原版",
    },
    brief: "原生物品说明。",
    detailReference: { id },
    roles: [],
    nativeType: null,
    nativeCategory: null,
    coreFacts: "basic",
    evidenceSelectors: ["native:fixture"],
    ...patch,
    acquisition: {
      semantic: "acquire",
      methodIds: [],
      coverage: "unknown",
      summary: "获取资料暂未收录",
      ...patch.acquisition,
    },
  });
test(() => assert.deepEqual(D.combine([D.unavailable()]), D.unavailable()));
test(() =>
  assert.throws(() => D.nativeReference({ kind: "item", id: "Mill" })),
);
test(() =>
  assert.equal(
    item("(O)128", { nativeType: "Fish", nativeCategory: -4 }).classification
      .primaryId,
    "fish",
  ),
);
test(() =>
  assert.equal(
    item("(O)168", { nativeType: "Fish", nativeCategory: -20 }).classification
      .primaryId,
    "trash",
  ),
);
test(() => {
  const x = item("(O)167", {
    roles: ["drink"],
    nativeType: "Fish",
    nativeCategory: -20,
  });
  assert.equal(x.classification.primaryId, "drink");
  assert.equal(x.classification.nativeCategory, -20);
  assert(!x.classification.tagIds.includes("trash"));
  D.validate(x);
});
test(() =>
  assert.notEqual(
    item("(O)152", { nativeType: "Fish", nativeCategory: 0 }).classification
      .primaryId,
    "fish",
  ),
);
test(() =>
  assert.equal(
    item("(O)348", { roles: ["drink"], nativeCategory: -26 }).classification
      .primaryId,
    "artisan-good",
  ),
);
test(() =>
  assert.equal(
    item("(O)Book_Artifact", { nativeType: "asdf", nativeCategory: -102 })
      .classification.primaryId,
    "book",
  ),
);
test(() =>
  assert.equal(
    item("(O)110", { nativeType: "Arch", nativeCategory: 0 }).classification
      .primaryId,
    "artifact",
  ),
);
test(() =>
  assert.equal(
    item("(O)472", { roles: ["crop-seed"], nativeCategory: -74 }).classification
      .primaryId,
    "seed",
  ),
);
test(() =>
  assert.equal(
    item("(O)685", { nativeCategory: -21 }).classification.primaryId,
    "bait",
  ),
);
test(() =>
  assert.equal(
    item("(O)691", { nativeCategory: -22 }).classification.primaryId,
    "tackle",
  ),
);
test(() => {
  const x = item("(BC)13", {
    roles: ["production-machine"],
    detailReference: { kind: "processing-device", id: "13" },
  });
  assert.equal(x.nativeReference.id, "(BC)13");
  assert.equal(x.detailReference.id, "13");
  D.validate(x);
});
test(() =>
  assert.equal(
    item("(BC)unregistered").classification.primaryId,
    "big-craftable",
  ),
);
test(() => {
  const x = D.make({
    owner: "processing",
    nativeReference: { kind: "building", id: "Mill" },
    item: {
      id: "Mill",
      name: "磨坊",
      description: "",
      contentPack: "V",
      sourceLabel: "原版",
    },
    brief: "将投入物加工为面粉等成品的建筑。",
    detailReference: { kind: "processing-device", id: "Mill" },
    roles: ["building"],
    acquisition: {
      semantic: "acquire",
      methodIds: ["crafting"],
      coverage: "known",
      summary: "建造磨坊",
    },
    coreFacts: "domain",
  });
  assert.equal(x.nativeReference.kind, "building");
  assert(!JSON.stringify(x).includes("(BC)Mill"));
});
test(() => {
  const x = item("(O)110");
  assert.equal(x.acquisition.factsStatus, "unrecorded");
  assert.equal(x.acquisition.coverage, "unknown");
});
test(() => {
  const x = item("(O)767", {
    acquisition: {
      semantic: "acquire",
      methodIds: ["purchase", "drop", "drop"],
      coverage: "known",
    },
  });
  assert.deepEqual(x.acquisition.methodIds, ["drop", "purchase"]);
  assert.equal(x.acquisition.factsStatus, "positive");
});
test(() =>
  assert.throws(() =>
    item("(O)110", {
      acquisition: {
        semantic: "acquire",
        methodIds: ["根据说明猜测"],
        coverage: "known",
      },
    }),
  ),
);
test(() => assert.throws(() => item("(O)110", { coreFacts: "complete" })));
test(() =>
  assert.equal(item("(O)110", { detailReference: null }).detailReference, null),
);
test(() => {
  const base = item();
  const copy = JSON.parse(JSON.stringify(base));
  D.validate(base);
  D.combine([base]);
  assert.deepEqual(base, copy);
});
test(() => assert.throws(() => D.combine([item(), item("(O)168")])));
test(() =>
  assert.throws(() =>
    D.combine([
      item(),
      item("(O)167", {
        item: {
          id: "(O)167",
          name: "同名",
          description: "",
          contentPack: "SVE",
          sourceLabel: "某Mod",
        },
      }),
    ]),
  ),
);
test(() =>
  assert.throws(() =>
    D.combine([
      item("(O)167", { nativeCategory: -20 }),
      item("(O)167", { nativeCategory: -7 }),
    ]),
  ),
);
test(() =>
  assert.throws(() =>
    D.combine([
      item(),
      item("(O)167", { detailReference: { kind: "animal", id: "White Cow" } }),
    ]),
  ),
);
test(() => {
  const x = D.combine([
    item("(BC)13", {
      roles: ["production-machine"],
      detailReference: { kind: "processing-device", id: "13" },
      acquisition: {
        semantic: "acquire",
        methodIds: ["crafting"],
        coverage: "partial",
      },
    }),
    item("(BC)13", {
      roles: ["production-machine"],
      detailReference: { kind: "processing-device", id: "13" },
      acquisition: {
        semantic: "acquire",
        methodIds: ["purchase"],
        coverage: "known",
      },
    }),
  ]);
  assert.equal(x.acquisition.coverage, "partial");
  assert.deepEqual(x.acquisition.methodIds, ["crafting", "purchase"]);
});
test(() => {
  const x = D.combine([
    item("(O)167", { nativeType: "Fish", nativeCategory: -20 }),
    item("(O)167", {
      roles: ["drink"],
      nativeType: "Fish",
      nativeCategory: -20,
    }),
  ]);
  assert.equal(x.classification.primaryId, "drink");
  assert(!x.classification.tagIds.includes("trash"));
  D.validate(x);
});
test(() => {
  const x = D.combine([item(), item("(O)167", { coreFacts: "domain" })]);
  assert.equal(x.coreFacts, "domain");
});
test(() => {
  const x = structuredClone(item());
  x.classification.primaryId = "fish";
  assert.throws(() => D.validate(x));
});
test(() => {
  const x = structuredClone(item());
  x.acquisition.factsStatus = "positive";
  assert.throws(() => D.validate(x));
});
test(() => {
  const x = structuredClone(item());
  const a = x.acquisition;
  x.acquisition = {
    coverage: a.coverage,
    factsStatus: a.factsStatus,
    methodIds: a.methodIds,
    semantic: a.semantic,
    summary: a.summary,
  };
  D.validate(x);
});
test(() => {
  for (const nativeCategory of [-4, -74, -26, -102, -96, 0]) {
    for (const roles of [[], ["equipment"], ["drink"]]) {
      const x = item("(O)native", { nativeCategory, roles });
      D.validate(x);
      D.validate(D.combine([x]));
      assert.deepEqual(x.classification.roleIds, roles);
    }
  }
});
test(() => assert.throws(() => item("(O)167", { brief: "" }), /brief/));
test(() =>
  assert.throws(() => item("(O)167", { brief: "字".repeat(161) }), /brief/),
);
test(() =>
  assert.throws(
    () => item("(O)167", { acquisition: { summary: "" } }),
    /summary/,
  ),
);
test(() =>
  assert.throws(
    () => D.validate({ status: "unavailable", obsolete: true }),
    /Invalid unavailable detail descriptor/,
  ),
);
test(() => {
  const a = item("(O)167", {
    owner: "fish",
    item: {
      id: "(O)167",
      name: "次要名称",
      description: "领域说明",
      contentPack: "V",
      sourceLabel: "原版",
    },
  });
  const b = item("(O)167", {
    owner: "cooking",
    item: {
      id: "(O)167",
      name: "原生名称",
      description: "",
      contentPack: "V",
      sourceLabel: "原版",
    },
  });
  assert.deepEqual(D.combine([a, b]), D.combine([b, a]));
  assert.equal(D.combine([a, b]).item.name, "原生名称");
  assert.equal(D.combine([a, b]).item.description, "");
});
test(() => {
  const scene = item("(O)343", {
    owner: "cooking",
    roles: ["world-object", "scene:stone-node"],
    nativeType: "Litter",
    nativeCategory: -999,
    brief: "可用镐破坏的场景节点。",
    acquisition: {
      semantic: "appear",
      coverage: "not-assessed",
      summary: "出现地点尚未核实。",
    },
  });
  const generic = item("(O)343", { owner: "combat" });
  const combined = D.combine([generic, scene]);
  assert.equal(combined.classification.primaryId, "world-object");
  assert(combined.classification.tagIds.includes("scene:stone-node"));
  assert.deepEqual(combined.acquisition, scene.acquisition);
  assert.deepEqual(combined, D.combine([scene, generic]));
  D.validate(combined);
});
test(() =>
  assert.equal(
    item("(O)313", { nativeType: "Litter", nativeCategory: -999 })
      .classification.primaryId,
    "ordinary-object",
    "Type alone cannot certify a particular world-object role",
  ),
);
test(() =>
  assert.equal(
    item("(O)390", { nativeType: "Basic", nativeCategory: -16 }).classification
      .primaryId,
    "resource",
  ),
);
test(() => {
  const scene = item("(O)590", {
    roles: ["world-object", "scene:artifact-spot"],
    acquisition: {
      semantic: "appear",
      methodIds: ["spawn"],
      coverage: "known",
      summary: "按原生地点规则生成。",
    },
  });
  assert.equal(D.combine([scene]).acquisition.factsStatus, "positive");
  D.validate(D.combine([scene]));
});
test(() => {
  const x = item();
  assert(
    Object.isFrozen(x) &&
      Object.isFrozen(x.classification.roleIds) &&
      Object.isFrozen(x.acquisition.methodIds),
  );
  assert.equal(D.validate(x), x);
});
console.log(
  JSON.stringify({
    passed: true,
    checks,
    scope:
      "Explicit native identity, classifier rules, real detail targets, " +
      "ownership conflicts, unknown vs positive acquisition, scene-object " +
      "appearance, partial preservation, concise summaries and " +
      "order-independent authoritative metadata",
  }),
);
