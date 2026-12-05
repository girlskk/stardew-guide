// Transport only. The same item-domain view is used in the handbook/reports.
(() => {
  "use strict";
  let request = null;
  let sequence = 0;
  let queryRevision = 0;
  let pendingQuery = null;
  let provider = null;
  let providerReady = null;
  let preparation = null;
  let localView = null;
  let disposed = false;
  const embedded = window.parent !== window;
  const active = () => !disposed && window.GuidePage?.isActive?.() === true;
  const target = () => (embedded ? window.parent : provider?.contentWindow);
  function send(packet) {
    target()?.postMessage({ protocolVersion: 1, ...packet }, "*");
  }
  function cancelQuery() {
    queryRevision++;
    const previous = pendingQuery;
    pendingQuery = null;
    if (previous) {
      clearTimeout(previous.timer);
      previous.reject(new Error("详情请求已取消。"));
      if (request) {
        send({ type: "stardew-item-detail-cancel", requestId: request.id });
      }
    }
    return queryRevision;
  }
  function cancel() {
    sequence++;
    if (request) {
      send({ type: "stardew-item-detail-cancel", requestId: request.id });
      request = null;
    }
    cancelQuery();
    preparation?.finish(new Error("详情请求已取消。"));
    localView?.deactivate();
  }
  function returned(id) {
    if (request?.id !== id) {
      return;
    }
    const previous = request;
    cancel();
    if (!active()) {
      return;
    }
    if (previous.onReturn) {
      previous.onReturn();
    } else {
      const trigger = previous.resolveTrigger
        ? previous.resolveTrigger(previous.reference, previous.trigger)
        : previous.trigger;
      if (trigger?.isConnected) {
        trigger.focus({ preventScroll: true });
      }
    }
  }
  async function prepare() {
    if (providerReady) {
      return providerReady;
    }
    const handbook = document
      .querySelector('meta[name="guide-handbook"]')
      ?.getAttribute("content");
    if (!handbook) {
      throw new Error("本报告缺少对应的手册入口。");
    }
    const url = new URL(handbook, location.href);
    url.searchParams.set("item-detail-provider", "1");
    const frame = document.createElement("iframe");
    frame.hidden = true;
    frame.title = "物品资料查询";
    frame.src = url.href;
    const session = { frame, timer: null, finish: null };
    let resolve;
    let reject;
    const promise = new Promise((accept, decline) => {
      resolve = accept;
      reject = decline;
    });
    const loaded = () => session.finish();
    const failed = () => session.finish(new Error("无法读取根目录手册。"));
    session.finish = (error) => {
      if (preparation !== session) {
        return;
      }
      clearTimeout(session.timer);
      frame.removeEventListener("load", loaded);
      frame.removeEventListener("error", failed);
      preparation = null;
      if (error) {
        frame.remove();
        if (provider === frame) {
          provider = null;
          providerReady = null;
        }
        reject(error);
      } else {
        resolve();
      }
    };
    provider = frame;
    providerReady = promise;
    preparation = session;
    frame.addEventListener("load", loaded);
    frame.addEventListener("error", failed);
    session.timer = setTimeout(
      () => session.finish(new Error("物品资料宿主准备超时，请重试。")),
      20000,
    );
    try {
      document.body.append(frame);
    } catch (error) {
      session.finish(error);
    }
    return promise;
  }
  async function query(
    reference,
    preview = window.GuideItemDetailModel.preview(),
  ) {
    const revision = cancelQuery();
    const session = request;
    const conditions = window.GuideConditionRuntime.current();
    const detailPreview = window.GuideItemDetailModel.preview(preview);
    await prepare();
    if (
      !session ||
      request !== session ||
      revision !== queryRevision ||
      !active() ||
      conditions.revision !== window.GuideConditionRuntime.current().revision
    ) {
      throw new Error("详情请求已取消。");
    }
    const id = session.id + ":" + ++sequence;
    const environment = document.documentElement.dataset.guideProfile;
    const frame = provider;
    return new Promise((resolve, reject) => {
      const pending = { id, resolve, reject, timer: null };
      pending.timer = setTimeout(() => {
        if (pendingQuery !== pending) {
          return;
        }
        pendingQuery = null;
        if (
          request === session &&
          revision === queryRevision &&
          provider === frame
        ) {
          frame.remove();
          provider = null;
          providerReady = null;
        }
        reject(new Error("物品资料读取超时，请重试。"));
      }, 20000);
      pendingQuery = pending;
      send({
        type: "stardew-item-detail-query",
        requestId: id,
        reference,
        environment,
        contentPacks: window.GUIDE_CONTENT_PACKS ?? null,
        conditions,
        preview: detailPreview,
      });
    });
  }
  function open(
    value,
    { trigger = null, onReturn = null, resolveTrigger = null } = {},
  ) {
    if (!active()) {
      return false;
    }
    let reference;
    try {
      reference = window.GuideItemDetailModel.reference(value);
    } catch {
      return false;
    }
    cancel();
    const id = "item-detail-client:" + String(++sequence);
    request = { id, reference, trigger, onReturn, resolveTrigger };
    if (embedded) {
      send({ type: "stardew-item-detail-open", requestId: id, reference });
    } else {
      if (!localView) {
        localView = window.GuideItemDetailView.create({
          query,
          isActive: active,
          onClose: () => returned(request?.id),
        });
      }
      localView.open(reference);
    }
    return true;
  }
  function receive(event) {
    if (event.source !== target() || event.data?.protocolVersion !== 1) {
      return;
    }
    const packet = event.data;
    if (packet.type === "stardew-item-detail-closed") {
      returned(packet.requestId);
    } else if (packet.type === "stardew-item-detail-result") {
      const pending = pendingQuery;
      if (!pending || pending.id !== packet.requestId) {
        return;
      }
      pendingQuery = null;
      clearTimeout(pending.timer);
      if (packet.status === "error") {
        pending.reject(new Error(packet.error || "物品资料暂不可用。"));
      } else {
        pending.resolve(packet.result);
      }
    }
  }
  window.addEventListener("message", receive);
  window.addEventListener("pagehide", cancel);
  window.GuideItemDetails = Object.freeze({
    open,
    refresh: () => localView?.refresh(),
    deactivate: cancel,
    dispose() {
      if (disposed) {
        return;
      }
      cancel();
      disposed = true;
      localView?.dispose();
      provider?.remove();
      window.removeEventListener("message", receive);
      window.removeEventListener("pagehide", cancel);
    },
  });
})();
