// 使用产品描述接口构造目录与装配检查的输入。
"use strict";
const Descriptor = require("../../web/pc/features/items/descriptor.js");
function description(id, options = {}) {
  const kind = options.kind || "item";
  const owner = options.owner || "cooking";
  const contentPack = options.source || "V";
  const name = options.name || "同名实体";
  return Descriptor.make({
    owner,
    nativeReference: options.nativeReference || { kind, id },
    item: {
      id,
      name,
      description: "完整描述不用于截断简介",
      contentPack,
      sourceLabel: options.sourceLabel || "领域简称",
    },
    brief: options.brief || "独立短简介",
    detailReference: Object.hasOwn(options, "target")
      ? options.target
      : kind === "item"
        ? { id }
        : kind === "building"
          ? { kind: "processing-device", id }
          : { kind, id },
    roles: options.roles || [],
    nativeType: options.nativeType ?? null,
    nativeCategory: options.category ?? null,
    acquisition: {
      semantic: options.semantic || "acquire",
      methodIds: options.methods || [],
      coverage: options.coverage || "not-assessed",
      summary: options.summary || "获取资料尚未评估",
    },
    coreFacts: "domain",
    evidenceSelectors: ["native-fixture:" + id],
  });
}
const sources = [
  { id: "V", label: "原版" },
  { id: "AM", label: "原生农艺内容包" },
  { id: "MF", label: "花卉内容包" },
];
function descriptions(count = 85) {
  return Array.from({ length: count }, (_, index) =>
    description("(O)native-" + index, {
      name: "原生名称" + index,
      source: index % 2 ? "AM" : "V",
      category: index % 3 ? -79 : -75,
      methods: index % 2 ? ["purchase", "planting"] : [],
      summary: index % 2 ? "不能把这段当获取分类" : "出现地点暂未收录",
      brief: "独立简介" + index,
    }),
  );
}
module.exports = { description, descriptions, sources };
