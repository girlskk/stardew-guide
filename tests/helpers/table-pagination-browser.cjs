"use strict";
const assert = require("node:assert/strict");

// 通过公开分页读取已渲染行。部分视图把非当前页的行隐藏在表中。
// 在后续缓存检查前返回第一页。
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
