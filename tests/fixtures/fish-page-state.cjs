// 鱼类状态、存储及生命周期共用的固定输入。
"use strict";

const data = {
  profile: "modded",
  contentPacks: ["V", "BF"],
  materialIds: ["382", "74"],
  processing: {
    sources: [],
    devices: [],
    kinds: [],
    defaultScope: {
      environmentKey: null,
      defaultDeviceIdsByKind: { all: [] },
      supportedDeviceIdsByKind: { all: [] },
    },
  },
};

module.exports = { data };
