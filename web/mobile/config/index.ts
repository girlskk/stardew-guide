import path from "node:path";
import { defineConfig } from "@tarojs/cli";
import type { Plugin } from "vite";

/** Preserve Taro's runtime chunks while keeping each domain's facts in its package. */
function domainSubpackages(): Plugin {
  return {
    name: "stardew-domain-subpackages",
    configResolved(config) {
      const outputs = config.build.rollupOptions.output;
      for (const output of Array.isArray(outputs) ? outputs : [outputs]) {
        if (!output || typeof output.manualChunks !== "function")
          throw new Error("Expected Taro's current manualChunks function");
        const taroChunks = output.manualChunks;
        output.manualChunks = (id, api) => {
          const file = id.replace(/\\/g, "/");
          if (
            file.endsWith("/.build/mobile/data/animals.json") ||
            file.endsWith("/web/mobile/src/animals/data.ts")
          )
            return "animals/data";
          if (
            file.endsWith("/.build/mobile/data/devices.json") ||
            file.endsWith("/web/mobile/src/devices/data.ts")
          )
            return "devices/data";
          if (
            file.endsWith("/.build/mobile/data/plants.json") ||
            file.endsWith("/web/mobile/src/plants/data.ts")
          )
            return "plants/data";
          if (
            file.endsWith("/.build/mobile/data/artisan.packed.json") ||
            file.endsWith("/web/mobile/src/artisan/data.ts") ||
            file.endsWith("/web/mobile/src/artisan/packed.ts") ||
            file.includes("/node_modules/fflate/")
          )
            return "artisan/data";
          if (
            file.endsWith("/.build/mobile/data/crops.json") ||
            file.endsWith("/web/mobile/src/crop/data.ts")
          )
            return "crop/data";
          if (
            file.endsWith("/.build/mobile/data/forage.json") ||
            file.endsWith("/web/mobile/src/forage/data.ts")
          )
            return "forage/data";
          if (
            file.endsWith("/.build/mobile/data/equipment.json") ||
            file.endsWith("/web/mobile/src/equipment/data.ts")
          )
            return "equipment/data";
          return taroChunks(id, api);
        };
      }
    },
  };
}

const root = path.resolve(__dirname, "../../..");
export default defineConfig<"vite">({
  projectName: "stardew-guide-mobile",
  date: "2026-11-07",
  designWidth: 750,
  deviceRatio: { 750: 1 },
  sourceRoot: "src",
  outputRoot: `../../.build/mobile/${process.env.TARO_ENV ?? "h5"}`,
  framework: "react",
  compiler: {
    type: "vite",
    vitePlugins: process.env.TARO_ENV === "weapp" ? [domainSubpackages()] : [],
  },
  cache: { enable: false },
  // Keep native Chinese text as UTF-8 in WeChat packages instead of expanding
  // every code point into an ASCII escape. This changes packing, not values.
  ...(process.env.TARO_ENV === "weapp"
    ? { terser: { config: { output: { ascii_only: false } } } }
    : {}),
  plugins: ["@tarojs/plugin-platform-h5", "@tarojs/plugin-platform-weapp"],
  alias: {
    "@mobile-data": path.join(root, ".build/mobile/data"),
  },
  mini: {
    postcss: {
      pxtransform: { enable: true },
      cssModules: {
        enable: true,
        config: {
          namingPattern: "module",
          generateScopedName: "[name]__[local]___[hash:base64:5]",
        },
      },
    },
  },
  h5: {
    publicPath: "./",
    router: { mode: "hash" },
    postcss: {
      pxtransform: { enable: true },
      cssModules: {
        enable: true,
        config: {
          namingPattern: "module",
          generateScopedName: "[name]__[local]___[hash:base64:5]",
        },
      },
    },
  },
});
