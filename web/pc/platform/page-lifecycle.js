(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.GuidePageLifecycle = api;
  }
})(typeof window === "undefined" ? globalThis : window, () => {
  "use strict";
  // Own one current preference snapshot, one condition subscription and one
  // active rendering boundary. Participants own their actual DOM/resources.
  function create({
    readPreferences,
    savePreferences,
    readConditions,
    normalizeConditions,
    subscribeConditions,
    render = () => {},
    onDeactivate = () => {},
    onDispose = () => {},
  }) {
    let initialized = false;
    let active = false;
    let disposed = false;
    let preferences;
    let conditions;
    let context = {};
    let revision = 0;
    let release;
    let unsaved = false;
    const participants = new Set();
    function acceptConditions(value) {
      const next = normalizeConditions(value);
      if (
        conditions &&
        (next.revision < conditions.revision ||
          JSON.stringify(next) === JSON.stringify(conditions))
      ) {
        return false;
      }
      conditions = next;
      return true;
    }
    function snapshot() {
      const token = revision;
      return {
        preferences,
        conditions,
        context,
        revision: token,
        isCurrent: () => active && !disposed && revision === token,
      };
    }
    function draw() {
      if (!active || disposed) {
        return;
      }
      const current = snapshot();
      render(preferences, conditions, context, current);
      for (const participant of [...participants]) {
        if (!current.isCurrent()) {
          break;
        }
        participant.render?.(current);
      }
    }
    function init() {
      if (disposed) {
        return false;
      }
      if (initialized) {
        return true;
      }
      initialized = true;
      preferences = readPreferences();
      acceptConditions(readConditions());
      release = subscribeConditions(updateConditions);
      return true;
    }
    function activate(next = {}) {
      if (!init()) {
        return false;
      }
      const latest = unsaved ? preferences : readPreferences();
      const changedPreferences =
        JSON.stringify(latest) !== JSON.stringify(preferences);
      const changedConditions = acceptConditions(
        next.conditions || readConditions(),
      );
      const { conditions: unused, ...values } = next;
      const nextContext = { ...context, ...values };
      const changedContext =
        JSON.stringify(nextContext) !== JSON.stringify(context);
      preferences = latest;
      context = nextContext;
      if (
        active &&
        !changedPreferences &&
        !changedConditions &&
        !changedContext
      ) {
        return true;
      }
      active = true;
      revision++;
      draw();
      return true;
    }
    function updateConditions(value) {
      if (!initialized || disposed) {
        return false;
      }
      if (!acceptConditions(value)) {
        return false;
      }
      revision++;
      draw();
      return true;
    }
    function updatePreferences(action) {
      if (!active || disposed) {
        return false;
      }
      const latest = unsaved ? preferences : readPreferences();
      preferences = action(latest);
      unsaved = savePreferences(preferences) === false;
      revision++;
      draw();
      return true;
    }
    function deactivate() {
      if (disposed || !active) {
        return false;
      }
      active = false;
      revision++;
      onDeactivate();
      for (const participant of [...participants]) {
        participant.deactivate?.();
      }
      return true;
    }
    function register(participant) {
      if (disposed) {
        return () => {};
      }
      if (!participant || typeof participant !== "object") {
        throw new TypeError("Page participant must be an object");
      }
      participants.add(participant);
      if (active) {
        participant.render?.(snapshot());
      }
      let registered = true;
      return () => {
        if (!registered) {
          return;
        }
        registered = false;
        if (participants.delete(participant)) {
          participant.dispose?.();
        }
      };
    }
    function registerCleanup(cleanup) {
      if (typeof cleanup !== "function") {
        throw new TypeError("Page cleanup must be a function");
      }
      if (disposed) {
        cleanup();
        return () => {};
      }
      return register({ dispose: cleanup });
    }
    function dispose() {
      if (disposed) {
        return false;
      }
      deactivate();
      disposed = true;
      revision++;
      release?.();
      release = null;
      for (const participant of [...participants]) {
        participant.dispose?.();
      }
      participants.clear();
      onDispose();
      return true;
    }
    return Object.freeze({
      init,
      activate,
      updateConditions,
      updatePreferences,
      deactivate,
      dispose,
      register,
      registerCleanup,
      isActive: () => active && !disposed,
      isDisposed: () => disposed,
      current: () => ({ preferences, conditions, context, revision }),
    });
  }
  return Object.freeze({ create });
});
