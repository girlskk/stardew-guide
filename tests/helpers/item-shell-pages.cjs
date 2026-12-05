"use strict";

// 真实的页面读取器输入，每个领域对应一个未激活页面。
// 各测试在外壳创建相应子页后接入自己明确的物品数据提供者。
module.exports = function itemShellPages() {
  const pieces = {};
  const definitions = {};
  const inputs = {};
  const templates = [];
  const domains = [
    "planting",
    "processing",
    "fish",
    "animals",
    "cooking",
    "combat",
  ];

  for (const [index, domain] of domains.entries()) {
    const id = `guide-piece-${index}`;
    const source = `<main data-fixture-domain="${domain}"></main>`;
    const bytes = Buffer.byteLength(source);
    pieces[id] = { identity: domain, kind: "literal", bytes };
    definitions[domain] = { parts: [{ ref: id }], inputs: {} };
    inputs[domain] = { values: {}, bytes };
    templates.push(
      [
        `<template id="${id}" data-guide-piece="literal"><noscript data-guide-source>\n`,
        `<!--guide-piece:${id}:start-->`,
        source,
        `<!--guide-piece:${id}:end-->\n`,
        "</noscript></template>",
      ].join(""),
    );
  }

  const profiles = {
    vanilla: { inputs },
    modded: {
      inputs,
      contentPacks: [{ id: "SVE", name: "扩展", version: "fixture" }],
    },
  };
  return {
    payload: JSON.stringify({
      pieces,
      definitions,
      profiles,
    }),
    catalogue_payload: JSON.stringify({
      profiles: { vanilla: [], modded: [] },
    }),
    initial_page_templates: templates.join("\n"),
    page_templates: "",
  };
};
