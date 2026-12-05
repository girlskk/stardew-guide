const WORK = require("node:path").resolve(__dirname, "../..");
// Deterministic DOM-contract checks. These do not launch a browser or time layout.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync(
  require("node:path").join(WORK, "web/pc/ui/table-autowidth.js"),
  "utf8",
);

function fixture({
  raf = true,
  managed = true,
  ready = true,
  fonts = false,
} = {}) {
  const log = [];
  const frames = [];
  const events = {};
  const documentEvents = {};
  const registrations = [];
  const fontEvents = {};
  const observations = [];
  const layouts = new WeakMap();
  let mutations;
  class Element {
    constructor(tag, name = tag) {
      this.nodeType = 1;
      this.tagName = tag.toUpperCase();
      this.name = name;
      this.childNodes = [];
      this.parentElement = null;
      this.hidden = false;
      this.open = false;
      this.dataset = {};
      this.attributes = {};
      this.css = {};
      this._width = 0;
      this.intrinsicWidth = 0;
      const classes = (this._classes = new Set());
      this.classList = {
        contains: (c) => classes.has(c),
        add: (c) => {
          classes.add(c);
          log.push("class:" + this.name);
        },
        toggle: (c, on) => {
          if (on) {
            classes.add(c);
          } else {
            classes.delete(c);
          }
        },
      };
      const values = new Map();
      const priorities = new Map();
      this.style = {
        getPropertyValue: (k) => values.get(k) || "",
        getPropertyPriority: (k) => priorities.get(k) || "",
        setProperty: (k, v, p) => {
          values.set(k, v);
          priorities.set(k, p);
          log.push("write:" + this.name + ":" + k);
        },
      };
    }
    append(...nodes) {
      for (const node of nodes) {
        node.parentElement = this;
        this.childNodes.push(node);
      }
    }
    get children() {
      return this.childNodes.filter((node) => node.nodeType === 1);
    }
    get textContent() {
      return this.childNodes.map((node) => node.textContent).join("");
    }
    get outerHTML() {
      return JSON.stringify([
        this.tagName,
        this.attributes,
        this.dataset,
        this.hidden,
        this.open,
        this.css,
        [...this._classes],
        this.childNodes.map((node) =>
          node.nodeType === 1 ? node.outerHTML : node.textContent,
        ),
      ]);
    }
    get isConnected() {
      let node = this;
      while (node.parentElement) {
        node = node.parentElement;
      }
      return node === html;
    }
    get rows() {
      log.push("rows:" + this.name);
      return this.descendants().filter(
        (node) => node.tagName === "TR" && node.closest("table") === this,
      );
    }
    get cells() {
      return this.children.filter((node) =>
        ["TD", "TH"].includes(node.tagName),
      );
    }
    get clientWidth() {
      log.push("read:" + this.name + ":clientWidth");
      return this._width;
    }
    getAttribute(k) {
      return this.attributes[k] ?? null;
    }
    contains(node) {
      return (
        node === this ||
        this.childNodes.some(
          (child) => child.nodeType === 1 && child.contains(node),
        )
      );
    }
    descendants() {
      return this.children.flatMap((child) => [child, ...child.descendants()]);
    }
    matches(selector) {
      return selector === "[hidden]"
        ? this.hidden
        : /^\[[\w-]+\]$/.test(selector)
          ? this.getAttribute(selector.slice(1, -1)) !== null
          : selector.startsWith(".")
            ? this.classList.contains(selector.slice(1))
            : this.tagName === selector.toUpperCase();
    }
    closest(selector) {
      for (let node = this; node; node = node.parentElement) {
        if (node.matches(selector)) {
          return node;
        }
      }
      return null;
    }
    querySelectorAll(selector) {
      if (selector === "colgroup > col") {
        return this.descendants().filter(
          (node) =>
            node.tagName === "COL" && node.parentElement.tagName === "COLGROUP",
        );
      }
      return this.descendants().filter((node) => node.matches(selector));
    }
    getBoundingClientRect() {
      log.push("read:" + this.name + ":rect");
      return { width: this.intrinsicWidth };
    }
  }
  const html = new Element("html");
  const body = new Element("body");
  const main = new Element("main");
  html.append(body);
  body.append(main);
  if (managed) {
    html.dataset.appKind = "unrelated-domain";
  }
  if (ready) {
    main.classList.add("app-ready");
  }
  const document = {
    documentElement: html,
    body,
    createElement: (tag) =>
      tag === "canvas"
        ? {
            getContext: () => ({
              measureText: (text) => ({ width: text.length * 8 }),
            }),
          }
        : new Element(tag),
    querySelectorAll: (selector) => {
      log.push("discover");
      return html.querySelectorAll(selector);
    },
    addEventListener: (name, fn) => {
      documentEvents[name] = fn;
    },
  };
  if (fonts) {
    document.fonts = {
      ready: {
        then: (fn) => {
          fontEvents.ready = fn;
        },
      },
      addEventListener: (name, fn) => {
        fontEvents[name] = fn;
      },
    };
  }
  const parent = {};
  const window = {
    parent,
    addEventListener: (name, fn) => {
      events[name] = fn;
    },
    GuidePcPresentation: { columns: (table) => layouts.get(table) ?? [] },
  };
  if (managed) {
    window.reportVisibility = {
      isVisible: () => true,
      register: (fn, priority) => registrations.push({ fn, priority }),
    };
  }
  const globals = {
    window,
    parent,
    document,
    console,
    MutationObserver: class {
      constructor(fn) {
        mutations = fn;
      }
      observe(target) {
        observations.push(target);
      }
    },
    getComputedStyle: (el) => {
      log.push("read:" + el.name + ":style");
      return {
        font: "14px Test",
        display: ["DIV", "P", "MAIN", "BODY", "HTML"].includes(el.tagName)
          ? "block"
          : el.tagName === "TABLE"
            ? "table"
            : ["TD", "TH"].includes(el.tagName)
              ? "table-cell"
              : "inline",
        visibility: "visible",
        paddingLeft: "0px",
        paddingRight: "0px",
        ...el.css,
      };
    },
  };
  if (raf) {
    globals.requestAnimationFrame = (fn) => frames.push(fn);
  }
  function text(value) {
    return { nodeType: 3, textContent: value, parentElement: null };
  }
  function table(
    name,
    parent = main,
    labels = ["short", "a considerably longer label"],
  ) {
    const box = new Element("div", name + "-box");
    const table = new Element("table", name);
    const group = new Element("colgroup");
    const row = new Element("tr");
    parent.append(box);
    box.append(table);
    table.append(group, row);
    for (const label of labels) {
      const col = new Element("col");
      const cell = new Element("td", name + "-" + label);
      cell.append(text(label));
      group.append(col);
      row.append(cell);
    }
    return { table, box, row, cells: row.cells, cols: group.children };
  }
  function flush() {
    while (frames.length) {
      frames.shift()();
    }
  }
  function run() {
    vm.runInNewContext(source, globals, { filename: "table-autowidth.js" });
  }
  return {
    Element,
    html,
    body,
    main,
    document,
    window,
    parent,
    events,
    documentEvents,
    registrations,
    fontEvents,
    observations,
    log,
    frames,
    text,
    table,
    run,
    flush,
    setLayout: (table, value) => layouts.set(table, value),
    mutate: (records) => mutations(records),
  };
}

