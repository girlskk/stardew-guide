(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.GuideItemDetailModel = api;
  }
})(typeof window === "undefined" ? globalThis : window, () => {
  "use strict";
  const record = (value) =>
    !!value && typeof value === "object" && !Array.isArray(value);
  const native = (value) =>
    typeof value === "string" &&
    value.length > 0 &&
    value.trim() === value &&
    !/[\u0000-\u001f\u007f]/.test(value);
  const entityKinds = new Set([
    "combat-monster",
    "combat-location",
    "combat-operation",
    "combat-skill",
    "animal",
    "processing-device",
    "fishing-site",
    "profession",
  ]);
  function reference(value) {
    if (record(value) && Object.hasOwn(value, "kind")) {
      if (
        Object.keys(value).sort().join("|") !== "id|kind" ||
        !entityKinds.has(value.kind) ||
        !native(value.id) ||
        (value.kind === "profession" &&
          !/^(?:[0-9]|[12][0-9])$/.test(value.id)) ||
        (value.kind === "fishing-site" && !/^[^|]+\|[^|]*$/.test(value.id))
      ) {
        throw new TypeError(
          "Explicit related entity kind and native ID required",
        );
      }
      return Object.freeze({ ...value });
    }
    if (
      !record(value) ||
      Object.keys(value).some(
        (key) => !["id", "variantId", "quality", "preserve"].includes(key),
      ) ||
      !native(value.id) ||
      !/^\([A-Za-z]+\).+/.test(value.id)
    ) {
      throw new TypeError("Explicit qualified item identity required");
    }
    if (
      (Object.hasOwn(value, "variantId") && !native(value.variantId)) ||
      (Object.hasOwn(value, "quality") &&
        ![0, 1, 2, 4].includes(value.quality)) ||
      (Object.hasOwn(value, "preserve") &&
        value.preserve !== null &&
        (!native(value.preserve) || !/^\(O\).+/.test(value.preserve)))
    ) {
      throw new TypeError("Invalid explicit item variant");
    }
    return Object.freeze({ ...value });
  }
  function resolveReference(input, descriptor) {
    const ref = reference(input);
    if (
      !record(descriptor) ||
      !["ready", "unavailable"].includes(descriptor.status)
    ) {
      throw new TypeError("Current native detail descriptor required");
    }
    if (descriptor.status === "unavailable") {
      if (Object.keys(descriptor).length !== 1) {
        throw new TypeError("Invalid unavailable detail descriptor");
      }
      return ref;
    }
    const nativeRef = descriptor.nativeReference;
    if (
      ref.kind ||
      !record(nativeRef) ||
      Object.keys(nativeRef).sort().join("|") !== "id|kind" ||
      nativeRef.kind !== "item" ||
      nativeRef.id !== ref.id
    ) {
      throw new TypeError("Descriptor native item identity mismatch");
    }
    if (descriptor.detailReference === null) {
      return ref;
    }
    const target = reference(descriptor.detailReference);
    if (!target.kind) {
      if (target.id !== ref.id || Object.keys(target).length !== 1) {
        throw new TypeError(
          "Descriptor item target must retain its native identity",
        );
      }
      return ref;
    }
    if (
      Object.hasOwn(ref, "variantId") ||
      (Object.hasOwn(ref, "quality") && ref.quality !== 0) ||
      (Object.hasOwn(ref, "preserve") && ref.preserve !== null)
    ) {
      return ref;
    }
    return target;
  }
  function metadataOwnerOrder(ref) {
    if (
      !record(ref) ||
      Object.keys(ref).sort().join("|") !== "id|kind" ||
      !native(ref.id)
    ) {
      throw new TypeError("Explicit native metadata reference required");
    }
    const related = {
      plant: "planting",
      building: "processing",
      animal: "animals",
      "processing-device": "processing",
      "fishing-site": "fish",
      profession: "professions",
      "combat-monster": "combat",
      "combat-location": "combat",
      "combat-operation": "combat",
      "combat-skill": "combat",
    };
    if (ref.kind === "item") {
      reference({ id: ref.id });
    } else if (!Object.hasOwn(related, ref.kind)) {
      throw new TypeError("Unregistered native metadata kind");
    } else if (entityKinds.has(ref.kind)) {
      reference(ref);
    }
    const first =
      ref.kind === "item"
        ? ref.id.startsWith("(O)")
          ? "cooking"
          : ref.id.startsWith("(BC)")
            ? "processing"
            : "combat"
        : related[ref.kind];
    return Object.freeze([
      ...new Set([
        first,
        "cooking",
        "combat",
        "fish",
        "animals",
        "planting",
        "processing",
        "professions",
      ]),
    ]);
  }
  function preferredItem(entries, ref) {
    const order = metadataOwnerOrder(ref);
    if (
      !Array.isArray(entries) ||
      entries.some(
        (entry) =>
          !record(entry) ||
          !native(entry.owner) ||
          !record(entry.item) ||
          entry.item.id !== ref.id,
      )
    ) {
      throw new TypeError("Explicit owner metadata required");
    }
    if (!entries.length) {
      return null;
    }
    const rank = (owner) =>
      order.indexOf(owner) === -1 ? order.length : order.indexOf(owner);
    const sorted = [...entries].sort(
      (a, b) =>
        rank(a.owner) - rank(b.owner) ||
        (a.owner < b.owner ? -1 : a.owner > b.owner ? 1 : 0),
    );
    return { ...sorted[0].item };
  }
  function cell(value) {
    if (
      value === null ||
      typeof value === "string" ||
      typeof value === "boolean" ||
      (typeof value === "number" && Number.isFinite(value))
    ) {
      return value;
    }
    if (record(value) && value.type === "item-price") {
      if (
        Object.keys(value).sort().join("|") !==
          "amount|itemId|preserve|quality|type" ||
        (value.amount !== null &&
          (typeof value.amount !== "number" ||
            !Number.isFinite(value.amount) ||
            value.amount < 0))
      ) {
        throw new TypeError("Explicit item valuation required");
      }
      reference({
        id: value.itemId,
        quality: value.quality,
        preserve: value.preserve,
      });
      return value;
    }
    if (
      !record(value) ||
      Object.keys(value).sort().join("|") !== "tokens|type" ||
      value.type !== "inline" ||
      !Array.isArray(value.tokens) ||
      !value.tokens.length
    ) {
      throw new TypeError("Explicit detail cell required");
    }
    for (const token of value.tokens) {
      if (typeof token === "string") {
        continue;
      }
      if (
        !record(token) ||
        Object.keys(token).sort().join("|") !== "label|reference|type" ||
        token.type !== "link" ||
        typeof token.label !== "string" ||
        !token.label.trim()
      ) {
        throw new TypeError("Invalid inline detail reference");
      }
      reference(token.reference);
    }
    return value;
  }
  function cellText(
    value,
    format = (value) =>
      value === null
        ? "待补充"
        : typeof value === "boolean"
          ? value
            ? "是"
            : "否"
          : String(value),
  ) {
    cell(value);
    return record(value)
      ? value.type === "item-price"
        ? format(value.amount)
        : value.tokens
            .map((token) => (typeof token === "string" ? token : token.label))
            .join("")
      : format(value);
  }
  const isCell = (value) => {
    try {
      cell(value);
      return true;
    } catch {
      return false;
    }
  };
  const isDisplayCell = (value) =>
    isCell(value) && !(record(value) && value.type === "item-price");
  function relationship(value) {
    if (
      !record(value) ||
      !native(value.id) ||
      !native(value.kind) ||
      typeof value.label !== "string" ||
      !value.label.trim() ||
      (value.kind !== "item" && !entityKinds.has(value.kind))
    ) {
      throw new TypeError("Explicit native detail relationship required");
    }
    if (value.kind !== "item") {
      if (Object.hasOwn(value, "reference")) {
        throw new TypeError(
          "Related detail relationship cannot override its native identity",
        );
      }
      reference({ kind: value.kind, id: value.id });
    } else {
      const target = reference(
        Object.hasOwn(value, "reference") ? value.reference : { id: value.id },
      );
      if (target.kind !== undefined || target.id !== value.id) {
        throw new TypeError(
          "Item relationship override must retain its native identity",
        );
      }
    }
    return value;
  }
  const previewEventIds = [
    "bearKnowledge",
    "susan",
    "rivera",
    "artifactGuide",
    "goldenCracker",
    "morganAnimalGoods",
    "morganAnimalGoodsCurrent",
    "marnieCheese",
  ];
  function preview(
    value = {
      growthFertilizerId: "none",
      agriculturist: null,
      events: {},
      susanCrafting: false,
      sveBalancedCrafting: false,
      paddyWatered: false,
    },
  ) {
    if (
      !record(value) ||
      Object.keys(value).sort().join("|") !==
        "agriculturist|events|growthFertilizerId|paddyWatered|susanCrafting|sveBalancedCrafting" ||
      !["none", "465", "466", "918"].includes(value.growthFertilizerId) ||
      (value.agriculturist !== null &&
        typeof value.agriculturist !== "boolean") ||
      !record(value.events) ||
      Object.entries(value.events).some(
        ([id, checked]) =>
          !previewEventIds.includes(id) || typeof checked !== "boolean",
      ) ||
      (value.events.morganAnimalGoodsCurrent === true &&
        value.events.morganAnimalGoods !== true) ||
      typeof value.susanCrafting !== "boolean" ||
      typeof value.sveBalancedCrafting !== "boolean" ||
      typeof value.paddyWatered !== "boolean"
    ) {
      throw new TypeError("Current explicit detail preview required");
    }
    return { ...value, events: { ...value.events } };
  }
  function control(value) {
    if (
      !record(value) ||
      !native(value.id) ||
      !["event", "profession", "choice", "mechanism"].includes(value.kind) ||
      !native(value.label)
    ) {
      throw new TypeError("Explicit detail control required");
    }
    const fields = {
      event: ["id", "kind", "eventId", "label", "checked"],
      profession: ["id", "kind", "professionId", "label", "checked"],
      mechanism: ["id", "kind", "previewKey", "label", "checked"],
      choice: ["id", "kind", "previewKey", "label", "value", "options"],
    }[value.kind];
    if (
      Object.keys(value).length !== fields.length ||
      fields.some((key) => !Object.hasOwn(value, key))
    ) {
      throw new TypeError("Current exact detail control fields required");
    }
    if (value.kind === "event") {
      if (
        value.id !== "event:" + value.eventId ||
        !previewEventIds.includes(value.eventId) ||
        typeof value.checked !== "boolean"
      ) {
        throw new TypeError("Explicit event control required");
      }
    } else if (value.kind === "profession") {
      if (
        value.id !== "profession:5" ||
        value.professionId !== "5" ||
        typeof value.checked !== "boolean"
      ) {
        throw new TypeError("Explicit profession control required");
      }
    } else if (value.kind === "mechanism") {
      if (
        !["susanCrafting", "sveBalancedCrafting", "paddyWatered"].includes(
          value.previewKey,
        ) ||
        value.id !== "preview:" + value.previewKey ||
        typeof value.checked !== "boolean"
      ) {
        throw new TypeError("Explicit mechanism control required");
      }
    } else if (
      value.id !== "preview:growthFertilizerId" ||
      value.previewKey !== "growthFertilizerId" ||
      !Array.isArray(value.options) ||
      !value.options.length ||
      value.options.some(
        (option) =>
          !record(option) ||
          Object.keys(option).sort().join("|") !== "id|label" ||
          !native(option.label) ||
          !["none", "465", "466", "918"].includes(option.id),
      ) ||
      new Set(value.options.map((option) => option.id)).size !==
        value.options.length ||
      !value.options.some((option) => option.id === value.value)
    ) {
      throw new TypeError("Explicit growth preview control required");
    }
    return Object.fromEntries(
      fields.map((key) => [
        key,
        key === "options"
          ? value.options.map((option) => ({
              id: option.id,
              label: option.label,
            }))
          : value[key],
      ]),
    );
  }
  function selectPreview(value, input, selected) {
    const result = preview(value);
    const entry = control(input);
    if (entry.kind === "choice") {
      if (!entry.options.some((option) => option.id === selected)) {
        throw new TypeError("Explicit preview choice required");
      }
      result[entry.previewKey] = selected;
    } else {
      if (typeof selected !== "boolean") {
        throw new TypeError("Explicit preview switch required");
      }
      if (entry.kind === "event") {
        result.events[entry.eventId] = selected;
        if (entry.eventId === "morganAnimalGoodsCurrent" && selected) {
          result.events.morganAnimalGoods = true;
        }
        if (entry.eventId === "morganAnimalGoods" && !selected) {
          result.events.morganAnimalGoodsCurrent = false;
        }
      } else if (entry.kind === "profession") {
        result.agriculturist = selected;
      } else {
        result[entry.previewKey] = selected;
      }
    }
    return preview(result);
  }
  function facet(value, id) {
    if (!record(value) || !["ready", "unavailable"].includes(value.status)) {
      throw new TypeError("Invalid current item facet");
    }
    if (value.status === "unavailable") {
      return value;
    }
    if (
      Object.hasOwn(value, "acquisitionStatus") &&
      !["known", "unknown"].includes(value.acquisitionStatus)
    ) {
      throw new TypeError("Invalid acquisition coverage");
    }
    if (
      !record(value.item) ||
      value.item.id !== id ||
      !native(value.item.contentPack) ||
      !/^[A-Z][A-Z0-9_-]*$/.test(value.item.contentPack) ||
      typeof value.item.name !== "string" ||
      !Array.isArray(value.sections) ||
      !Array.isArray(value.variants)
    ) {
      throw new TypeError("Item facet identity or content mismatch");
    }
    if (Object.hasOwn(value, "controls")) {
      throw new TypeError("Detail controls must belong to their section");
    }
    const variantIds = new Set();
    for (const variant of value.variants) {
      if (
        !record(variant) ||
        !native(variant.id) ||
        variantIds.has(variant.id) ||
        typeof variant.label !== "string" ||
        !native(variant.flavorLabel) ||
        ![0, 1, 2, 4].includes(variant.quality) ||
        (variant.preserve !== null &&
          (!native(variant.preserve) || !/^\(O\).+/.test(variant.preserve)))
      ) {
        throw new TypeError("Invalid item variant catalogue");
      }
      variantIds.add(variant.id);
    }
    if (
      value.selectedVariantId !== null &&
      !variantIds.has(value.selectedVariantId)
    ) {
      throw new TypeError("Unknown selected item variant");
    }
    if (
      Object.hasOwn(value, "acquisitionNotes") &&
      (!Array.isArray(value.acquisitionNotes) ||
        value.acquisitionNotes.some(
          (note) =>
            !record(note) || !native(note.id) || typeof note.text !== "string",
        ) ||
        new Set(value.acquisitionNotes.map((note) => note.id)).size !==
          value.acquisitionNotes.length)
    ) {
      throw new TypeError("Invalid acquisition notes");
    }
    if (Object.hasOwn(value, "acquisitions")) {
      if (!Array.isArray(value.acquisitions)) {
        throw new TypeError("Invalid item acquisitions");
      }
      const ids = new Set();
      for (const entry of value.acquisitions) {
        if (
          !record(entry) ||
          !native(entry.id) ||
          ids.has(entry.id) ||
          !["shop", "animal", "pond", "machine", "other"].includes(
            entry.kind,
          ) ||
          typeof entry.label !== "string" ||
          ["costText", "quantityText", "conditionText"].some((key) =>
            Object.hasOwn(entry, key),
          ) ||
          !["cost", "quantity", "condition"].every((key) =>
            isDisplayCell(entry[key]),
          )
        ) {
          throw new TypeError("Invalid item acquisition record");
        }
        ids.add(entry.id);
        if (Object.hasOwn(entry, "reference")) {
          reference(entry.reference);
        }
        if (Object.hasOwn(entry, "links") && !Array.isArray(entry.links)) {
          throw new TypeError("Invalid acquisition relationships");
        }
        for (const link of entry.links || []) {
          relationship(link);
        }
        if (
          entry.identities &&
          (!Array.isArray(entry.identities) ||
            entry.identities.some(
              (identity) =>
                !record(identity) ||
                identity.kind !== "shop" ||
                !native(identity.shopId) ||
                !native(identity.offerId),
            ))
        ) {
          throw new TypeError("Invalid item acquisition native identities");
        }
      }
    }
    const ids = new Set();
    for (const section of value.sections) {
      if (
        !record(section) ||
        !native(section.id) ||
        ids.has(section.id) ||
        typeof section.title !== "string"
      ) {
        throw new TypeError("Invalid item section identity");
      }
      ids.add(section.id);
      if (
        Object.hasOwn(section, "nativeRecipeId") &&
        !native(section.nativeRecipeId)
      ) {
        throw new TypeError("Explicit native recipe identity required");
      }
      if (
        Object.hasOwn(section, "priceItemIds") &&
        (!Array.isArray(section.priceItemIds) ||
          new Set(section.priceItemIds).size !== section.priceItemIds.length ||
          section.priceItemIds.some((id) => {
            try {
              return reference({ id }).kind !== undefined;
            } catch {
              return true;
            }
          }))
      ) {
        throw new TypeError("Explicit valuation item identities required");
      }
      if (
        Object.hasOwn(section, "controls") &&
        (!Array.isArray(section.controls) ||
          new Set(section.controls.map((entry) => control(entry).id)).size !==
            section.controls.length)
      ) {
        throw new TypeError("Unique section detail controls required");
      }
      if (
        Object.hasOwn(section, "acquisitionStatus") &&
        !["known", "unknown"].includes(section.acquisitionStatus)
      ) {
        throw new TypeError("Invalid acquisition status");
      }
      if (
        Object.hasOwn(section, "acquisitionSummaryKind") &&
        (section.acquisitionSummaryKind !== "purchase" ||
          section.acquisitionStatus !== "known")
      ) {
        throw new TypeError("Invalid acquisition summary kind");
      }
      if (
        Object.hasOwn(section, "acquisitionIdentity") ||
        Object.hasOwn(section, "acquisitionIdentities")
      ) {
        throw new TypeError(
          "Retired section acquisition identities are not accepted",
        );
      }
      if (
        section.paragraphs &&
        (!Array.isArray(section.paragraphs) ||
          section.paragraphs.some((text) => !isDisplayCell(text)))
      ) {
        throw new TypeError("Invalid item paragraphs");
      }
      if (
        section.facts &&
        (!Array.isArray(section.facts) ||
          section.facts.some(
            (fact) =>
              !record(fact) ||
              typeof fact.label !== "string" ||
              !isDisplayCell(fact.value),
          ))
      ) {
        throw new TypeError("Invalid item facts");
      }
      if (
        section.rows &&
        (!Array.isArray(section.rows.columns) ||
          !Array.isArray(section.rows.values) ||
          section.rows.values.some(
            (row) =>
              !Array.isArray(row) ||
              row.length !== section.rows.columns.length ||
              row.some((value) => !isCell(value)),
          ))
      ) {
        throw new TypeError("Invalid item rows");
      }
      if (
        section.rows &&
        Object.hasOwn(section.rows, "columnKinds") &&
        (!Array.isArray(section.rows.columnKinds) ||
          section.rows.columnKinds.length !== section.rows.columns.length ||
          section.rows.columnKinds.some(
            (kind) => !["text", "number", "enum"].includes(kind),
          ))
      ) {
        throw new TypeError("Explicit detail column semantics required");
      }
      if (Object.hasOwn(section, "links")) {
        if (!Array.isArray(section.links)) {
          throw new TypeError("Invalid item relationships");
        }
        for (const link of section.links) {
          relationship(link);
        }
      }
    }
    return value;
  }
  function displayPrices(section, covered) {
    if (!section.rows) {
      return section;
    }
    const source = section.rows;
    const price = (value) => record(value) && value.type === "item-price";
    const key = (value) =>
      JSON.stringify([value.itemId, value.quality, value.preserve]);
    const indices = source.columns
      .map((_, index) => index)
      .filter(
        (index) =>
          !source.values.length ||
          !source.values.every(
            (row) => price(row[index]) && covered.has(key(row[index])),
          ),
      );
    const values = source.values.map((row) =>
      indices.map((index) => {
        const value = row[index];
        return price(value)
          ? covered.has(key(value))
            ? ""
            : value.amount
          : value;
      }),
    );
    return {
      ...section,
      rows: {
        ...source,
        columns: indices.map((index) => source.columns[index]),
        values,
        ...(source.columnKinds
          ? { columnKinds: indices.map((index) => source.columnKinds[index]) }
          : {}),
      },
    };
  }
  function productPriceSections(sections, covered, ref, selected) {
    const output = new Map();
    const claimed = new Map();
    const order = metadataOwnerOrder({ kind: "item", id: ref.id });
    const rank = (owner) =>
      order.indexOf(owner) === -1 ? order.length : order.indexOf(owner);
    const sources = sections
      .filter(
        (section) => section.id === section.owner + ":processing-product-price",
      )
      .sort(
        (a, b) =>
          rank(a.owner) - rank(b.owner) ||
          (a.owner < b.owner ? -1 : a.owner > b.owner ? 1 : 0),
      );
    for (const section of sources) {
      if (
        !selected ||
        !section.rows ||
        section.rows.columns.length !== 2 ||
        JSON.stringify(section.rows.columnKinds) !==
          JSON.stringify(["enum", "number"]) ||
        JSON.stringify(section.priceItemIds) !== JSON.stringify([ref.id])
      ) {
        throw new TypeError("Current native product price section required");
      }
      output.set(section.id, null);
      for (const row of section.rows.values) {
        const price = row[1];
        if (
          !record(price) ||
          price.type !== "item-price" ||
          typeof row[0] !== "string" ||
          price.itemId !== ref.id ||
          price.preserve !== selected.preserve
        ) {
          throw new TypeError(
            "Selected native product price identity required",
          );
        }
        const key = JSON.stringify([
          price.itemId,
          price.quality,
          price.preserve,
        ]);
        if (
          claimed.has(key) &&
          claimed.get(key).price.amount !== price.amount
        ) {
          throw new TypeError("Conflicting native product price");
        }
        if (covered.has(key) || claimed.has(key)) {
          continue;
        }
        claimed.set(key, { price, row });
      }
    }
    if (claimed.size) {
      const source = sources[0];
      const values = [...claimed.values()]
        .sort((a, b) => a.price.quality - b.price.quality)
        .map((value) => value.row);
      output.set(source.id, { ...source, rows: { ...source.rows, values } });
    }
    return output;
  }
  function combine(input, facets) {
    const ref = reference(input);
    if (!Array.isArray(facets)) {
      throw new TypeError("Explicit provider facets required");
    }
    const owners = new Set();
    for (const entry of facets) {
      if (!record(entry) || !native(entry.owner) || owners.has(entry.owner)) {
        throw new TypeError("Unique explicit provider identity required");
      }
      owners.add(entry.owner);
    }
    const available = facets
      .map((entry) => ({
        owner: entry.owner,
        value: facet(entry.value, ref.id),
      }))
      .filter((entry) => entry.value.status === "ready");
    if (!available.length) {
      return {
        status: "unavailable",
        reference: ref,
        item: null,
        variants: [],
        selectedVariantId: null,
        sections: [],
      };
    }
    if (
      available.some(
        (entry) =>
          entry.value.item.contentPack !== available[0].value.item.contentPack,
      )
    ) {
      throw new TypeError(
        "Conflicting native item content ownership: " + ref.id,
      );
    }
    const variants = new Map();
    const sections = [];
    const controls = new Map();
    for (const { owner, value } of available) {
      for (const variant of value.variants) {
        if (
          variants.has(variant.id) &&
          JSON.stringify(variants.get(variant.id)) !== JSON.stringify(variant)
        ) {
          throw new TypeError("Conflicting item variant identity");
        }
        variants.set(variant.id, { ...variant });
      }
      for (const section of value.sections) {
        for (const inputControl of section.controls || []) {
          const entry = control(inputControl);
          if (
            controls.has(entry.id) &&
            JSON.stringify(controls.get(entry.id)) !== JSON.stringify(entry)
          ) {
            throw new TypeError("Conflicting detail control");
          }
          controls.set(entry.id, entry);
        }
        sections.push({ ...section, id: owner + ":" + section.id, owner });
      }
    }
    const selected = Object.hasOwn(ref, "variantId")
      ? variants.get(ref.variantId)
      : Object.hasOwn(ref, "quality") || Object.hasOwn(ref, "preserve")
        ? [...variants.values()].find(
            (value) =>
              (ref.quality === undefined || value.quality === ref.quality) &&
              (ref.preserve === undefined || value.preserve === ref.preserve),
          )
        : variants.get(
            available.find((entry) => entry.value.selectedVariantId)?.value
              .selectedVariantId,
          );
    const generic = (value) =>
      value.id ===
      JSON.stringify(["item-variant", ref.id, value.quality, value.preserve]);
    const equivalent = (value) =>
      [...variants.values()].filter(
        (other) =>
          !generic(other) &&
          other.quality === value.quality &&
          other.preserve === value.preserve,
      );
    const canonical = (value) => {
      const matches = generic(value) ? equivalent(value) : [];
      return matches.length === 1 ? matches[0] : value;
    };
    const candidates = [
      ...new Map(
        [...variants.values()].map((value) => {
          const current = canonical(value);
          return [current.id, current];
        }),
      ).values(),
    ];
    const matches =
      selected &&
      (ref.quality === undefined || selected.quality === ref.quality) &&
      (ref.preserve === undefined || selected.preserve === ref.preserve);
    const sourceKey = (identity) =>
      JSON.stringify([
        ref.id,
        identity.kind,
        identity.shopId,
        identity.offerId,
      ]);
    const hasKnownSource =
      available.some(
        (entry) =>
          entry.value.acquisitionStatus === "known" ||
          entry.value.acquisitions?.length,
      ) || sections.some((section) => section.acquisitionStatus === "known");
    let unknownShown = false;
    const sceneAppearance = sections.some(
      (section) =>
        section.owner === "cooking" &&
        section.id === "cooking:scene-object-appearance",
    );
    const visibleSections = sections.filter((section) => {
      if (sceneAppearance && section.id === "cooking:scene-object-appearance") {
        return true;
      }
      if (
        sceneAppearance &&
        section.owner !== "cooking" &&
        section.acquisitionStatus === "unknown"
      ) {
        return false;
      }
      if (
        section.acquisitionSummaryKind === "purchase" &&
        available.some(
          (entry) =>
            entry.owner !== section.owner &&
            (entry.value.acquisitions || []).some((row) => row.kind === "shop"),
        )
      ) {
        return false;
      }
      if (section.acquisitionStatus !== "unknown") {
        return true;
      }
      if (hasKnownSource || unknownShown) {
        return false;
      }
      unknownShown = true;
      return true;
    });
    const acquisitionNotes = new Map();
    for (const { value } of available) {
      for (const note of value.acquisitionNotes || []) {
        if (
          acquisitionNotes.has(note.id) &&
          acquisitionNotes.get(note.id).text !== note.text
        ) {
          throw new TypeError("Conflicting acquisition note identity");
        }
        acquisitionNotes.set(note.id, { ...note });
      }
    }
    const acquisitions = new Map();
    const acquisitionShopKeys = new Set(
      available
        .filter((entry) => entry.owner === "cooking")
        .flatMap((entry) =>
          (entry.value.acquisitions || []).flatMap(
            (row) => row.identities || [],
          ),
        )
        .map(sourceKey),
    );
    for (const { owner, value } of available) {
      for (const row of value.acquisitions || []) {
        if (
          owner === "combat" &&
          (row.identities || []).some((identity) =>
            acquisitionShopKeys.has(sourceKey(identity)),
          )
        ) {
          continue;
        }
        const key = JSON.stringify([row.kind, row.id]);
        if (
          !acquisitions.has(key) ||
          (row.kind === "animal" && owner === "animals")
        ) {
          acquisitions.set(key, { ...row, owner });
        }
      }
    }
    const cooking = available.find((entry) => entry.owner === "cooking")?.value;
    const animals = available.find((entry) => entry.owner === "animals")?.value;
    const fish = available.find((entry) => entry.owner === "fish")?.value;
    const hasCookingPrice = cooking?.sections.some(
      (section) =>
        ["cooking-consumption", "cooking-detail-event-prices"].includes(
          section.id,
        ) && section.priceItemIds?.includes(ref.id),
    );
    const foodPrices =
      hasCookingPrice &&
      animals?.variants.every((variant) =>
        cooking.variants.some(
          (value) =>
            value.quality === variant.quality &&
            value.preserve === variant.preserve,
        ),
      );
    const foodChoice = cooking?.variants.find(
      (variant) => variant.id === cooking.selectedVariantId,
    );
    const covered = new Set(
      hasCookingPrice && foodChoice
        ? cooking.variants
            .filter((variant) => variant.preserve === foodChoice.preserve)
            .map((variant) =>
              JSON.stringify([ref.id, variant.quality, variant.preserve]),
            )
        : [],
    );
    const pondGroup = foodChoice
      ? (fish?.variants || []).filter(
          (variant) => variant.preserve === foodChoice.preserve,
        )
      : [];
    const pondPrice =
      hasCookingPrice &&
      pondGroup.length > 0 &&
      pondGroup.every((variant) =>
        covered.has(
          JSON.stringify([ref.id, variant.quality, variant.preserve]),
        ),
      );
    const prices = visibleSections.filter(
      (section) => !["cooking:item-base-sale-price"].includes(section.id),
    );
    const hasPrice = prices.some(
      (section) =>
        [
          "cooking:cooking-consumption",
          "cooking:cooking-detail-event-prices",
          "fish:fish-prices",
          "animals:animal-product-prices",
          "combat:equipment-prices",
        ].includes(section.id) || section.priceItemIds?.includes(ref.id),
    );
    const recipeOwners = new Map();
    for (const section of visibleSections) {
      if (section.nativeRecipeId) {
        const rank =
          section.owner === "processing"
            ? 0
            : section.owner === "combat"
              ? 1
              : 2;
        const existing = recipeOwners.get(section.nativeRecipeId);
        if (!existing || rank < existing.rank) {
          recipeOwners.set(section.nativeRecipeId, { id: section.id, rank });
        }
      }
    }
    const productPrices = ref.kind
      ? new Map()
      : productPriceSections(
          visibleSections,
          covered,
          ref,
          matches ? canonical(selected) : null,
        );
    const finalSections = visibleSections
      .filter(
        (section) =>
          (!productPrices.has(section.id) ||
            productPrices.get(section.id) !== null) &&
          (!matches || section.id !== "cooking:cooking-unavailable-variant") &&
          (!foodPrices || section.id !== "animals:animal-product-prices") &&
          (!pondPrice || section.id !== "fish:pond-product-price") &&
          (!hasPrice || section.id !== "cooking:item-base-sale-price") &&
          (!section.nativeRecipeId ||
            recipeOwners.get(section.nativeRecipeId).id === section.id),
      )
      .map((section) =>
        displayPrices(productPrices.get(section.id) || section, covered),
      );
    const flavorMap = new Map();
    for (const variant of candidates) {
      const key = JSON.stringify(["item-flavor", ref.id, variant.preserve]);
      if (!flavorMap.has(key)) {
        flavorMap.set(key, {
          id: key,
          label: variant.flavorLabel,
          preserve: variant.preserve,
          variantIds: [],
        });
      }
      flavorMap.get(key).variantIds.push(variant.id);
    }
    const selectedVariantId = matches ? canonical(selected).id : null;
    return {
      status: "ready",
      reference: ref,
      item: preferredItem(
        available.map(({ owner, value }) => ({ owner, item: value.item })),
        ref.kind ? ref : { kind: "item", id: ref.id },
      ),
      variants: candidates,
      selectedVariantId,
      flavors: [...flavorMap.values()],
      selectedFlavorId: selectedVariantId
        ? JSON.stringify(["item-flavor", ref.id, canonical(selected).preserve])
        : null,
      sections: finalSections,
      acquisitions: [...acquisitions.values()],
      acquisitionNotes: [...acquisitionNotes.values()],
    };
  }
  function providerReference(input, facets, owner) {
    const ref = reference(input);
    if (!ref.variantId) {
      return ref;
    }
    const source = facets
      .flatMap((entry) =>
        entry.value.status === "ready" ? entry.value.variants : [],
      )
      .find((value) => value.id === ref.variantId);
    if (
      !source ||
      (ref.quality !== undefined && ref.quality !== source.quality) ||
      (ref.preserve !== undefined && ref.preserve !== source.preserve)
    ) {
      return ref;
    }
    const target = facets.find((entry) => entry.owner === owner);
    if (
      target?.value.status === "ready" &&
      target.value.variants.some((value) => value.id === ref.variantId)
    ) {
      return ref;
    }
    return reference({
      id: ref.id,
      quality: source.quality,
      preserve: source.preserve,
    });
  }
  function initialReference(input, facets) {
    const ref = reference(input);
    if (ref.kind || Object.keys(ref).length !== 1) {
      return ref;
    }
    const result = combine(ref, facets);
    if (!result.variants?.length) {
      return ref;
    }
    const order = metadataOwnerOrder({ kind: "item", id: ref.id });
    const rank = (owner) =>
      order.indexOf(owner) === -1 ? order.length : order.indexOf(owner);
    const authority = [...facets]
      .filter(
        (entry) =>
          entry.value.status === "ready" && entry.value.variants.length,
      )
      .sort(
        (a, b) =>
          rank(a.owner) - rank(b.owner) ||
          (a.owner < b.owner ? -1 : a.owner > b.owner ? 1 : 0),
      )[0].value.variants;
    const values = result.variants
      .filter((value) =>
        authority.some(
          (variant) =>
            variant.quality === value.quality &&
            variant.preserve === value.preserve,
        ),
      )
      .sort(
        (a, b) =>
          Number(a.quality !== 0) - Number(b.quality !== 0) ||
          Number(a.preserve !== null) - Number(b.preserve !== null) ||
          (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
      );
    return reference({ id: ref.id, variantId: values[0].id });
  }
  function flavorReference(result, id) {
    const group = result.flavors.find((value) => value.id === id);
    if (!group) {
      throw new TypeError("Unknown explicit flavor");
    }
    const values = result.variants.filter((value) =>
      group.variantIds.includes(value.id),
    );
    const current = result.variants.find(
      (value) => value.id === result.selectedVariantId,
    );
    const quality = current?.quality ?? result.reference.quality;
    const selected =
      values.find((value) => value.quality === quality) ||
      values.find((value) => value.quality === 0) ||
      values[0];
    if (!selected) {
      throw new TypeError("Empty explicit flavor");
    }
    return reference({ id: result.item.id, variantId: selected.id });
  }
  return Object.freeze({
    preview,
    control,
    selectPreview,
    reference,
    resolveReference,
    metadataOwnerOrder,
    preferredItem,
    cell,
    cellText,
    facet,
    combine,
    providerReference,
    initialReference,
    flavorReference,
  });
});
