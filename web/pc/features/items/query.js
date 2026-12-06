// 详情查询从当前场景的公开接口汇合实体资料。
(() => {
  "use strict";

  const entityProviders = {
    animal: "animals",
    "processing-device": "processing",
    "fishing-site": "fish",
  };

  function create({
    readConditions,
    normalizeConditions,
    itemProvider,
    frameKey,
    isActive,
    professionFacet,
  }) {
    const Model = window.GuideItemDetailModel;

    function ensureCurrent(kind, key) {
      if (!isActive() || key !== frameKey(kind)) {
        throw new Error("内容环境已改变，请重新查看。");
      }
    }

    return async function query(
      value,
      conditions = readConditions(),
      preview = Model.preview(),
    ) {
      preview = Model.preview(preview);
      conditions = {
        ...conditions,
        events: { ...conditions.events, ...preview.events },
      };
      let reference = Model.reference(value);
      if (!reference.kind && reference.id.startsWith("(BC)")) {
        const context = frameKey("processing");
        const provider = await itemProvider("processing", "describe");
        ensureCurrent("processing", context);
        reference = Model.resolveReference(
          reference,
          provider.describe(reference),
        );
      }
      if (reference.kind === "profession") {
        if (!isActive()) {
          throw new Error("详情查询已取消。");
        }
        return Model.combine(reference, [
          {
            owner: "professions",
            value: professionFacet(reference),
          },
        ]);
      }
      if (reference.kind) {
        const owner = entityProviders[reference.kind] ?? "combat";
        const context = frameKey(owner);
        const provider = await itemProvider(owner, "entity");
        const facet = provider.entity(
          reference,
          normalizeConditions(conditions),
          preview,
        );
        ensureCurrent(owner, context);
        return Model.combine(reference, [{ owner, value: facet }]);
      }
      const context = frameKey("cooking");
      const snapshot = normalizeConditions(conditions);
      const providers = await Promise.all(
        ["cooking", "combat", "fish", "animals", "planting"].map(
          async (owner) => ({ owner, provider: await itemProvider(owner) }),
        ),
      );
      const initial = providers.map(({ owner, provider }) => ({
        owner,
        value: provider.query(reference, snapshot, preview),
      }));
      const selected = Model.initialReference(reference, initial);
      const facets = providers.map(({ owner, provider }, index) => {
        const projected = Model.providerReference(selected, initial, owner);
        const value = initial[index].value;
        const current = value.variants?.find(
          (variant) => variant.id === value.selectedVariantId,
        );
        const matches =
          current &&
          (projected.variantId
            ? projected.variantId === current.id
            : (projected.quality === undefined ||
                projected.quality === current.quality) &&
              (projected.preserve === undefined ||
                projected.preserve === current.preserve));
        return value.status === "unavailable" ||
          JSON.stringify(projected) === JSON.stringify(reference) ||
          matches
          ? initial[index]
          : { owner, value: provider.query(projected, snapshot, preview) };
      });
      ensureCurrent("cooking", context);
      return Model.combine(selected, facets);
    };
  }

  window.GuideItemDetailQuery = Object.freeze({ create });
})();