function semanticFixture() {
  const f = fixture();
  const definitions = [
    { id: "entity", kind: "text", fixed: true },
    { id: "amount", kind: "number", unit: "g/item" },
    { id: "season", kind: "number", unit: "season" },
    { id: "details", kind: "text" },
  ];
  const t = f.table("semantic", f.main, [
    "Translated entity header",
    "Translated amount per item",
    "Translated season",
    "Translated detail",
  ]);
  t.cells.forEach((cell, index) => {
    cell.tagName = "TH";
    cell.dataset.columnId = definitions[index].id;
    t.cols[index].dataset.columnId = definitions[index].id;
  });
  t.table.tHead = { rows: [t.row] };
  const body = new f.Element("tbody");
  const row = new f.Element("tr");
  t.table.append(body);
  for (const [index, value] of [
    "A very long full entity name with metadata",
    "12.50",
    "spring summer fall winter",
    "Complete long details ".repeat(30),
  ].entries()) {
    const cell = new f.Element("td");
    cell.dataset.columnId = definitions[index].id;
    cell.append(f.text(value));
    row.append(cell);
  }
  body.append(row);
  f.setLayout(t.table, definitions);
  return {
    ...f,
    t,
    body,
    row,
    definitions,
    sizes: () =>
      t.cols.map((col) =>
        Number.parseFloat(col.style.getPropertyValue("width")),
      ),
  };
}

// Columns consume physical slots even when hidden, but hidden slots consume no
// width. Row filtering remains a separate preserving-cache contract below.
{
  const f = semanticFixture();
  f.t.cells[1].hidden = true;
  f.t.cols[1].hidden = true;
  f.row.cells[1].hidden = true;
  f.run();
  f.flush();
  assert.equal(f.sizes()[1], 0);
  assert.equal(
    Number.parseFloat(f.t.table.style.getPropertyValue("width")),
    f.sizes().reduce((a, b) => a + b, 0),
  );
  assert(f.sizes()[0] > 0 && f.sizes()[2] > 0 && f.sizes()[3] > 0);
  f.t.cells[1].hidden = false;
  f.t.cols[1].hidden = false;
  f.row.cells[1].hidden = false;
  f.log.length = 0;
  f.window.checkReportTable(f.t.table);
  f.flush();
  assert(
    f.sizes()[1] >= 56,
    "A reveal without observer delivery invalidates the hidden-slot fingerprint",
  );
  assert(f.log.includes("rows:semantic"));
  f.t.cells[1].hidden = true;
  f.t.cols[1].hidden = true;
  f.row.cells[1].hidden = true;
  f.mutate([
    { type: "attributes", target: f.t.cells[1], attributeName: "hidden" },
  ]);
  f.flush();
  assert.equal(
    f.sizes()[1],
    0,
    "An already measured column relinquishes all its budget when hidden",
  );
  for (let index = 1; index < 4; index++) {
    f.t.cells[index].hidden = true;
    f.t.cols[index].hidden = true;
    f.row.cells[index].hidden = true;
  }
  f.body.childNodes = [];
  f.window.fitReportTable(f.t.table);
  f.flush();
  assert.deepEqual(f.sizes().slice(1), [0, 0, 0]);
  assert(
    f.sizes()[0] > 0,
    "An empty result retains its visible fixed identity header",
  );
  f.t.cells[0].hidden = true;
  f.t.cols[0].hidden = true;
  f.window.checkReportTable(f.t.table);
  f.flush();
  assert.deepEqual(f.sizes(), [0, 0, 0, 0]);
  assert.equal(
    f.t.table.style.getPropertyValue("width"),
    "0px",
    "A generic all-hidden table has a finite zero budget",
  );
}

{
  const f = semanticFixture();
  f.run();
  f.flush();
  f.log.length = 0;
  f.window.checkReportTable(f.t.table);
  f.flush();
  assert(
    !f.log.some(
      (entry) => entry.startsWith("rows:") || entry.startsWith("write:"),
    ),
    "The same semantic columns reuse the measured widths",
  );
  f.t.box._width = 1200;
  f.window.checkReportTable(f.t.table);
  f.flush();
  assert.equal(
    Number.parseFloat(f.t.table.style.getPropertyValue("width")),
    1200,
  );
  const desktop = f.sizes();
  f.t.box._width = 10;
  f.events.resize();
  f.flush();
  assert(f.sizes().every((size, index) => size <= desktop[index]));
  assert(
    Number.parseFloat(f.t.table.style.getPropertyValue("width")) > 10,
    "Desktop overflow never squeezes intrinsic content",
  );
  assert.equal(f.t.table.style.getPropertyValue("min-width"), "0");
  assert.equal(f.t.table.style.getPropertyPriority("min-width"), "important");
  const width = f.t.cols[0].style.getPropertyValue("width");
  f.t.cols[0].style.setProperty("width", width, "");
  f.window.fitReportTable(f.t.table, { preserve: true });
  f.flush();
  assert.equal(
    f.t.cols[0].style.getPropertyPriority("width"),
    "important",
    "Equal numeric width still restores important priority",
  );
}

