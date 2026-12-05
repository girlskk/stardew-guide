// Independent item identity, provider composition and explicit variant contracts.
"use strict";
const assert = require("node:assert/strict");
const M = require("../../web/pc/features/items/model.js");
const itemId = "(O)native-item";
const variant = (id, quality, preserve = null) => ({
  id,
  label: "品质 " + quality,
  flavorLabel: preserve ? "明确原料名称" : "原味",
  quality,
  preserve,
});
const v0 = variant("quality:0", 0);
const v4 = variant("quality:4", 4);
const flavored = variant("flavor:pear", 0, "(O)native-pear");
const facet = (
  id = itemId,
  variants = [v0],
  selectedVariantId = "quality:0",
  section = "facts",
) => ({
  status: "ready",
  item: {
    id,
    contentPack: "V",
    name: "相同译名",
    description: "明确物品说明",
    sourceLabel: "原版",
  },
  variants,
  selectedVariantId,
  sections: [
    {
      id: section,
      title: "资料",
      facts: [{ label: "数值", value: 0 }],
      links: [{ kind: "item", id: "(O)related-native", label: "相同译名" }],
    },
  ],
});
const owner = (name, value) => ({ owner: name, value });
const copy = (value) => structuredClone(value);
const failures = [];
let count = 0;
function test(label, run) {
  try {
    run();
    count++;
  } catch (error) {
    failures.push({ label, error: error.stack });
  }
}
test("current qualified references and explicit false/zero values", () => {
  for (const ref of [
    { id: itemId },
    { id: itemId, quality: 0 },
    { id: itemId, quality: 4, preserve: null },
    { id: itemId, variantId: "flavor:pear", preserve: "(O)native-pear" },
  ]) {
    assert.deepEqual(M.reference(ref), ref);
  }
});
test("native fishing sites and all thirty professions are strict related references", () => {
  for (const ref of [
    { kind: "fishing-site", id: "Town|" },
    { kind: "fishing-site", id: "Town|River" },
    ...Array.from({ length: 30 }, (_, i) => ({
      kind: "profession",
      id: String(i),
    })),
  ]) {
    assert.deepEqual(M.reference(ref), ref);
    for (const extra of [
      { quality: 0 },
      { preserve: null },
      { variantId: "native-variant" },
    ]) {
      assert.throws(() => M.reference({ ...ref, ...extra }));
    }
  }
  for (const ref of [
    { kind: "fishing-site", id: "Town" },
    { kind: "fishing-site", id: "|River" },
    { kind: "fishing-site", id: "Town|River|extra" },
    ...["00", "-1", "30", "1.0", "1 ", 1].map((id) => ({
      kind: "profession",
      id,
    })),
  ]) {
    assert.throws(() => M.reference(ref));
  }
});
test("native metadata ownership is deterministic and never selected by labels", () => {
  for (const [ref, expected] of [
    [{ kind: "item", id: "(O)source" }, "cooking"],
    [{ kind: "item", id: "(BC)13" }, "processing"],
    [{ kind: "item", id: "(W)1" }, "combat"],
    [{ kind: "plant", id: "499" }, "planting"],
    [{ kind: "building", id: "Mill" }, "processing"],
    [{ kind: "fishing-site", id: "Town|" }, "fish"],
    [{ kind: "profession", id: "24" }, "professions"],
  ]) {
    assert.equal(M.metadataOwnerOrder(ref)[0], expected);
    const entries = [
      "fish",
      "planting",
      "combat",
      "processing",
      "cooking",
      "professions",
    ].map((owner) => ({
      owner,
      item: {
        id: ref.id,
        name: owner,
        description: owner === "cooking" ? "" : "非空也不改变权威",
      },
    }));
    const before = JSON.stringify(entries);
    assert.equal(M.preferredItem(entries, ref).name, expected);
    assert.equal(M.preferredItem([...entries].reverse(), ref).name, expected);
    assert.equal(JSON.stringify(entries), before);
  }
  assert.equal(M.preferredItem([], { kind: "item", id: itemId }), null);
  assert.throws(() =>
    M.preferredItem([{ owner: "cooking", item: { id: "(O)other" } }], {
      kind: "item",
      id: itemId,
    }),
  );
  assert.throws(() => M.metadataOwnerOrder({ id: itemId }));
  assert.throws(() => M.metadataOwnerOrder({ kind: "unknown", id: "native" }));
});
test("full facets use authoritative selected-flavor metadata independent of provider order", () => {
  const cooking = facet();
  const fish = facet();
  cooking.item.name = "明确梨果汁";
  cooking.item.description = "已定位梨口味说明";
  fish.item.name = "Juice";
  fish.item.description = "";
  for (const values of [
    [owner("fish", fish), owner("cooking", cooking)],
    [owner("cooking", cooking), owner("fish", fish)],
  ]) {
    assert.deepEqual(M.combine({ id: itemId }, values).item, cooking.item);
  }
  const device = facet("13", [], null);
  device.item.name = "生产设备";
  const combat = facet("13", [], null);
  combat.item.name = "基础物件";
  assert.equal(
    M.combine({ kind: "processing-device", id: "13" }, [
      owner("combat", combat),
      owner("processing", device),
    ]).item.name,
    "生产设备",
  );
});
test("reject invalid identities and current-only variant structure", () => {
  for (const ref of [
    null,
    [],
    {},
    { id: "native-item" },
    { id: "中文显示名" },
    { id: "(O)" },
    { id: " (O)native-item" },
    { id: "(O)native\nitem" },
    { id: itemId, quality: 3 },
    { id: itemId, quality: "0" },
    { id: itemId, preserve: "native-pear" },
    { id: itemId, preserve: 0 },
    { id: itemId, preserve: "(O)" },
    { id: itemId, variantId: "" },
    { id: itemId, name: "旧别名" },
  ]) {
    assert.throws(() => M.reference(ref), undefined, JSON.stringify(ref));
  }
});
test("registered related entities have explicit native identities", () => {
  for (const kind of [
    "combat-monster",
    "combat-location",
    "combat-operation",
    "combat-skill",
    "animal",
    "processing-device",
  ]) {
    const ref = { kind, id: "native:entity-" + kind };
    assert.deepEqual(M.reference(ref), ref);
    assert(Object.isFrozen(M.reference(ref)));
    assert.deepEqual(
      M.combine(ref, [owner("combat", { status: "unavailable" })]).reference,
      ref,
    );
  }
});
test("native item descriptors resolve one explicit detail target without changing catalogue identity", () => {
  for (const id of ["13", "154", "native.same-name"]) {
    const native = { kind: "item", id: "(BC)" + id };
    const target = { kind: "processing-device", id };
    const descriptor = {
      status: "ready",
      nativeReference: native,
      detailReference: target,
    };
    for (const ref of [
      { id: native.id },
      { id: native.id, quality: 0 },
      { id: native.id, preserve: null },
      { id: native.id, quality: 0, preserve: null },
    ]) {
      assert.deepEqual(M.resolveReference(ref, descriptor), target);
      assert(Object.isFrozen(M.resolveReference(ref, descriptor)));
    }
    assert.deepEqual(descriptor.nativeReference, native);
  }
  for (const ref of [
    { id: "(BC)non-production" },
    { id: "(BC)Mill" },
    { id: "(O)13" },
  ]) {
    assert.deepEqual(M.resolveReference(ref, { status: "unavailable" }), ref);
  }
});
test("descriptor routing never erases explicit item variants", () => {
  const id = "(BC)13";
  const descriptor = {
    status: "ready",
    nativeReference: { kind: "item", id },
    detailReference: { kind: "processing-device", id: "13" },
  };
  for (const ref of [1, 2, 4]
    .map((quality) => ({ id, quality }))
    .concat([
      { id, preserve: "(O)native-source" },
      { id, variantId: "native-variant" },
      { id, quality: 0, preserve: null, variantId: "native-variant" },
    ])) {
    assert.deepEqual(M.resolveReference(ref, descriptor), ref);
  }
  const ordinary = { id: "(O)13", quality: 4, preserve: "(O)native-source" };
  assert.deepEqual(
    M.resolveReference(ordinary, {
      status: "ready",
      nativeReference: { kind: "item", id: ordinary.id },
      detailReference: { id: ordinary.id },
    }),
    ordinary,
  );
});
test("a known native descriptor may explicitly have no public detail bridge", () => {
  const ref = { id: "(BC)non-production", quality: 0, preserve: null };
  assert.deepEqual(
    M.resolveReference(ref, {
      status: "ready",
      nativeReference: { kind: "item", id: ref.id },
      detailReference: null,
    }),
    ref,
  );
  assert.throws(() =>
    M.resolveReference(ref, {
      status: "ready",
      nativeReference: { kind: "item", id: "(BC)other" },
      detailReference: null,
    }),
  );
});
test("descriptor routing rejects mismatched identities and undeclared targets", () => {
  const id = "(BC)13";
  const descriptor = {
    status: "ready",
    nativeReference: { kind: "item", id },
    detailReference: { kind: "processing-device", id: "13" },
  };
  for (const current of [
    null,
    { status: "unavailable", obsolete: true },
    { status: "unknown" },
    { ...descriptor, nativeReference: { kind: "item", id: "(BC)154" } },
    { ...descriptor, nativeReference: { kind: "item", id, label: "same" } },
    { ...descriptor, nativeReference: { kind: "building", id } },
    { ...descriptor, detailReference: { kind: "unknown", id: "13" } },
    {
      ...descriptor,
      detailReference: { kind: "processing-device", id: "13", quality: 0 },
    },
    { ...descriptor, detailReference: { id: "(O)13" } },
    { ...descriptor, detailReference: { id, quality: 0 } },
  ]) {
    assert.throws(() => M.resolveReference({ id }, current));
  }
  assert.throws(() =>
    M.resolveReference({ kind: "processing-device", id: "13" }, descriptor),
  );
});
test("related entities never accept item variants or undeclared kinds", () => {
  for (const ref of [
    { kind: "fish", id: "128" },
    { kind: "unregistered-animal", id: "Pig" },
    { kind: "item", id: itemId },
    { kind: "combat-item", id: itemId },
    { kind: "combat-monster", id: "" },
    { kind: "combat-location", id: " native" },
    { kind: "combat-operation", id: "native\nrule" },
    { kind: "combat-skill", id: 0 },
    ...[
      "combat-monster",
      "combat-location",
      "combat-operation",
      "combat-skill",
      "animal",
      "processing-device",
    ].flatMap((kind) => [
      { kind, id: "native", quality: 0 },
      { kind, id: "native", preserve: null },
      { kind, id: "native", variantId: "rule" },
    ]),
  ]) {
    assert.throws(() => M.reference(ref), undefined, JSON.stringify(ref));
  }
});
test("unknown entities are explicit unavailable", () =>
  assert.deepEqual(
    M.combine({ id: itemId }, [
      owner("combat", { status: "unavailable" }),
      owner("cooking", { status: "unavailable" }),
    ]),
    {
      status: "unavailable",
      reference: { id: itemId },
      item: null,
      variants: [],
      selectedVariantId: null,
      sections: [],
    },
  ));
