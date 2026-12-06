import { randomUUID } from "node:crypto";
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { gzipSync } from "node:zlib";

import type {
  ArtisanBranch,
  MobileArtisanData,
  MobileArtisanProfile,
} from "../web/core/domains/artisan/contracts";
import {
  packArtisanDetail,
  unpackArtisanDetail,
} from "../web/core/domains/artisan/detail-data";
import {
  createArtisanListData,
  parseArtisanListData,
} from "../web/core/domains/artisan/list-data";
import { parseMobileArtisanData } from "../web/core/domains/artisan/validation";

const dedicatedWeappVariantCount = 1_000;

function detailProfile(
  profile: MobileArtisanProfile,
  itemId: string,
): MobileArtisanProfile {
  const target = profile.items.find((item) => item.id === itemId);
  const branches: ArtisanBranch[] = [];
  const products = new Set(target ? [itemId] : []);
  const caseVariants = new Set<string>();
  const references = new Set<string>();
  function remember(id: string | null) {
    if (id !== null) {
      references.add(id);
    }
  }

  for (const branch of profile.branches) {
    const cases =
      branch.itemId === itemId
        ? branch.cases
        : branch.cases.filter(
            (row) =>
              row.status !== "unresolved" &&
              row.byproducts.some((output) => output.itemId === itemId),
          );
    if (!target || !cases.length) {
      continue;
    }
    branches.push({ ...branch, cases });
    products.add(branch.itemId);
    for (const row of cases) {
      for (const variant of row.variantIds) {
        caseVariants.add(variant);
      }
      remember(row.input.itemId);
      remember(row.input.preserve);
      remember(row.output.preserve);
      for (const slot of row.extraInputs) {
        for (const reference of slot.itemIds) {
          remember(reference);
        }
      }
      for (const output of row.byproducts) {
        remember(output.itemId);
      }
    }
  }
  const caseIds = new Set(
    branches.flatMap((branch) => branch.cases.map(({ id }) => id)),
  );
  const variants = target
    ? profile.variants
        .filter(
          (variant) =>
            variant.itemId === itemId || caseVariants.has(variant.id),
        )
        .map((variant) => {
          remember(variant.preserve);
          remember(variant.priceOrigin);
          return {
            ...variant,
            sourceCaseIds: variant.sourceCaseIds.filter((id) =>
              caseIds.has(id),
            ),
          };
        })
    : [];
  const branchIds = new Set(branches.map(({ id }) => id));
  const variantIds = new Set(variants.map(({ id }) => id));
  return {
    ...profile,
    items: profile.items
      .filter(({ id }) => products.has(id) || references.has(id))
      .map((item) => ({
        ...item,
        branchIds: item.branchIds.filter((id) => branchIds.has(id)),
        variantIds: item.variantIds.filter((id) => variantIds.has(id)),
      })),
    references: profile.references.filter(({ id }) => references.has(id)),
    variants,
    branches,
  };
}

function carrier(data: string): string {
  const raw = Buffer.from(data, "utf8");
  return JSON.stringify({
    encoding: "gzip-base64",
    jsonBytes: raw.length,
    data: gzipSync(raw, { level: 9 }).toString("base64"),
  });
}

/** Emit the list views and individually readable details for the same input batch. */
export function writeArtisanDelivery(
  directory: string,
  canonical: MobileArtisanData,
) {
  const files = new Map<string, string>();
  for (const kind of ["artisan", "honey"] as const) {
    const index = createArtisanListData(canonical, kind);
    parseArtisanListData(index, kind);
    const data = JSON.stringify(index);
    files.set(`${kind}-index.json`, data);
    files.set(`${kind}-index.packed.json`, carrier(data));
  }

  const scopes = new Map<string, "artisan-detail" | "honey-detail">();
  const variantCounts = new Map<string, number>();
  for (const profile of Object.values(canonical.profiles)) {
    for (const item of profile.items) {
      const scope = item.honey ? "honey-detail" : "artisan-detail";
      const previous = scopes.get(item.id);
      if (previous && previous !== scope) {
        throw new Error(`Conflicting artisan detail scope: ${item.id}`);
      }
      scopes.set(item.id, scope);
    }
    for (const { itemId } of profile.variants) {
      variantCounts.set(itemId, (variantCounts.get(itemId) ?? 0) + 1);
    }
  }
  const paths = new Map<string, string>();
  const weappPackages = new Map<string, string>();
  const readers: string[] = [];
  for (const [id, scope] of scopes) {
    const base = Buffer.from(id, "utf8").toString("base64url");
    const name = `${scope}/${base}`;
    paths.set(id, name);
    const dedicated =
      (variantCounts.get(id) ?? 0) >= dedicatedWeappVariantCount;
    const root = dedicated
      ? `artisan-product-${base}`
      : "artisan-product-shared";
    if (dedicated) {
      weappPackages.set(name, root);
    }
    const file = `../${root}/${dedicated ? "detail.js" : `${base}.js`}`;
    readers.push(
      `  ${JSON.stringify(name)}: () => require.async(${JSON.stringify(file)}),`,
    );
    const detail: MobileArtisanData = {
      profiles: {
        vanilla: detailProfile(canonical.profiles.vanilla, id),
        modded: detailProfile(canonical.profiles.modded, id),
      },
    };
    parseMobileArtisanData(detail);
    const packed = packArtisanDetail(detail);
    if (!isDeepStrictEqual(unpackArtisanDetail(packed), detail)) {
      throw new Error(`Artisan detail references changed: ${id}`);
    }
    files.set(`${name}.packed.json`, carrier(JSON.stringify(packed)));
  }
  files.set(
    "artisan-detail-index.json",
    JSON.stringify(Object.fromEntries(paths)),
  );
  files.set(
    "artisan-weapp-detail-packages.json",
    JSON.stringify(Object.fromEntries(weappPackages)),
  );
  files.set(
    "artisan-detail-loaders.mjs",
    `export const artisanDetailReaders = {\n${readers.join("\n")}\n};\n`,
  );
  files.set(
    "artisan-detail-loaders.d.mts",
    "export const artisanDetailReaders: Readonly<Record<string, () => Promise<unknown>>>;\n",
  );
  const temporary = path.resolve(directory, "../../tmp");
  mkdirSync(temporary, { recursive: true });
  for (const [name, value] of files) {
    const destination = path.join(directory, name);
    mkdirSync(path.dirname(destination), { recursive: true });
    const staged = path.join(temporary, `artisan-${randomUUID()}.tmp`);
    writeFileSync(staged, value, { flag: "wx" });
    renameSync(staged, destination);
  }
}