// Explicit semantic CSS-pixel widths stay exact across content and cache changes.
{
  {
    const f = semanticFixture();
    f.definitions[0].fixedWidth = 52;
    f.run();
    f.flush();
    assert.equal(
      f.sizes()[0],
      52,
      "The declared width overrides intrinsic sizing",
    );
    const natural = f.sizes();
    f.log.length = 0;
    f.t.box._width = 1400;
    f.events.resize();
    f.flush();
    assert.equal(
      f.sizes()[0],
      52,
      "Container-only scaling keeps the declared column fixed",
    );
    assert(
      !f.log.includes("rows:semantic"),
      "A pure container resize reuses intrinsic widths",
    );
    const factor = (1400 - 52) / (natural.reduce((a, b) => a + b, 0) - 52);
    assert.deepEqual(
      f.sizes().slice(1),
      natural.slice(1).map((size) => size * factor),
    );
    assert(
      Math.abs(
        Number.parseFloat(f.t.table.style.getPropertyValue("width")) - 1400,
      ) < 1e-8,
    );

    f.t.box._width = 20;
    f.events.resize();
    f.flush();
    assert.equal(f.sizes()[0], 52);
    assert.deepEqual(
      f.sizes(),
      natural,
      "A narrow container does not shrink intrinsic or declared widths",
    );
    f.row.cells[0].childNodes[0].textContent = "Long action text ".repeat(500);
    const indivisible = new f.Element("span");
    indivisible.attributes["data-table-measure-nowrap"] = "";
    indivisible.intrinsicWidth = 3000;
    indivisible.append(
      f.text("Explicit column contents cannot widen its semantic budget"),
    );
    f.row.cells[0].append(indivisible);
    f.window.fitReportTable(f.t.table);
    f.flush();
    assert.equal(
      f.sizes()[0],
      52,
      "Neither long text nor nowrap marks enlarge an explicit column",
    );
    const spanningRow = new f.Element("tr");
    const span = new f.Element("td");
    const summary = new f.Element("span");
    span.attributes.colspan = "4";
    summary.attributes["data-table-measure-nowrap"] = "";
    summary.intrinsicWidth = 1800;
    summary.append(f.text("Spanning explanation"));
    span.append(summary);
    spanningRow.append(span);
    f.body.append(spanningRow);
    f.window.fitReportTable(f.t.table);
    f.flush();
    assert.equal(
      f.sizes()[0],
      52,
      "A colspan gives extra width only to flexible physical slots",
    );
    assert(f.sizes().reduce((a, b) => a + b, 0) >= 1800);
    for (const cell of [f.t.cells[0], f.row.cells[0], f.t.cols[0]]) {
      cell.hidden = true;
    }
    f.window.fitReportTable(f.t.table);
    f.flush();
    assert.equal(f.sizes()[0], 0, "A hidden declared column consumes no width");
    for (const cell of [f.t.cells[0], f.row.cells[0], f.t.cols[0]]) {
      cell.hidden = false;
    }
    f.window.checkReportTable(f.t.table);
    f.flush();
    assert.equal(f.sizes()[0], 52, "Revealing restores its exact declaration");
    const order = [1, 2, 3, 0];
    for (const row of [f.t.row, f.row]) {
      const cells = [...row.cells];
      row.childNodes = order.map((index) => cells[index]);
    }
    const group = f.t.cols[0].parentElement;
    group.childNodes = order.map((index) => f.t.cols[index]);
    f.window.fitReportTable(f.t.table);
    f.flush();
    assert.equal(group.children.at(-1).dataset.columnId, "entity");
    assert.equal(
      Number.parseFloat(group.children.at(-1).style.getPropertyValue("width")),
      52,
      "Widths follow semantic IDs after physical column reorder",
    );
    f.definitions[0].fixedWidth = 57.5;
    f.window.checkReportTable(f.t.table);
    f.flush();
    assert.equal(
      f.sizes()[0],
      57.5,
      "Changing the explicit width invalidates its context fingerprint",
    );
  }
  const f = semanticFixture();
  for (const [index, definition] of f.definitions.entries()) {
    definition.fixedWidth = 50 + index;
  }
  f.t.box._width = 2000;
  f.run();
  f.flush();
  assert.deepEqual(
    f.sizes(),
    [50, 51, 52, 53],
    "All-fixed tables do not allocate spare width to any column",
  );
  const withoutColumns = semanticFixture();
  withoutColumns.definitions[0].fixedWidth = 52;
  const group = withoutColumns.t.cols[0].parentElement;
  withoutColumns.t.table.childNodes = withoutColumns.t.table.childNodes.filter(
    (node) => node !== group,
  );
  group.parentElement = null;
  withoutColumns.run();
  withoutColumns.flush();
  assert.equal(
    withoutColumns.t.cells[0].style.getPropertyValue("width"),
    "52px",
  );
  assert.equal(
    withoutColumns.row.cells[0].style.getPropertyValue("width"),
    "52px",
    "Tables without a complete colgroup receive the same exact cell budget",
  );
}
{
  {
    const plain = semanticFixture();
    const absent = semanticFixture();
    absent.definitions[0].fixedWidth = undefined;
    for (const f of [plain, absent]) {
      f.t.box._width = 1400;
      f.run();
      f.flush();
    }
    assert.deepEqual(
      absent.sizes(),
      plain.sizes(),
      "Omitted and undefined width preserve the same sizing",
    );
    const small = semanticFixture();
    small.run();
    small.flush();
    const natural = small.sizes();
    const factor = 1400 / natural.reduce((a, b) => a + b, 0);
    assert.deepEqual(
      plain.sizes(),
      natural.map((size) => size * factor),
      "Undeclared desktop columns retain the original uniform-scale formula",
    );
  }
  for (const width of [0, -1, null, "52", NaN, Infinity, {}, [], true]) {
    const f = semanticFixture();
    f.definitions[0].fixedWidth = width;
    f.run();
    assert.throws(
      () => f.flush(),
      /positive finite CSS pixel number/,
      "Malformed explicit semantic widths are rejected: " + String(width),
    );
  }
}

// Match processing-comparison's real replaceChildren filtering: rows leave the
// observed body and the same cached nodes return later. No native layout needed.
function detachedFixture(count = 100) {
  const f = fixture({ fonts: true });
  const t = f.table("detached", f.main, ["Crop", "Price"]);
  const body = new f.Element("tbody");
  t.cells.forEach((cell) => (cell.tagName = "TH"));
  t.table.tHead = { rows: [t.row] };
  t.table.append(body);
  const rows = Array.from({ length: count }, (_, i) => {
    const row = new f.Element("tr", "record-" + i);
    const name = new f.Element("td", "name-" + i);
    const price = new f.Element("td", "price-" + i);
    name.append(f.text("Crop " + i));
    price.append(f.text("12345"));
    row.append(name, price);
    body.append(row);
    return row;
  });
  function replace(next, notify = true) {
    const old = [...body.children];
    old.forEach((row) => (row.parentElement = null));
    body.childNodes = [];
    body.append(...next);
    const record = {
      type: "childList",
      target: body,
      addedNodes: next,
      removedNodes: old,
    };
    if (notify) {
      f.mutate([record]);
      f.flush();
    }
    return record;
  }
  const width = (index) =>
    Number.parseFloat(t.cols[index].style.getPropertyValue("width"));
  f.run();
  f.flush();
  return { ...f, t, body, rows, replace, width };
}

{
  const f = detachedFixture();
  const initial = [f.width(0), f.width(1)];
  for (let repeat = 0; repeat < 3; repeat++) {
    for (const shown of [[f.rows[0]], [], f.rows]) {
      f.log.length = 0;
      f.replace(shown);
      assert(
        !f.log.some(
          (entry) =>
            entry.startsWith("rows:") ||
            entry.startsWith("read:") ||
            entry.startsWith("write:"),
        ),
        "filtering out and restoring measured nodes must not remeasure, read styles or rewrite widths",
      );
      assert.deepEqual(
        [f.width(0), f.width(1)],
        initial,
        "detach filtering preserves measured widths",
      );
    }
  }
  // A genuine visible change can refresh the table while other rows are out.
  // Their prior measurements must survive that cache refresh too.
  f.replace([f.rows[0]]);
  f.rows[0].cells[1].childNodes[0].textContent = "1234567890";
  f.mutate([
    { type: "characterData", target: f.rows[0].cells[1].childNodes[0] },
  ]);
  f.flush();
  assert(f.width(1) > initial[1]);
  f.log.length = 0;
  f.replace(f.rows);
  assert(
    !f.log.some(
      (entry) => entry.startsWith("rows:") || entry.startsWith("read:"),
    ),
    "unmodified detached rows survive another row measurement",
  );
  assert.deepEqual(
    f.observations,
    [f.document.body],
    "only document.body is observed; no retained per-row observer targets",
  );
  // Replacing an entire matrix must leave no observed old table/row targets.
  f.t.box.parentElement.childNodes = f.t.box.parentElement.childNodes.filter(
    (node) => node !== f.t.box,
  );
  f.t.box.parentElement = null;
  f.log.length = 0;
  f.mutate([
    {
      type: "childList",
      target: f.main,
      addedNodes: [],
      removedNodes: [f.t.box],
    },
  ]);
  f.flush();
  assert.equal(f.observations.length, 1);
  assert(!f.log.some((entry) => entry.startsWith("rows:")));
}

