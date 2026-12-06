export function assetUrl(
  path: string | null,
  artisanPackage?: "artisandetail" | "honey",
): string | null {
  if (!path) {
    return null;
  }
  const packageRoot = path.startsWith("crops/")
    ? "/crop"
    : path.startsWith("forage/")
      ? "/forage"
      : path.startsWith("equipment/")
        ? "/equipment"
        : path.startsWith("artisan/")
          ? `/${artisanPackage ?? "artisan"}`
          : path.startsWith("plants/")
            ? "/plants"
            : path.startsWith("devices/")
              ? "/devices"
              : path.startsWith("animals/")
                ? "/animals"
                : path.startsWith("cooking/")
                  ? "/cooking"
                  : path.startsWith("monsters/")
                    ? "/monsters"
                    : "";
  return process.env.TARO_ENV === "h5"
    ? `./static/assets/${encodeURI(path)}`
    : `${packageRoot}/static/assets/${path}`;
}
