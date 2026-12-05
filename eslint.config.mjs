import { defineConfig } from "eslint/config";

import sharedRules from "./tools/mobile-eslint.config.mjs";

export default defineConfig(sharedRules, {
  files: ["**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"],
  rules: {
    curly: ["error", "all"],
    "one-var": ["error", "never"],
  },
});