{
  const f = detachedFixture(2);
  const row = f.rows[1];
  const initial = f.width(0);
  f.replace([f.rows[0]]);
  // No MutationObserver notification: this edit happens after removal delivery.
  row.cells[0].childNodes[0].textContent =
    "A genuinely changed detached crop name";
  f.log.length = 0;
  f.replace(f.rows);
  assert(f.log.includes("rows:detached"));
  assert(
    f.width(0) > initial,
    "off-DOM text changes are measured when restored",
  );
  f.replace([f.rows[0]]);
  const originalText = row.cells[1].textContent;
  const strong = new f.Element("strong");
  strong.append(f.text(originalText));
  row.cells[1].childNodes = [];
  row.cells[1].append(strong);
  f.log.length = 0;
  f.replace(f.rows);
  assert(
    f.log.includes("rows:detached"),
    "off-DOM markup changes with identical text also invalidate",
  );
  // A changed hidden descendant must not retain a stale seen marker after its
  // restored row is measured with that descendant still hidden.
  f.replace([f.rows[0]]);
  strong.hidden = true;
  strong.childNodes[0].textContent = "123456789012345678901234567890";
  f.replace(f.rows);
  const beforeReveal = f.width(1);
  f.log.length = 0;
  strong.hidden = false;
  f.mutate([{ type: "attributes", target: strong, attributeName: "hidden" }]);
  f.flush();
  assert(f.log.includes("rows:detached"));
  assert(f.width(1) > beforeReveal);
  // Same-batch removal + edit is still reported by a real body observer. The
  // snapshot is taken after that edit, so the separate mutation must invalidate.
  const removal = f.replace([f.rows[0]], false);
  row.cells[0].childNodes[0].textContent = "Changed before removal delivery";
  f.log.length = 0;
  f.mutate([
    removal,
    { type: "characterData", target: row.cells[0].childNodes[0] },
  ]);
  f.flush();
  assert(
    !f.log.some((entry) => entry.startsWith("rows:")),
    "off-DOM changes wait for reinsertion",
  );
  f.log.length = 0;
  f.replace(f.rows);
  assert(f.log.includes("rows:detached"));
  f.log.length = 0;
  f.replace([...f.rows].reverse());
  assert(
    !f.log.some((entry) => entry.startsWith("rows:")),
    "remeasured rows release their old detached snapshot before later sorts",
  );
  const newRow = new f.Element("tr");
  const newName = new f.Element("td");
  const newPrice = new f.Element("td");
  newName.append(f.text("New input"));
  newPrice.append(f.text("99999"));
  newRow.append(newName, newPrice);
  f.log.length = 0;
  f.replace([...f.rows, newRow]);
  assert(
    f.log.includes("rows:detached"),
    "brand-new rows still require measurement",
  );
}

{
  const f = detachedFixture(2);
  f.replace([f.rows[0]]);
  f.fontEvents.loadingdone();
  f.flush();
  f.log.length = 0;
  f.replace(f.rows);
  assert(
    f.log.includes("rows:detached"),
    "detached rows do not reuse widths from a prior font generation",
  );
  f.replace([f.rows[0]]);
  for (const row of [f.t.row, ...f.rows]) {
    row.childNodes.reverse();
  }
  const group = f.t.cols[0].parentElement;
  group.childNodes.reverse();
  f.mutate([
    {
      type: "childList",
      target: f.t.row,
      addedNodes: f.t.row.children,
      removedNodes: f.t.row.children,
    },
  ]);
  f.flush();
  f.log.length = 0;
  f.replace(f.rows);
  assert(
    f.log.includes("rows:detached"),
    "detached rows are remeasured after physical column order changes",
  );
}

{
  const f = detachedFixture(1);
  const old = f.rows[0];
  const replacement = new f.Element("tr");
  for (const text of ["Replacement", "42"]) {
    const cell = new f.Element("td");
    cell.append(f.text(text));
    replacement.append(cell);
  }
  f.replace([replacement]);
  const before = f.width(0);
  // The mixed removal/insertion required a measurement for the brand-new row,
  // but must still remember the departed row's pre-detach content.
  old.cells[0].childNodes[0].textContent =
    "Changed old row after a mixed replacement";
  f.log.length = 0;
  f.replace([old]);
  assert(f.log.includes("rows:detached"));
  assert(
    f.width(0) > before,
    "mixed replacement cannot make old edited rows appear unchanged",
  );
}

{
  const f = detachedFixture(1);
  const old = f.rows[0];
  const replacement = new f.Element("tr");
  for (const text of ["Replacement", "42"]) {
    const cell = new f.Element("td");
    cell.append(f.text(text));
    replacement.append(cell);
  }
  f.replace([replacement]);
  f.log.length = 0;
  f.replace([old]);
  assert(
    !f.log.some(
      (entry) => entry.startsWith("rows:") || entry.startsWith("read:"),
    ),
    "unchanged old rows can return after a new row was measured",
  );
  f.log.length = 0;
  f.replace([old]);
  assert(
    !f.log.some(
      (entry) => entry.startsWith("rows:") || entry.startsWith("read:"),
    ),
    "restored rows rejoin the measured row set for later in-place sorting",
  );
}

{
  const f = detachedFixture(1);
  const old = f.rows[0];
  const newBody = new f.Element("tbody");
  const oldBody = f.body;
  f.t.table.childNodes = f.t.table.childNodes.filter(
    (node) => node !== oldBody,
  );
  oldBody.parentElement = null;
  f.t.table.append(newBody);
  f.mutate([
    {
      type: "childList",
      target: f.t.table,
      addedNodes: [newBody],
      removedNodes: [oldBody],
    },
  ]);
  f.flush();
  old.cells[0].childNodes[0].textContent =
    "Changed after the entire tbody was removed";
  oldBody.childNodes = [];
  newBody.append(old);
  f.log.length = 0;
  f.mutate([
    { type: "childList", target: newBody, addedNodes: [old], removedNodes: [] },
  ]);
  f.flush();
  assert(
    f.log.includes("rows:detached"),
    "unknown container removal falls back to measuring rows without a saved departure",
  );
}

// Hidden containers are rejected before any row collection or geometry read.
{
  const f = fixture({ ready: false });
  const first = f.table("unready");
  f.run();
  f.flush();
  assert(!f.log.some((x) => x === "rows:unready"));
  assert.equal(f.registrations[0].priority, 100);
  f.main.classList.add("app-ready");
  const hidden = new f.Element("section");
  hidden.hidden = true;
  f.main.append(hidden);
  f.table("hidden", hidden);
  const details = new f.Element("details");
  details.append(new f.Element("summary"));
  f.main.append(details);
  f.table("folded", details);
  const dialog = new f.Element("dialog");
  f.body.append(dialog);
  f.table("dialog", dialog);
  f.log.length = 0;
  f.registrations[0].fn();
  f.flush();
  assert(f.log.includes("rows:unready"));
  for (const name of ["hidden", "folded", "dialog"]) {
    assert(!f.log.includes("rows:" + name));
  }
  details.open = true;
  f.log.length = 0;
  f.mutate([{ type: "attributes", target: details, attributeName: "open" }]);
  f.flush();
  assert(f.log.includes("rows:folded"));
  assert(
    !f.log.includes("rows:unready"),
    "opening one details should not measure unrelated tables",
  );
  dialog.open = true;
  f.log.length = 0;
  f.documentEvents.toggle({ target: dialog });
  f.flush();
  assert(f.log.includes("rows:dialog"));
  first.box.css.display = "none";
  f.log.length = 0;
  f.window.fitReportTable(first.table);
  f.flush();
  assert(
    !f.log.includes("rows:unready"),
    "CSS-hidden ancestors must also be skipped",
  );
}

