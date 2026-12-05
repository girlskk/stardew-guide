import path from "node:path";
import { defineConfig } from "@tarojs/cli";
import type { Plugin } from "vite";
import planningData from "../planning-data.json";

/** PC embeds the shared rules in an ordinary script, while Vite imports the
 * same rules through their CommonJS export. */
function sharedRuleModules(): Plugin {
  return {
    name: "stardew-shared-rules",
    config: () => ({
      build: {
        commonjsOptions: {
          include: [
            /node_modules/,
            /web[/\\]core[/\\]domains[/\\](?:animals[/\\]planning|meals[/\\]pairing|equipment[/\\]comparison)\.js$/,
          ],
        },
      },
    }),
  };
}

/** Preserve Taro's runtime chunks while keeping each domain's facts in its package. */
function domainSubpackages(): Plugin {
  return {
    name: "stardew-domain-subpackages",
    configResolved(config) {
      const outputs = config.build.rollupOptions.output;
      for (const output of Array.isArray(outputs) ? outputs : [outputs]) {
        if (!output || typeof output.manualChunks !== "function") {
          throw new Error("Expected Taro's current manualChunks function");
        }
        const taroChunks = output.manualChunks;
        output.manualChunks = (id, api) => {
          const file = id.replace(/\\/g, "/");
          // WeChat loads common.wxss from app.wxss. A data loader's WXSS has no page entry.
          if (
            file
              .split("?")[0]
              ?.endsWith("/web/mobile/src/planting/planting.module.scss")
          ) {
            return "common";
          }
          if (
            /\/web\/mobile\/src\/planting\/(?:data\.ts|screen\.tsx)$/.test(file)
          ) {
            return "planting/loader";
          }
          if (
            /\/web\/mobile\/src\/waters\/(?:data\.ts|(?:pond-)?frame\.tsx)$/.test(
              file,
            )
          ) {
            return "waters/loader";
          }
          if (file.endsWith("/web/mobile/src/processingplan/data.ts")) {
            return "processingplan/loader";
          }
          if (
            file.endsWith(
              "/.build/mobile/inputs/current/data/catalogue.packed.json",
            )
          ) {
            return "fish-catalogue";
          }
          for (const [name, packageRoot] of Object.entries(planningData)) {
            if (
              file.endsWith(
                `/.build/mobile/inputs/current/data/${name}.packed.json`,
              )
            ) {
              return `${packageRoot}/${name}`;
            }
          }
          if (
            file.endsWith("/.build/mobile/inputs/current/data/animals.json") ||
            file.endsWith("/web/mobile/src/animals/data.ts")
          ) {
            return "animals/data";
          }
          if (
            file.endsWith("/.build/mobile/inputs/current/data/devices.json") ||
            file.endsWith("/web/mobile/src/devices/data.ts")
          ) {
            return "devices/data";
          }
          if (
            file.endsWith("/.build/mobile/inputs/current/data/plants.json") ||
            file.endsWith("/web/mobile/src/plants/data.ts")
          ) {
            return "plants/data";
          }
          if (
            file.endsWith("/web/mobile/src/platform/packed-json.ts") ||
            file.includes("/node_modules/fflate/")
          ) {
            return "packed-json";
          }
          if (
            file.endsWith(
              "/.build/mobile/inputs/current/data/artisan.packed.json",
            ) ||
            file.endsWith("/web/mobile/src/artisan/data.ts")
          ) {
            return "artisan/data";
          }
          if (
            file.endsWith(
              "/.build/mobile/inputs/current/data/cooking.packed.json",
            ) ||
            file.endsWith("/web/mobile/src/cooking/data.ts") ||
            /\/web\/core\/domains\/meals\/catalogue(?:-data)?\.ts$/.test(file)
          ) {
            return "cooking/data";
          }
          if (file.includes("/web/mobile/src/features/cooking/")) {
            return "cooking/view";
          }
          if (
            file.endsWith(
              "/.build/mobile/inputs/current/data/monsters.packed.json",
            ) ||
            file.endsWith("/web/mobile/src/monsters/data.ts")
          ) {
            return "monsters/data";
          }
          if (file.endsWith("/web/mobile/src/monsters/view.tsx")) {
            return "monsters/view";
          }
          if (
            file.endsWith(
              "/.build/mobile/inputs/current/data/monster-rewards.packed.json",
            )
          ) {
            return "monsterrewards/data";
          }
          if (
            file.endsWith("/.build/mobile/inputs/current/data/crops.json") ||
            file.endsWith("/web/mobile/src/crop/data.ts")
          ) {
            return "crop/data";
          }
          if (
            file.endsWith("/.build/mobile/inputs/current/data/forage.json") ||
            file.endsWith("/web/mobile/src/forage/data.ts")
          ) {
            return "forage/data";
          }
          if (
            file.endsWith(
              "/.build/mobile/inputs/current/data/equipment.packed.json",
            ) ||
            file.endsWith("/web/mobile/src/equipment/data.ts")
          ) {
            return "equipment/data";
          }
          return taroChunks(id, api);
        };
      }
    },
  };
}

const root = path.resolve(__dirname, "../../..");
const buildId = process.env.STARDEW_MOBILE_BUILD_ID;
const weapp = process.env.TARO_ENV === "weapp";
if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(buildId ?? "")) {
  throw new Error("Build with the mobile build command to set its project ID.");
}

export default defineConfig<"vite">({
  projectName: "stardew-guide-mobile",
  date: "2026-11-07",
  designWidth: 750,
  deviceRatio: { 750: 1 },
  sourceRoot: "src",
  outputRoot: `../../.build/mobile/${weapp ? "weapp" : "h5"}/tmp/${buildId}`,
  framework: "react",
  compiler: {
    type: "vite",
    vitePlugins: [
      sharedRuleModules(),
      ...(process.env.TARO_ENV === "weapp" ? [domainSubpackages()] : []),
    ],
  },
  cache: { enable: false },
  // Keep native Chinese text as UTF-8 in WeChat packages instead of expanding
  // every code point into an ASCII escape. This changes packing, not values.
  ...(process.env.TARO_ENV === "weapp"
    ? { terser: { config: { output: { ascii_only: false } } } }
    : {}),
  plugins: ["@tarojs/plugin-platform-h5", "@tarojs/plugin-platform-weapp"],
  alias: {
    "@mobile-data": path.join(root, ".build/mobile/inputs/current/data"),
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
