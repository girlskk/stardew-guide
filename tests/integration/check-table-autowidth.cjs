const WORK = require("node:path").resolve(__dirname, "../..");
const fs = require("fs");
const assert = require("assert");
const vm = require("vm");
const { environment } = require("../helpers/dom-environment.cjs");
const script = fs.readFileSync(
  process.argv[2] ||
    require("node:path").join(WORK, "web/pc/ui/table-autowidth.js"),
  "utf8",
);
// These intrinsic fixtures deliberately use the synchronous fallback; queued
// browser frame scheduling and release are exercised independently below.
const app = environment(
  [
    '<html data-app-kind="test"><body><table id="test">',
    "<colgroup><col><col><col></colgroup>",
    "<thead><tr><th>名称</th><th>金额</th><th>说明</th></tr></thead>",
    "<tbody>",
    "<tr><td>松露<small>Truffle</small></td><td>1,000</td><td>短说明</td></tr>",
    "<tr><td>这是比第一行名称长的内容</td><td>123,456,789</td>",
    `<td>${"很长的说明文字".repeat(20)}</td></tr>`,
    "</tbody></table>",
    `<script>
      delete window.requestAnimationFrame;
      delete window.cancelAnimationFrame;
    </script>`,
    `<script>${script}</script></body></html>`,
  ].join(""),
);
const table = app.doc.querySelector("#test");
const fit = app.context.window.refreshAllTableWidths;
const sizes = () =>
  [...table.querySelectorAll("colgroup > col")].map((c) =>
    parseFloat(c.style.width),
  );
const all = sizes();
assert(all[0] > 100);
assert(all[1] > 64);
assert.equal(all[2], 360);
assert.equal(
  parseFloat(table.style.width),
  all.reduce((a, b) => a + b, 0),
);
const natural = all.reduce((a, b) => a + b, 0);
let available = natural * 1.5;
Object.defineProperty(table.parentElement, "clientWidth", {
  configurable: true,
  get: () => available,
});
fit();
sizes().forEach((n, i) => assert(Math.abs(n - all[i] * 1.5) < 1e-8));
assert(Math.abs(parseFloat(table.style.width) - available) < 1e-8);
fit();
sizes().forEach(
  (n, i) => assert(Math.abs(n - all[i] * 1.5) < 1e-8),
  "repeated sizing must not compound",
);
available = natural * 1.2;
fit();
sizes().forEach((n, i) => assert(Math.abs(n - all[i] * 1.2) < 1e-8));
available = natural / 2;
fit();
assert.deepEqual(sizes(), all, "overflow keeps natural column widths");
available = 0;
table.tBodies[0].rows[1].hidden = true;
fit();
const small = sizes();
assert(small.every((n, i) => n < all[i]));
table.tBodies[0].rows[1].hidden = false;
table.tBodies[0].rows[1].removeAttribute("hidden");
fit();
assert.deepEqual(sizes(), all);
for (const row of table.rows) {
  const cells = [...row.cells];
  row.replaceChildren(cells[0], cells[2], cells[1]);
}
fit();
assert.deepEqual(sizes(), [all[0], all[2], all[1]]);
assert.deepEqual(
  [...table.querySelectorAll("col")].map((c) => parseFloat(c.style.width)),
  sizes(),
);
const next = app.doc.createElement("table");
next.innerHTML =
  "<thead><tr><th>新表格</th></tr></thead><tbody><tr><td>运行时新建的动物或加工对比表</td></tr></tbody>";
app.doc.body.append(next);
fit();
assert(next.classList.contains("auto-width-table"));
assert(parseFloat(next.style.width) > 100);
table.tBodies[0].replaceChildren();
fit();
assert(sizes().every((n) => n >= 64));
// basicHTML has no layout engine. Supply just the computed display and recipe
// padding used by the actual report CSS; retain the real sizing script above.
function fixture(body, computed = true, definitions = null) {
  const instance = environment(
    `<html data-app-kind="test"><body>${body}</body></html>`,
  );
  delete instance.context.requestAnimationFrame;
  delete instance.context.cancelAnimationFrame;
  if (computed) {
    instance.context.getComputedStyle = (el) => ({
      display:
        el.getAttribute("data-display") ||
        (el.classList.contains("processing-matrix-summary")
          ? "inline-block"
          : el.classList.contains("processing-matrix-time")
            ? "inline"
            : el.classList.contains("processing-matrix-cost")
              ? "block"
              : {
                  DIV: "block",
                  P: "block",
                  TABLE: "table",
                  TR: "table-row",
                  TH: "table-cell",
                  TD: "table-cell",
                }[el.tagName] || "inline"),
      font: '14px "Microsoft YaHei",sans-serif',
      paddingLeft: el.classList.contains("processing-matrix-recipe")
        ? "7px"
        : "0px",
      paddingRight: el.classList.contains("processing-matrix-recipe")
        ? "7px"
        : "0px",
    });
  }
  if (definitions) {
    instance.context.GuidePcPresentation = { columns: () => definitions };
  }
  vm.runInContext(script, instance.context);
  return instance;
}
const plainWidths = (s) => {
  const table = s.doc.querySelector("table");
  const cols = [...table.querySelectorAll("colgroup > col")];
  return (cols.length ? cols : [...table.tHead.rows[0].cells]).map((c) =>
    parseFloat(c.style.width),
  );
};
const mixedMarkup =
  "<table><thead><tr><th>A</th><th>B</th><th>C</th><th>D</th></tr>" +
  "</thead><tbody><tr><td><strong>1234567890</strong><small>abcdefghij" +
  "</small></td><td><strong>1234567890</strong>" +
  '<small data-display="block">abcdefghij</small></td><td><strong>' +
  '1234567890</strong><div data-display="inline">abcdefghij</div></td>' +
  '<td><strong>1234567890</strong><span data-display="block">abcdefghij' +
  "</span></td></tr></tbody></table>";