// All layout/style reads precede width writes, and unchanged styles are not set.
{
  const f = fixture();
  const a = f.table("a");
  const b = f.table("b");
  f.run();
  f.window.refreshAllTableWidths();
  f.events.resize();
  assert.equal(
    f.frames.length,
    1,
    "startup, explicit refresh and resize must coalesce",
  );
  f.log.length = 0;
  f.flush();
  const firstWrite = f.log.findIndex((x) => x.startsWith("write:"));
  assert(firstWrite >= 0);
  assert(
    !f.log
      .slice(firstWrite)
      .some((x) => x.startsWith("read:") || x.startsWith("rows:")),
    "a later table must not force layout after an earlier table writes",
  );
  const sizes = a.cols.map((col) =>
    Number.parseFloat(col.style.getPropertyValue("width")),
  );
  assert(sizes[1] > sizes[0]);
  assert(a.table.classList.contains("auto-width-columns"));
  assert(
    !f.log.some(
      (entry) =>
        entry.startsWith("write:a-short:") ||
        entry.startsWith("write:a-a considerably longer label:"),
    ),
    "colgroups avoid all body-cell sizing writes",
  );
  f.log.length = 0;
  f.window.refreshAllTableWidths();
  f.flush();
  assert(
    !f.log.some((x) => x.startsWith("write:")),
    "unchanged refresh should not rewrite styles",
  );
  f.log.length = 0;
  a.cells[0].childNodes[0].textContent =
    "a much longer changed cell than the other column";
  f.mutate([{ type: "characterData", target: a.cells[0].childNodes[0] }]);
  f.mutate([{ type: "attributes", target: a.row, attributeName: "hidden" }]);
  assert.equal(f.frames.length, 1);
  f.flush();
  assert(f.log.includes("rows:a"));
  assert(!f.log.includes("rows:b"));
  assert(!f.log.includes("discover"));
  const note = new f.Element("p");
  f.main.append(note);
  f.log.length = 0;
  f.mutate([
    { type: "childList", target: note, addedNodes: [f.text("unrelated note")] },
  ]);
  assert.equal(
    f.frames.length,
    0,
    "unrelated text changes must not rescan tables",
  );
  // Whole-table hiding preserves its cache and does not create refresh loops.
  b.box.hidden = true;
  f.mutate([{ type: "attributes", target: b.box, attributeName: "hidden" }]);
  f.flush();
  f.mutate([
    { type: "childList", target: note, addedNodes: [f.text("another note")] },
  ]);
  assert.equal(f.frames.length, 0);
  b.box.hidden = false;
  f.log.length = 0;
  f.mutate([{ type: "attributes", target: b.box, attributeName: "hidden" }]);
  f.flush();
  assert(
    !f.log.includes("rows:b"),
    "an unchanged revealed table must reuse intrinsic widths",
  );
  // Actual changes while hidden invalidate the cache for the next reveal.
  b.box.hidden = true;
  f.log.length = 0;
  b.cells[0].childNodes[0].textContent = "changed while hidden";
  f.mutate([{ type: "characterData", target: b.cells[0].childNodes[0] }]);
  f.flush();
  assert(!f.log.includes("rows:b"));
  b.box.hidden = false;
  f.mutate([{ type: "attributes", target: b.box, attributeName: "hidden" }]);
  f.flush();
  assert(
    f.log.includes("rows:b"),
    "hidden content changes must be measured on reveal",
  );
}

// Lifecycle checks reuse natural widths; resize scales them without cell reads.
// Sorting/filtering are presentation changes. Only unseen or changed content
// can widen the measured columns, including changes made while a row is hidden.
{
  const f = fixture();
  const t = f.table("stable");
  const second = new f.Element("tr");
  const secondCells = [new f.Element("td"), new f.Element("td")];
  secondCells[0].append(
    f.text("a newly revealed name longer than the first row"),
  );
  secondCells[1].append(f.text("x"));
  second.append(...secondCells);
  second.hidden = true;
  t.table.append(second);
  f.run();
  f.flush();
  const widths = () =>
    t.cols.map((col) => Number.parseFloat(col.style.getPropertyValue("width")));
  const initial = widths();
  f.log.length = 0;
  t.row.hidden = true;
  second.hidden = false;
  f.mutate([
    { type: "attributes", target: t.row, attributeName: "hidden" },
    { type: "attributes", target: second, attributeName: "hidden" },
  ]);
  f.flush();
  assert(
    widths()[0] > initial[0],
    "never-measured revealed rows can widen a column",
  );
  assert.equal(
    widths()[1],
    initial[1],
    "filtering keeps a previously measured width even when its row is hidden",
  );
  const revealed = widths();
  f.log.length = 0;
  t.row.hidden = false;
  second.hidden = true;
  f.mutate([
    { type: "attributes", target: t.row, attributeName: "hidden" },
    { type: "attributes", target: second, attributeName: "hidden" },
  ]);
  f.flush();
  assert(
    !f.log.some(
      (entry) =>
        entry.startsWith("rows:") ||
        entry.startsWith("read:") ||
        entry.startsWith("write:"),
    ),
    "known row visibility requires no sizing work",
  );
  assert.deepEqual(widths(), revealed);
  f.log.length = 0;
  t.table.childNodes = [t.table.childNodes[0], second, t.row];
  f.mutate([
    {
      type: "childList",
      target: t.table,
      addedNodes: [second, t.row],
      removedNodes: [t.row, second],
    },
  ]);
  f.flush();
  assert(
    !f.log.length,
    "moving existing rows during sort must not measure or discover tables",
  );
  // The changed hidden row is skipped by this pass, but must not be considered
  // already measured when revealed later.
  secondCells[1].childNodes[0].textContent =
    "an updated hidden value longer than either initial value";
  f.mutate([{ type: "characterData", target: secondCells[1].childNodes[0] }]);
  f.flush();
  f.log.length = 0;
  second.hidden = false;
  f.mutate([{ type: "attributes", target: second, attributeName: "hidden" }]);
  f.flush();
  assert(f.log.includes("rows:stable"));
  assert(widths()[1] > revealed[1]);
  const fragment = new f.Element("span");
  fragment.hidden = true;
  fragment.append(f.text("new hidden content"));
  t.cells[0].append(fragment);
  f.mutate([{ type: "childList", target: t.cells[0], addedNodes: [fragment] }]);
  f.flush();
  f.log.length = 0;
  fragment.hidden = false;
  f.mutate([{ type: "attributes", target: fragment, attributeName: "hidden" }]);
  f.flush();
  assert(
    f.log.includes("rows:stable"),
    "unseen fragments trigger a measurement even within a known row",
  );
}
{
  const f = fixture();
  const t = f.table("header", f.main, ["Amount ↕", "Name"]);
  t.cells.forEach((cell) => (cell.tagName = "TH"));
  f.run();
  f.flush();
  f.log.length = 0;
  t.cells[0].childNodes[0].textContent = "Amount ▼";
  f.mutate([{ type: "characterData", target: t.cells[0].childNodes[0] }]);
  f.flush();
  assert(
    !f.log.length,
    "sort direction glyphs do not invalidate header widths",
  );
  t.cells[0].childNodes[0].textContent =
    "An actual changed numeric unit and amount label ▼";
  f.mutate([{ type: "characterData", target: t.cells[0].childNodes[0] }]);
  f.flush();
  assert(
    f.log.includes("rows:header"),
    "actual header content changes remain measurable",
  );
}
{
  const f = fixture();
  const t = f.table("hidden-column", f.main, [
    "a long initially hidden column",
    "short",
  ]);
  t.cells[0].hidden = true;
  f.run();
  f.flush();
  const old = Number.parseFloat(t.cols[0].style.getPropertyValue("width"));
  f.log.length = 0;
  t.cells[0].hidden = false;
  f.mutate([
    { type: "attributes", target: t.cells[0], attributeName: "hidden" },
  ]);
  f.flush();
  assert(
    Number.parseFloat(t.cols[0].style.getPropertyValue("width")) > old,
    "a never-measured column is sized when revealed",
  );
  t.cells[1].childNodes[0].textContent = "123,456,789,000";
  f.mutate([{ type: "characterData", target: t.cells[1].childNodes[0] }]);
  f.flush();
  assert(
    Number.parseFloat(t.cols[1].style.getPropertyValue("width")) > 64,
    "updated numeric values can grow the measured width",
  );
}

