// Explicit aging-route renderer; item names and plant facts use the common item view.
(() => {
  "use strict";
  const number = (value) => window.GuideSemanticColumns.formatNumber(value);
  const money = (value) => (value == null ? "未知" : number(value) + " g");
  const el = (tag, text) => {
    const node = document.createElement(tag);
    if (text !== undefined) {
      node.textContent = text;
    }
    return node;
  };
  function create({
    dialog,
    isActive,
    query,
    visible = () => true,
    context = () => "",
    cancel = () => {},
    resolveTrigger = (_reference, origin) => origin?.trigger,
  }) {
    if (
      !dialog ||
      typeof isActive !== "function" ||
      typeof query !== "function"
    ) {
      throw new TypeError(
        "Crop details require a dialog and explicit query lifecycle",
      );
    }
    const title = dialog.querySelector("#crop-detail-title");
    const body = dialog.querySelector("#crop-detail-body");
    let active = null;
    let origin = null;
    let originContext = null;
    let sequence = 0;
    let disposed = false;
    let skipNextClose = false;
    function section(id, label) {
      const host = el("section");
      host.dataset.detailSection = id;
      host.append(el("h3", label));
      body.append(host);
      return host;
    }
    function facts(host, entries) {
      const list = el("dl");
      for (const [label, value] of entries) {
        list.append(el("dt", label), el("dd", value));
      }
      host.append(list);
    }
    function draw(result) {
      const { plant, aging, conditions } = result;
      dialog.dataset.detailKind = "aging";
      dialog.dataset.plantingId = plant.id;
      dialog.dataset.itemId = aging.itemId;
      dialog.dataset.routeId = aging.routeId;
      title.textContent = aging.name + " · 陈酿路线详情";
      body.replaceChildren();
      const host = section("aging", "当前陈酿路线");
      host.dataset.sale = String(aging.sale);
      host.dataset.itemId = aging.itemId;
      const input = el("button", aging.name);
      input.type = "button";
      input.className = "crop-detail-link";
      input.dataset.cropRouteInput = aging.itemId;
      input.setAttribute("aria-haspopup", "dialog");
      input.addEventListener("click", () => openItem(aging.itemId, input));
      host.append(input);
      facts(host, [
        ["路线", aging.path],
        ["主原料投入", number(aging.input) + " 份／批"],
        ["额外陈酿", number(aging.days) + " 天"],
        ["成品售价／批", money(aging.sale)],
        ["扣辅料回款／原料", money(aging.net)],
        ["额外增值／桶日", money(aging.efficiency)],
      ]);
      host.append(
        el(
          "p",
          "金额使用当前职业、适用事件与煤价 " +
            money(conditions.coalPrice) +
            "；原料份数和额外陈酿时间按该路线计算。",
        ),
      );
    }
    function openItem(itemId, trigger) {
      if (!active || disposed || !isActive() || !window.GuideItemDetails) {
        return false;
      }
      const session = active;
      const currentContext = originContext;
      const offset = window.GuideDialogChrome.scroller(dialog).scrollTop;
      sequence++;
      cancel();
      skipNextClose = true;
      dialog.close();
      const restore = () => {
        if (
          disposed ||
          active !== session ||
          !isActive() ||
          context() !== currentContext
        ) {
          return false;
        }
        dialog.showModal();
        const pending = run(false);
        Promise.resolve(pending).then((ok) => {
          if (ok && active === session && dialog.open) {
            window.GuideDialogChrome.scroller(dialog).scrollTop = offset;
            [...body.querySelectorAll("[data-crop-route-input]")]
              .find((node) => node.dataset.cropRouteInput === itemId)
              ?.focus({ preventScroll: true });
          }
        });
        return true;
      };
      const opened = window.GuideItemDetails.open(
        { id: "(O)" + itemId, quality: 0, preserve: null },
        {
          trigger,
          onReturn: restore,
          resolveTrigger: () =>
            [...body.querySelectorAll("[data-crop-route-input]")].find(
              (node) => node.dataset.cropRouteInput === itemId,
            ) || null,
        },
      );
      if (!opened) {
        restore();
      }
      return opened;
    }
    function accept(result, token, opening) {
      if (
        disposed ||
        token !== sequence ||
        !active ||
        !isActive() ||
        context() !== originContext
      ) {
        return false;
      }
      if (
        result?.status !== "ready" ||
        result.reference?.kind !== "aging" ||
        !result.aging
      ) {
        if (!opening) {
          close();
          return false;
        }
        title.textContent = "陈酿路线详情";
        body.replaceChildren(
          el(
            "p",
            result?.status === "unavailable"
              ? "该陈酿路线暂不可用。"
              : result?.error || "陈酿路线加载失败，请稍后重试。",
          ),
        );
        return false;
      }
      const scroll = window.GuideDialogChrome.scroller(dialog).scrollTop;
      draw(result);
      if (!opening) {
        window.GuideDialogChrome.scroller(dialog).scrollTop = scroll;
      }
      return true;
    }
    function run(opening) {
      const token = ++sequence;
      cancel();
      try {
        const pending = query(active);
        if (pending && typeof pending.then === "function") {
          return pending
            .then((result) => accept(result, token, opening))
            .catch(() => accept({ status: "error" }, token, opening));
        }
        return accept(pending, token, opening);
      } catch {
        return accept({ status: "error" }, token, opening);
      }
    }
    function open(reference, trigger = null) {
      if (disposed || !isActive() || reference?.kind !== "aging") {
        return false;
      }
      active = { ...reference };
      origin = trigger
        ? {
            trigger,
            table: trigger.closest("table"),
            column: trigger.closest("[data-column-id]")?.dataset.columnId,
          }
        : null;
      originContext = context();
      title.textContent = "正在载入陈酿路线…";
      body.replaceChildren();
      if (!dialog.open) {
        dialog.showModal();
      }
      window.GuideDialogChrome.scroller(dialog).scrollTop = 0;
      title.focus({ preventScroll: true });
      return run(true);
    }
    function onClose() {
      if (skipNextClose) {
        skipNextClose = false;
        return;
      }
      if (dialog.open) {
        return;
      }
      sequence++;
      cancel();
      const trigger = resolveTrigger(active, origin);
      const allowed = isActive() && context() === originContext;
      active = origin = originContext = null;
      if (
        allowed &&
        trigger?.isConnected &&
        visible(trigger) &&
        !document.querySelector("dialog[open]")
      ) {
        trigger.focus({ preventScroll: true });
      }
    }
    function close() {
      sequence++;
      cancel();
      if (dialog.open) {
        dialog.close();
      } else {
        active = origin = originContext = null;
      }
    }
    const closeButton = dialog.querySelector("[data-crop-detail-close]");
    const click = () => close();
    closeButton.addEventListener("click", click);
    dialog.addEventListener("close", onClose);
    return Object.freeze({
      open,
      refresh() {
        if (!active || !dialog.open) {
          return false;
        }
        if (!isActive() || context() !== originContext) {
          close();
          return false;
        }
        return run(false);
      },
      close,
      deactivate() {
        active = origin = originContext = null;
        close();
      },
      dispose() {
        if (disposed) {
          return;
        }
        disposed = true;
        active = origin = originContext = null;
        close();
        closeButton.removeEventListener("click", click);
        dialog.removeEventListener("close", onClose);
        body.replaceChildren();
      },
    });
  }
  window.GuideCropDetailView = Object.freeze({ create });
})();
