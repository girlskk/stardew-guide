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
        // WeChat exposes the page root as a type selector.
        "selector-type-no-unknown": [true, { ignoreTypes: ["page"] }],
      },
    },
  ],
};