// Lifecycle checks reuse natural widths; resize scales them without cell reads.
{
  const f = fixture();
  const t = f.table("cached");
  f.run();
  f.flush();
  const natural = Number.parseFloat(t.table.style.getPropertyValue("width"));
  f.log.length = 0;
  f.registrations[0].fn();
  f.registrations[0].fn();
  f.events.resize();
  f.flush();
  assert(
    !f.log.some((x) => x.startsWith("rows:") || x.startsWith("write:")),
    "same-route and unchanged resize must not measure or rewrite cells",
  );
  t.box._width = 1000;
  f.log.length = 0;
  f.events.resize();
  f.flush();
  assert.equal(
    Number.parseFloat(t.table.style.getPropertyValue("width")),
    1000,
  );
  assert(
    !f.log.some(
      (x) =>
        x.startsWith("rows:") ||
        x.includes(":rect") ||
        x.startsWith("read:cached-short:"),
    ),
    "container-only resize must reuse natural widths",
  );
  t.box._width = 0;
  f.events.resize();
  f.flush();
  assert.equal(
    Number.parseFloat(t.table.style.getPropertyValue("width")),
    natural,
    "restoring the container must not compound scaling",
  );
  const picker = new f.Element("details");
  f.main.append(picker);
  f.log.length = 0;
  f.documentEvents.toggle({ target: picker });
  assert.equal(
    f.frames.length,
    0,
    "a picker without a table must not enqueue width work",
  );
  assert(!f.log.includes("discover"));
  // Public APIs still force a fresh read for callers without mutation delivery.
  t.cells[0].childNodes[0].textContent =
    "manually changed text considerably longer than before";
  f.window.fitReportTable(t.table);
  f.flush();
  assert(f.log.includes("rows:cached"));
}

// Font completion invalidates visible and later-revealed table measurements.
{
  const f = fixture({ fonts: true });
  const a = f.table("font-a");
  const b = f.table("font-b");
  f.run();
  f.flush();
  b.box.hidden = true;
  f.log.length = 0;
  f.fontEvents.ready();
  f.fontEvents.loadingdone();
  assert.equal(f.frames.length, 1, "font completion events must coalesce");
  f.flush();
  assert(f.log.includes("rows:font-a"));
  assert(!f.log.includes("rows:font-b"));
  b.box.hidden = false;
  f.log.length = 0;
  f.registrations[0].fn();
  f.flush();
  assert(
    f.log.includes("rows:font-b"),
    "hidden tables must observe the latest font generation",
  );
  assert(!f.log.includes("rows:font-a"));
  a.table.css.font = "18px Alternate";
  f.log.length = 0;
  f.registrations[0].fn();
  f.flush();
  assert(
    f.log.includes("rows:font-a"),
    "a changed inherited table font invalidates its cache",
  );
}

// Explicit presentation markers work independently of domain class names.
{
  const f = fixture();
  const t = f.table("markers", f.main, ["", "", "", "", "", ""]);
  const explicit = new f.Element("span");
  const legacy = new f.Element("span");
  explicit.attributes["data-table-measure-width"] = "24";
  explicit.classList.add("arbitrary-grip");
  explicit.append(f.text("X".repeat(20)));
  legacy.classList.add("unmarked-grip");
  legacy.append(f.text("X".repeat(20)));
  t.cells[0].append(explicit);
  t.cells[1].append(legacy);
  for (const [index, marked] of [
    [2, true],
    [3, false],
  ]) {
    const heading = new f.Element("div");
    heading.classList.add(marked ? "arbitrary-heading" : "column-heading");
    if (marked) {
      heading.attributes["data-table-measure-flow"] = "row";
    }
    for (let n = 0; n < 2; n++) {
      const child = new f.Element("div");
      child.append(f.text("X".repeat(20)));
      heading.append(child);
    }
    t.cells[index].append(heading);
  }
  for (const [index, marked] of [
    [4, true],
    [5, false],
  ]) {
    const badge = new f.Element("span");
    badge.classList.add(
      marked ? "arbitrary-badge" : "processing-matrix-recipe",
    );
    if (marked) {
      badge.attributes["data-table-measure-inset"] = "";
    }
    badge.css.paddingLeft = "7px";
    badge.css.paddingRight = "7px";
    badge.append(f.text("X".repeat(10)));
    t.cells[index].append(badge);
  }
  f.run();
  f.flush();
  assert.deepEqual(
    t.cols.map((col) => Number.parseFloat(col.style.getPropertyValue("width"))),
    [64, 186, 346, 186, 120, 106],
    "only explicit widths, row flow and insets change generic content measurement",
  );
}
{
  for (const value of [
    "",
    "-1",
    "NaN",
    "Infinity",
    "1px",
    " 24",
    "1e2",
    "9".repeat(400),
  ]) {
    const f = fixture();
    const t = f.table("invalid-width");
    const handle = new f.Element("span");
    handle.attributes["data-table-measure-width"] = value;
    t.cells[0].append(handle);
    f.run();
    assert.throws(
      () => f.flush(),
      /finite nonnegative pixel value/,
      "malformed current presentation widths are rejected: " + value,
    );
  }
}

