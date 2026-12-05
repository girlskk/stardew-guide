export default {
  ignoreFiles: [
    "**/.build/**",
    "**/.codex/**",
    "**/.swc/**",
    "**/.venv/**",
    "**/node_modules/**",
    "data_sources/**",
    "outputs/**",
    "pipeline/src/stardew_guide/render/templates/**",
  ],
  extends: ["stylelint-config-recommended"],
  overrides: [
    {
      files: ["**/*.scss"],
      extends: ["stylelint-config-recommended-scss"],
    },
    {
      files: ["web/mobile/**/*.scss"],
      rules: {
        // 微信使用类型选择器匹配页面根节点。
        "selector-type-no-unknown": [true, { ignoreTypes: ["page"] }],
      },
    },
  ],
};
