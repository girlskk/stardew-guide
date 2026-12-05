const WORK = require("node:path").resolve(__dirname, "../..");
// Exercise the actual delegated handler with event/rectangle inputs. No DOM or browser.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
let click;
vm.runInNewContext(
  fs.readFileSync(path.join(WORK, "web/pc/ui/dialog-dismiss.js"), "utf8"),
  {
    document: {
      addEventListener(type, handler, capture) {
        assert.equal(type, "click");
        assert.equal(capture, true);
        click = handler;
      },
    },
  },
);
const dialog = () => ({
  tagName: "DIALOG",
  open: true,
  closed: 0,
  getBoundingClientRect() {
    return { left: 100, top: 100, right: 300, bottom: 300 };
  },
  close() {
    this.open = false;
    this.closed++;
  },
});
const fire = (target, x, y, detail = 1) =>
  click({ target, clientX: x, clientY: y, detail });
for (const [x, y] of [
  [99, 200],
  [301, 200],
  [200, 99],
  [200, 301],
]) {
  const d = dialog();
  fire(d, x, y);
  assert.equal(d.closed, 1, "outside pointer click closes dialog");
}
for (const [x, y] of [
  [100, 100],
  [101, 101],
  [200, 200],
  [300, 300],
]) {
  const d = dialog();
  fire(d, x, y);
  assert.equal(d.closed, 0, "border and padding clicks preserve dialog");
}
let d = dialog();
fire(d, 0, 0, 0);
assert.equal(d.closed, 0, "keyboard click does not dismiss");
fire(d, undefined, undefined);
assert.equal(d.closed, 0, "non-pointer activation does not dismiss");
fire({ tagName: "BUTTON" }, 0, 0);
fire({ tagName: "DIV" }, 0, 0);
assert.equal(d.closed, 0, "dialog children and page nodes do not dismiss");
d.open = false;
fire(d, 0, 0);
assert.equal(d.closed, 0, "closed dialog is ignored");
d = dialog();
fire(d, 0, 0);
assert.equal(
  d.closed,
  1,
  "same delegate handles dialogs created after registration",
);
console.log(
  "PASS dialog dismissal: outside edges, inside/padding, keyboard, closed and dynamic dialogs",
);