const mixed = fixture(mixedMarkup);
assert.deepEqual(
  plainWidths(mixed),
  [166, 96, 166, 96],
  "inline duration adds to money width; computed block uses the longest line, and CSS overrides tag defaults",
);
const fallback = fixture(
  "<table><thead><tr><th>A</th></tr></thead><tbody><tr><td><strong>" +
    "1234567890</strong><small>abcdefghij</small></td></tr></tbody></table>",
  false,
);
assert.deepEqual(
  plainWidths(fallback),
  [166],
  "SMALL defaults to inline when computed styles are unavailable",
);

const textSize = (text) =>
  [...text].reduce((sum, c) => sum + (/[\u0000-\u007f]/.test(c) ? 7 : 14), 0);
function recipe(value, steps, cost = "") {
  const times = steps.map((step, index) => {
    const separator = index ? " → " : " · ";
    const unit = index === steps.length - 1 ? "（各步/批）" : "";
    return `<span class="processing-matrix-time-step">${separator}${step}${unit}</span>`;
  });
  return [
    '<div class="processing-matrix-recipe" data-table-measure-inset>',
    '<span class="processing-matrix-summary" data-table-measure-nowrap>',
    `<strong>${value}</strong>`,
    `<small class="processing-matrix-time">${times.join("")}</small>`,
    "</span>",
    cost ? `<small class="processing-matrix-cost">${cost}</small>` : "",
    "</div>",
  ].join("");
}
const summarySize = (value, steps) =>
  textSize(value + " · " + steps.join(" → ") + "（各步/批）") + 14 + 26;
const two = ["120分", "120分"];
const three = ["2,250分", "200分", "3,000分"];
const gain = "12,345g/作物";
const eff = "12,345g/设备日";
assert(
  summarySize(gain, three) > 360 && summarySize(eff, three) > 360,
  "fixture covers both long-unit summaries beyond the prose width cap",
);
const processing = fixture(
  [
    "<table><colgroup><col><col><col><col></colgroup>",
    "<thead><tr><th>A</th><th>B</th><th>C</th><th>D</th></tr></thead>",
    '<tbody><tr id="short">',
    `<td>${recipe("117g/作物", two)}</td>`,
    `<td>${recipe("240g/作物", two)}</td>`,
    `<td>${recipe("240g/设备日", two)}</td>`,
    '<td>短说明</td></tr><tr id="long">',
    `<td>${recipe("117g/作物", two)}`,
    `${recipe("18g/作物", ["120分", "200分"], "辅料例外 15g/原料")}</td>`,
    `<td>${recipe(gain, three)}</td>`,
    `<td>${recipe(eff, three)}</td>`,
    `<td>${"很长的说明文字".repeat(20)}</td></tr>`,
    "</tbody></table>",
  ].join(""),
);
const processorTable = processing.doc.querySelector("table");
const processorFit = processing.context.window.refreshAllTableWidths;
const expected = [
  Math.max(
    summarySize("117g/作物", two),
    summarySize("18g/作物", ["120分", "200分"]),
  ),
  summarySize(gain, three),
  summarySize(eff, three),
  360,
];
assert.deepEqual(
  plainWidths(processing),
  expected,
  "complete 2/3-stage summaries include both recipe insets and cell " +
    "spacing; separate recipes use max, and prose remains capped",
);
assert.equal(
  parseFloat(processorTable.style.width),
  expected.reduce((a, b) => a + b, 0),
);
processorFit();
assert.deepEqual(
  plainWidths(processing),
  expected,
  "repeated summary measurement must not accumulate padding or previous widths",
);
const renderedSummary = processing.doc
  .querySelector("#long")
  .cells[1].querySelector(".processing-matrix-summary");
