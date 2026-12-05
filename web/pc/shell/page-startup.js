/* One document startup owner; domain entries only prepare their public page. */
(() => {
  "use strict";
  const kinds = [
    "planting",
    "processing",
    "fish",
    "animals",
    "cooking",
    "combat",
  ];
  const ownerFrame = window.frameElement;
  const initialPublicPage = window.GuidePage;
  let phase = "unconfigured";
  let configuration = null;
  let page = null;
  let route = null;
  let starting = false;
  let releasing = false;
  let parked = false;
  let preparedReady = false;
  let initialContext = null;
  const releases = [];
  const guardReleases = [];
  const disposedPages = new WeakSet();
  function listen(target, type, callback, options, group = releases) {
    target.addEventListener(type, callback, options);
    group.push(() => target.removeEventListener(type, callback, options));
  }
  function release(group) {
    while (group.length) {
      group.pop()();
    }
  }
  function report(error) {
    window.console.error("Guide page startup failed", error);
  }
  // Keep postMessage out of return position: WebKit must retain this sender.
  function send(type) {
    window.parent.postMessage(
      { type, protocolVersion: 1, kind: configuration.kind },
      "*",
    );
  }
  function validPage(value) {
    return (
      !!value &&
      [
        "init",
        "activate",
        "deactivate",
        "dispose",
        "isDisposed",
        "registerCleanup",
      ].every((name) => typeof value[name] === "function")
    );
  }
  // Parser-installed controllers and prepare hooks can publish before failing.
  // Only take the current document API created after this startup owner loaded.
  function newPublicPage() {
    const candidate = window.GuidePage;
    return candidate !== initialPublicPage && validPage(candidate)
      ? candidate
      : null;
  }
  function ownedPage() {
    return (
      page ||
      (["unconfigured", "configured", "starting"].includes(phase)
        ? newPublicPage()
        : null)
    );
  }
  function disposePage(value) {
    if (!validPage(value) || disposedPages.has(value) || value.isDisposed()) {
      return;
    }
    disposedPages.add(value);
    try {
      value.dispose();
    } catch (error) {
      report(error);
    }
  }
  function dispose() {
    if (releasing) {
      return false;
    }
    if (phase === "disposed") {
      disposePage(newPublicPage());
      return false;
    }
    const owned = ownedPage();
    releasing = true;
    phase = "disposed";
    release(guardReleases);
    release(releases);
    page = null;
    route = null;
    preparedReady = false;
    initialContext = null;
    disposePage(owned);
    releasing = false;
    return true;
  }
  function attached() {
    return !ownerFrame || ownerFrame.isConnected;
  }
  function isCurrent() {
    if (!attached()) {
      dispose();
      return false;
    }
    return phase === "starting" || phase === "ready";
  }
  function fail(error) {
    if (phase === "ready") {
      return false;
    }
    if (phase === "failed" || phase === "disposed") {
      disposePage(newPublicPage());
      return false;
    }
    if (!attached()) {
      dispose();
      return false;
    }
    const owned = ownedPage();
    phase = "failed";
    releasing = true;
    release(guardReleases);
    release(releases);
    page = null;
    route = null;
    preparedReady = false;
    initialContext = null;
    disposePage(owned);
    releasing = false;
    report(error);
    if (configuration?.embedded) {
      send("stardew-bootstrap-error");
    }
    return true;
  }
  function configure({ kind, embedded }) {
    if (!kinds.includes(kind) || typeof embedded !== "boolean") {
      throw new TypeError("Invalid page startup configuration");
    }
    if (configuration) {
      if (configuration.kind !== kind || configuration.embedded !== embedded) {
        throw new TypeError("Page startup is already configured");
      }
      return phase !== "failed" && phase !== "disposed";
    }
    if (phase !== "unconfigured") {
      return false;
    }
    configuration = Object.freeze({ kind, embedded });
    phase = "configured";
    return true;
  }
  function onRoute(event) {
    if (
      !isCurrent() ||
      parked ||
      phase !== "ready" ||
      !configuration.embedded ||
      event.source !== window.parent ||
      event.data?.type !== "stardew-route" ||
      event.data.protocolVersion !== 1
    ) {
      return;
    }
    route?.(event.data);
  }
  function onPageHide(event) {
    if (!event.persisted) {
      dispose();
      return;
    }
    parked = true;
    if (isCurrent() && phase === "ready") {
      page.deactivate();
    }
  }
  function onPageShow(event) {
    if (!event.persisted) {
      return;
    }
    parked = false;
    if (!isCurrent()) {
      return;
    }
    if (phase === "starting") {
      try {
        finish();
      } catch (error) {
        fail(error);
      }
      return;
    }
    if (phase === "ready" && !ownerFrame?.hidden) {
      page.activate();
    }
  }
  function finish() {
    if (!isCurrent() || phase !== "starting" || parked || !preparedReady) {
      return;
    }
    if (page.isDisposed()) {
      dispose();
      return;
    }
    if (!configuration.embedded) {
      page.activate(initialContext);
      if (!isCurrent() || page.isDisposed()) {
        dispose();
        return;
      }
    }
    phase = "ready";
    preparedReady = false;
    initialContext = null;
    release(guardReleases);
    if (configuration.embedded) {
      send("stardew-ready");
    }
  }
  function accept(prepared) {
    const candidate = prepared?.page;
    if (!isCurrent()) {
      disposePage(candidate);
      return;
    }
    if (!prepared || typeof prepared !== "object" || !validPage(candidate)) {
      throw new TypeError("Invalid prepared page contract");
    }
    page = candidate;
    if (
      (prepared.route !== null && typeof prepared.route !== "function") ||
      !prepared.initialContext ||
      typeof prepared.initialContext !== "object" ||
      Array.isArray(prepared.initialContext)
    ) {
      throw new TypeError("Invalid prepared page contract");
    }
    route = prepared.route;
    initialContext = prepared.initialContext;
    page.registerCleanup(dispose);
    if (!isCurrent() || page.isDisposed()) {
      dispose();
      return;
    }
    if (page.init() === false || !isCurrent() || page.isDisposed()) {
      dispose();
      return;
    }
    window.initGuideHelp?.(configuration.kind);
    if (!isCurrent() || page.isDisposed()) {
      dispose();
      return;
    }
    preparedReady = true;
    finish();
  }
  function start() {
    if (starting || phase === "failed" || phase === "disposed") {
      return;
    }
    starting = true;
    try {
      const entry = window.GuidePageEntry;
      const embedded = window.GuideConditionRuntime?.embedded;
      if (
        !entry ||
        !kinds.includes(entry.kind) ||
        typeof entry.prepare !== "function" ||
        typeof embedded !== "boolean"
      ) {
        throw new TypeError("Missing current page entry");
      }
      if (!configuration) {
        configure({ kind: entry.kind, embedded });
      }
      if (
        configuration.kind !== entry.kind ||
        configuration.embedded !== embedded
      ) {
        throw new TypeError("Page entry does not match its startup context");
      }
      phase = "starting";
      if (!isCurrent()) {
        return;
      }
      const prepared = entry.prepare({ isCurrent });
      if (prepared && typeof prepared.then === "function") {
        Promise.resolve(prepared).then(accept).catch(fail);
      } else {
        accept(prepared);
      }
    } catch (error) {
      fail(error);
    }
  }
  // Independent reports also need parser-error coverage before configuration.
  const failed = (event) =>
    fail(
      event.error ||
        event.reason ||
        new Error("Page resource failed during startup"),
    );
  listen(window, "error", failed, undefined, guardReleases);
  listen(window, "unhandledrejection", failed, undefined, guardReleases);
  listen(window, "message", onRoute);
  listen(window, "pagehide", onPageHide);
  listen(window, "pageshow", onPageShow);
  window.GuidePageStartup = Object.freeze({
    configure,
    fail,
    dispose,
    isCurrent,
    current: () =>
      Object.freeze({
        phase,
        kind: configuration?.kind ?? null,
        embedded: configuration?.embedded ?? null,
      }),
  });
  if (document.readyState === "loading") {
    listen(document, "DOMContentLoaded", start, { once: true });
  } else {
    queueMicrotask(start);
  }
})();
