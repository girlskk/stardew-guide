import weappAssetRoots from "../../weapp-asset-roots.json";

const packageRoots = Object.entries(weappAssetRoots);

export function assetUrl(
  path: string | null,
  artisanPackage?: "artisandetail" | "honey",
): string | null {
  if (!path) {
    return null;
  }
  if (process.env.TARO_ENV === "h5") {
    return `./static/assets/${encodeURI(path)}`;
  }
  const packageRoot =
    path.startsWith("artisan/") && artisanPackage
      ? artisanPackage
      : packageRoots.find(([prefix]) => path.startsWith(prefix))?.[1];
  return `${packageRoot ? `/${packageRoot}` : ""}/static/assets/${path}`;
}
