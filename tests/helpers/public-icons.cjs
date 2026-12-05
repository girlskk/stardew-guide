/* Independent evidence lookup for actual product image readback checks. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

function readPublicIcons(root) {
  const document = JSON.parse(
    fs.readFileSync(
      path.join(root, "data_sources/icons/manifest.json"),
      "utf8",
    ),
  );
  assert.equal(document.schemaVersion, 1);
  assert.equal(document.sourceId, "native-icons");
  assert.equal(document.gameVersion, "1.6.15.24356");
  assert(
    !Object.hasOwn(document, "profiles"),
    "Source images have no application profile",
  );
  function entity(identity, variant) {
    const owner = document.entities[identity];
    assert(owner, identity);
    const selected = variant ?? owner.defaultVariant;
    const record = owner.variants[selected];
    assert(record?.sourceRefs?.length, identity + ":" + selected);
    if (selected === "native") {
      assert.notEqual(record.origin, "captured-texture-modification", identity);
    }
    return record;
  }
  function ui(group) {
    return Object.fromEntries(
      Object.entries(document.ui[group]).map(([purpose, reference]) => {
        const base = entity(reference.entityId, reference.variantId);
        const owner = document.derived[reference.derivedId];
        const record = Object.hasOwn(reference, "derivedId")
          ? owner?.variants[owner.defaultVariant]
          : base;
        assert(record?.sourceRefs?.length, purpose);
        return [
          purpose,
          {
            ...record,
            ...reference,
            nativeId:
              reference.derivedId ?? reference.nativeId ?? reference.entityId,
            sourceAsset: base.sourceAsset ?? base.sourceTexture,
            sourceRect: base.sourceRect,
          },
        ];
      }),
    );
  }
  return { document, entity, ui };
}
module.exports = { readPublicIcons };
