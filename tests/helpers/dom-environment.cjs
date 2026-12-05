// Explicit offline DOM helper. Executes complete product scripts unchanged; no browser layout claims.
const vm = require("node:vm");
require("../../.build/dependencies/html-qa/basichtml.cjs");
function environment(html, storage = new Map(), options = {}) {
  const hosts = require("./read-handbook.cjs").extractTemplateHosts(html);
  const templateValues = {
    ...Object.fromEntries(hosts.map((host) => [host.id, host.content])),
    ...options.templateValues,
  };
  for (const host of hosts) {
    html = html.replace(host.markup, host.emptyMarkup);
  }
  const stats = options.stats;
  const w = basicHTML.init();
  const doc = w.document;
  const P = w.HTMLElement.prototype;
  const split = (s) => s.split(/,(?![^()]*\))/).map((x) => x.trim());
  function match(el, s) {
    if (!el.tagName) {
      return false;
    }
    let ok = true;
    s = s.replace(/:not\(([^)]+)\)/g, (_, v) => {
      if (match(el, v)) {
        ok = false;
      }
      return "";
    });
    s = s.replace(
      /\[([\w-]+)(?:(\^?=)["']?([^"'\]]*)["']?)?\]/g,
      (_, k, op, v) => {
        const a = el.getAttribute(k);
        if (op === "=") {
          ok = ok && a === v;
        } else if (op === "^=") {
          ok = ok && a?.startsWith(v);
        } else {
          ok = ok && el.hasAttribute(k);
        }
        return "";
      },
    );
    for (const [, type, name] of s.matchAll(/([.#])([\w-]+)/g)) {
      ok = ok && (type === "#" ? el.id === name : el.classList.contains(name));
    }
    const tag = s.match(/^[\w-]+/);
    return ok && (!tag || el.tagName.toLowerCase() === tag[0].toLowerCase());
  }
  function selector(el, s) {
    const parts = s.replace(/>/g, " > ").trim().split(/\s+/);
    let i = parts.length - 1;
    let p = el;
    if (!match(p, parts[i--])) {
      return false;
    }
    while (i >= 0) {
      if (parts[i] === ">") {
        p = p.parentElement;
        i--;
        if (!p || !match(p, parts[i--])) {
          return false;
        }
      } else {
        p = p.parentElement;
        while (p && !match(p, parts[i])) {
          p = p.parentElement;
        }
        if (!p) {
          return false;
        }
        i--;
      }
    }
    return true;
  }
  function queryAll(s) {
    const all = [];
    const walk = (n) => {
      for (const c of n.children || []) {
        all.push(c);
        walk(c);
      }
    };
    walk(this);
    return all.filter((el) => split(s).some((part) => selector(el, part)));
  }
  for (const p of [P, Object.getPrototypeOf(doc)]) {
    p.querySelectorAll = queryAll;
    p.querySelector = function (s) {
      return this.querySelectorAll(s)[0] || null;
    };
  }
  P.closest = function (s) {
    let p = this;
    while (p) {
      if (split(s).some((v) => selector(p, v))) {
        return p;
      }
      p = p.parentElement;
    }
    return null;
  };
  P.contains = function (n) {
    while (n) {
      if (n === this) {
        return true;
      }
      n = n.parentNode;
    }
    return false;
  };
  P.replaceChildren = function (...nodes) {
    while (this.firstChild) {
      this.removeChild(this.firstChild);
    }
    this.append(...nodes);
  };
  // ChildNode insertion is variadic in the browser, including comment anchors.
  for (const prototype of [P, Object.getPrototypeOf(doc.createComment(""))]) {
    Object.defineProperty(prototype, "isConnected", {
      configurable: true,
      get() {
        for (let current = this; current; current = current.parentNode) {
          if (
            current.nodeType === 9 ||
            current === this.ownerDocument?.documentElement
          ) {
            return true;
          }
        }
        return false;
      },
    });
    prototype.before = function (...nodes) {
      const parent = this.parentNode;
      if (parent) {
        for (const node of nodes) {
          parent.insertBefore(
            typeof node === "string" ? doc.createTextNode(node) : node,
            this,
          );
        }
      }
    };
    prototype.after = function (...nodes) {
      const parent = this.parentNode;
      const reference = this.nextSibling;
      if (parent) {
        for (const node of nodes) {
          parent.insertBefore(
            typeof node === "string" ? doc.createTextNode(node) : node,
            reference,
          );
        }
      }
    };
    prototype.replaceWith = function (...nodes) {
      const parent = this.parentNode;
      if (parent) {
        this.before(...nodes);
        parent.removeChild(this);
      }
    };
  }
  P.addEventListener = function (type, fn) {
    ((this._events ??= {})[type] ??= []).push(fn);
  };
  doc.addEventListener = P.addEventListener;
  P.removeEventListener = function (type, fn) {
    const callbacks = this._events?.[type];
    if (callbacks) {
      this._events[type] = callbacks.filter((callback) => callback !== fn);
    }
  };
  doc.removeEventListener = P.removeEventListener;
  // Native events fix the propagation path before invoking any listener. A
  // listener may detach its target while a document outside-click listener
  // must still see the original ancestors through the public composedPath API.
  P.dispatchEvent = function (e) {
    e.target = this;
    const path = [];
    for (let target = this; target; target = target.parentNode) {
      path.push(target);
    }
    if (path.at(-1) === doc) {
      path.push(context.window);
    }
    e.composedPath = () => [...path];
    let stopped = false;
    const stop = e.stopPropagation;
    e.stopPropagation = () => {
      stopped = true;
      stop?.();
    };
    for (const target of path) {
      for (const fn of (target === context.window
        ? handlers[e.type]
        : target._events?.[e.type]) || []) {
        fn.call(target, e);
      }
      if (
        stopped ||
        !(e.bubbles || (options.bubbleClicks && e.type === "click"))
      ) {
        break;
      }
    }
  };
  P.click = function () {
    this.dispatchEvent({
      type: "click",
      preventDefault() {},
      stopPropagation() {},
    });
  };
  P.insertRow = function () {
    const e = doc.createElement("tr");
    this.append(e);
    return e;
  };
  P.insertCell = function (i = -1) {
    const e = doc.createElement("td");
    if (i < 0 || i >= this.children.length) {
      this.append(e);
    } else {
      this.insertBefore(e, this.children[i]);
    }
    return e;
  };
  P.add = function (o) {
    this.append(o);
  };
  P.showModal = function () {
    this.open = true;
  };
  P.close = function () {
    this.open = false;
  };
  P.focus = function () {};
  // Match browser boolean-attribute reflection; basicHTML otherwise leaves a
  // stale hidden attribute after setting hidden=false during route changes.
  Object.defineProperty(P, "hidden", {
    configurable: true,
    get() {
      return this.hasAttribute("hidden");
    },
    set(value) {
      if (value) {
        this.setAttribute("hidden", "");
      } else {
        this.removeAttribute("hidden");
      }
    },
  });
  Object.defineProperty(P, "open", {
    configurable: true,
    get() {
      return this.hasAttribute("open");
    },
    set(value) {
      if (value) {
        this.setAttribute("open", "");
      } else {
        this.removeAttribute("open");
      }
    },
  });
  Object.defineProperty(P, "cellIndex", {
    configurable: true,
    get() {
      return [...this.parentElement.children].indexOf(this);
    },
  });
  Object.defineProperties(P, {
    rows: {
      configurable: true,
      get() {
        return this.tagName === "TABLE"
          ? this.querySelectorAll("tr")
          : [...this.children];
      },
    },
    cells: {
      configurable: true,
      get() {
        return [...this.children];
      },
    },
    tHead: {
      configurable: true,
      get() {
        return this.querySelector("thead");
      },
    },
    tBodies: {
      configurable: true,
      get() {
        return this.querySelectorAll("tbody");
      },
    },
    options: {
      configurable: true,
      get() {
        return this.querySelectorAll("option");
      },
    },
    selectedOptions: {
      configurable: true,
      get() {
        return this.querySelectorAll("option").filter(
          (o) => o.value === this.value,
        );
      },
    },
    value: {
      configurable: true,
      get() {
        return (
          this._value ??
          this.getAttribute("value") ??
          (this.tagName === "SELECT"
            ? ((
                this.querySelectorAll("option").find((o) =>
                  o.hasAttribute("selected"),
                ) || this.querySelector("option")
              )?.value ?? "")
            : "")
        );
      },
      set(v) {
        this._value = String(v);
      },
    },
    checked: {
      configurable: true,
      get() {
        return this._checked ?? this.hasAttribute("checked");
      },
      set(v) {
        this._checked = !!v;
      },
    },
  });
  const uppercase = (e) => {
    if (e.tagName) {
      Object.defineProperty(e, "tagName", {
        configurable: true,
        value: e.tagName.toUpperCase(),
      });
      if (e.tagName === "IFRAME" && !e.contentWindow) {
        e.contentWindow = { postMessage() {} };
      }
      Object.defineProperty(e, "focus", {
        configurable: true,
        value: function () {},
      });
      Object.defineProperty(e, "click", {
        configurable: true,
        value: function () {
          this.dispatchEvent({
            type: "click",
            preventDefault() {},
            stopPropagation() {},
          });
        },
      });
    }
    for (const c of e.children || []) {
      uppercase(c);
    }
  };
  function normalize(root) {
    uppercase(root);
    // basicHTML treats colgroup as void and dynamic tags as lowercase. Apply
    // the browser-shaped DOM shim to actual lazy parsing too, without opening
    // or prehydrating any product content on behalf of the test.
    const tables = [
      ...(root.tagName === "TABLE" ? [root] : []),
      ...root.querySelectorAll("table"),
    ];
    for (const table of tables) {
      const group = table.querySelector("colgroup");
      if (group) {
        group.append(...table.querySelectorAll("col"));
      }
    }
  }
  let owner = P;
  while (owner && !Object.getOwnPropertyDescriptor(owner, "innerHTML")) {
    owner = Object.getPrototypeOf(owner);
  }
  const inner = Object.getOwnPropertyDescriptor(owner, "innerHTML");
  const nativeSet = inner.set._basicHTMLSetter || inner.set;
  const setHTML = function (value) {
    nativeSet.call(this, value);
    normalize(this);
  };
  setHTML._basicHTMLSetter = nativeSet;
  Object.defineProperty(P, "innerHTML", { ...inner, set: setHTML });
  // basicHTML does not consistently tokenize executable script text as raw
  // text (for example the decoder's i<binary.length). Keep script hosts in
  // the DOM, then execute the original, unchanged source below.
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  const scriptType = (attributes) =>
    (
      attributes
        .match(/\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i)
        ?.slice(1)
        .find((value) => value !== undefined) || ""
    ).toLowerCase();
  const executable = (attributes) =>
    [
      "",
      "text/javascript",
      "application/javascript",
      "text/ecmascript",
      "application/ecmascript",
    ].includes(scriptType(attributes));
  doc.documentElement.innerHTML = html.replace(
    /<script\b([^>]*)>([\s\S]*?)<\/script>/gi,
    (_, attributes) => "<script" + attributes + "></script>",
  );
  doc.documentElement.dataset.appKind =
    html.match(/data-app-kind="([^"]+)"/)?.[1] || "shell";
  doc.body.className = html.match(/<body[^>]*class="([^"]+)"/)?.[1] || "";
  const profile = html.match(/data-guide-profile="([^"]+)"/)?.[1];
  if (profile) {
    doc.documentElement.dataset.guideProfile = profile;
  }
  const create = doc.createElement.bind(doc);
  doc.createElement = (n) => {
    const e = create(n);
    if (stats) {
      stats.created++;
    }
    uppercase(e);
    return e;
  };
  const dataScripts = scripts.filter((match) => !executable(match[1]));
  for (const match of dataScripts) {
    const id = match[1].match(/id=["']([^"']+)["']/)?.[1];
    if (id) {
      const node = doc.getElementById(id);
      if (!node) {
        throw new Error("Missing data script " + id);
      }
      node.textContent = match[2];
    }
  }
  for (const [id, value] of Object.entries(options.jsonValues || {})) {
    const node = doc.getElementById(id);
    if (!node) {
      throw new Error("Missing JSON script " + id);
    }
    node.textContent =
      typeof value === "string" ? value : JSON.stringify(value);
  }
  for (const [id, value] of Object.entries(templateValues)) {
    const node = doc.getElementById(id);
    if (!node || node.tagName !== "TEMPLATE" || typeof value !== "string") {
      throw new Error("Missing template host " + id);
    }
    Object.defineProperty(node, "innerHTML", {
      configurable: true,
      writable: true,
      value: "<noscript data-guide-source>" + value + "</noscript>",
    });
    const raw = {
      nodeType: 1,
      tagName: "NOSCRIPT",
      textContent: value,
      matches: (selector) => selector === "noscript[data-guide-source]",
      hasAttribute: (name) => name === "data-guide-source",
    };
    Object.defineProperty(node, "content", {
      configurable: true,
      value: {
        children: [raw],
        childNodes: [raw],
        querySelector: (selector) =>
          selector === "noscript[data-guide-source]" ? raw : null,
        querySelectorAll: (selector) =>
          selector === "noscript[data-guide-source]" ? [raw] : [],
      },
    });
  }
  const frameElement = Object.hasOwn(options, "pageContext")
    ? {
        isConnected: true,
        hidden: false,
        getAttribute: (name) =>
          name === "data-guide-page-context"
            ? JSON.stringify(options.pageContext)
            : null,
      }
    : null;
  const handlers = {};
  const messages = [];
  const parent = { postMessage: (m) => messages.push(m) };
  const window = {
    parent,
    frameElement,
    addEventListener: (t, f) => (handlers[t] ??= []).push(f),
    removeEventListener: (t, f) => {
      if (handlers[t]) {
        handlers[t] = handlers[t].filter((callback) => callback !== f);
      }
    },
    scrollTo: () => {},
  };
  // The offline DOM does not simulate viewport geometry.
  const media = new Map();
  const matchMedia = (query) => {
    if (!media.has(query)) {
      const listeners = new Set();
      media.set(query, {
        media: query,
        matches: false,
        addEventListener(type, callback) {
          if (type === "change") {
            listeners.add(callback);
          }
        },
        removeEventListener(type, callback) {
          if (type === "change") {
            listeners.delete(callback);
          }
        },
      });
    }
    return media.get(query);
  };
  // Queue browser frame work explicitly; this fixture does not invent layout.
  const animationFrames = new Map();
  let nextAnimationFrame = 0;
  const context = vm.createContext({
    ...window,
    parent,
    document: doc,
    console,
    Map,
    Set,
    Intl,
    Number,
    JSON,
    URL,
    matchMedia,
    structuredClone,
    queueMicrotask,
    DecompressionStream: Object.hasOwn(options, "DecompressionStream")
      ? options.DecompressionStream
      : DecompressionStream,
    setTimeout,
    clearTimeout,
    requestAnimationFrame: (callback) => {
      const id = ++nextAnimationFrame;
      animationFrames.set(id, callback);
      return id;
    },
    cancelAnimationFrame: (id) => animationFrames.delete(id),
    Blob,
    Response,
    TextDecoder,
    TextEncoder,
    Uint8Array,
    atob,
    Event: class {
      constructor(type) {
        this.type = type;
      }
    },
    Option: function (t, v) {
      const e = doc.createElement("option");
      e.textContent = t;
      e.value = v;
      e.setAttribute("value", v);
      return e;
    },
    localStorage: {
      getItem: (k) => storage.get(k) ?? null,
      setItem: (k, v) => (
        stats && (stats.storageWrites++, stats.writtenKeys.push(k)),
        storage.set(k, String(v))
      ),
    },
    location: {
      hash: options.initialHash || "",
      href: options.href || "file:///C:/guide/index.html",
    },
  });
  context.window = context;
  doc.readyState = "loading";
  for (const m of scripts) {
    if (
      !executable(m[1]) ||
      (options.skipAutowidth && m[2].includes("window.fitReportTable=fit;"))
    ) {
      continue;
    }
    vm.runInContext(m[2], context, { timeout: options.timeout || 120000 });
  }
  doc.readyState = "interactive";
  for (const callback of [...(doc._events?.DOMContentLoaded || [])]) {
    callback.call(doc, { type: "DOMContentLoaded", target: doc });
  }
  doc.readyState = "complete";
  return {
    doc,
    context,
    messages,
    storage,
    handlers,
    route(view, season) {
      for (const fn of handlers.message || []) {
        fn({
          source: parent,
          data: { type: "stardew-route", protocolVersion: 1, view, season },
        });
      }
    },
    message(data) {
      for (const fn of handlers.message || []) {
        fn({ source: parent, data });
      }
    },
    change(e, value) {
      e.value = value;
      e.dispatchEvent({ type: "change" });
    },
  };
}
function createEnvironment(options = {}) {
  return (html, storage = new Map()) => environment(html, storage, options);
}
module.exports = { environment, createEnvironment };