renderedSummary.getBoundingClientRect = () => ({
  width: expected[1] - 40 + 53,
});
processorFit();
const actualGlyphWidths = expected.map(
  (width, i) => width + (i === 1 ? 53 : 0),
);
assert.deepEqual(
  plainWidths(processing),
  actualGlyphWidths,
  "actual rendered summary width overrides a smaller estimate and retains recipe and cell spacing",
);
processorFit();
assert.deepEqual(
  plainWidths(processing),
  actualGlyphWidths,
  "repeated rendered-width sizing must not accumulate prior column width",
);
delete renderedSummary.getBoundingClientRect;
processorFit();
assert.deepEqual(plainWidths(processing), expected);
processing.doc.querySelector("#long").hidden = true;
processorFit();
const filtered = plainWidths(processing);
assert(
  filtered[1] < expected[1] &&
    filtered[2] < expected[2] &&
    filtered[3] < expected[3],
  "filtering out the long recipe shrinks every affected column",
);
assert.equal(filtered[1], summarySize("240g/作物", two));
assert.equal(filtered[2], summarySize("240g/设备日", two));
processing.doc.querySelector("#long").hidden = false;
processing.doc.querySelector("#long").removeAttribute("hidden");
processorFit();
assert.deepEqual(
  plainWidths(processing),
  expected,
  "restoring filtered recipes restores all summary widths",
);

// Verify semantic widths and full text in a DOM fixture.
const definitions = [
  { id: "entity", kind: "text", fixed: true },
  { id: "amount", kind: "number", unit: "g/item" },
  { id: "notes", kind: "number", unit: "game-minute/route-batch" },
];

const semantic = fixture(
  '<div class="scroll"><table><colgroup><col data-column-id="entity">' +
    '<col data-column-id="amount"><col data-column-id="notes"></colgroup>' +
    '<thead><tr><th data-column-id="entity">Identity</th>' +
    '<th data-column-id="amount">Amount with a long translated header</th>' +
    '<th data-column-id="notes">Duration</th></tr></thead><tbody><tr>' +
    '<td data-column-id="entity"><span data-guide-name-primary>' +
    "A complete very long native entity name</span>" +
    "<small data-guide-name-meta>Full source metadata</small></td>" +
    '<td data-column-id="amount"><span data-guide-number-primary>' +
    "123,456,789.012g</span><small data-guide-number-secondary>3,000min" +
    '</small></td><td data-column-id="notes">' +
    "Independent stage and batch duration ".repeat(20) +
    "</td></tr></tbody></table></div>",
  true,
  definitions,
);
const semanticTable = semantic.doc.querySelector("table");
const semanticCols = [...semanticTable.querySelectorAll("colgroup > col")];
const semanticCells = [...semanticTable.tBodies[0].rows[0].cells];
const semanticHeaders = [...semanticTable.tHead.rows[0].cells];
const completeText = semanticCells.map((cell) => cell.textContent);
const semanticSizes = () =>
  semanticCols.map((col) => parseFloat(col.style.width));
const semanticInitial = semanticSizes();
assert(semanticInitial[0] > 0);
assert(semanticInitial[1] >= textSize("123,456,789.012g") + 14);
assert(semanticInitial[2] > 0);
assert.equal(
  parseFloat(semanticTable.style.width),
  semanticInitial.reduce((a, b) => a + b, 0),
);
const semanticFit = () =>
  semantic.context.window.checkReportTable(semanticTable);
