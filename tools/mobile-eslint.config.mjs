import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";
import hooks from "eslint-plugin-react-hooks";

const typescript = "**/*.{ts,tsx,mts,cts}";

export default defineConfig(
  {
    ignores: [
      "**/.build/**",
      "**/.codex/**",
      "**/.swc/**",
      "**/.venv/**",
      "**/node_modules/**",
      "data_sources/**",
      "outputs/**",
      "pipeline/src/stardew_guide/render/templates/**",
    ],
  },
  {
    files: ["**/*.{js,jsx,cjs,mjs}", typescript],
    rules: {
      "no-cond-assign": "error",
      "no-dupe-else-if": "error",
      "no-fallthrough": "error",
      "no-misleading-character-class": "error",
      "no-unexpected-multiline": "error",
      "no-unreachable": "error",
      "no-unsafe-finally": "error",
    },
  },
  {
    files: ["**/*.jsx"],
    languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
  },
  {
    // Keep the existing mobile and core checks, including shared JavaScript.
    // CommonJS build scripts and tests legitimately use require().
    files: [typescript, "web/{core,mobile}/**/*.{js,mjs,cjs}"],
    extends: tseslint.configs.recommended,
  },
  {
    files: ["web/{core,mobile}/**/*.{ts,tsx,mts,cts}"],
    plugins: { "react-hooks": hooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
      "@typescript-eslint/no-explicit-any": "error",
    },
  },
  {
    files: ["web/core/**/*.{ts,tsx,mts,cts}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "react",
                "react/*",
                "@tarojs/*",
                "*pc*",
                "*mobile*",
                "*platform*",
                "node:*",
              ],
              message: "Core accepts explicit facts and conditions only.",
            },
          ],
        },
      ],
      "no-restricted-globals": [
        "error",
        "window",
        "document",
        "localStorage",
        "wx",
      ],
    },
  },
  {
    files: ["web/mobile/src/**/*.{ts,tsx,mts,cts}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["**/pc/**", "**/tests/**", "**/tools/**"],
              message: "Mobile consumes core public interfaces only.",
            },
          ],
        },
      ],
    },
  },
);
