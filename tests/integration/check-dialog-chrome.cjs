"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { environment } = require("../helpers/dom-environment.cjs");
const source = fs.readFileSync(
  path.resolve(__dirname, "../../web/pc/ui/dialog-chrome.js"),
  "utf8",
);
const app = environment(
  [
    "<html>",
    "<body>",
    '<dialog id="modal" data-guide-dialog-close="#close">',
    "<header>",
    "<h2>资料</h2>",
    '<button id="close">关闭</button>',
    "</header>",
    '<main id="body">',
    "<table>",
    "<tbody>",
    "<tr>",
    "<td>完整正文</td>",
    "</tr>",
    "</tbody>",
    "</table>",
    "</main>",
    "</dialog>",
    '<dialog id="native" data-guide-dialog-close="#native-close">',
    "<h2>原生关闭</h2>",
    '<form method="dialog">',
    '<button id="native-close">关闭</button>',
    "</form>",
    "<div>内容</div>",
    "</dialog>",
    "<script>",
  ].join("") +
    source +
    "</script></body></html>",
);
const dialog = app.doc.getElementById("modal");
const close = app.doc.getElementById("close");
const body = app.doc.getElementById("body");
const api = app.context.GuideDialogChrome;
const scroll = api.scroller(dialog);
assert.equal(
  close.parentElement,
  dialog,
  "Dismissal is frame chrome directly owned by the dialog",
);
assert.equal(body.parentElement, scroll);
assert(
  !scroll.contains(close),
  "The close control never belongs to scrolling content",
);
assert.equal(scroll.querySelectorAll("td").length, 1);
assert.equal(
  close.querySelector(".guide-dialog-close-symbol").textContent,
  "×",
);
assert.equal(close.getAttribute("aria-label"), "关闭详情");
scroll.scrollTop = 500;
assert.equal(api.scroller(dialog).scrollTop, 500);
assert.equal(
  api.scroller(dialog),
  scroll,
  "Repeated registration never nests another scroll frame",
);
assert.equal(dialog.querySelectorAll("[data-guide-dialog-scroll]").length, 1);
const native = app.doc.getElementById("native");
native.showModal();
app.doc.getElementById("native-close").click();
assert.equal(
  native.open,
  false,
  "Native form-close retains its action after becoming a frame control",
);
assert.throws(
  () => api.mount({ dialog, closeButton: body }),
  /owned close|Explicit/,
);
console.log(
  "PASS dialog frame: corner dismissal outside scroll content, one scroller, native close, explicit ownership",
);
