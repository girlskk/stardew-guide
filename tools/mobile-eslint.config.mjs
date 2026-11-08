import tseslint from "typescript-eslint";
import hooks from "eslint-plugin-react-hooks";

export default tseslint.config(
  { ignores: ["**/.build/**", "**/node_modules/**"] },
  ...tseslint.configs.recommended,
  {
    files: ["web/{core,mobile}/**/*.{ts,tsx}"],
    plugins: { "react-hooks": hooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
      "@typescript-eslint/no-explicit-any": "error",
    },
  },
  {
    files: ["web/core/**/*.{ts,tsx}"],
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
    files: ["web/mobile/src/**/*.{ts,tsx}"],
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
