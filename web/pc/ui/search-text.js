/* 按字面展示搜索命中，只接收明确的文本，独立于领域标识和 DOM 查找。 */
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.GuideSearchText = api;
  }
})(typeof window === "undefined" ? globalThis : window, () => {
  "use strict";
  const normalize = (value) =>
    String(value ?? "")
      .trim()
      .toLocaleLowerCase("zh-CN");
  const matches = (value, query) =>
    String(value ?? "")
      .toLocaleLowerCase("zh-CN")
      .includes(normalize(query));
  function prioritize(entries, query, textForEntry) {
    if (!Array.isArray(entries) || typeof textForEntry !== "function") {
      throw new TypeError(
        "Explicit search presentation entries and text selector required",
      );
    }
    const needle = normalize(query);
    if (!needle) {
      return entries;
    }
    const found = [];
    const rest = [];
    for (const entry of entries) {
      (matches(textForEntry(entry), needle) ? found : rest).push(entry);
    }
    return found.length ? [...found, ...rest] : entries;
  }
  function segments(value, query) {
    const text = String(value ?? "");
    const needle = normalize(query);
    const folded = text.toLocaleLowerCase("zh-CN");
    if (!needle || !folded.includes(needle)) {
      return [{ text, match: false }];
    }
    // 先在完整的大小写折叠字符串中匹配，再将偏移映射回原码位。
    // 大小写展开（如 İ）时须保留完整原文，避免拆分或丢字。
    const offsets = [];
    let offset = 0;
    for (const point of text) {
      const end = offset + point.length;
      for (let i = 0; i < point.toLocaleLowerCase("zh-CN").length; i++) {
        offsets.push({ start: offset, end });
      }
      offset = end;
    }
    const ranges = [];
    for (
      let at = folded.indexOf(needle);
      at >= 0;
      at = folded.indexOf(needle, at + needle.length)
    ) {
      const start = offsets[at].start;
      const end = offsets[at + needle.length - 1].end;
      const last = ranges.at(-1);
      if (last && start <= last.end) {
        last.end = Math.max(last.end, end);
      } else {
        ranges.push({ start, end });
      }
    }
    const parts = [];
    let cursor = 0;
    for (const range of ranges) {
      if (range.start > cursor) {
        parts.push({ text: text.slice(cursor, range.start), match: false });
      }
      parts.push({ text: text.slice(range.start, range.end), match: true });
      cursor = range.end;
    }
    if (cursor < text.length) {
      parts.push({ text: text.slice(cursor), match: false });
    }
    return parts;
  }
  function append(parent, text, query) {
    const document = parent.ownerDocument;
    if (!document) {
      throw new TypeError("Search presentation needs an explicit DOM parent");
    }
    for (const part of segments(text, query)) {
      if (part.match) {
        const mark = document.createElement("mark");
        mark.className = "guide-search-hit";
        mark.textContent = part.text;
        parent.append(mark);
      } else {
        parent.append(document.createTextNode(part.text));
      }
    }
    return parent;
  }
  function set(parent, text, query) {
    parent.replaceChildren();
    return append(parent, text, query);
  }
  function matchContext(candidates, query, visibleTexts = []) {
    const needle = normalize(query);
    if (!needle || visibleTexts.some((text) => matches(text, needle))) {
      return "";
    }
    const text = candidates.find(
      (value) => typeof value === "string" && matches(value, needle),
    );
    if (text === undefined) {
      return "";
    }
    const parts = segments(text, needle);
    const match = parts.findIndex((part) => part.match);
    const before = parts
      .slice(0, match)
      .map((part) => part.text)
      .join("");
    const after = parts
      .slice(match + 1)
      .map((part) => part.text)
      .join("");
    const leading = [...before];
    const trailing = [...after];
    return (
      (leading.length > 28 ? "…" : "") +
      leading.slice(-28).join("") +
      parts[match].text +
      trailing.slice(0, 28).join("") +
      (trailing.length > 28 ? "…" : "")
    );
  }
  function appendContext(parent, text, query) {
    if (!text) {
      return null;
    }
    const context = parent.ownerDocument.createElement("small");
    context.className = "guide-search-match-context";
    append(context, text, query);
    parent.append(context);
    return context;
  }
  return Object.freeze({
    normalize,
    matches,
    prioritize,
    segments,
    append,
    set,
    matchContext,
    appendContext,
  });
});