// Keep explicitly indivisible content beyond the normal prose width cap.
{
  const f = fixture();
  const t = f.table("summary", f.main, [""]);
  const recipe = new f.Element("div");
  const summary = new f.Element("span", "amount-and-time");
  recipe.attributes["data-table-measure-inset"] = "";
  recipe.classList.add("unrelated-container");
  recipe.css.paddingLeft = "7px";
  recipe.css.paddingRight = "7px";
  summary.attributes["data-table-measure-nowrap"] = "";
  summary.classList.add("unrelated-summary");
  summary.intrinsicWidth = 700;
  summary.append(f.text("value and three full processing steps"));
  recipe.append(summary);
  t.cells[0].append(recipe);
  f.run();
  f.flush();
  assert(Number.parseFloat(t.cols[0].style.getPropertyValue("width")) >= 740);
  assert.equal(
    f.log.filter((x) => x === "read:amount-and-time:style").length,
    1,
    "computed styles are cached for the entire read batch",
  );
  t.box._width = 1000;
  f.events.resize();
  f.flush();
  assert.equal(
    Number.parseFloat(t.table.style.getPropertyValue("width")),
    1000,
  );
}
{
  const f = fixture();
  const t = f.table("legacy-summary", f.main, [""]);
  const recipe = new f.Element("div");
  const summary = new f.Element("span");
  recipe.classList.add("processing-matrix-recipe");
  recipe.css.paddingLeft = "7px";
  recipe.css.paddingRight = "7px";
  summary.classList.add("processing-matrix-summary");
  summary.intrinsicWidth = 700;
  summary.append(f.text("value and three full processing steps".repeat(3)));
  recipe.append(summary);
  t.cells[0].append(recipe);
  f.run();
  f.flush();
  assert.equal(
    Number.parseFloat(t.cols[0].style.getPropertyValue("width")),
    360,
    "unmarked domain classes cannot bypass the ordinary content cap or add an inset",
  );
}

// Physical column order and colspan remain meaningful after sizing.
{
  const f = fixture();
  const t = f.table("order");
  f.run();
  f.flush();
  const initial = t.cols.map((col) =>
    Number.parseFloat(col.style.getPropertyValue("width")),
  );
  t.row.childNodes.reverse();
  f.window.fitReportTable(t.table);
  f.flush();
  assert.deepEqual(
    t.cols.map((col) => Number.parseFloat(col.style.getPropertyValue("width"))),
    [initial[1], initial[0]],
  );
  const row = new f.Element("tr");
  const span = new f.Element("td");
  span.attributes.colspan = "2";
  span.append(f.text("a spanning explanation"));
  row.append(span);
  t.table.append(row);
  f.window.fitReportTable(t.table);
  f.flush();
  assert.equal(
    span.style.getPropertyValue("width"),
    "",
    "colspan follows its colgroup without a per-cell style",
  );
  assert.equal(
    t.cols.reduce(
      (sum, col) =>
        sum + Number.parseFloat(col.style.getPropertyValue("width")),
      0,
    ),
    Number.parseFloat(t.table.style.getPropertyValue("width")),
  );
}

// Standalone and minimal-DOM environments retain synchronous no-RAF support.
{
  const f = fixture({ raf: false, managed: false, ready: false });
  const t = f.table("standalone");
  f.run();
  assert(t.table.style.getPropertyValue("width"));
  f.log.length = 0;
  f.events.message({ data: { type: "unrelated" } });
  assert.equal(f.log.length, 0);
  for (const event of [
    { source: {}, data: { type: "stardew-route", protocolVersion: 1 } },
    { source: f.parent, data: { type: "stardew-route" } },
    { source: f.parent, data: { type: "stardew-route", protocolVersion: 0 } },
    { source: f.parent, data: { type: "stardew-route", protocolVersion: 2 } },
  ]) {
    f.events.message(event);
    assert.equal(
      f.log.length,
      0,
      "Wrong source and missing/unsupported protocol cannot size tables",
    );
  }
  f.events.message({
    source: f.parent,
    data: { type: "stardew-route", protocolVersion: 1 },
  });
  assert(
    !f.log.includes("rows:standalone"),
    "unchanged current route notifications reuse cached measurements",
  );
}

// Standalone pages retain startup sizing; all managed kinds await app-ready.
{
  for (const kind of [
    "planting",
    "processing",
    "fish",
    "animals",
    "unrelated-domain",
  ]) {
    const f = fixture({ managed: false, ready: false });
    f.html.dataset.appKind = kind;
    const t = f.table("standalone-" + kind);
    f.run();
    f.flush();
    assert(
      t.table.style.getPropertyValue("width"),
      kind + " standalone does not require readiness",
    );
    const bundled = fixture({ ready: false });
    bundled.html.dataset.appKind = kind;
    const bt = bundled.table("managed-" + kind);
    bundled.run();
    bundled.flush();
    assert(!bundled.log.includes("rows:managed-" + kind));
    bundled.main.classList.add("app-ready");
    bundled.registrations[0].fn();
    bundled.flush();
    assert(
      bt.table.style.getPropertyValue("width"),
      kind + " managed page sizes only after readiness",
    );
  }
}

// Only details that reveal tables dispatch lifecycle callbacks. Priorities,
// disposal, and stale dynamic-table pruning remain intact.
{
  const events = {};
  const window = {};
  const document = {
    addEventListener: (name, fn) => {
      events[name] = fn;
    },
  };
  vm.runInNewContext(
    fs.readFileSync(
      require("node:path").join(WORK, "web/pc/platform/report-visibility.js"),
      "utf8",
    ),
    { window, document },
  );
  const order = [];
  let alive = true;
  const dispose = window.reportVisibility.register(
    () => order.push("width"),
    100,
  );
  window.reportVisibility.register(() => order.push("controls"), -20);
  window.reportVisibility.register(
    () => order.push("dynamic"),
    0,
    () => alive,
  );
  events.toggle({ target: { querySelector: () => null } });
  assert.deepEqual(
    order,
    [],
    "table-free details must not broadcast lifecycle work",
  );
  events.toggle({ target: { querySelector: () => ({ tagName: "TABLE" }) } });
  assert.deepEqual(order, ["controls", "dynamic", "width"]);
  order.length = 0;
  alive = false;
  dispose();
  window.reportVisibility.refresh();
  assert.deepEqual(order, ["controls"]);
}

