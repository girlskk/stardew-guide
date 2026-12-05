"use strict";
const assert = require("node:assert/strict");

// Read rendered rows through the public pager. Some views keep off-page rows
// hidden in the table. Return to page one before subsequent cache checks.
async function readPages(frame, table, read) {
  const id = await table.getAttribute("id");
  assert(id, "A paged table has a stable DOM id");
  const pager = frame.locator(
    "[data-guide-table-pagination=" + JSON.stringify(id) + "]",
  );
  const position = pager.locator('input[type="number"]');
  const pages = Number(await position.getAttribute("max"));
  assert(Number.isSafeInteger(pages) && pages >= 1);
  async function first() {
    if ((await position.inputValue()) !== "1") {
      await position.fill("1");
      await pager.getByRole("button", { name: "跳转" }).click();
    }
  }
  await first();
  const records = [];
  for (let page = 1; page <= pages; page++) {
    assert.equal(await position.inputValue(), String(page));
    records.push(...(await read(table.locator("tbody tr:not([hidden])"))));
    if (page < pages) {
      await pager.getByRole("button", { name: "下一页" }).click();
    }
  }
  await first();
  return records;
}
module.exports = { readPages };