test("content ownership is a required stable native field, including related entities", () => {
  for (const value of [undefined, null, "", " V", "原版", 0]) {
    const current = facet();
    if (value === undefined) {
      delete current.item.contentPack;
    } else {
      current.item.contentPack = value;
    }
    assert.throws(
      () => M.facet(current, itemId),
      /identity or content mismatch/,
    );
  }
  const current = facet("native-monster", [], null);
  current.item.contentPack = "SNS";
  assert.equal(
    M.combine({ kind: "combat-monster", id: "native-monster" }, [
      owner("combat", current),
    ]).item.contentPack,
    "SNS",
  );
});
test("same native item rejects conflicting owners regardless of labels or provider order", () => {
  const first = facet();
  const second = copy(first);
  first.item.contentPack = "AM";
  second.item.contentPack = "MC";
  first.item.sourceLabel = second.item.sourceLabel = "完全相同显示名";
  for (const pair of [
    [owner("cooking", first), owner("combat", second)],
    [owner("combat", second), owner("cooking", first)],
  ]) {
    assert.throws(
      () => M.combine({ id: itemId }, pair),
      /Conflicting native item content ownership/,
    );
  }
});
test("display labels never decide native ownership", () => {
  const first = facet();
  const second = copy(first);
  first.item.contentPack = second.item.contentPack = "AM";
  first.item.sourceLabel = "错误展示名";
  second.item.sourceLabel = "工匠设备";
  for (const pair of [
    [owner("cooking", first), owner("combat", second)],
    [owner("combat", second), owner("cooking", first)],
  ]) {
    assert.equal(M.combine({ id: itemId }, pair).item.contentPack, "AM");
  }
});
test("same displayed name never resolves another native ID", () => {
  assert.throws(() =>
    M.combine({ id: "(O)other" }, [owner("combat", facet())]),
  );
  const other = M.combine({ id: "(O)other" }, [
    owner("combat", facet("(O)other")),
  ]);
  assert.equal(other.item.id, "(O)other");
  assert.equal(other.item.name, "相同译名");
});
test("purchase summaries yield only to another owner real shop acquisition", () => {
  const planting = facet();
  planting.sections = [
    {
      id: "seed-growth",
      title: "生长事实",
      facts: [{ label: "成熟天数", value: 4 }],
    },
    {
      id: "seed-purchase",
      title: "任意标题",
      acquisitionStatus: "known",
      acquisitionSummaryKind: "purchase",
      paragraphs: ["购种概览"],
    },
  ];
  const source = facet();
  source.acquisitions = [
    {
      id: "native-offer",
      kind: "shop",
      label: "实际商店",
      cost: 20,
      quantity: 1,
      condition: "明确原生条件",
    },
  ];
  const combined = M.combine({ id: itemId }, [
    owner("planting", planting),
    owner("cooking", source),
  ]);
  assert(
    !combined.sections.some(
      (section) => section.id === "planting:seed-purchase",
    ),
  );
  assert(
    combined.sections.some((section) => section.id === "planting:seed-growth"),
  );
  for (const other of [
    facet(),
    { ...facet(), acquisitionStatus: "known" },
    {
      ...facet(),
      acquisitions: [{ ...source.acquisitions[0], kind: "machine" }],
    },
  ]) {
    assert(
      M.combine({ id: itemId }, [
        owner("planting", planting),
        owner("cooking", other),
      ]).sections.some((section) => section.id === "planting:seed-purchase"),
    );
  }
  const own = copy(planting);
  own.acquisitions = copy(source.acquisitions);
  assert(
    M.combine({ id: itemId }, [owner("planting", own)]).sections.some(
      (section) => section.id === "planting:seed-purchase",
    ),
  );
  assert.throws(() =>
    M.combine({ id: itemId }, [
      owner("planting", planting),
      owner("cooking", facet("(O)other")),
    ]),
  );
});
test("purchase summary metadata requires its unique enum and known coverage", () => {
  for (const [kind, status] of [
    ["purchase", "unknown"],
    ["purchase", undefined],
    ["crafting", "known"],
    [null, "known"],
  ]) {
    const value = facet();
    value.sections = [
      {
        id: "summary",
        title: "购种",
        acquisitionSummaryKind: kind,
        ...(status !== undefined ? { acquisitionStatus: status } : {}),
      },
    ];
    assert.throws(() => M.facet(value, itemId), /summary kind/);
  }
});
test("all provider relationships and complete candidates survive composition", () => {
  const inputs = [
    owner("cooking", facet(itemId, [v0], "quality:0", "recipe")),
    owner("combat", facet(itemId, [], null, "acquisition")),
    owner("fish", facet(itemId, [v0, v4, flavored], null, "pond")),
  ];
  const before = JSON.stringify(inputs);
  const result = M.combine({ id: itemId }, inputs);
  assert.equal(result.status, "ready");
  assert.deepEqual(
    new Set(result.variants.map((value) => value.id)),
    new Set(["quality:0", "quality:4", "flavor:pear"]),
  );
  assert.deepEqual(
    new Set(result.sections.map((value) => value.id)),
    new Set(["cooking:recipe", "combat:acquisition", "fish:pond"]),
  );
  assert(
    result.sections.every((value) => value.links[0].id === "(O)related-native"),
  );
  assert.equal(JSON.stringify(inputs), before);
});
test("provider owner identities cannot overwrite each other", () => {
  assert.throws(() =>
    M.combine({ id: itemId }, [
      owner("combat", facet()),
      owner("combat", facet()),
    ]),
  );
  assert.throws(() =>
    M.combine({ id: itemId }, [
      owner("combat", { status: "unavailable" }),
      owner("combat", { status: "unavailable" }),
    ]),
  );
  assert.throws(() =>
    M.combine({ id: itemId }, [owner("", { status: "unavailable" })]),
  );
});
test("same variant identity with conflicting semantics is rejected", () => {
  for (const conflict of [
    { ...v0, quality: 4 },
    { ...v0, preserve: "(O)native-pear" },
    { ...v0, label: "另一个当前译名" },
  ]) {
    assert.throws(() =>
      M.combine({ id: itemId }, [
        owner("cooking", facet()),
        owner("fish", facet(itemId, [conflict])),
      ]),
    );
  }
});
test("invalid provider variants and selection are rejected", () => {
  for (const variants of [
    [v0, v0],
    [{ ...v0, id: "" }],
    [{ ...v0, quality: 3 }],
    [{ ...v0, preserve: "native-pear" }],
  ]) {
    assert.throws(() =>
      M.combine({ id: itemId }, [owner("combat", facet(itemId, variants))]),
    );
  }
  assert.throws(() =>
    M.combine({ id: itemId }, [
      owner("combat", facet(itemId, [v0], "missing-variant")),
    ]),
  );
});
test("explicit unmatched variants preserve base facts without selecting another", () => {
  for (const reference of [
    { id: itemId, variantId: "not-recorded" },
    { id: itemId, quality: 2 },
    { id: itemId, preserve: "(O)different-flavor" },
  ]) {
    const result = M.combine(reference, [
      owner("cooking", facet(itemId, [v0, v4, flavored])),
    ]);
    assert.equal(result.status, "ready");
    assert.equal(result.item.id, itemId);
    assert.equal(result.selectedVariantId, null);
    assert.equal(result.variants.length, 3);
  }
});
test("explicit matched variant chooses its own identity", () => {
  for (const ref of [
    { id: itemId, variantId: "quality:4" },
    { id: itemId, quality: 4 },
    { id: itemId, quality: 0, preserve: "(O)native-pear" },
  ]) {
    const result = M.combine(ref, [
      owner("cooking", facet(itemId, [v0, v4, flavored], null)),
    ]);
    assert.equal(
      result.selectedVariantId,
      ref.preserve ? "flavor:pear" : "quality:4",
    );
  }
});
test("explicit attributes cannot disagree with selected variant ID", () => {
  const result = M.combine({ id: itemId, variantId: "quality:4", quality: 0 }, [
    owner("combat", facet(itemId, [v0, v4])),
  ]);
  assert.equal(result.selectedVariantId, null);
});
test("sections retain native values and reject damaged current payload", () => {
  for (const value of [
    {
      ...facet(),
      sections: [
        { id: "dup", title: "a" },
        { id: "dup", title: "b" },
      ],
    },
    {
      ...facet(),
      sections: [
        { id: "rows", title: "行", rows: { columns: ["a"], values: [[1, 2]] } },
      ],
    },
    { ...facet(), item: { ...facet().item, id: "(O)wrong" } },
  ]) {
    assert.throws(() => M.combine({ id: itemId }, [owner("combat", value)]));
  }
  assert.equal(
    M.combine({ id: itemId }, [owner("combat", facet())]).sections[0].facts[0]
      .value,
    0,
  );
});
test("same physical item state enriches other providers and has one native candidate", () => {
  const generic = {
    id: JSON.stringify(["item-variant", itemId, 0, null]),
    label: "普通",
    flavorLabel: "原味",
    quality: 0,
    preserve: null,
  };
  const native = {
    id: "native-cooking-rule:0",
    label: "原生普通变体",
    flavorLabel: "原味",
    quality: 0,
    preserve: null,
  };
  const facets = [
    owner("cooking", facet(itemId, [native], native.id, "consumption")),
    owner("animals", facet(itemId, [generic], generic.id, "production")),
  ];
  const reference = { id: itemId, variantId: generic.id };
  const before = JSON.stringify(facets);
  const projected = M.providerReference(reference, facets, "cooking");
  assert.deepEqual(projected, { id: itemId, quality: 0, preserve: null });
  assert.deepEqual(
    M.providerReference(reference, facets, "animals"),
    reference,
    "The owning provider keeps its native variant reference",
  );
  const result = M.combine(reference, facets);
  assert.deepEqual(result.variants, [native]);
  assert.equal(result.selectedVariantId, native.id);
  assert.equal(result.sections.length, 2);
  assert.equal(
    JSON.stringify(facets),
    before,
    "Projection and composition do not mutate provider facts",
  );
});
test("explicit conflicts are not projected and distinct native rules are never collapsed", () => {
  const generic = {
    id: JSON.stringify(["item-variant", itemId, 0, null]),
    label: "普通",
    flavorLabel: "原味",
    quality: 0,
    preserve: null,
  };
  const nativeA = {
    id: "native-rule:A",
    label: "规则A",
    flavorLabel: "原味",
    quality: 0,
    preserve: null,
  };
  const nativeB = {
    id: "native-rule:B",
    label: "规则B",
    flavorLabel: "原味",
    quality: 0,
    preserve: null,
  };
  const facets = [
    owner("cooking", facet(itemId, [nativeA, nativeB], nativeA.id)),
    owner("animals", facet(itemId, [generic], generic.id)),
  ];
  const reference = { id: itemId, variantId: generic.id, quality: 4 };
  assert.deepEqual(
    M.providerReference(reference, facets, "cooking"),
    reference,
    "An incompatible explicit quality must not be silently replaced from the variant",
  );
  assert.equal(M.combine(reference, facets).selectedVariantId, null);
  assert.deepEqual(
    new Set(
      M.combine({ id: itemId }, facets).variants.map((value) => value.id),
    ),
    new Set([nativeA.id, nativeB.id, generic.id]),
    "Multiple distinct native rule IDs cannot be merged because quality and flavor happen to match",
  );
  const missing = { id: itemId, variantId: "unrecorded-rule" };
  assert.deepEqual(M.providerReference(missing, facets, "cooking"), missing);
});
test("explicit acquisition coverage suppresses only redundant unknown placeholders", () => {
  const known = facet();
  const missing = facet();
  const other = facet();
  known.sections[0].acquisitionStatus = "known";
  missing.sections[0].acquisitionStatus = "unknown";
  other.sections[0].acquisitionStatus = "unknown";
  const inputs = [
    owner("cooking", known),
    owner("combat", missing),
    owner("planting", other),
  ];
  const before = JSON.stringify(inputs);
  const result = M.combine({ id: itemId }, inputs);
  assert.deepEqual(
    result.sections.map((section) => section.owner),
    ["cooking"],
  );
  assert.equal(JSON.stringify(inputs), before);
  const unknown = M.combine({ id: itemId }, inputs.slice(1));
  assert.equal(unknown.sections.length, 1);
  assert.equal(unknown.sections[0].acquisitionStatus, "unknown");
  const ordinary = facet();
  assert.equal(
    M.combine({ id: itemId }, [
      owner("cooking", ordinary),
      owner("combat", missing),
    ]).sections.length,
    2,
    "Unannotated metadata is not a known acquisition",
  );
  for (const value of [null, "placeholder", "", 1]) {
    const invalid = facet();
    invalid.sections[0].acquisitionStatus = value;
    assert.throws(() => M.facet(invalid, itemId), /acquisition status/);
  }
});
test("retired section acquisition identity shapes are rejected without fallback", () => {
  for (const key of ["acquisitionIdentity", "acquisitionIdentities"]) {
    for (const value of [
      null,
      {},
      [],
      { kind: "shop", shopId: "native-shop", offerId: "native-offer" },
      [{ kind: "shop", shopId: "native-shop", offerId: "native-offer" }],
    ]) {
      const invalid = facet();
      invalid.sections[0][key] = value;
      assert.throws(
        () => M.facet(invalid, itemId),
        /Retired section acquisition identities/,
      );
      assert.throws(
        () => M.combine({ id: itemId }, [owner("combat", invalid)]),
        /Retired section acquisition identities/,
      );
    }
  }
});
test("known acquisition coverage survives deliberately omitted detail tables", () => {
  const known = facet();
  known.sections = [];
  known.acquisitionStatus = "known";
  const unknown = facet();
  unknown.sections[0].acquisitionStatus = "unknown";
  assert.equal(
    M.combine({ id: itemId }, [
      owner("combat", known),
      owner("cooking", unknown),
    ]).sections.length,
    0,
  );
  for (const status of [null, "", 1]) {
    assert.throws(
      () => M.facet({ ...known, acquisitionStatus: status }, itemId),
      /acquisition coverage/,
    );
  }
});
test("flavor catalogue groups legal qualities by native preserve without using labels as identities", () => {
  const sameName = "完全相同显示名";
  const values = [
    {
      ...variant("pear0", 0, "(O)pear"),
      label: sameName,
      flavorLabel: sameName,
    },
    {
      ...variant("pear2", 2, "(O)pear"),
      label: sameName,
      flavorLabel: sameName,
    },
    {
      ...variant("apple0", 0, "(O)apple"),
      label: sameName,
      flavorLabel: sameName,
    },
  ];
  const result = M.combine({ id: itemId, variantId: "pear2" }, [
    owner("cooking", facet(itemId, values, "pear0")),
  ]);
  assert.equal(result.flavors.length, 2);
  assert.deepEqual(result.flavors[0].variantIds, ["pear0", "pear2"]);
  assert.equal(result.flavors[0].preserve, "(O)pear");
  assert.notEqual(result.flavors[0].id, result.flavors[1].id);
  assert.equal(result.selectedFlavorId, result.flavors[0].id);
  assert.equal(result.selectedVariantId, "pear2");
  assert.equal(result.variants.length, 3);
});
test("a user flavor choice preserves its legal quality then uses normal only if necessary", () => {
  const values = [
    variant("pear0", 0, "(O)pear"),
    variant("pear2", 2, "(O)pear"),
    variant("apple0", 0, "(O)apple"),
    variant("peach2", 2, "(O)peach"),
  ];
  const result = M.combine({ id: itemId, variantId: "pear2" }, [
    owner("cooking", facet(itemId, values, "pear0")),
  ]);
  const choose = (p) => result.flavors.find((f) => f.preserve === p).id;
  assert.deepEqual(M.flavorReference(result, choose("(O)peach")), {
    id: itemId,
    variantId: "peach2",
  });
  assert.deepEqual(M.flavorReference(result, choose("(O)apple")), {
    id: itemId,
    variantId: "apple0",
  });
  assert.throws(() => M.flavorReference(result, "unknown-flavor"));
  const missing = M.combine({ id: itemId, quality: 4, preserve: "(O)pear" }, [
    owner("cooking", facet(itemId, values, "pear0")),
  ]);
  assert.equal(missing.selectedFlavorId, null);
  assert.equal(
    missing.selectedVariantId,
    null,
    "Only an explicit user choice may use a different quality",
  );
});
test(
  "current acquisition identities suppress exact shop mirrors and " +
    "preserve independent offers and conditions",
  () => {
    const entry = (id, offers, condition) => ({
      id,
      kind: "shop",
      label: "same translated label",
      cost: "100 g",
      quantity: 1,
      condition,
      identities: offers.map((offerId) => ({
        kind: "shop",
        shopId: "native-shop",
        offerId,
      })),
    });
    const cooking = facet();
    const combat = facet();
    cooking.acquisitions = [
      entry("grouped", ["offer1", "offer2"], "first actual condition"),
      entry("independent-condition", ["offer1"], "second actual condition"),
    ];
    combat.acquisitions = [
      entry("mirror", ["offer2"], "same native offer"),
      entry("independent", ["offer3"], "independent offer"),
    ];
    const before = JSON.stringify([cooking, combat]);
    const result = M.combine({ id: itemId }, [
      owner("cooking", cooking),
      owner("combat", combat),
    ]);
    assert.deepEqual(
      result.acquisitions.map((row) => row.id),
      ["grouped", "independent-condition", "independent"],
    );
    assert.equal(
      M.combine({ id: itemId }, [owner("combat", combat)]).acquisitions.length,
      2,
    );
    assert.equal(JSON.stringify([cooking, combat]), before);
    for (const identities of [
      {},
      [{ kind: "shop", shopId: "native-shop", offerId: null }],
      [{ kind: "shop", shopId: "", offerId: "offer1" }],
    ]) {
      assert.throws(() =>
        M.facet(
          {
            ...cooking,
            acquisitions: [{ ...cooking.acquisitions[0], identities }],
          },
          itemId,
        ),
      );
    }
    const missing = copy(cooking);
    delete missing.variants[0].flavorLabel;
    assert.throws(
      () => M.facet(missing, itemId),
      "New variants require an explicit native flavor label",
    );
  },
);
test("typed acquisition records preserve distinct native sources and prefer the complete animal provider", () => {
  const animalId = JSON.stringify(["animal-source", "Cow", itemId]);
  const entry = (id, kind, label) => ({
    id,
    kind,
    label,
    cost: "",
    quantity: "1份",
    condition: "明确条件",
  });
  const cook = facet();
  const animal = facet();
  const fish = facet();
  cook.acquisitions = [
    entry(animalId, "animal", "同名"),
    entry("shop-rule", "shop", "同名"),
  ];
  animal.acquisitions = [
    { ...entry(animalId, "animal", "同名"), condition: "完整豪华产物条件" },
  ];
  fish.acquisitions = [
    { ...entry("pond-rule", "pond", "某鱼鱼塘"), reference: { id: "(O)fish" } },
  ];
  const result = M.combine({ id: itemId }, [
    owner("cooking", cook),
    owner("animals", animal),
    owner("fish", fish),
  ]);
  assert.equal(result.acquisitions.length, 3);
  assert.equal(
    result.acquisitions.find((row) => row.kind === "animal").condition,
    "完整豪华产物条件",
  );
  assert.equal(
    result.acquisitions.find((row) => row.kind === "pond").reference.id,
    "(O)fish",
  );
  const unknown = facet();
  unknown.sections[0].acquisitionStatus = "unknown";
  assert(
    !M.combine({ id: itemId }, [
      owner("fish", fish),
      owner("combat", unknown),
    ]).sections.some((row) => row.owner === "combat"),
  );
  for (const bad of [
    null,
    {},
    [{ ...entry("bad", "pond", "x"), reference: { id: "raw-not-qualified" } }],
    [entry("same", "pond", "x"), entry("same", "pond", "y")],
  ]) {
    assert.throws(() => M.facet({ ...cook, acquisitions: bad }, itemId));
  }
});
test("structured shop mirrors do not remove a different offer at the same shop", () => {
  const e = (id) => ({
    id,
    kind: "shop",
    label: "相同中文名",
    cost: "1个明确代币",
    quantity: "库存1份",
    condition: "",
    identities: [{ kind: "shop", shopId: "shop", offerId: id }],
  });
  const c = facet();
  const b = facet();
  c.acquisitions = [e("a")];
  b.acquisitions = [e("a"), e("b")];
  const result = M.combine({ id: itemId }, [
    owner("cooking", c),
    owner("combat", b),
  ]);
  assert.deepEqual(
    result.acquisitions.map((row) => row.id),
    ["a", "b"],
  );
  assert.equal(result.acquisitions[1].cost, "1个明确代币");
});
test("typed acquisition references keep native animal/device/material identity", () => {
  const value = facet();
  value.acquisitions = [
    {
      id: "source",
      kind: "animal",
      label: "相同名称",
      cost: "原始成本说明",
      quantity: "",
      condition: "",
      reference: { kind: "animal", id: "native-animal" },
      links: [
        { kind: "item", id: "(O)native-material", label: "相同名称" },
        { kind: "processing-device", id: "(BC)native-machine", label: "设备" },
      ],
    },
  ];
  assert.equal(
    M.combine({ id: itemId }, [owner("animals", value)]).acquisitions[0]
      .reference.id,
    "native-animal",
  );
  for (const link of [
    { kind: "unknown", id: "native", label: "坏引用" },
    { kind: "item", id: "unqualified", label: "坏引用" },
    {
      kind: "item",
      id: "(O)native",
      label: "坏引用",
      reference: { id: "(O)native", quality: 3 },
    },
  ]) {
    const invalid = copy(value);
    invalid.acquisitions[0].links = [link];
    assert.throws(() => M.facet(invalid, itemId));
  }
});
test("detail cells retain native references and primitive values", () => {
  for (const value of [0, false, null, "原说明", 1.2345]) {
    assert.strictEqual(M.cell(value), value);
  }
  const ref = { id: "(O)858", quality: 0, preserve: null };
  const value = {
    type: "inline",
    tokens: [
      "100 × ",
      { type: "link", label: "齐钻", reference: ref },
      "；普通品质",
    ],
  };
  assert.equal(M.cellText(value), "100 × 齐钻；普通品质");
  assert.deepEqual(M.cell(value).tokens[1].reference, ref);
  const current = facet();
  current.sections = [
    {
      id: "material",
      title: "材料",
      paragraphs: [value],
      facts: [{ label: "费用", value }],
      rows: { columns: ["材料"], values: [[value]] },
    },
  ];
  current.acquisitions = [
    {
      id: "offer",
      kind: "shop",
      label: "商店",
      cost: value,
      quantity: 0,
      condition: false,
    },
  ];
  assert.equal(
    M.combine({ id: itemId }, [owner("cooking", current)]).acquisitions[0].cost,
    value,
  );
});
test("inline cell validation rejects malformed or guessed references and legacy acquisition aliases", () => {
  for (const value of [
    undefined,
    NaN,
    Infinity,
    [],
    {},
    { type: "inline", tokens: [] },
    { type: "inline", tokens: [{ type: "html", html: "<b>material</b>" }] },
    {
      type: "inline",
      tokens: [{ type: "link", label: "猜测物品", reference: { id: "raw" } }],
    },
    {
      type: "inline",
      tokens: [
        {
          type: "link",
          label: "错误品质",
          reference: { id: "(O)858", quality: 3 },
        },
      ],
    },
    { type: "inline", tokens: [{ type: "inline", tokens: ["嵌套"] }] },
  ]) {
    assert.throws(() => M.cell(value));
  }
  const current = facet();
  current.acquisitions = [
    {
      id: "old",
      kind: "shop",
      label: "商店",
      costText: "old",
      quantityText: "",
      conditionText: "",
    },
  ];
  assert.throws(() => M.facet(current, itemId));
  current.acquisitions = [
    {
      id: "mixed",
      kind: "shop",
      label: "商店",
      cost: "",
      quantity: "",
      condition: "",
      costText: "old",
    },
  ];
  assert.throws(() => M.facet(current, itemId));
});
test("same labels never collapse different IDs or exact flavor references within a row", () => {
  const refs = [
    { id: "(O)first" },
    { id: "(O)second" },
    { id: "(O)flavored", quality: 0, preserve: "(O)fruitA" },
    { id: "(O)flavored", quality: 0, preserve: "(O)fruitB" },
  ];
  const value = {
    type: "inline",
    tokens: refs.flatMap((reference, index) => [
      ...(index ? ["／"] : []),
      { type: "link", label: "同名材料", reference },
    ]),
  };
  const current = facet();
  current.sections = [
    {
      id: "separate-slots",
      title: "不同规则槽位",
      rows: { columns: ["第一槽", "第二槽"], values: [[value, value]] },
    },
  ];
  const before = JSON.stringify(current);
  const result = M.combine({ id: itemId }, [owner("combat", current)]);
  assert.equal(M.cellText(value), "同名材料／同名材料／同名材料／同名材料");
  assert.deepEqual(
    result.sections[0].rows.values[0][1].tokens
      .filter((token) => typeof token === "object")
      .map((token) => token.reference),
    refs,
  );
  assert.equal(JSON.stringify(current), before);
});
test("local preview is strict, independent and composes section controls", () => {
  const value = M.preview();
  const before = JSON.stringify(value);
  const agri = {
    id: "profession:5",
    kind: "profession",
    professionId: "5",
    label: "农业学家",
    checked: false,
  };
  const event = {
    id: "event:susan",
    kind: "event",
    eventId: "susan",
    label: "酒价奖励",
    checked: false,
  };
  const choice = {
    id: "preview:growthFertilizerId",
    kind: "choice",
    previewKey: "growthFertilizerId",
    label: "肥料",
    value: "none",
    options: [
      { id: "none", label: "无" },
      { id: "465", label: "生长激素" },
    ],
  };
  let selected = M.selectPreview(value, agri, true);
  selected = M.selectPreview(selected, event, true);
  selected = M.selectPreview(selected, choice, "465");
  assert.equal(JSON.stringify(value), before);
  assert.equal(selected.agriculturist, true);
  assert.equal(selected.events.susan, true);
  assert.equal(selected.growthFertilizerId, "465");
  for (const invalid of [
    {},
    { growthFertilizerId: "none" },
    { ...value, extra: true },
    { ...value, growthFertilizerId: "unknown" },
    { ...value, events: { unknown: true } },
    { ...value, agriculturist: 1 },
  ]) {
    assert.throws(() => M.preview(invalid));
  }
  assert.throws(() => M.selectPreview(value, choice, "918"));
  const a = facet();
  const b = facet();
  a.sections[0].controls = [agri, event];
  b.sections[0].controls = [agri, choice];
  const combined = M.combine({ id: itemId }, [
    owner("cooking", a),
    owner("planting", b),
  ]);
  assert(!Object.hasOwn(combined, "controls"));
  assert.deepEqual(
    combined.sections.map((section) => [
      section.id,
      section.controls.map((control) => control.id),
    ]),
    [
      ["cooking:facts", ["profession:5", "event:susan"]],
      ["planting:facts", ["profession:5", "preview:growthFertilizerId"]],
    ],
  );
  b.sections[0].controls = [{ ...agri, checked: true }];
  assert.throws(
    () =>
      M.combine({ id: itemId }, [owner("cooking", a), owner("planting", b)]),
    /control/i,
  );
});
test("detail preview defaults are exact and reject retired or partial structures", () => {
  const expected = {
    growthFertilizerId: "none",
    agriculturist: null,
    events: {},
    susanCrafting: false,
    sveBalancedCrafting: false,
    paddyWatered: false,
  };
  assert.deepEqual(M.preview(), expected);
  const first = M.preview();
  const second = M.preview();
  first.events.susan = true;
  assert.deepEqual(
    second,
    expected,
    "New detail sessions never share event state",
  );
  for (const invalid of [
    null,
    [],
    { ...expected, schemaVersion: 1 },
    { ...expected, conditions: {} },
    { ...expected, growthFertilizerId: 0 },
    { ...expected, susanCrafting: 1 },
    { ...expected, sveBalancedCrafting: null },
    { ...expected, capturedBalancedCrafting: false },
    { ...expected, configurationApplicable: true },
  ]) {
    assert.throws(() => M.preview(invalid), /explicit detail preview/);
  }
  for (const key of Object.keys(expected)) {
    const invalid = copy(expected);
    delete invalid[key];
    assert.throws(() => M.preview(invalid), /explicit detail preview/);
  }
  const source = { ...expected, events: { susan: false } };
  assert.deepEqual(M.preview(source).events, { susan: false });
  assert.notStrictEqual(M.preview(source).events, source.events);
});
test("local event preview preserves every legal false value and Morgan implication", () => {
  const defaults = M.preview();
  const event = (id) => ({
    id: "event:" + id,
    kind: "event",
    eventId: id,
    label: "已证事件",
    checked: false,
  });
  const ids = [
    "bearKnowledge",
    "susan",
    "rivera",
    "artifactGuide",
    "goldenCracker",
    "morganAnimalGoods",
    "morganAnimalGoodsCurrent",
    "marnieCheese",
  ];
  for (const id of ids) {
    const checked = M.selectPreview(defaults, event(id), true);
    assert.equal(checked.events[id], true);
    const cleared = M.selectPreview(checked, event(id), false);
    assert.equal(cleared.events[id], false);
  }
  assert.throws(() =>
    M.preview({ ...defaults, events: { morganAnimalGoodsCurrent: true } }),
  );
  assert.throws(() =>
    M.preview({
      ...defaults,
      events: { morganAnimalGoodsCurrent: true, morganAnimalGoods: false },
    }),
  );
  const current = M.selectPreview(
    defaults,
    event("morganAnimalGoodsCurrent"),
    true,
  );
  assert.deepEqual(current.events, {
    morganAnimalGoodsCurrent: true,
    morganAnimalGoods: true,
  });
  assert.deepEqual(
    M.selectPreview(current, event("morganAnimalGoods"), false).events,
    { morganAnimalGoodsCurrent: false, morganAnimalGoods: false },
  );
  assert.deepEqual(
    M.selectPreview(current, event("morganAnimalGoodsCurrent"), false).events,
    { morganAnimalGoodsCurrent: false, morganAnimalGoods: true },
  );
  for (const events of [
    { susan: 1 },
    { marnieCheese: null },
    { morganAnimalGoodsCurrent: false, oldMorgan: true },
    [],
  ]) {
    assert.throws(() => M.preview({ ...defaults, events }));
  }
  assert.deepEqual(defaults, M.preview());
});
test("mechanism selections are independent local booleans and preserve every other preview field", () => {
  const original = {
    ...M.preview(),
    growthFertilizerId: "918",
    agriculturist: false,
    events: { marnieCheese: true },
  };
  const before = copy(original);
  const mechanism = (key) => ({
    id: "preview:" + key,
    kind: "mechanism",
    previewKey: key,
    label: "独立机制",
    checked: false,
  });
  for (const key of ["susanCrafting", "sveBalancedCrafting"]) {
    const checked = M.selectPreview(original, mechanism(key), true);
    assert.deepEqual(checked, { ...original, [key]: true });
    assert.deepEqual(M.selectPreview(checked, mechanism(key), false), original);
    for (const bad of [0, 1, "true", null]) {
      assert.throws(() => M.selectPreview(original, mechanism(key), bad));
    }
  }
  assert.deepEqual(original, before);
  for (const bad of [
    { ...mechanism("susanCrafting"), id: "preview:sveBalancedCrafting" },
    mechanism("capturedBalancedCrafting"),
    { ...mechanism("susanCrafting"), checked: 1 },
  ]) {
    assert.throws(() => M.control(bad));
  }
  assert.throws(() =>
    M.selectPreview(
      original,
      {
        id: "profession:5",
        kind: "profession",
        professionId: "5",
        label: "农业学家",
        checked: false,
      },
      null,
    ),
  );
});
test("section controls cannot duplicate locally or disagree across sections and providers", () => {
  const control = {
    id: "event:susan",
    kind: "event",
    eventId: "susan",
    label: "苏珊奖励",
    checked: false,
  };
  const a = facet();
  const b = facet();
  a.sections[0].controls = [control];
  b.sections[0].controls = [copy(control)];
  const result = M.combine({ id: itemId }, [
    owner("cooking", a),
    owner("planting", b),
  ]);
  assert.equal(
    result.sections.filter((section) => section.controls?.length).length,
    2,
  );
  assert.throws(
    () =>
      M.facet(
        {
          ...a,
          sections: [{ ...a.sections[0], controls: [control, copy(control)] }],
        },
        itemId,
      ),
    /control/i,
  );
  for (const change of [{ checked: true }, { label: "相反作用" }]) {
    const other = {
      ...b,
      sections: [{ ...b.sections[0], controls: [{ ...control, ...change }] }],
    };
    assert.throws(
      () =>
        M.combine({ id: itemId }, [
          owner("cooking", a),
          owner("planting", other),
        ]),
      /control/i,
    );
    const inOneFacet = {
      ...a,
      sections: [
        a.sections[0],
        { ...other.sections[0], id: "second-native-rule" },
      ],
    };
    assert.throws(
      () => M.combine({ id: itemId }, [owner("planting", inOneFacet)]),
      /control/i,
    );
  }
  for (const bad of [
    { ...control, eventId: "old-event" },
    { ...control, id: "event:rivera" },
    { ...control, checked: null },
  ]) {
    assert.throws(() => M.control(bad));
  }
});
test("each control kind rejects descriptions, extra or missing keys without old aliases", () => {
  const base = { label: "独立条件" };
  const values = [
    {
      ...base,
      id: "event:susan",
      kind: "event",
      eventId: "susan",
      checked: false,
    },
    {
      ...base,
      id: "profession:5",
      kind: "profession",
      professionId: "5",
      checked: false,
    },
    {
      ...base,
      id: "preview:susanCrafting",
      kind: "mechanism",
      previewKey: "susanCrafting",
      checked: false,
    },
    {
      ...base,
      id: "preview:growthFertilizerId",
      kind: "choice",
      previewKey: "growthFertilizerId",
      value: "none",
      options: [{ id: "none", label: "无" }],
    },
  ];
  for (const value of values) {
    assert.deepEqual(M.control(value), value);
    for (const field of [
      "description",
      "disabled",
      "capturedBalancedCrafting",
      "configurationApplicable",
      "oldChecked",
    ]) {
      assert.throws(() => M.control({ ...value, [field]: false }), /control/i);
    }
    for (const description of ["", null, "仅用于详情试算"]) {
      assert.throws(() => M.control({ ...value, description }), /control/i);
    }
    for (const key of Object.keys(value)) {
      const bad = copy(value);
      delete bad[key];
      assert.throws(() => M.control(bad));
    }
  }
  const choice = values[3];
  assert.throws(() =>
    M.control({
      ...choice,
      options: [{ ...choice.options[0], oldId: "none" }],
    }),
  );
  assert.throws(() => M.control({ ...choice, options: [{ id: "none" }] }));
  const first = facet();
  const second = facet();
  first.sections[0].controls = [choice];
  second.sections[0].controls = [
    Object.fromEntries(
      Object.entries({
        ...choice,
        options: [{ label: "无", id: "none" }],
      }).reverse(),
    ),
  ];
  const before = JSON.stringify([first, second]);
  assert.equal(
    M.combine({ id: itemId }, [
      owner("cooking", first),
      owner("planting", second),
    ]).sections.flatMap((section) => section.controls || []).length,
    2,
    "Field insertion order is not control semantics, while each native section retains its own placement",
  );
  assert.equal(JSON.stringify([first, second]), before);
});
test("explicit scene appearance replaces only generic unknown acquisition placeholders", () => {
  const scene = facet();
  const other = facet();
  scene.sections = [
    {
      id: "scene-object-appearance",
      title: "出现方式",
      acquisitionStatus: "unknown",
      paragraphs: ["具体出现位置尚未核实"],
    },
  ];
  other.sections = [
    {
      id: "unknown-source",
      title: "获取方式",
      acquisitionStatus: "unknown",
      paragraphs: ["获取资料未收录"],
    },
    {
      id: "real-source",
      title: "真实已收录渠道",
      acquisitionStatus: "known",
      paragraphs: ["明确渠道"],
    },
  ];
  for (const inputs of [
    [owner("cooking", scene), owner("combat", other)],
    [owner("combat", other), owner("cooking", scene)],
  ]) {
    const result = M.combine({ id: itemId }, inputs);
    assert(
      result.sections.some((section) => section.id === "combat:real-source"),
    );
    assert(
      !result.sections.some(
        (section) => section.id === "combat:unknown-source",
      ),
    );
    assert.equal(
      result.sections.find(
        (section) => section.id === "cooking:scene-object-appearance",
      ).acquisitionStatus,
      "unknown",
    );
  }
  other.sections = other.sections.filter(
    (section) => section.acquisitionStatus === "unknown",
  );
  for (const inputs of [
    [owner("cooking", scene), owner("combat", other)],
    [owner("combat", other), owner("cooking", scene)],
  ]) {
    assert.deepEqual(
      M.combine({ id: itemId }, inputs).sections.map((section) => section.id),
      ["cooking:scene-object-appearance"],
    );
  }
});
test("facet8 rejects all retired top-level control shapes and retains section identity", () => {
  const control = {
    id: "event:susan",
    kind: "event",
    eventId: "susan",
    label: "苏珊奖励",
    checked: false,
  };
  for (const controls of [[], null, [control], {}]) {
    assert.throws(() => M.facet({ ...facet(), controls }, itemId), /control/i);
  }
  for (const controls of [
    null,
    {},
    [null],
    [{ ...control, description: "" }],
  ]) {
    assert.throws(
      () =>
        M.facet(
          { ...facet(), sections: [{ id: "effect", title: "售价", controls }] },
          itemId,
        ),
      /control/i,
    );
  }
  const value = facet();
  value.sections = [
    {
      id: "native-normal",
      title: "同名来源",
      controls: [control],
      facts: [{ label: "成熟（天）", value: 24 }],
    },
    {
      id: "native-early",
      title: "同名来源",
      controls: [copy(control)],
      facts: [{ label: "成熟（天）", value: 1 }],
    },
  ];
  const before = JSON.stringify(value);
  const combined = M.combine({ id: itemId }, [owner("planting", value)]);
  assert.deepEqual(
    combined.sections.map((section) => [
      section.id,
      section.controls[0].id,
      section.facts[0].value,
    ]),
    [
      ["planting:native-normal", "event:susan", 24],
      ["planting:native-early", "event:susan", 1],
    ],
  );
  assert(!Object.hasOwn(combined, "controls"));
  assert.equal(JSON.stringify(value), before);
});
test("first implicit flavor is deterministic and never replaces an explicit invalid choice", () => {
  const generic = variant(
    JSON.stringify(["item-variant", itemId, 0, "(O)native-a"]),
    0,
    "(O)native-a",
  );
  const specific = variant("native.variant.a", 0, "(O)native-a");
  const second = variant("native.variant.b", 0, "(O)native-b");
  const values = [
    owner("cooking", facet(itemId, [second, specific], null)),
    owner("fish", facet(itemId, [generic], null)),
  ];
  for (const order of [values, [...values].reverse()]) {
    assert.deepEqual(M.initialReference({ id: itemId }, order), {
      id: itemId,
      variantId: specific.id,
    });
  }
  for (const explicit of [
    { id: itemId, variantId: "missing" },
    { id: itemId, preserve: "(O)missing" },
    { id: itemId, quality: 4 },
  ]) {
    assert.deepEqual(M.initialReference(explicit, values), explicit);
  }
  const plain = variant("plain", 0);
  assert.deepEqual(
    M.initialReference({ id: itemId }, [
      owner("cooking", facet(itemId, [second, plain], null)),
    ]),
    { id: itemId, variantId: "plain" },
  );
  assert.deepEqual(
    M.initialReference({ id: itemId }, [
      owner("cooking", facet(itemId, [], null)),
    ]),
    { id: itemId },
  );
});
test("paddy preview requires a current boolean and uses its local mechanism control", () => {
  const input = M.preview();
  const control = {
    id: "preview:paddyWatered",
    kind: "mechanism",
    previewKey: "paddyWatered",
    label: "邻近水域",
    checked: false,
  };
  assert.equal(M.selectPreview(input, control, true).paddyWatered, true);
  assert.equal(input.paddyWatered, false);
  assert.throws(() => M.preview({ ...input, paddyWatered: 1 }));
  const prior = { ...input };
  delete prior.paddyWatered;
  assert.throws(() => M.preview(prior));
});
test("base valuation and native recipes have one explicit authority without removing own effects", () => {
  const cooking = facet();
  cooking.sections = [
    {
      id: "item-base-sale-price",
      title: "值",
      facts: [{ label: "基础售价", value: 2 }],
    },
    {
      id: "item-use:rule",
      title: "作用",
      facts: [{ label: "明确作用", value: true }],
    },
    {
      id: "item-crafting:recipe",
      nativeRecipeId: "native.recipe",
      title: "配方",
    },
  ];
  const fish = facet();
  fish.sections = [
    {
      id: "fish-prices",
      title: "售价",
      rows: { columns: ["数值"], values: [[3]] },
    },
  ];
  const combat = facet();
  combat.sections = [
    { id: "recipe", nativeRecipeId: "native.recipe", title: "配方" },
  ];
  const result = M.combine({ id: itemId }, [
    owner("cooking", cooking),
    owner("fish", fish),
    owner("combat", combat),
  ]);
  assert.deepEqual(
    result.sections.map((value) => value.id),
    ["cooking:item-use:rule", "fish:fish-prices", "combat:recipe"],
  );
  assert.equal(
    M.combine({ id: itemId }, [owner("cooking", cooking)]).sections.length,
    3,
  );
});
test("new section semantics reject guessed price identities and malformed column declarations", () => {
  const current = facet();
  current.sections = [
    {
      id: "own-materials",
      title: "材料",
      nativeRecipeId: "native.recipe",
      priceItemIds: [itemId],
      rows: {
        columns: ["名称", "数量"],
        columnKinds: ["text", "number"],
        values: [["同名", 2]],
      },
    },
  ];
  assert.equal(M.facet(current, itemId), current);
  for (const mutate of [
    (value) => (value.sections[0].nativeRecipeId = null),
    (value) => (value.sections[0].priceItemIds = ["中文名"]),
    (value) => (value.sections[0].priceItemIds = [itemId, itemId]),
    (value) => (value.sections[0].rows.columnKinds = ["number"]),
    (value) => (value.sections[0].rows.columnKinds = ["name", "number"]),
  ]) {
    const invalid = copy(current);
    mutate(invalid);
    assert.throws(() => M.facet(invalid, itemId));
  }
});
test("authoritative flavor defaults retain secondary native forms without an unavailable-food duplicate", () => {
  const plain = variant("secondary.native.plain", 0);
  const fruit = variant("primary.native.fruit", 0, "(O)fruit");
  const cooking = facet(itemId, [fruit], null);
  const fish = facet(itemId, [plain], "secondary.native.plain");
  const facets = [owner("fish", fish), owner("cooking", cooking)];
  assert.deepEqual(M.initialReference({ id: itemId }, facets), {
    id: itemId,
    variantId: fruit.id,
  });
  cooking.sections = [{ id: "cooking-unavailable-variant", title: "未收录" }];
  const explicit = M.combine({ id: itemId, variantId: plain.id }, facets);
  assert.equal(explicit.selectedVariantId, plain.id);
  assert(
    !explicit.sections.some(
      (section) => section.id === "cooking:cooking-unavailable-variant",
    ),
  );
  const invalid = M.combine({ id: itemId, variantId: "unknown" }, facets);
  assert(
    invalid.sections.some(
      (section) => section.id === "cooking:cooking-unavailable-variant",
    ),
  );
});
test("native price cells remove only covered current prices and retain other harvests and coffee", () => {
  const price = (id, amount) => ({
    type: "item-price",
    itemId: id,
    quality: 0,
    preserve: null,
    amount,
  });
  const food = facet(itemId, [v0, v4], "quality:0");
  food.sections = [
    {
      id: "cooking-consumption",
      priceItemIds: [itemId],
      title: "食用与售价",
      rows: {
        columns: ["品质", "售价"],
        values: [
          ["普通", 35],
          ["铱星", 70],
        ],
      },
    },
  ];
  const crop = facet();
  crop.sections = [
    {
      id: "crop-plant:native",
      title: "种植",
      priceItemIds: [itemId],
      rows: {
        columns: ["产物", "数量", "售价"],
        columnKinds: ["text", "number", "number"],
        values: [["当前产物", 2, price(itemId, 35)]],
      },
    },
  ];
  const before = JSON.stringify(crop);
  const result = M.combine({ id: itemId }, [
    owner("cooking", food),
    owner("planting", crop),
  ]).sections.find((value) => value.owner === "planting");
  assert.deepEqual(result.rows.columns, ["产物", "数量"]);
  assert.deepEqual(result.rows.columnKinds, ["text", "number"]);
  assert.deepEqual(result.rows.values, [["当前产物", 2]]);
  assert.equal(JSON.stringify(crop), before);
  crop.sections[0].rows.values.push(["其它产物", 1, price("(O)other", 99)]);
  const mixed = M.combine({ id: itemId }, [
    owner("cooking", food),
    owner("planting", crop),
  ]).sections.find((value) => value.owner === "planting");
  assert.deepEqual(mixed.rows.values, [
    ["当前产物", 2, ""],
    ["其它产物", 1, 99],
  ]);
  const coffee = M.combine({ id: itemId }, [owner("planting", crop)])
    .sections[0];
  assert.equal(coffee.rows.values[0][2], 35);
  assert.equal(M.cellText(price(itemId, 35)), "35");
  for (const invalid of [
    { ...price(itemId, 1), amount: -1 },
    { ...price(itemId, 1), quality: 3 },
    { ...price(itemId, 1), itemId: "label" },
    { ...price(itemId, 1), price: 1 },
  ]) {
    assert.throws(() => M.cell(invalid));
  }
});
test("complete selected-flavor food price suppresses only the extra pond price chapter", () => {
  const cooking = facet();
  const fish = facet();
  cooking.sections = [
    {
      id: "cooking-consumption",
      priceItemIds: [itemId],
      title: "食用与售价",
      facts: [{ label: "售价", value: 45 }],
    },
  ];
  fish.sections = [
    {
      id: "pond-product-price",
      title: "鱼卵价",
      facts: [{ label: "售价", value: 45 }],
    },
    { id: "fish-pond", title: "鱼塘来源", paragraphs: ["真实来源"] },
  ];
  const result = M.combine({ id: itemId }, [
    owner("cooking", cooking),
    owner("fish", fish),
  ]);
  assert.deepEqual(
    result.sections.map((value) => value.id),
    ["cooking:cooking-consumption", "fish:fish-pond"],
  );
});
for (const failure of failures) {
  console.error("FAIL " + failure.label + "\n" + failure.error);
}
test("current product prices use native quality and flavor ownership without duplicate tables", () => {
  const values = [v0, v4];
  const product = (amounts = [10, 20]) => ({
    ...facet(itemId, values),
    sections: [
      {
        id: "processing-product-price",
        title: "当前售价",
        priceItemIds: [itemId],
        facts: [{ label: "口味", value: "原味" }],
        rows: {
          columns: ["品质", "售价"],
          columnKinds: ["enum", "number"],
          values: values.map((value, i) => [
            value.label,
            {
              type: "item-price",
              itemId,
              quality: value.quality,
              preserve: value.preserve,
              amount: amounts[i],
            },
          ]),
        },
      },
    ],
  });
  const cooking = {
    ...facet(itemId, [v0]),
    sections: [
      {
        id: "cooking-consumption",
        priceItemIds: [itemId],
        title: "食用与售价",
        rows: { columns: ["品质", "售价"], values: [["普通", 10]] },
      },
    ],
  };
  const both = M.combine({ id: itemId }, [
    owner("animals", product()),
    owner("fish", product()),
  ]);
  assert.deepEqual(
    both.sections.map((section) => section.id),
    ["fish:processing-product-price"],
  );
  assert.deepEqual(
    both.sections[0].rows.values.map((row) => row[1]),
    [10, 20],
  );
  const partial = M.combine({ id: itemId }, [
    owner("animals", product()),
    owner("cooking", cooking),
    owner("fish", product()),
  ]);
  assert.deepEqual(
    partial.sections
      .filter((section) => section.id.endsWith(":processing-product-price"))
      .map((section) => section.rows.values),
    [[[v4.label, 20]]],
  );
  const sparse = product();
  sparse.variants = [v0];
  sparse.sections[0].rows.values = [sparse.sections[0].rows.values[0]];
  const joined = M.combine({ id: itemId }, [
    owner("fish", sparse),
    owner("animals", product()),
  ]);
  assert.deepEqual(
    joined.sections.map((section) => section.id),
    ["fish:processing-product-price"],
  );
  assert.deepEqual(
    joined.sections[0].rows.values.map((row) => row[1]),
    [10, 20],
    "Missing provider qualities join the same authoritative price table",
  );
  const effectOnly = copy(cooking);
  delete effectOnly.sections[0].priceItemIds;
  const retained = M.combine({ id: itemId }, [
    owner("cooking", effectOnly),
    owner("fish", product()),
  ]);
  assert.equal(
    retained.sections.filter((section) =>
      section.id.endsWith(":processing-product-price"),
    ).length,
    1,
    "An effect-only cooking section does not cover another provider price",
  );
  const full = M.combine({ id: itemId }, [
    owner("fish", product()),
    owner("cooking", { ...cooking, variants: values }),
  ]);
  assert.deepEqual(
    full.sections.map((section) => section.id),
    ["cooking:cooking-consumption"],
  );
  assert.throws(
    () =>
      M.combine({ id: itemId }, [
        owner("fish", product()),
        owner("animals", product([11, 20])),
      ]),
    /Conflicting native product price/,
  );
  const bad = product();
  bad.sections[0].rows.values[0][1].preserve = "(O)another-native";
  assert.throws(
    () => M.combine({ id: itemId }, [owner("fish", bad)]),
    /Selected native product price identity/,
  );
  assert.throws(
    () =>
      M.combine({ id: itemId, variantId: "explicit-invalid" }, [
        owner("fish", product()),
      ]),
    /Current native product price section/,
  );
});
test("internal valuation cells are rejected at every non-row display position", () => {
  const price = {
    type: "item-price",
    itemId,
    quality: 0,
    preserve: null,
    amount: 35,
  };
  for (const place of [
    "facts",
    "paragraphs",
    "cost",
    "quantity",
    "condition",
  ]) {
    const value = facet();
    if (place === "facts") {
      value.sections[0].facts = [{ label: "售价", value: price }];
    } else if (place === "paragraphs") {
      value.sections[0].paragraphs = [price];
    } else {
      value.acquisitions = [
        {
          id: "native-offer",
          kind: "shop",
          label: "原生商店",
          cost: "",
          quantity: "",
          condition: "",
          [place]: price,
        },
      ];
    }
    assert.throws(() => M.facet(value, itemId), undefined, place);
    assert.throws(
      () => M.combine({ id: itemId }, [owner("cooking", value)]),
      undefined,
      place,
    );
  }
  const value = facet();
  value.sections[0].rows = { columns: ["售价"], values: [[price]] };
  assert.deepEqual(
    M.combine({ id: itemId }, [owner("planting", value)]).sections[0].rows
      .values,
    [[35]],
  );
});
test("all relationship positions reject contradictory identity and blank labels before rendering", () => {
  const related = { kind: "animal", id: "White Chicken", label: "白鸡" };
  const valid = [
    { kind: "item", id: itemId, label: "原生物品" },
    {
      kind: "item",
      id: itemId,
      label: "指定品质",
      reference: { id: itemId, quality: 4, preserve: null },
    },
    related,
    ...[
      "combat-monster",
      "combat-location",
      "combat-operation",
      "combat-skill",
      "processing-device",
    ].map((kind) => ({ kind, id: "native-id", label: "关系目标" })),
    { kind: "fishing-site", id: "Town|", label: "钓点" },
    { kind: "profession", id: "5", label: "职业" },
  ];
  const invalid = [
    { kind: "unknown-kind", id: "native", label: "目标" },
    { kind: "item", id: "unqualified", label: "目标" },
    { kind: "item", id: "(O)", label: "目标" },
    {
      kind: "item",
      id: itemId,
      label: "目标",
      reference: { id: itemId, quality: 3 },
    },
    {
      kind: "item",
      id: itemId,
      label: "目标",
      reference: { id: "(O)another" },
    },
    {
      kind: "item",
      id: itemId,
      label: "目标",
      reference: { kind: "animal", id: "White Chicken" },
    },
    { ...related, reference: { kind: "animal", id: "White Chicken" } },
    ...["", "   "].flatMap((label) => [
      { kind: "item", id: itemId, label },
      { ...related, label },
    ]),
  ];
  for (const position of ["section", "acquisition"]) {
    for (const [records, accepted] of [
      [valid, true],
      [invalid, false],
    ]) {
      for (const link of records) {
        const value = facet();
        if (position === "section") {
          value.sections[0].links = [link];
        } else {
          value.acquisitions = [
            {
              id: "native-source",
              kind: "other",
              label: "已证来源",
              cost: "",
              quantity: "",
              condition: "",
              links: [link],
            },
          ];
        }
        if (accepted) {
          assert.doesNotThrow(() =>
            M.combine({ id: itemId }, [owner("cooking", value)]),
          );
        } else {
          assert.throws(
            () => M.combine({ id: itemId }, [owner("cooking", value)]),
            undefined,
            position + JSON.stringify(link),
          );
        }
      }
    }
  }
});
if (failures.length) {
  process.exitCode = 1;
} else {
  console.log(
    "PASS item details: " +
      count +
      " independent identity/provider/complete-candidate/explicit-variant contracts.",
  );
}
