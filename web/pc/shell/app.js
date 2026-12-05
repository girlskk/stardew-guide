(() => {
  "use strict";
  const payload = window.readGuideManifest();
  const profiles = payload.profiles;
  const frames = new Map();
  const ready = new Set();
  const loading = new Map();
  const errors = new Map();
  const R = window.GuideConditionRuntime;
  const C = window.GuideConditions;
  const P = window.GuidePageContext;
  const $ = (id) => document.getElementById(id);
  const seasons = [
    ["spring", "春季"],
    ["summer", "夏季"],
    ["fall", "秋季"],
    ["winter", "冬季"],
    ["all", "全部季节"],
  ];
  const menus = {
    crops: [
      ["planting", "种植收益规划"],
      ["woody", "果树与灌木"],
      ["year", "温室／姜岛"],
      ["honey", "花蜜"],
      ["aging", "陈酿"],
      ["info", "数据说明"],
    ],
    processing: [
      ["devices", "设备图鉴"],
      ["crops", "作物加工图鉴"],
      ["animals", "动物产物加工图鉴"],
      ["fish", "鱼类加工图鉴"],
      ["info", "加工说明"],
    ],
    fish: [
      ["prices", "鱼类图鉴"],
      ["sites", "钓点收益"],
      ["smoking", "熏鱼收益"],
      ["ponds", "鱼塘养殖"],
      ["info", "数据说明"],
    ],
    animals: [
      ["farming", "饲养收益"],
      ["products", "产物加工"],
      ["slime", "史莱姆养殖"],
      ["info", "数据说明"],
    ],
    cooking: [
      ["catalogue", "料理图鉴"],
      ["ingredients", "原料反查"],
      ["pairing", "搭配查询"],
      ["info", "数据说明"],
    ],
  };
  menus.combat = [
    ["equipment", "装备"],
    ["locations", "地点"],
    ["forging", "锻造"],
    ["monsters", "怪物"],
    ["skills", "职业与技能"],
    ["info", "数据说明"],
  ];
  menus.catalogue = [["all", "综合图鉴"]];
  const defaults = {
    catalogue: "#/catalogue/all",
    crops: "#/crops/planting/spring",
    processing: "#/processing/devices",
    fish: "#/fish/prices",
    animals: "#/animals/farming",
    cooking: "#/cooking/catalogue",
    combat: "#/combat/equipment/melee",
  };
  const settingKey = "stardew-guide-environment-v3";
  const domainLabels = {
    catalogue: "综合图鉴",
    crops: "作物",
    processing: "加工",
    fish: "鱼类",
    animals: "动物",
    cooking: "料理",
    combat: "战斗",
  };
  const domainFrames = {
    crops: ["planting"],
    processing: ["processing", "animals", "fish"],
    fish: ["fish"],
    animals: ["animals"],
    cooking: ["cooking"],
    combat: ["combat"],
    catalogue: [
      "planting",
      "processing",
      "fish",
      "animals",
      "cooking",
      "combat",
    ],
  };
  const contentPacks = profiles.modded.contentPacks || [];
  const packIds = contentPacks.map((pack) => pack.id);
  const packInputs = new Map();
  let current;
  let activeKey;
  let selectedPacks = [];
  let pendingPacks = null;
  let changingEnvironment = false;
  let disposed = false;
  let combatFallback = null;
  let packedCatalogue = null;
  let preloadScheduled = false;
  const itemProviderMode =
    new URL(location.href).searchParams.get("item-detail-provider") === "1";
  const itemWaiters = new Set();
  let itemOrigin = null;
  let itemView = null;
  let itemProviderEpoch = 0;
  let itemPageActive = true;
  let professionDetails = null;
  let itemOriginRevision = 0;
  let catalogueRuntime = null;
  let directoryCache = null;
  if (!itemProviderMode) {
    try {
      const saved = JSON.parse(localStorage.getItem(settingKey) || "null");
      if (Array.isArray(saved?.contentPacks)) {
        selectedPacks = packIds.filter((id) => saved.contentPacks.includes(id));
      }
    } catch {}
  }
  if (!itemProviderMode) {
    R.setContext(selectedPacks);
  }
  const partialContent = () =>
    selectedPacks.length > 0 && selectedPacks.length < packIds.length;
  const profileId = () => (!selectedPacks.length ? "vanilla" : "modded");
  const frameKey = (kind = current?.frame) =>
    kind
      ? profileId() +
        ":" +
        kind +
        (partialContent() ? ":packs-" + selectedPacks.join("-") : "")
      : null;
  function menuFor(domain) {
    if (domain === "catalogue") {
      return [];
    }
    if (domain !== "combat") {
      return menus[domain] || [];
    }
    const key = frameKey("combat");
    const navigation = ready.has(key)
      ? frames.get(key)?.contentWindow.GuidePage?.navigation?.()
      : null;
    if (!navigation) {
      return menus.combat.filter(([id]) => id !== "skills");
    }
    const available = new Set(navigation.roles.map((role) => role.id));
    return menus.combat.filter(([id]) => available.has(id));
  }
  function loadState() {
    if (!current.frame) {
      $("app-loading").hidden = true;
      return;
    }
    const key = frameKey();
    const error = errors.get(key);
    $("app-loading").hidden = !error && ready.has(key);
    $("app-loading-message").textContent = error
      ? "页面加载失败，请重试。"
      : "正在载入数据…";
    $("app-load-retry").hidden = !error;
  }
  function loadFrame(key, frame, kind, record) {
    if (loading.has(key) || ready.has(key)) {
      return;
    }
    const context = P.normalize(
      {
        schemaVersion: 1,
        contentPacks: partialContent() ? [...selectedPacks] : null,
      },
      packIds,
    );
    const parts = payload.definitions?.[kind]?.parts;
    const sources = [
      ...(Array.isArray(parts) ? parts : [])
        .filter((part) => part && Object.hasOwn(part, "ref"))
        .map((part) => part.ref),
      ...Object.values(record?.values || {}),
    ];
    const sourceReady =
      document.readyState === "loading" && sources.some((id) => !$(id))
        ? new Promise((resolve) =>
            document.addEventListener("DOMContentLoaded", resolve, {
              once: true,
            }),
          )
        : Promise.resolve();
    const pending = sourceReady
      .then(() =>
        frames.get(key) === frame ? window.readGuidePage(kind, record) : null,
      )
      .then((html) => {
        if (html !== null && frames.get(key) === frame) {
          frame.setAttribute("data-guide-page-context", P.serialize(context));
          frame.srcdoc = html;
        }
      })
      .catch((error) => {
        if (frames.get(key) !== frame) {
          return;
        }
        failFrame(key, frame, error);
      })
      .finally(() => {
        if (loading.get(key) === pending) {
          loading.delete(key);
        }
      });
    loading.set(key, pending);
  }
  function route(hash = location.hash) {
    const parts = hash.split("?")[0].replace(/^#\//, "").split("/");
    if (!menus[parts[0]]) {
      return { domain: "home", view: null, season: "spring", frame: null };
    }
    if (parts[0] === "catalogue") {
      return {
        domain: "catalogue",
        view: "all",
        season: "spring",
        frame: null,
      };
    }
    const domain = menus[parts[0]] ? parts[0] : "crops";
    const view =
      domain === "combat"
        ? parts[1] || "equipment"
        : menus[domain].some((menu) => menu[0] === parts[1])
          ? parts[1]
          : menus[domain][0][0];
    const season = seasons.some((s) => s[0] === parts[2]) ? parts[2] : "spring";
    const processing = domain === "processing";
    const animalProcessing = processing && view === "animals";
    const fishProcessing = processing && view === "fish";
    const pageView = processing
      ? view === "info"
        ? "info"
        : animalProcessing
          ? "catalogue"
          : fishProcessing
            ? "processing"
            : view === "devices"
              ? "devices"
              : "processing"
      : view;
    return {
      domain,
      view,
      pageView,
      season,
      category:
        domain === "combat" && view !== "info" ? parts[2] || null : null,
      topic:
        domain === "combat" && view === "info"
          ? parts[2] || ""
          : pageView === "info" && /^[a-z-]+$/.test(parts[3] || "")
            ? parts[3]
            : "",
      entity: P.entityFromHash(hash, domain, view),
      frame: processing
        ? animalProcessing
          ? "animals"
          : fishProcessing
            ? "fish"
            : "processing"
        : domain === "combat"
          ? "combat"
          : domain === "cooking"
            ? "cooking"
            : domain === "animals"
              ? "animals"
              : domain === "fish"
                ? "fish"
                : "planting",
    };
  }
  const homeTarget = (domain) => frameKey(route(defaults[domain]).frame);
  function button(text, callback, active) {
    const node = document.createElement("button");
    node.type = "button";
    node.textContent = text;
    node.className = active ? "active" : "";
    node.setAttribute("aria-pressed", String(active));
    if (active) {
      node.setAttribute("aria-current", "page");
    }
    node.addEventListener("click", callback);
    return node;
  }
  function sendConditions() {
    if (!current?.frame || errors.has(frameKey()) || !ready.has(frameKey())) {
      return;
    }
    const conditions = R.current();
    frames.get(frameKey()).contentWindow.postMessage(
      {
        type: "stardew-conditions",
        schemaVersion: C.schemaVersion,
        revision: conditions.revision,
        conditions,
      },
      "*",
    );
  }
  function send() {
    if (!current?.frame || errors.has(frameKey()) || !ready.has(frameKey())) {
      return;
    }
    sendConditions();
    frames.get(frameKey()).contentWindow.postMessage(
      {
        type: "stardew-route",
        protocolVersion: 1,
        view: current.pageView,
        season: current.season,
        topic: current.topic,
        entity: current.entity,
        ...(current.domain === "combat"
          ? {
              category: current.category,
              preserveSelection: combatFallback?.fallback === location.hash,
            }
          : {}),
      },
      "*",
    );
    $("app-loading").hidden = true;
  }
  function saveEnvironment() {
    try {
      localStorage.setItem(
        settingKey,
        JSON.stringify({ contentPacks: selectedPacks }),
      );
      $("app-storage-status").hidden = true;
    } catch {
      $("app-storage-status").hidden = false;
    }
  }
  function dismissPicker(picker, summary, onClose) {
    const close = () => {
      if (!picker.open) {
        return;
      }
      picker.open = false;
      onClose?.();
    };
    picker.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        close();
        summary.focus();
      }
    });
    document.addEventListener("click", (event) => {
      if (!picker.contains(event.target)) {
        close();
      }
    });
    window.addEventListener("blur", () => {
      setTimeout(() => {
        if (document.activeElement?.tagName === "IFRAME") {
          close();
        }
      }, 0);
    });
    if (onClose) {
      picker.addEventListener("toggle", () => {
        if (!picker.open) {
          onClose();
        }
      });
    }
  }
  function updatePicker() {
    const summary = $("app-mod-summary");
    summary.textContent = !selectedPacks.length
      ? "纯原版"
      : selectedPacks.length === packIds.length
        ? "原版＋全部 Mod"
        : "原版＋" + selectedPacks.length + " 个 Mod";
    summary.title = partialContent()
      ? "筛选已核实组合中的内容；计算规则见数据说明"
      : "选择需要显示的内容来源";
    for (const [id, input] of packInputs) {
      input.checked = (pendingPacks ?? selectedPacks).includes(id);
    }
    $("app-mod-apply").disabled = pendingPacks === null;
    $("app-mod-pending").hidden = pendingPacks === null;
  }
  function stagePacks(ids) {
    const next = packIds.filter((id) => ids.includes(id));
    pendingPacks =
      JSON.stringify(next) === JSON.stringify(selectedPacks) ? null : next;
    updatePicker();
  }
  function commitPacks() {
    if (pendingPacks === null) {
      return;
    }
    const next = pendingPacks;
    pendingPacks = null;
    applyPacks(next);
  }
  function applyPacks(ids) {
    const next = packIds.filter((id) => ids.includes(id));
    if (JSON.stringify(next) === JSON.stringify(selectedPacks)) {
      return;
    }
    if (combatFallback) {
      defaults.combat = combatFallback.requested;
      if (combatFallback.fallback === location.hash) {
        history.replaceState(null, "", combatFallback.requested);
      }
      combatFallback = null;
    }
    itemOriginRevision++;
    itemOrigin = null;
    itemView.deactivate();
    catalogueRuntime?.deactivate();
    directoryCache = null;
    selectedPacks = next;
    for (const [key, frame] of frames) {
      if (key.includes(":packs-")) {
        disposeFrame(frame);
        frame.remove();
        frames.delete(key);
        ready.delete(key);
        loading.delete(key);
        errors.delete(key);
      }
    }
    const wasChanging = changingEnvironment;
    changingEnvironment = true;
    R.setContext(selectedPacks);
    changingEnvironment = wasChanging;
    updatePicker();
    saveEnvironment();
    render();
  }
  function initPicker() {
    const picker = $("app-mod-picker");
    for (const pack of contentPacks) {
      const label = document.createElement("label");
      const input = document.createElement("input");
      const name = document.createElement("span");
      const version = document.createElement("small");
      label.className = "app-mod-option";
      input.type = "checkbox";
      input.setAttribute("data-content-pack", pack.id);
      name.textContent = pack.name;
      version.textContent = pack.version;
      input.addEventListener("change", () =>
        stagePacks(
          [...packInputs].filter(([, node]) => node.checked).map(([id]) => id),
        ),
      );
      packInputs.set(pack.id, input);
      label.append(input, name, version);
      $("app-mod-options").append(label);
    }
    $("app-mod-all").addEventListener("click", () => stagePacks(packIds));
    $("app-mod-none").addEventListener("click", () => stagePacks([]));
    $("app-mod-apply").addEventListener("click", () => {
      commitPacks();
      picker.open = false;
      $("app-mod-summary").focus();
    });
    dismissPicker(picker, $("app-mod-summary"), commitPacks);
    updatePicker();
  }
  function ensureFrame(kind) {
    const key = frameKey(kind);
    if (frames.has(key)) {
      return;
    }
    const frame = document.createElement("iframe");
    frame.hidden = true;
    frame.id = "frame-" + key.replaceAll(":", "-");
    frame.dataset.guideFrameKind = kind;
    frame.title = {
      animals: "动物与产物收益",
      fish: "鱼类资料",
      processing: "作物加工图鉴",
      planting: "种植收益规划",
      cooking: "料理资料与搭配",
      combat: "战斗装备与规则图鉴",
    }[kind];
    frame.setAttribute("referrerpolicy", "no-referrer");
    frames.set(key, frame);
    $("app-content").append(frame);
    loadFrame(key, frame, kind, profiles[profileId()]?.inputs?.[kind]);
  }
  function flushItemProviders() {
    for (const request of [...itemWaiters]) {
      if (
        disposed ||
        !itemPageActive ||
        request.key !== frameKey(request.kind) ||
        request.frame !== frames.get(request.key) ||
        errors.has(request.key)
      ) {
        clearTimeout(request.timer);
        itemWaiters.delete(request);
        request.reject(new Error("物品资料提供页暂不可用。"));
        continue;
      }
      if (ready.has(request.key)) {
        const provider = frames.get(request.key)?.contentWindow.GuideItemFacet;
        if (typeof provider?.[request.method] !== "function") {
          continue;
        }
        clearTimeout(request.timer);
        itemWaiters.delete(request);
        request.resolve(provider);
      }
    }
  }
  function itemProvider(kind, method = "query") {
    const key = frameKey(kind);
    if (errors.has(key)) {
      resetFrame(key);
    }
    ensureFrame(kind);
    return new Promise((resolve, reject) => {
      const request = {
        kind,
        method,
        key,
        frame: frames.get(key),
        resolve,
        reject,
        timer: null,
      };
      request.timer = setTimeout(() => {
        if (!itemWaiters.has(request)) {
          return;
        }
        itemWaiters.delete(request);
        const error = new Error("物品资料提供页准备超时。");
        if (frames.get(key) === request.frame && !ready.has(key)) {
          failFrame(key, request.frame, error);
          flushItemProviders();
        }
        reject(error);
      }, 20000);
      itemWaiters.add(request);
      flushItemProviders();
    });
  }
  const catalogueContext = () => JSON.stringify([profileId(), selectedPacks]);
  function sourceRegistry() {
    return (profileId() === "vanilla" ? ["V"] : ["V", ...packIds, "OTHER"]).map(
      (id) => ({ id, label: window.GuideEffectiveInput.sourceLabel(id) }),
    );
  }
  function catalogueRows(profile) {
    if (!packedCatalogue) {
      const data = JSON.parse($("app-catalogue-data").textContent);
      if (
        !data ||
        Object.keys(data).join() !== "profiles" ||
        !Array.isArray(data.profiles?.vanilla) ||
        !Array.isArray(data.profiles?.modded)
      ) {
        throw new Error("Invalid handbook catalogue data");
      }
      packedCatalogue = data.profiles;
    }
    return packedCatalogue[profile];
  }
  function loadDirectory() {
    const key = catalogueContext();
    if (directoryCache?.key === key) {
      return directoryCache.pending;
    }
    const profile = profileId();
    const incoming = partialContent()
      ? Promise.all(
          [
            "planting",
            "processing",
            "fish",
            "animals",
            "cooking",
            "combat",
          ].map(async (kind) =>
            (await itemProvider(kind, "entries")).entries(),
          ),
        )
      : Promise.resolve(null);
    const pending = incoming
      .then((claims) => {
        if (disposed || !itemPageActive || key !== catalogueContext()) {
          throw new Error("图鉴内容环境已改变。");
        }
        if (claims === null) {
          return { packedRows: catalogueRows(profile) };
        }
        if (!professionDetails) {
          professionDetails = window.GuideProfessionModel.create({
            skills: C.skills,
            effects: C.professionEffects,
            sourceLabel: "原版",
          });
        }
        const professions = window.GuideEntityDescriptor.enumerate(
          professionDetails
            .entries()
            .map((entry) => ({ kind: "profession", id: entry.id })),
          (reference) => professionDetails.describe(reference),
        );
        return {
          descriptors: window.GuideEntityDirectory.combine([
            ...claims.flat(),
            ...professions,
          ]),
        };
      })
      .catch((error) => {
        if (directoryCache?.pending === pending) {
          directoryCache = null;
        }
        throw error;
      });
    directoryCache = { key, pending };
    return pending;
  }
  async function queryItemDetail(
    value,
    conditions = R.current(),
    preview = window.GuideItemDetailModel.preview(),
  ) {
    preview = window.GuideItemDetailModel.preview(preview);
    conditions = {
      ...conditions,
      events: { ...conditions.events, ...preview.events },
    };
    let reference = window.GuideItemDetailModel.reference(value);
    if (!reference.kind && reference.id.startsWith("(BC)")) {
      const context = frameKey("processing");
      const provider = await itemProvider("processing", "describe");
      if (disposed || !itemPageActive || context !== frameKey("processing")) {
        throw new Error("内容环境已改变，请重新查看。");
      }
      reference = window.GuideItemDetailModel.resolveReference(
        reference,
        provider.describe(reference),
      );
    }
    if (reference.kind === "profession") {
      if (disposed || !itemPageActive) {
        throw new Error("详情查询已取消。");
      }
      if (!professionDetails) {
        professionDetails = window.GuideProfessionModel.create({
          skills: C.skills,
          effects: C.professionEffects,
          sourceLabel: "原版",
        });
      }
      return window.GuideItemDetailModel.combine(reference, [
        {
          owner: "professions",
          value: professionDetails.entityFacet(reference),
        },
      ]);
    }
    if (reference.kind) {
      const owner =
        reference.kind === "animal"
          ? "animals"
          : reference.kind === "processing-device"
            ? "processing"
            : reference.kind === "fishing-site"
              ? "fish"
              : "combat";
      const context = frameKey(owner);
      const provider = await itemProvider(owner, "entity");
      const facet = provider.entity(
        reference,
        C.normalize(conditions),
        preview,
      );
      if (disposed || !itemPageActive || context !== frameKey(owner)) {
        throw new Error("内容环境已改变，请重新查看。");
      }
      return window.GuideItemDetailModel.combine(reference, [
        { owner, value: facet },
      ]);
    }
    const context = frameKey("cooking");
    const snapshot = C.normalize(conditions);
    const providers = await Promise.all(
      ["cooking", "combat", "fish", "animals", "planting"].map(
        async (owner) => ({ owner, provider: await itemProvider(owner) }),
      ),
    );
    const initial = providers.map(({ owner, provider }) => ({
      owner,
      value: provider.query(reference, snapshot, preview),
    }));
    const selected = window.GuideItemDetailModel.initialReference(
      reference,
      initial,
    );
    const facets = providers.map(({ owner, provider }, index) => {
      const projected = window.GuideItemDetailModel.providerReference(
        selected,
        initial,
        owner,
      );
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
    if (disposed || !itemPageActive || context !== frameKey("cooking")) {
      throw new Error("内容环境已改变，请重新查看。");
    }
    return window.GuideItemDetailModel.combine(selected, facets);
  }
  function finishItemDetail() {
    const previous = itemOrigin;
    itemOrigin = null;
    if (previous?.local) {
      setTimeout(() => {
        if (
          disposed ||
          !itemPageActive ||
          itemOriginRevision !== previous.revision ||
          itemOrigin ||
          itemView.isOpen() ||
          location.hash !== previous.hash ||
          frameKey() !== previous.key ||
          !previous.trigger?.isConnected
        ) {
          return;
        }
        if (previous.pickerWasOpen && previous.picker?.isConnected) {
          previous.picker.open = true;
        }
        previous.trigger.focus({ preventScroll: true });
      }, 0);
      return;
    }
    if (
      previous &&
      frames.get(previous.key) === previous.frame &&
      activeKey === previous.key &&
      location.hash === previous.hash &&
      !previous.frame.hidden
    ) {
      previous.frame.contentWindow.postMessage(
        {
          type: "stardew-item-detail-closed",
          protocolVersion: 1,
          requestId: previous.requestId,
        },
        "*",
      );
    }
  }
  itemView = window.GuideItemDetailView.create({
    query: (reference, preview) =>
      queryItemDetail(reference, R.current(), preview),
    isActive: () => !disposed && itemPageActive && !itemProviderMode,
    onClose: finishItemDetail,
  });
  window.GuideItemDetailService = Object.freeze({ query: queryItemDetail });
  function openLocalItemDetail(value, { trigger = null } = {}) {
    if (disposed || !itemPageActive || itemProviderMode) {
      return false;
    }
    let reference;
    try {
      reference = window.GuideItemDetailModel.reference(value);
    } catch {
      return false;
    }
    const picker = trigger?.closest("details");
    itemOriginRevision++;
    itemView.deactivate();
    itemOrigin = {
      local: true,
      key: frameKey(),
      hash: location.hash,
      trigger,
      picker,
      pickerWasOpen: picker?.open === true,
      revision: itemOriginRevision,
    };
    itemView.open(reference);
    return true;
  }
  if (!itemProviderMode) {
    let storage;
    try {
      storage = window.localStorage;
    } catch (error) {
      storage = {
        getItem() {
          throw error;
        },
        setItem() {
          throw error;
        },
      };
    }
    catalogueRuntime = window.GuideCatalogueRuntime.create({
      host: $("app-catalogue"),
      load: loadDirectory,
      profile: profileId,
      contextKey: catalogueContext,
      sources: sourceRegistry,
      isCurrent: () =>
        !disposed && itemPageActive && current?.domain === "catalogue",
      onOpen: openLocalItemDetail,
      storage,
    });
    window.GuideCatalogueService = Object.freeze({
      entries: loadDirectory,
      current: () => catalogueRuntime.current(),
    });
  }
  function openItemDetail(key, frame, packet) {
    if (
      itemProviderMode ||
      activeKey !== key ||
      frame.hidden ||
      !ready.has(key) ||
      typeof packet.requestId !== "string" ||
      !packet.requestId ||
      packet.requestId.length > 200
    ) {
      return;
    }
    let reference;
    try {
      reference = window.GuideItemDetailModel.reference(packet.reference);
    } catch {
      return;
    }
    itemOriginRevision++;
    itemView.deactivate();
    itemOrigin = {
      key,
      frame,
      requestId: packet.requestId,
      hash: location.hash,
    };
    itemView.open(reference);
  }
  async function standaloneItemQuery(event) {
    const packet = event.data;
    if (
      event.source !== window.parent ||
      window.parent === window ||
      packet?.protocolVersion !== 1 ||
      typeof packet.requestId !== "string" ||
      !packet.requestId ||
      packet.requestId.length > 250
    ) {
      return;
    }
    if (packet.type === "stardew-item-detail-cancel") {
      itemProviderEpoch++;
      return;
    }
    if (packet.type !== "stardew-item-detail-query") {
      return;
    }
    const epoch = itemProviderEpoch;
    try {
      if (!Object.hasOwn(packet, "preview") || packet.preview === undefined) {
        throw new TypeError("Explicit current detail preview required");
      }
      if (
        !["vanilla", "modded"].includes(packet.environment) ||
        packet.conditions?.schemaVersion !== C.schemaVersion
      ) {
        throw new TypeError("Invalid item content environment or conditions");
      }
      const packs =
        packet.environment === "vanilla"
          ? []
          : packet.contentPacks === null
            ? [...packIds]
            : P.normalize(
                { schemaVersion: 1, contentPacks: packet.contentPacks },
                packIds,
              ).contentPacks;
      if (
        packet.environment === "modded" &&
        (!Array.isArray(packs) || !packs.length)
      ) {
        throw new TypeError("Explicit Mod content required");
      }
      selectedPacks = [...packs];
      const result = await queryItemDetail(
        packet.reference,
        C.normalize(packet.conditions),
        window.GuideItemDetailModel.preview(packet.preview),
      );
      if (epoch === itemProviderEpoch) {
        event.source.postMessage(
          {
            type: "stardew-item-detail-result",
            protocolVersion: 1,
            requestId: packet.requestId,
            status: result.status,
            result,
          },
          "*",
        );
      }
    } catch (error) {
      if (epoch === itemProviderEpoch) {
        event.source.postMessage(
          {
            type: "stardew-item-detail-result",
            protocolVersion: 1,
            requestId: packet.requestId,
            status: "error",
            result: null,
            error: error.message,
          },
          "*",
        );
      }
    }
  }
  function moduleState(domain) {
    if (domain === "catalogue" && !partialContent()) {
      return "ready";
    }
    const keys = domainFrames[domain].map((kind) => frameKey(kind));
    return keys.some((key) => errors.has(key))
      ? "error"
      : keys.every((key) => ready.has(key))
        ? "ready"
        : keys.some((key) => frames.has(key))
          ? "loading"
          : "waiting";
  }
  function updateHome() {
    let count = 0;
    for (const node of document.querySelectorAll("[data-home-domain]")) {
      const domain = node.dataset.homeDomain;
      const state = moduleState(domain);
      node.dataset.loadState = state;
      node.setAttribute("aria-busy", String(state === "loading"));
      const partialFailure =
        state === "error" &&
        domain !== "catalogue" &&
        !errors.has(homeTarget(domain));
      node.querySelector("[data-home-status]").textContent = partialFailure
        ? "部分资料加载失败 · 点击进入"
        : {
            waiting: "点击后加载",
            loading: "正在准备…",
            ready: "已就绪 · 点击进入",
            error: "加载失败 · 点击重试",
          }[state];
      if (state === "ready") {
        count++;
      }
    }
    const summary =
      count === Object.keys(domainFrames).length
        ? "全部模块已就绪，选择图标开始查看"
        : "已就绪 " +
          count +
          " / " +
          Object.keys(domainFrames).length +
          " · 可直接打开任一模块";
    if ($("app-home-progress").textContent !== summary) {
      $("app-home-progress").textContent = summary;
    }
  }
  function schedulePreload() {
    if (
      disposed ||
      itemProviderMode ||
      current?.domain !== "home" ||
      preloadScheduled
    ) {
      return;
    }
    preloadScheduled = true;
    const run = () => {
      preloadScheduled = false;
      preloadNext();
    };
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(run, { timeout: 500 });
    } else {
      setTimeout(run, 0);
    }
  }
  function preloadNext() {
    if (disposed || itemProviderMode || current?.domain !== "home") {
      return;
    }
    const kinds = [...new Set(Object.values(domainFrames).flat())];
    if (
      kinds.some((kind) => {
        const key = frameKey(kind);
        return frames.has(key) && !ready.has(key) && !errors.has(key);
      })
    ) {
      return;
    }
    for (const [domain, entries] of Object.entries(domainFrames)) {
      if (domain === "catalogue" && !partialContent()) {
        continue;
      }
      if (moduleState(domain) === "error") {
        continue;
      }
      const kind = entries.find((kind) => !ready.has(frameKey(kind)));
      if (kind) {
        ensureFrame(kind);
        updateHome();
        return;
      }
    }
  }
  function resetFrame(key) {
    const frame = frames.get(key);
    if (frame) {
      disposeFrame(frame);
      frame.remove();
    }
    frames.delete(key);
    ready.delete(key);
    loading.delete(key);
    errors.delete(key);
  }
  function render() {
    if (
      itemOrigin &&
      (itemOrigin.hash !== location.hash ||
        itemOrigin.key !== frameKey(route().frame))
    ) {
      itemOrigin = null;
      itemView.deactivate();
    }
    current = route();
    const home = current.domain === "home";
    const catalogue = current.domain === "catalogue";
    if (!home) {
      defaults[current.domain] =
        current.domain === "combat" &&
        combatFallback?.fallback === location.hash
          ? combatFallback.requested
          : location.hash || defaults[current.domain];
    }
    document.body.classList.toggle("app-at-home", home);
    document.body.classList.toggle("app-at-catalogue", catalogue);
    $("app-home").hidden = !home;
    $("app-catalogue").hidden = !catalogue;
    $("app-home-link").setAttribute("aria-current", home ? "page" : "false");
    const viewLabel =
      menus[current.domain]?.find((menu) => menu[0] === current.view)?.[1] ||
      "资料";
    document.querySelectorAll("[data-domain]").forEach((node) => {
      const active = node.dataset.domain === current.domain;
      node.classList.toggle("active", active);
      node.setAttribute("aria-pressed", String(active));
    });
    $("app-tabs").replaceChildren(
      ...menuFor(current.domain).map(([view, name]) =>
        button(
          name,
          () =>
            (location.hash =
              "#/" +
              current.domain +
              "/" +
              view +
              (["crops", "processing"].includes(current.domain)
                ? "/" + current.season
                : "")),
          view === current.view,
        ),
      ),
    );
    const key = frameKey();
    activeKey = key;
    for (const [identity, frame] of frames) {
      const hidden =
        identity !== key || errors.has(identity) || !ready.has(identity);
      const leaving = !frame.hidden && hidden;
      if (leaving) {
        frame.contentWindow.GuidePage?.deactivate();
      }
      frame.hidden = hidden;
      if (leaving) {
        frame.contentWindow.reportVisibility?.refresh();
      }
    }
    loadState();
    updateHome();
    if (!catalogue) {
      catalogueRuntime?.deactivate();
    }
    if (home) {
      document.title = "星露谷数据手册";
      schedulePreload();
      return;
    }
    if (catalogue) {
      document.title = "综合图鉴｜星露谷数据手册";
      catalogueRuntime.activate();
      return;
    }
    ensureFrame(current.frame);
    send();
    document.title =
      domainLabels[current.domain] + " · " + viewLabel + "｜星露谷数据手册";
  }
  function failFrame(key, frame, error) {
    errors.set(key, error);
    ready.delete(key);
    frame.contentWindow.GuidePage?.deactivate();
    frame.hidden = true;
    if (current && key === frameKey()) {
      loadState();
    }
    updateHome();
    schedulePreload();
  }
  window.addEventListener("message", (event) => {
    if (itemProviderMode && event.source === window.parent) {
      standaloneItemQuery(event);
      return;
    }
    const match = [...frames.entries()].find(
      ([, frame]) => frame.contentWindow === event.source,
    );
    if (!match || event.data?.protocolVersion !== 1) {
      return;
    }
    const [key, frame] = match;
    if (event.data.type === "stardew-item-detail-open") {
      openItemDetail(key, frame, event.data);
      return;
    }
    if (event.data.type === "stardew-item-detail-cancel") {
      if (
        itemOrigin?.key === key &&
        itemOrigin.requestId === event.data.requestId
      ) {
        itemOrigin = null;
        itemView.deactivate();
      }
      return;
    }
    if (
      event.data.type === "stardew-bootstrap-error" &&
      event.data.kind === frame.dataset.guideFrameKind
    ) {
      failFrame(
        key,
        frame,
        new Error("Embedded page startup context rejected"),
      );
      return;
    }
    if (errors.has(key)) {
      return;
    }
    if (
      event.data.type === "stardew-ready" &&
      event.data.kind === frame.dataset.guideFrameKind
    ) {
      if (ready.has(key)) {
        return;
      }
      ready.add(key);
      flushItemProviders();
      if (current && key === frameKey()) {
        frame.hidden = false;
        if (current.domain === "combat") {
          render();
        } else {
          send();
        }
      }
      updateHome();
      schedulePreload();
    }
    if (
      current &&
      key === frameKey() &&
      event.data.type === "stardew-link" &&
      typeof event.data.hash === "string" &&
      /^#\/(crops|processing|fish|animals|cooking|combat)\//.test(
        event.data.hash,
      )
    ) {
      if (event.data.replace === true && current.domain === "combat") {
        combatFallback = {
          requested:
            combatFallback?.fallback === location.hash
              ? combatFallback.requested
              : location.hash,
          fallback: event.data.hash,
        };
        history.replaceState(null, "", event.data.hash);
        render();
      } else {
        if (current.domain === "combat") {
          combatFallback = null;
          defaults.combat = event.data.hash;
        }
        location.hash = event.data.hash;
      }
    }
  });
  $("app-load-retry").addEventListener("click", () => {
    if (!current.frame) {
      return;
    }
    resetFrame(frameKey());
    render();
  });
  document.querySelectorAll("[data-home-domain]").forEach((node) =>
    node.addEventListener("click", () => {
      const domain = node.dataset.homeDomain;
      const key = homeTarget(domain);
      if (errors.has(key)) {
        resetFrame(key);
      }
      location.hash = defaults[domain];
    }),
  );
  const releasePanel = window.GuideConditionsPanel.mount(
    document.querySelector("[data-guide-global-controls]"),
    {
      runtime: R,
      availablePacks: () => selectedPacks,
      onProfessionDetails: openLocalItemDetail,
      help: () => {
        const domain = ["home", "catalogue"].includes(current.domain)
          ? "crops"
          : current.domain;
        location.hash =
          domain === "combat"
            ? "#/combat/info/conditions"
            : "#/" + domain + "/info/" + current.season + "/events";
      },
    },
  );
  const releaseConditions = R.onChange(() => {
    if (itemView.isOpen()) {
      itemView.refresh();
    }
    if (!current || changingEnvironment || itemProviderMode) {
      return;
    }
    if (current.domain === "home" || activeKey !== frameKey()) {
      render();
    } else {
      sendConditions();
    }
  });
  function disposeFrame(frame) {
    for (const request of [...itemWaiters]) {
      if (request.frame === frame) {
        clearTimeout(request.timer);
        itemWaiters.delete(request);
        request.reject(new Error("物品资料提供页已释放。"));
      }
    }
    frame.contentWindow.GuidePageStartup?.dispose();
    frame.contentWindow.ReportTableSizing?.dispose();
  }
  window.addEventListener("pagehide", (event) => {
    itemPageActive = false;
    itemProviderEpoch++;
    itemOriginRevision++;
    itemOrigin = null;
    itemView.deactivate();
    catalogueRuntime?.deactivate();
    flushItemProviders();
    if (!event.persisted) {
      disposed = true;
      itemView.dispose();
      catalogueRuntime?.dispose();
      directoryCache = null;
      for (const frame of frames.values()) {
        disposeFrame(frame);
      }
      frames.clear();
      ready.clear();
      loading.clear();
      errors.clear();
      releaseConditions();
      releasePanel();
    }
  });
  window.addEventListener("pageshow", () => {
    if (!disposed) {
      itemPageActive = true;
      if (current?.domain === "catalogue") {
        catalogueRuntime.activate();
      }
    }
  });
  document
    .querySelectorAll("[data-domain]")
    .forEach((node) =>
      node.addEventListener(
        "click",
        () => (location.hash = defaults[node.dataset.domain]),
      ),
    );
  window.addEventListener("hashchange", () => {
    if (
      combatFallback &&
      location.hash.startsWith("#/combat/") &&
      location.hash !== combatFallback.fallback &&
      location.hash !== combatFallback.requested
    ) {
      combatFallback = null;
    }
    render();
  });
  initPicker();
  if (itemProviderMode) {
    document.body.hidden = true;
  } else {
    render();
  }
})();
