// Complete ordered records enter here only after their domain query and sort.
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.GuideTablePagination = api;
  }
})(typeof window === "undefined" ? globalThis : window, () => {
  "use strict";
  function create({ pageSize = 40 } = {}) {
    if (!Number.isSafeInteger(pageSize) || pageSize < 1) {
      throw new TypeError("A positive table page size is required");
    }
    let records = [];
    let page = 1;
    let key = null;
    let sortKey = null;
    let initialized = false;
    let disposed = false;
    const current = () => {
      const total = records.length;
      const pages = Math.max(1, Math.ceil(total / pageSize));
      page = Math.max(1, Math.min(page, pages));
      const start = (page - 1) * pageSize;
      const end = Math.min(total, start + pageSize);
      return {
        rows: records.slice(start, end),
        total,
        page,
        pages,
        start,
        end,
        pageSize,
      };
    };
    return Object.freeze({
      update(input) {
        if (disposed) {
          throw new Error("Table pagination is disposed");
        }
        if (
          !input ||
          !Array.isArray(input.records) ||
          typeof input.queryKey !== "string" ||
          !Object.hasOwn(input, "sort")
        ) {
          throw new TypeError(
            "Table pagination needs complete records, an opaque query key and explicit sort",
          );
        }
        const nextSort = JSON.stringify(input.sort);
        if (nextSort === undefined) {
          throw new TypeError(
            "Table sort must be an explicit serializable value",
          );
        }
        if (initialized && (key !== input.queryKey || sortKey !== nextSort)) {
          page = 1;
        }
        initialized = true;
        records = input.records;
        key = input.queryKey;
        sortKey = nextSort;
        return current();
      },
      select(value) {
        if (disposed) {
          throw new Error("Table pagination is disposed");
        }
        if (!Number.isSafeInteger(value)) {
          return current();
        }
        page = value;
        return current();
      },
      current,
      dispose() {
        disposed = true;
        records = [];
      },
    });
  }
  function mount({ table, isActive, onPage }) {
    if (
      !table?.id ||
      typeof isActive !== "function" ||
      typeof onPage !== "function"
    ) {
      throw new TypeError(
        "Table pagination requires its table and lifecycle callbacks",
      );
    }
    const scroll = table.closest(".scroll");
    if (!scroll) {
      throw new Error("Table pagination needs the declared scroll host");
    }
    scroll.classList.add("guide-table-scroll");
    const state = create();
    const pager = document.createElement("div");
    const result = document.createElement("output");
    const previous = document.createElement("button");
    const next = document.createElement("button");
    const position = document.createElement("span");
    const label = document.createElement("label");
    const input = document.createElement("input");
    const jump = document.createElement("button");
    let disposed = false;
    pager.className = "guide-table-pagination";
    pager.dataset.guideTablePagination = table.id;
    result.className = "table-toolbar-result";
    result.dataset.guideTableResult = table.id;
    result.setAttribute("aria-live", "polite");
    previous.type = next.type = jump.type = "button";
    previous.textContent = "上一页";
    next.textContent = "下一页";
    jump.textContent = "跳转";
    input.type = "number";
    input.min = "1";
    input.step = "1";
    input.setAttribute("aria-label", "跳转页码");
    label.append("页码 ", input);
    pager.append(previous, position, next, label, jump);
    scroll.after(pager);
    const toolbar = window.mountTableToolbar(table);
    if (!toolbar) {
      throw new Error("Table pagination requires the shared toolbar");
    }
    toolbar.querySelector(".table-toolbar-left").prepend(result);
    function refresh(range = state.current()) {
      if (disposed || !isActive()) {
        return range;
      }
      pager.dataset.guideTablePagination = table.id;
      result.dataset.guideTableResult = table.id;
      result.textContent =
        "共 " +
        range.total +
        " 条，当前显示 " +
        (range.total ? range.start + 1 : 0) +
        "–" +
        range.end +
        " 条";
      position.textContent = "第 " + range.page + " / " + range.pages + " 页";
      input.max = String(range.pages);
      input.value = String(range.page);
      previous.disabled = range.page === 1;
      next.disabled = range.page === range.pages;
      pager.hidden = range.total <= range.pageSize;
      return range;
    }
    function move(value) {
      if (disposed || !isActive()) {
        return;
      }
      const before = state.current();
      const range = state.select(value);
      refresh(range);
      if (range.page !== before.page) {
        scroll.scrollTop = 0;
        onPage(range);
      }
    }
    const back = () => move(state.current().page - 1);
    const forward = () => move(state.current().page + 1);
    const go = () => {
      const value = Number(input.value);
      if (
        Number.isSafeInteger(value) &&
        value >= 1 &&
        value <= state.current().pages
      ) {
        move(value);
      } else {
        refresh();
      }
    };
    const enter = (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        go();
      }
    };
    previous.addEventListener("click", back);
    next.addEventListener("click", forward);
    jump.addEventListener("click", go);
    input.addEventListener("keydown", enter);
    return Object.freeze({
      update(value) {
        return refresh(state.update(value));
      },
      current: state.current,
      refresh,
      restorePage(value) {
        return refresh(state.select(value));
      },
      deactivate() {
        input.value = String(state.current().page);
      },
      dispose() {
        if (disposed) {
          return;
        }
        disposed = true;
        previous.removeEventListener("click", back);
        next.removeEventListener("click", forward);
        jump.removeEventListener("click", go);
        input.removeEventListener("keydown", enter);
        state.dispose();
        result.remove();
        pager.remove();
      },
    });
  }
  return Object.freeze({ create, mount });
});
