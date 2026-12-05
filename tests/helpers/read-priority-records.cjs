// Explicit test/tool readers. Keep the production DOM in its packed form.
const registries = new WeakMap();
const marker =
  /<span class="priority-record" data-record-id="([^"]*)"><\/span>/;
const registryPattern =
  /<script id="priority-record-data" type="application\/json">([\s\S]*?)<\/script>/;
const routePattern =
  /<script id="priority-route-(priority-(?:spring|summer|fall|winter|all))" type="application\/json">([\s\S]*?)<\/script>/g;
function sourcePool(html) {
  const declaration = html.match(
    /<script id="priority-row-manifest" type="application\/json">([\s\S]*?)<\/script>/,
  );
  const carrier = html.match(
    /<script id="priority-row-sources" type="text\/plain">([\s\S]*?)<\/script>/,
  );
  if (!declaration || !carrier) {
    throw new Error("Missing processing row sources");
  }
  const manifest = JSON.parse(declaration[1]);
  const source = carrier[1];
  if (
    !manifest ||
    Object.keys(manifest).sort().join("|") !== "newline|ranges|sourceId|unit" ||
    manifest.sourceId !== "priority-row-sources" ||
    manifest.unit !== "utf16-code-unit" ||
    manifest.newline !== "LF" ||
    !Array.isArray(manifest.ranges) ||
    source.includes("\r")
  ) {
    throw new Error("Invalid processing row manifest");
  }
  let end = 0;
  for (const [id, range] of manifest.ranges.entries()) {
    if (
      !Array.isArray(range) ||
      range.length !== 2 ||
      !range.every(Number.isSafeInteger) ||
      range[0] !== end + (id ? 1 : 0) ||
      range[1] <= 0 ||
      range[0] + range[1] > source.length ||
      (id && source[end] !== "\n")
    ) {
      throw new Error("Invalid processing row range " + id);
    }
    end = range[0] + range[1];
  }
  if (end !== source.length) {
    throw new Error("Incomplete processing row sources");
  }
  return (ids) => {
    if (!Array.isArray(ids)) {
      throw new Error("Invalid processing seasonal row IDs");
    }
    return ids
      .map((id) => {
        if (!Number.isSafeInteger(id) || id < 0 || !manifest.ranges[id]) {
          throw new Error("Missing processing row source " + id);
        }
        const [start, length] = manifest.ranges[id];
        return source.slice(start, start + length);
      })
      .join("");
  };
}
function readPriorityRouteRows(html, section) {
  const match = [...html.matchAll(routePattern)].find(
    (value) => value[1] === section,
  );
  if (!match) {
    throw new Error("Missing processing seasonal rows " + section);
  }
  return sourcePool(html)(JSON.parse(match[2]));
}
function expandPriorityRouteRows(html) {
  const matches = [...html.matchAll(routePattern)];
  if (!matches.length) {
    return html;
  }
  const read = sourcePool(html);
  const templates = new Map(
    matches.map((match) => [match[1], read(JSON.parse(match[2]))]),
  );
  if (!templates.size) {
    return html;
  }
  html = html.replace(
    /(<section\b[^>]*id="(priority-(?:spring|summer|fall|winter|all))"[^>]*>[\s\S]*?<tbody\b[^>]*>)([\s\S]*?)(<\/tbody>)/g,
    (match, start, id, body, end) => {
      if (!templates.has(id) || body) {
        throw new Error("Invalid lazy processing route body " + id);
      }
      const rows = templates.get(id);
      templates.delete(id);
      return start + rows + end;
    },
  );
  if (templates.size) {
    throw new Error("Missing lazy processing route section");
  }
  return html
    .replace(
      /<script id="priority-route-(?:index|priority-(?:spring|summer|fall|winter|all))" type="application\/json">[\s\S]*?<\/script>/g,
      "",
    )
    .replace(
      /<script id="priority-row-manifest" type="application\/json">[\s\S]*?<\/script>/,
      "",
    )
    .replace(
      /<script id="priority-row-sources" type="text\/plain">[\s\S]*?<\/script>/,
      "",
    );
}
function resolve(registry, id) {
  if (!/^(0|[1-9][0-9]*)$/.test(id) || !Array.isArray(registry)) {
    throw new Error("Invalid processing record reference " + id);
  }
  const record = registry[Number(id)];
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    throw new Error("Missing processing record " + id);
  }
  return record;
}
function readPriorityRecord(node, root = node.ownerDocument) {
  if (node.dataset.recordId === undefined) {
    throw new Error("Missing processing record reference");
  }
  // A supplied Document is authoritative. basicHTML can expose another fixture
  // through Document.ownerDocument after a second document has been created.
  const document = root?.nodeType === 9 ? root : root?.ownerDocument || root;
  if (!registries.has(document)) {
    const data = document.querySelector("#priority-record-data");
    if (!data) {
      throw new Error("Missing processing record registry");
    }
    registries.set(document, JSON.parse(data.textContent));
  }
  return resolve(registries.get(document), node.dataset.recordId);
}
function createPriorityRecordReader(html) {
  let registry;
  return (markup) => {
    const match = markup.match(marker);
    if (!match) {
      return null;
    }
    if (!registry) {
      const data = html.match(registryPattern);
      if (!data) {
        throw new Error("Missing processing record registry");
      }
      registry = JSON.parse(data[1]);
    }
    return resolve(registry, match[1]);
  };
}
function readPriorityRecordsFromHTML(html) {
  html = expandPriorityRouteRows(html);
  const read = createPriorityRecordReader(html);
  return [...html.matchAll(new RegExp(marker.source, "g"))].map((match) =>
    read(match[0]),
  );
}
module.exports = {
  readPriorityRecord,
  readPriorityRecordsFromHTML,
  createPriorityRecordReader,
  readPriorityRouteRows,
  expandPriorityRouteRows,
};
