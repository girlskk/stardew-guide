// Shared content-based sizing for every report, including rebuilt tables/dialogs.
(() => {
  "use strict";
  const canvas = document.createElement("canvas");
  const context = canvas.getContext?.("2d");
  const widths = new Map();
  const dirty = new Set();
  const checks = new Set();
  const cache = new WeakMap();
  const rowTables = new WeakMap();
  let pending = false;
  let discover = false;
  let forceDiscovery = false;
  let fontVersion = 0;
  let disposed = false;
  let animation = null;
  const blockTags = new Set([
    "DIV",
    "P",
    "UL",
    "OL",
    "LI",
    "DETAILS",
    "SUMMARY",
  ]);
  // These checks need no layout and run before accessing a hidden table's rows.
  function structurallyVisible(el) {
    if (el.isConnected === false) {
      return false;
    }
    for (let node = el; node; node = node.parentElement) {
      if (node.hidden) {
        return false;
      }
      if (node.tagName === "DIALOG" && !node.open) {
        return false;
      }
      if (
        node.tagName === "MAIN" &&
        window.reportVisibility &&
        !node.classList.contains("app-ready")
      ) {
        return false;
      }
      if (node.tagName === "DETAILS" && !node.open) {
        const summary = [...node.children].find(
          (child) => child.tagName === "SUMMARY",
        );
        if (!summary?.contains(el)) {
          return false;
        }
      }
    }
    return true;
  }
  function styleOf(el, styles) {
    if (!el || typeof getComputedStyle !== "function") {
      return null;
    }
    if (!styles.has(el)) {
      styles.set(el, getComputedStyle(el));
    }
    return styles.get(el);
  }
  function visible(el, styles) {
    if (!structurallyVisible(el)) {
      return false;
    }
    if (
      window.reportVisibility?.isVisible &&
      !window.reportVisibility.isVisible(el)
    ) {
      return false;
    }
    // Standalone reports also support CSS-hidden ancestors, without a frame host.
    for (let node = el; node; node = node.parentElement) {
      const style = styleOf(node, styles);
      if (
        style?.display === "none" ||
        style?.visibility === "hidden" ||
        style?.visibility === "collapse"
      ) {
        return false;
      }
    }
    return true;
  }
  function textWidth(text, font) {
    text = text.replace(/\s+/g, " ");
    const key = font + "|" + text;
    if (widths.has(key)) {
      return widths.get(key);
    }
    let width;
    if (context) {
      context.font = font;
      width = context.measureText(text).width;
    } else {
      width = [...text].reduce(
        (sum, c) => sum + (/[\u0000-\u007f]/.test(c) ? 7 : 14),
        0,
      );
    }
    widths.set(key, width);
    return width;
  }
  function measure(
    el,
    styles,
    measurements,
    seen,
    inheritedFont = '14px "Microsoft YaHei",sans-serif',
  ) {
    if (measurements.has(el)) {
      return measurements.get(el);
    }
    if (el.hidden) {
      return 0;
    }
    const style = styleOf(el, styles);
    if (style?.display === "none") {
      return 0;
    }
    seen.add(el);
    const font = style?.font || inheritedFont;
    const fixed = el.getAttribute?.("data-table-measure-width");
    if (fixed !== null && fixed !== undefined) {
      if (
        !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(fixed) ||
        !Number.isFinite(Number(fixed))
      ) {
        throw new TypeError(
          "Table measure width requires a finite nonnegative pixel value",
        );
      }
      return Number(fixed);
    }
    let line = 0;
    let max = 0;
    const flex =
      style?.display === "flex" ||
      el.getAttribute?.("data-table-measure-flow") === "row";
    for (const child of el.childNodes) {
      if (child.nodeType === 3) {
        line += textWidth(child.textContent, font);
      } else if (child.nodeType === 1) {
        if (child.tagName === "BR") {
          max = Math.max(max, line);
          line = 0;
          continue;
        }
        // CSS can turn a normally inline element into a block, or the reverse.
        // In particular, inline price + <small> duration must add their widths.
        const cs = styleOf(child, styles);
        const block =
          !flex &&
          (cs?.display
            ? ["block", "flex", "grid", "flow-root", "list-item"].includes(
                cs.display,
              )
            : blockTags.has(child.tagName));
        const value = measure(child, styles, measurements, seen, font);
        if (block) {
          max = Math.max(max, line, value);
          line = 0;
        } else {
          line += value;
        }
      }
    }
    // Explicit presentation insets also contribute to intrinsic content width.
    const inset =
      el.getAttribute?.("data-table-measure-inset") != null
        ? (parseFloat(style?.paddingLeft) || 0) +
          (parseFloat(style?.paddingRight) || 0)
        : 0;
    const result = Math.max(max, line) + inset;
    measurements.set(el, result);
    return result;
  }
  function rowsOf(table) {
    return [...table.rows].filter(
      (row) =>
        row.closest("table") === table &&
        !row.hidden &&
        !row.closest("[hidden]"),
    );
  }
  function headerLabel(cell) {
    return cell.textContent.replace(/[↕▲▼]/g, "").replace(/\s+/g, " ").trim();
  }
  const spanOf = (cell) =>
    Math.max(1, Number(cell.getAttribute("colspan")) || 1);
  const visibilityState = (anchors, cols) =>
    JSON.stringify([
      anchors.map((cell) => [!!cell.hidden, spanOf(cell)]),
      cols.map((col) => !!col.hidden),
    ]);
  function layoutOf(table) {
    const columns = window.GuidePcPresentation?.columns(table) ?? [];
    if (
      columns.some(
        (column) =>
          column.fixedWidth !== undefined &&
          (typeof column.fixedWidth !== "number" ||
            !Number.isFinite(column.fixedWidth) ||
            column.fixedWidth <= 0),
      )
    ) {
      throw new TypeError(
        "Semantic fixedWidth requires a positive finite CSS pixel number",
      );
    }
    const definitions = columns.map((column) => ({
      id: column.id,
      kind: column.kind,
      unit: column.unit ?? null,
      fixed: !!column.fixed,
      ...(column.fixedWidth !== undefined
        ? { fixedWidth: column.fixedWidth }
        : {}),
    }));
    return {
      columns: definitions,
      key: JSON.stringify(definitions),
    };
  }
  function visibleSlots(anchors, cols, count, styles) {
    const shown = Array(count).fill(true);
    let index = 0;
    const hidden = (node) => {
      const style = styleOf(node, styles);
      return (
        !!node?.hidden ||
        style?.display === "none" ||
        style?.visibility === "collapse"
      );
    };
    for (const cell of anchors) {
      const span = spanOf(cell);
      if (hidden(cell)) {
        for (
          let offset = 0;
          offset < span && index + offset < count;
          offset++
        ) {
          shown[index + offset] = false;
        }
      }
      index += span;
    }
    cols.forEach((col, i) => {
      if (i < count && hidden(col)) {
        shown[i] = false;
      }
    });
    return shown;
  }
  function columnTypes(anchors, cols, count, layout) {
    const definitions = new Map(
      layout.columns.map((column) => [column.id, column]),
    );
    const result = Array(count).fill(null);
    let index = 0;
    for (const cell of anchors) {
      const span = spanOf(cell);
      if (span === 1) {
        result[index] = definitions.get(cell.dataset?.columnId) || null;
      }
      index += span;
    }
    cols.forEach((col, i) => {
      if (i < count && definitions.has(col.dataset?.columnId)) {
        result[i] = definitions.get(col.dataset.columnId);
      }
    });
    return result;
  }
  function readWidths(table, styles, measurements, force) {
    if (!visible(table, styles)) {
      return null;
    }
    const container = table.parentElement;
    const containerStyle = styleOf(container, styles);
    const tableStyle = styleOf(table, styles);
    const available = Math.max(
      0,
      (container.clientWidth || 0) -
        (parseFloat(containerStyle?.paddingLeft) || 0) -
        (parseFloat(containerStyle?.paddingRight) || 0),
    );
    const font = [
      tableStyle?.font,
      tableStyle?.letterSpacing,
      tableStyle?.wordSpacing,
    ].join("|");
    const previous = cache.get(table);
    const layout = layoutOf(table);
    const hiddenKey = previous
      ? visibilityState(previous.anchors, previous.cols)
      : null;
    if (
      !force &&
      previous &&
      previous.fontVersion === fontVersion &&
      previous.font === font &&
      previous.contextKey === layout.key &&
      previous.hiddenKey === hiddenKey
    ) {
      if (previous.available === available) {
        return null;
      }
      // Container-only changes reuse intrinsic widths and existing physical cells.
      // This also avoids accumulating the scale from the previous viewport size.
      previous.available = available;
      return {
        ...previous,
        sizes: scaled(previous.natural, available, previous.fixedWidths),
      };
    }
    const rows = rowsOf(table);
    const allRows = [...table.rows];
    const anchors = [...((table.tHead?.rows[0] || allRows[0])?.cells || [])];
    const cols = [...table.querySelectorAll("colgroup > col")];
    let count = Math.max(
      cols.length,
      anchors.reduce((n, cell) => n + spanOf(cell), 0),
    );
    for (const row of rows) {
      count = Math.max(
        count,
        [...row.cells].reduce((n, cell) => n + spanOf(cell), 0),
      );
    }
    const shown = visibleSlots(anchors, cols, count, styles);
    const nextVisibilityKey = shown.join(",");
    const definitions = columnTypes(anchors, cols, count, layout);
    const fixedWidths = definitions.map(
      (definition) => definition?.fixedWidth ?? null,
    );
    const sameColumns =
      previous &&
      previous.fontVersion === fontVersion &&
      previous.font === font &&
      previous.contextKey === layout.key &&
      previous.visibilityKey === nextVisibilityKey &&
      anchors.length === previous.anchors.length &&
      anchors.every((cell, i) => cell === previous.anchors[i]);
    const seen = sameColumns ? previous.seen : new WeakSet();
    // Filtering never makes a measured column narrower. New rows/content may
    // widen it; font, visibility, semantic or presentation-context changes start
    // a fresh measurement.
    const sizes = Array.from({ length: count }, (_, i) =>
      shown[i]
        ? (fixedWidths[i] ?? (sameColumns ? (previous.natural[i] ?? 64) : 64))
        : 0,
    );
    const spans = [];
    for (const row of rows) {
      let index = 0;
      for (const cell of row.cells) {
        seen.add(row);
        const span = spanOf(cell);
        const slots = Array.from(
          { length: span },
          (_, offset) => index + offset,
        ).filter((slot) => shown[slot]);
        if (
          !slots.length ||
          cell.hidden ||
          styleOf(cell, styles)?.display === "none"
        ) {
          index += span;
          continue;
        }
        // A declared semantic width is the complete CSS-pixel column budget.
        // Its contents never turn an action/affordance column into a prose column.
        if (span === 1 && fixedWidths[index] !== null) {
          sizes[index] = fixedWidths[index];
          seen.add(cell);
          index += span;
          continue;
        }
        // Allow long names and descriptions to wrap; short money/time columns take
        // only the width required by their longest value or header.
        const overhead = 26;
        let desired = Math.min(
          360,
          Math.ceil(measure(cell, styles, measurements, seen) + overhead),
        );
        // Explicit indivisible content keeps its full width beyond the prose cap.
        for (const summary of cell.querySelectorAll(
          "[data-table-measure-nowrap]",
        )) {
          if (summary.hidden || summary.closest("[hidden]")) {
            continue;
          }
          const container = summary.closest("[data-table-measure-inset]");
          const style = container ? styleOf(container, styles) : null;
          const inset =
            (parseFloat(style?.paddingLeft) || 0) +
            (parseFloat(style?.paddingRight) || 0);
          // The nowrap inline-block has intrinsic width independent of the column.
          // Its rendered width also captures tabular digits and font spacing.
          const rendered = summary.getBoundingClientRect?.().width || 0;
          desired = Math.max(
            desired,
            Math.ceil(
              Math.max(measure(summary, styles, measurements, seen), rendered) +
                inset +
                overhead,
            ),
          );
        }
        if (span === 1) {
          sizes[index] = Math.max(sizes[index], desired);
        } else {
          spans.push({ slots, desired });
        }
        index += span;
      }
    }
    for (const { slots, desired } of spans) {
      const current = slots.reduce((sum, index) => sum + sizes[index], 0);
      if (current < desired) {
        const eligible = slots.filter((index) => fixedWidths[index] === null);
        if (!eligible.length) {
          continue;
        }
        const targets = eligible;
        const extra = (desired - current) / targets.length;
        for (const index of targets) {
          sizes[index] += extra;
        }
      }
    }
    // Expand every natural column width by the same ratio when there is spare
    // room. clientWidth excludes the vertical scrollbar; remove container padding.
    // Always start from content measurements, never the previously scaled widths.
    // Size in current physical order, so settings changes cannot separate a width from
    // its column. Do not create/reorder colgroups owned by existing controllers.
    const detachedRows = sameColumns ? previous.detachedRows : new WeakMap();
    rows.forEach((row) => {
      rowTables.set(row, table);
      detachedRows.delete(row);
    });
    const result = {
      table,
      natural: sizes,
      fixedWidths,
      available,
      font,
      fontVersion,
      contextKey: layout.key,
      hiddenKey: visibilityState(anchors, cols),
      visibilityKey: nextVisibilityKey,
      anchors,
      seen,
      detachedRows,
      rowSet: new WeakSet(allRows),
      headerLabels: new Map(
        allRows.flatMap((row) =>
          [...row.cells]
            .filter((cell) => cell.tagName === "TH")
            .map((cell) => [cell, headerLabel(cell)]),
        ),
      ),
      cols,
      rows: allRows.map((row) => [...row.cells]),
    };
    cache.set(table, result);
    return {
      ...result,
      sizes: scaled(sizes, available, fixedWidths),
    };
  }
  function scaled(natural, available, fixedWidths = []) {
    if (fixedWidths.some((width) => width !== null)) {
      const fixedTotal = natural.reduce(
        (sum, size, index) => (fixedWidths[index] !== null ? sum + size : sum),
        0,
      );
      const flexibleTotal = natural.reduce(
        (sum, size, index) => (fixedWidths[index] === null ? sum + size : sum),
        0,
      );
      const scale =
        flexibleTotal > 0
          ? Math.max(1, (available - fixedTotal) / flexibleTotal)
          : 1;
      return natural.map((size, index) =>
        fixedWidths[index] !== null ? size : size * scale,
      );
    }
    const total = natural.reduce((a, b) => a + b, 0);
    const scale = total > 0 ? Math.max(1, available / total) : 1;
    return natural.map((size) => size * scale);
  }
  function setStyle(el, name, value) {
    const priority = el.style.getPropertyPriority?.(name);
    if (
      el.style.getPropertyValue(name) !== value ||
      (priority !== undefined && priority !== "important")
    ) {
      el.style.setProperty(name, value, "important");
    }
  }
  function writeWidths({ table, sizes, cols, rows }) {
    const columnsOwnWidth = cols.length === sizes.length;
    table.classList.toggle("auto-width-columns", columnsOwnWidth);
    cols.forEach((col, i) => {
      if (i < sizes.length) {
        setStyle(col, "width", sizes[i] + "px");
      }
    });
    // Fixed-layout tables with a complete colgroup need one write per column,
    // not three style writes for every cell. CSS neutralizes legacy cell widths.
    if (!columnsOwnWidth) {
      for (const cells of rows) {
        let index = 0;
        for (const cell of cells) {
          const span = Math.max(1, Number(cell.getAttribute("colspan")) || 1);
          setStyle(
            cell,
            "width",
            sizes.slice(index, index + span).reduce((a, b) => a + b, 0) + "px",
          );
          setStyle(cell, "min-width", "0");
          setStyle(cell, "max-width", "none");
          index += span;
        }
      }
    }
    setStyle(table, "width", sizes.reduce((a, b) => a + b, 0) + "px");
    setStyle(table, "min-width", "0");
    setStyle(table, "max-width", "none");
    setStyle(table, "table-layout", "fixed");
  }
  function flush() {
    if (disposed) {
      return;
    }
    animation = null;
    pending = false;
    if (discover) {
      const force = forceDiscovery;
      discover = false;
      forceDiscovery = false;
      document.querySelectorAll("table").forEach((table) => {
        if (structurallyVisible(table)) {
          if (force) {
            cache.delete(table);
          }
          (force ? dirty : checks).add(table);
        }
      });
    }
    const tables = [];
    for (const table of new Set([...dirty, ...checks])) {
      if (table.isConnected === false) {
        dirty.delete(table);
        checks.delete(table);
        continue;
      }
      if (structurallyVisible(table)) {
        tables.push({ table, force: dirty.has(table) });
        dirty.delete(table);
        checks.delete(table);
      }
    }
    if (!tables.length) {
      return;
    }
    if (widths.size > 20000) {
      widths.clear();
    }
    // Finish class changes for the whole batch before any computed style/geometry
    // reads. Then finish every table's reads before writing any column widths.
    for (const { table } of tables) {
      if (!table.classList.contains("auto-width-table")) {
        table.classList.add("auto-width-table");
      }
    }
    const styles = new WeakMap();
    const measurements = new WeakMap();
    const plans = [];
    for (const { table, force } of tables) {
      const plan = readWidths(table, styles, measurements, force);
      if (plan) {
        plans.push(plan);
      }
    }
    plans.forEach(writeWidths);
  }
  function schedule() {
    if (disposed || pending) {
      return;
    }
    pending = true;
    if (typeof requestAnimationFrame === "function") {
      animation = requestAnimationFrame(flush);
    } else {
      flush();
    }
  }
  function invalidate(table) {
    dirty.add(table);
  }
  function fit(table, { preserve = false } = {}) {
    if (!disposed && table?.tagName === "TABLE") {
      if (!preserve) {
        cache.delete(table);
      }
      invalidate(table);
      schedule();
    }
  }
  function check(table) {
    if (!disposed && table?.tagName === "TABLE") {
      checks.add(table);
      schedule();
    }
  }
  // Explicit public calls retain forced recalculation, including minimal DOM
  // environments without MutationObserver. Visibility notifications are cheaper.
  function refresh() {
    if (disposed) {
      return;
    }
    forceDiscovery = true;
    discover = true;
    schedule();
  }
  function checkVisible() {
    if (disposed) {
      return;
    }
    discover = true;
    schedule();
  }
  window.fitReportTable = fit;
  window.checkReportTable = check;
  window.refreshAllTableWidths = refresh;
  function collectTables(node) {
    if (node?.nodeType !== 1) {
      return false;
    }
    let found = false;
    if (node.tagName === "TABLE") {
      checks.add(node);
      found = true;
    }
    node.querySelectorAll("table").forEach((table) => {
      checks.add(table);
      found = true;
    });
    return found;
  }
  function forgetMeasuredTree(node, seen) {
    seen.delete(node);
    for (const child of node.children) {
      forgetMeasuredTree(child, seen);
    }
  }
  function unchangedRows(record, table, previous) {
    if (
      record.type !== "childList" ||
      !["TABLE", "TBODY", "THEAD", "TFOOT"].includes(record.target.tagName) ||
      !previous
    ) {
      return false;
    }
    const rows = new Set([
      ...(record.addedNodes || []),
      ...(record.removedNodes || []),
    ]);
    // Capture departures even when the same batch also inserts an unknown row.
    // The later measurement keeps seen entries for old rows outside the DOM.
    for (const row of record.removedNodes || []) {
      if (
        row.nodeType === 1 &&
        row.tagName === "TR" &&
        previous.seen.has(row) &&
        rowTables.get(row) === table &&
        row.closest("table") !== table &&
        !previous.detachedRows.has(row)
      ) {
        previous.detachedRows.set(row, row.outerHTML);
      }
    }
    if (
      ![...rows].every(
        (row) =>
          row.nodeType === 1 &&
          row.tagName === "TR" &&
          previous.seen.has(row) &&
          rowTables.get(row) === table &&
          (previous.rowSet.has(row) || previous.detachedRows.has(row)),
      )
    ) {
      return false;
    }
    // A changed first/header row can change physical column identities.
    if (previous.anchors.some((cell) => cell.closest("table") !== table)) {
      return false;
    }
    let unchanged = true;
    for (const row of rows) {
      if (row.closest("table") !== table) {
        // Snapshot only rows that really leave the DOM, never ordinary sorting.
        // Weak keys do not retain rows or obsolete comparison tables.
        if (!previous.detachedRows.has(row)) {
          previous.detachedRows.set(row, row.outerHTML);
        }
      } else if (previous.detachedRows.has(row)) {
        // The body observer cannot see edits after a detached subtree is released.
        // Compare markup without style/geometry reads before reusing its widths.
        if (previous.detachedRows.get(row) !== row.outerHTML) {
          forgetMeasuredTree(row, previous.seen);
          unchanged = false;
        } else {
          previous.rowSet.add(row);
        }
        previous.detachedRows.delete(row);
      }
    }
    return unchanged;
  }
  function changed(records) {
    if (disposed) {
      return;
    }
    let relevant = false;
    for (const record of records) {
      const target =
        record.target.nodeType === 1
          ? record.target
          : record.target.parentElement;
      const connectedTable = target?.closest("table");
      const table = connectedTable || rowTables.get(target?.closest("tr"));
      if (table) {
        const previous = cache.get(table);
        if (!connectedTable) {
          // A mutation before the removal notification is delivered can still be
          // reported for a detached row. Defer measurement until it returns.
          for (let node = target; previous && node; node = node.parentElement) {
            previous.seen.delete(node);
          }
          continue;
        }
        if (record.type === "attributes" && record.attributeName === "hidden") {
          if (target === table) {
            checks.add(table);
          }
          // Previously measured rows/content already contribute to stable widths.
          // Only a reveal that has never been measured needs another content pass.
          else if (["COL", "TH", "TD"].includes(target.tagName)) {
            invalidate(table);
          } else if (target.hidden || previous?.seen.has(target)) {
            continue;
          } else {
            invalidate(table);
          }
        } else if (unchangedRows(record, table, previous)) {
          continue;
        } else {
          // Sorting changes only the direction glyph in the header. Preserve the
          // measurement unless the real label (including cost/unit text) changed.
          const header = target.closest("th");
          if (
            record.type !== "attributes" &&
            header &&
            previous?.headerLabels.get(header) === headerLabel(header)
          ) {
            continue;
          }
          // A changed child can be inside an already measured but currently hidden
          // row or fragment. It must be measured when that ancestor is revealed.
          for (
            let node = target;
            previous && node && node !== table;
            node = node.parentElement
          ) {
            previous.seen.delete(node);
          }
          invalidate(table);
        }
        relevant = true;
      }
      if (record.type === "attributes" && !table) {
        relevant = collectTables(target) || relevant;
      } else if (record.type === "childList") {
        for (const node of record.addedNodes) {
          relevant = collectTables(node) || relevant;
        }
      }
    }
    if (relevant) {
      schedule();
    }
  }
  // Observe content/visibility only; sizing writes style/class and does not
  // trigger this observer, avoiding feedback loops and repeated column drift.
  const observer =
    typeof MutationObserver === "function"
      ? new MutationObserver(changed)
      : null;
  observer?.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["hidden", "open", "colspan"],
  });
  function toggled(e) {
    if (disposed) {
      return;
    }
    const table = e.target?.closest?.("table");
    if (table) {
      invalidate(table);
    }
    if (collectTables(e.target) || table) {
      schedule();
    }
  }
  document.addEventListener("toggle", toggled, true);
  window.addEventListener("resize", checkVisible);
  const releaseVisibility = window.reportVisibility?.register?.(
    checkVisible,
    100,
  );
  function routed(e) {
    if (
      e.source === parent &&
      e.data?.type === "stardew-route" &&
      e.data.protocolVersion === 1
    ) {
      checkVisible();
    }
  }
  if (!releaseVisibility) {
    window.addEventListener("message", routed);
  }
  function fontsChanged() {
    if (disposed) {
      return;
    }
    fontVersion++;
    widths.clear();
    checkVisible();
  }
  if (document.fonts?.ready) {
    document.fonts.ready.then(fontsChanged);
  }
  document.fonts?.addEventListener?.("loadingdone", fontsChanged);
  function dispose() {
    if (disposed) {
      return;
    }
    disposed = true;
    observer?.disconnect();
    if (animation !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(animation);
    }
    animation = null;
    pending = false;
    dirty.clear();
    checks.clear();
    widths.clear();
    releaseVisibility?.();
    document.removeEventListener("toggle", toggled, true);
    window.removeEventListener("resize", checkVisible);
    window.removeEventListener("message", routed);
    document.fonts?.removeEventListener?.("loadingdone", fontsChanged);
    window.removeEventListener("pagehide", pageHidden);
  }
  function pageHidden(event) {
    if (!event.persisted) {
      dispose();
    }
  }
  window.ReportTableSizing = { dispose };
  window.addEventListener("pagehide", pageHidden);
  checkVisible();
})();