semanticCells[1].hidden = true;
semanticHeaders[1].hidden = true;
semanticCols[1].hidden = true;
semanticFit();
assert.equal(semanticSizes()[1], 0);
assert.equal(
  parseFloat(semanticTable.style.width),
  semanticSizes()[0] + semanticSizes()[2],
);
semanticCells[1].hidden = false;
semanticHeaders[1].hidden = false;
semanticCols[1].hidden = false;
semanticFit();
assert.deepEqual(
  semanticSizes(),
  semanticInitial,
  "Showing a known column reclaims only its actual budget",
);
definitions[2].fixedWidth = 215;
semanticFit();
assert.equal(semanticSizes()[2], 215);
delete definitions[2].fixedWidth;
semanticFit();
assert.deepEqual(semanticSizes(), semanticInitial);
assert.deepEqual(
  semanticCells.map((cell) => cell.textContent),
  completeText,
  "Sizing never replaces or truncates complete values",
);
assert.equal(semanticTable.style.getPropertyValue("min-width"), "0");
for (const index of [1, 2]) {
  semanticCols[index].hidden = true;
  semanticHeaders[index].hidden = true;
}
semanticTable.tBodies[0].replaceChildren();
semanticFit();
assert(semanticSizes()[0] > 0);
assert.deepEqual(semanticSizes().slice(1), [0, 0]);
semanticCols[0].hidden = true;
semanticHeaders[0].hidden = true;
semanticFit();
assert.deepEqual(semanticSizes(), [0, 0, 0]);
assert.equal(parseFloat(semanticTable.style.width), 0);
const spanning = fixture(
  '<table><thead><tr><th data-column-id="entity">Identity</th>' +
    '<th data-column-id="amount" hidden>Hidden value</th>' +
    '<th data-column-id="notes">Notes</th></tr></thead><tbody><tr>' +
    '<td colspan="3">A complete spanning explanatory cell</td></tr></tbody>' +
    "</table>",
  true,
  definitions,
);
const spanningTable = spanning.doc.querySelector("table");
assert.equal(spanningTable.tHead.rows[0].cells[1].style.width, "0px");
assert.equal(
  parseFloat(spanningTable.tBodies[0].rows[0].cells[0].style.width),
  parseFloat(spanningTable.style.width),
  "A no-colgroup colspan sums visible slots only",
);
const empty = fixture("<table><tbody></tbody></table>", true, definitions);
assert.equal(
  empty.doc.querySelector("table").style.width,
  "0px",
  "A completely empty table is legal and finite",
);
async function releaseChecks() {
  const app = environment(
    '<html data-app-kind="test"><body><table><tr><td>pending</td></tr></table></body></html>',
  );
  const queue = new Map();
  let next = 0;
  let disconnected = 0;
  let released = 0;
  let resolveFonts;
  let notifyMutation;
  app.context.requestAnimationFrame = (fn) => {
    queue.set(++next, fn);
    return next;
  };
  app.context.cancelAnimationFrame = (id) => queue.delete(id);
  app.context.MutationObserver = class {
    constructor(callback) {
      notifyMutation = callback;
    }
    observe() {}
    disconnect() {
      disconnected++;
    }
  };
  app.context.reportVisibility = {
    register() {
      return () => released++;
    },
  };
  const fontsHandlers = new Set();
  app.doc.fonts = {
    ready: new Promise((resolve) => (resolveFonts = resolve)),
    addEventListener: (type, fn) => fontsHandlers.add(fn),
    removeEventListener: (type, fn) => fontsHandlers.delete(fn),
  };
  vm.runInContext(script, app.context);
  assert.equal(queue.size, 1);
  assert.equal(fontsHandlers.size, 1);
  assert.equal(app.handlers.resize.length, 1);
  app.handlers.pagehide[0]({ persisted: true });
  assert.equal(disconnected, 0, "BFCache retains active sizing resources");
  const [firstId, firstFlush] = queue.entries().next().value;
  queue.delete(firstId);
  firstFlush();
  const table = app.doc.querySelector("table");
  assert(table.style.width, "active sizing writes its initial content width");
  app.context.refreshAllTableWidths();
  assert.equal(
    queue.size,
    1,
    "active refresh remains scheduled before disposal",
  );
  const lateResize = app.handlers.resize[0];
  const lateToggle = app.doc._events.toggle[0];
  const lateFont = [...fontsHandlers][0];
  const beforeDispose = table.style.width;
  app.context.ReportTableSizing.dispose();
  app.context.ReportTableSizing.dispose();
  assert.equal(disconnected, 1);
  assert.equal(released, 1);
  assert.equal(queue.size, 0);
  assert.equal(fontsHandlers.size, 0);
  assert.equal(app.handlers.resize.length, 0);
  assert.equal(app.handlers.pagehide.length, 0);
  assert.equal(
    app.doc._events.toggle.length,
    0,
    "document toggle listener is removed",
  );
  resolveFonts();
  await Promise.resolve();
  lateResize();
  lateToggle({ target: table });
  lateFont();
  notifyMutation([
    { type: "childList", target: table, addedNodes: [], removedNodes: [] },
  ]);
  app.context.refreshAllTableWidths();
  app.context.fitReportTable(table);
  app.context.checkReportTable(table);
  assert.equal(
    queue.size,
    0,
    "late fonts and public calls cannot revive disposed sizing",
  );
  assert.equal(
    table.style.width,
    beforeDispose,
    "retained stale callbacks cannot modify the released table",
  );
}
releaseChecks()
  .then(() =>
    console.log(
      "PASS: PC intrinsic/proportional widths, zero hidden budgets, semantic " +
        "fixed widths, complete numbers/summaries, spans, empty " +
        "tables and observer/RAF/fonts/listener release.",
    ),
  )
  .catch((error) => {
    console.error(error.stack);
    process.exitCode = 1;
  });