// Fish keeps its standalone fallback but defers to the common controller when
// the bundle's early visibility helper is present. Use a tiny actual DOM here.
{
  const { environment } = require("../helpers/dom-environment.cjs");
  const visibility = fs.readFileSync(
    require("node:path").join(WORK, "web/pc/platform/report-visibility.js"),
    "utf8",
  );
  const fish = fs.readFileSync(
    require("node:path").join(WORK, "web/pc/features/fish/columns.js"),
    "utf8",
  );
  const mobile = fs.readFileSync(
    require("node:path").join(WORK, "web/pc/ui/presentation.js"),
    "utf8",
  );
  const devicePicker = fs.readFileSync(
    require("node:path").join(WORK, "web/pc/ui/device-picker.js"),
    "utf8",
  );
  const semantic = fs.readFileSync(
    require("node:path").join(WORK, "web/pc/ui/semantic-columns.js"),
    "utf8",
  );
  const state = fs.readFileSync(
    require("node:path").join(WORK, "web/pc/features/fish/state.js"),
    "utf8",
  );
  const startup = fs.readFileSync(
    require("node:path").join(WORK, "web/pc/shell/page-startup.js"),
    "utf8",
  );
  const inputSources = [
    "web/pc/contracts/effective-input.js",
    "web/pc/ui/column-order.js",
    "web/pc/ui/processing-atlas-state.js",
  ]
    .map(
      (relative) =>
        "<script>" +
        fs.readFileSync(require("node:path").join(WORK, relative), "utf8") +
        "</script>",
    )
    .join("");
  const ids = [
    "name",
    "pack",
    "habitatSeasonText",
    "habitatTimeText",
    "habitatLocationText",
    "price-normal",
    "price-silver",
    "price-gold",
    "price-iridium",
    "legendary",
  ];
  const ownerSources = [
    ".build/pc/browser-runtime/professions.js",
    "web/pc/contracts/global-conditions.js",
    "web/pc/shell/conditions-runtime.js",
    "web/pc/platform/page-lifecycle.js",
    "web/pc/features/fish/storage.js",
    "web/pc/features/fish/content-model.js",
    ".build/pc/browser-runtime/fish-smoking.js",
    ".build/pc/browser-runtime/fish-pond.js",
    "web/pc/features/fish/processing-model.js",
    "web/pc/features/fish/season-query.js",
    ".build/pc/browser-runtime/fish-sites.js",
    "web/pc/features/fish/sites-presenter.js",
    ".build/pc/browser-runtime/fish-prices.js",
    "web/pc/features/fish/application.js",
    "web/pc/features/fish/runtime.js",
  ]
    .map(
      (relative) =>
        "<script>" +
        fs.readFileSync(require("node:path").join(WORK, relative), "utf8") +
        "</script>",
    )
    .join("");
  // Run the actual state owner and atomic settings operation. The application
  // receives explicit empty facts because this contract concerns static column
  // geometry, not fish result generation; no new settings behavior is stubbed.
  function fishFixture(managed) {
    return (
      '<html data-app-kind="fish" data-guide-profile="vanilla"><head><script>' +
      startup +
      '</script></head><body><main class="app-ready"><div class="scroll"><table id="raw-fish-table"><thead><tr>' +
      ids
        .map(
          (id) =>
            '<th data-column-id="' +
            id +
            '"><button data-key="' +
            id +
            '">' +
            id +
            "</button></th>",
        )
        .join("") +
      "</tr></thead><tbody><tr>" +
      ids
        .map(
          (id, index) =>
            '<td data-column-id="' +
            id +
            '">' +
            (index < 5 ? "Legend" : "5000") +
            "</td>",
        )
        .join("") +
      `</tr></tbody></table></div></main><script>
        window.cellMeasures = 0;
        function getComputedStyle(el) {
          if (["TD", "BUTTON"].includes(el.tagName)) {
            window.cellMeasures++;
          }
          return { font: "14px Test", display: "inline" };
        }
      </script>` +
      (managed ? "<script>" + visibility + "</script>" : "") +
      "<script>" +
      semantic +
      "</script>" +
      inputSources +
      "<script>" +
      state +
      "</script><script>" +
      devicePicker +
      "</script><script>" +
      mobile +
      "</script>" +
      ownerSources +
      `<script>
        GuideFishPage.configureApplication({
          input: GuideFishContentModel.resolve(
            {
              fish: [],
              ponds: { snapshot: { profile: "vanilla" }, fish: [] },
              sites: { profile: "vanilla", sites: [] },
              sources: [],
              processing: {
                profile: "vanilla",
                inputs: [],
                devices: [],
                objects: {},
                machines: {},
                priceEvents: {},
                equipmentIds: [],
                machinePacks: {},
                scope: "独立列宽夹具",
              },
            },
            GuideEffectiveInput.create({
              environment: "vanilla",
              contentPacks: null,
            }),
          ),
        });
      </script><script>` +
      fish +
      "</script><script>window.beforeCommon=window.cellMeasures;</script>" +
      (managed
        ? "<script>delete window.requestAnimationFrame;delete window.cancelAnimationFrame;</script><script>" +
          source +
          "</script>"
        : "") +
      `<script>
        window.beforeDcl = window.cellMeasures;
        document.addEventListener("DOMContentLoaded", () => {
          window.afterStartup = window.cellMeasures;
          window.startupStateAtDcl = GuidePageStartup.current().phase;
        });
      </script></body></html>`
    );
  }

  // Parsing installs the owners and controllers first. The shared startup
  // then activates the fish page in DOMContentLoaded. Without the common
  // width controller, that activation must perform the real fish fallback;
  // with it, only the already-installed shared controller supplies widths.
  const standalone = environment(fishFixture(false));
  assert.equal(
    standalone.context.window.beforeCommon,
    0,
    "fish stays inactive before parsing completes",
  );
  assert.equal(
    standalone.context.window.beforeDcl,
    0,
    "standalone fallback waits for common page startup",
  );
  assert(
    standalone.context.window.afterStartup > 0,
    "standalone fish still measures its columns during DOMContentLoaded activation",
  );
  assert.equal(standalone.context.window.startupStateAtDcl, "ready");
  assert.equal(
    standalone.context.window.fitReportTable,
    undefined,
    "standalone widths are supplied by the actual fish fallback",
  );
  const managed = environment(fishFixture(true));
  assert.equal(
    managed.context.window.beforeCommon,
    0,
    "bundled fish must not measure before the common controller",
  );
  assert(
    managed.context.window.beforeDcl > 0,
    "the common controller measures the ready static table when installed",
  );
  assert(
    managed.context.window.afterStartup >= managed.context.window.beforeDcl,
    "startup activation preserves the common measurement path",
  );
  assert.equal(managed.context.window.startupStateAtDcl, "ready");
  assert(managed.context.window.cellMeasures > 0);
  assert(
    managed.doc.querySelector("#raw-fish-table").style.width,
    "the common controller supplies fish widths",
  );
  const table = managed.doc.querySelector("#raw-fish-table");
  const group = table.querySelector("colgroup");
  let replacements = 0;
  let checks = 0;
  let fits = 0;
  const observed = [table.tHead.rows[0], ...table.tBodies[0].rows, group];
  for (const parent of observed) {
    const replace = parent.replaceChildren;
    parent.replaceChildren = function (...nodes) {
      replacements++;
      return replace.apply(this, nodes);
    };
  }
  managed.context.window.checkReportTable = (target) => {
    assert.equal(target, table);
    checks++;
  };
  managed.context.window.fitReportTable = (target, options) => {
    assert.equal(target, table);
    assert.equal(options.preserve, true);
    fits++;
  };
  managed.context.window.refreshFishTable(table);
  assert.equal(
    replacements,
    0,
    "unchanged fish rows, header and colgroup are never detached and rebuilt",
  );
  assert.equal(checks, 1);
  assert.equal(
    fits,
    0,
    "unchanged fish refresh asks for a cached width check only",
  );
  const newRow = table.tBodies[0].insertRow();
  for (const id of ids) {
    const cell = newRow.insertCell();
    cell.dataset.columnId = id;
    cell.textContent = id === "name" ? "Another fish" : "7000";
  }
  const replace = newRow.replaceChildren;
  newRow.replaceChildren = function (...nodes) {
    replacements++;
    return replace.apply(this, nodes);
  };
  managed.context.window.refreshFishTable(table);
  assert.equal(
    replacements,
    0,
    "new fish rows in the saved physical order need no reorder",
  );
  assert.equal(
    fits,
    1,
    "new fish content requests a preserving content measurement",
  );
}

console.log(
  "table-autowidth: stable filtering/sorting, unknown reveals and hidden text, " +
    "COL-only writes, fish no-op refresh, visibility/cache, fonts, batching, " +
    "nowrap, scaling, reorder and colspan passed",
);
