import Taro, { useDidHide, useDidShow } from "@tarojs/taro";
import { useEffect, useMemo, useState } from "react";
import detailPaths from "@mobile-data/artisan-detail-index.json";
import type { MobileArtisanData } from "../../../core/domains/artisan/contracts";
import { selectArtisanProfile } from "../../../core/domains/artisan/content";
import { unpackArtisanDetail } from "../../../core/domains/artisan/detail-data";
import { decodePackedJson } from "../platform/packed-json";

const paths: Readonly<Record<string, string>> = detailPaths;
const requests = new Map<string, Promise<MobileArtisanData>>();

async function readDetail(
  id: string,
  path: string,
): Promise<MobileArtisanData> {
  let payload: unknown;
  if (process.env.TARO_ENV === "h5") {
    const response = await Taro.request<unknown>({
      url: `./static/data/${path}.packed.json`,
      header: { "Cache-Control": "no-cache" },
      dataType: "json",
    });
    if (response.statusCode !== 200) {
      throw new Error(`Artisan detail request failed: ${path}`);
    }
    payload = response.data;
  } else {
    const { artisanDetailReaders } =
      await import("@mobile-data/artisan-detail-loaders.mjs");
    const read = artisanDetailReaders[path];
    if (!read) {
      throw new Error(`Missing artisan detail module: ${path}`);
    }
    payload = await read();
  }
  const data = unpackArtisanDetail(decodePackedJson(payload));
  const vanilla = data?.profiles?.vanilla;
  const modded = data?.profiles?.modded;
  if (
    !Array.isArray(vanilla?.items) ||
    !Array.isArray(modded?.items) ||
    ![...vanilla.items, ...modded.items].some((item) => item.id === id)
  ) {
    throw new Error(`Unexpected artisan detail: ${path}`);
  }
  return data;
}

function loadDetail(id: string, path: string): Promise<MobileArtisanData> {
  const cached = requests.get(id);
  if (cached) {
    return cached;
  }
  const request = readDetail(id, path).catch((error: unknown) => {
    requests.delete(id);
    throw error;
  });
  requests.set(id, request);
  return request;
}

interface DetailResult {
  readonly id: string;
  readonly attempt: number;
  readonly data: MobileArtisanData | null;
  readonly error: string | null;
}

export function useArtisanDetailProfile(
  id: string,
  selectedMods: readonly string[],
) {
  const path = Object.hasOwn(paths, id) ? paths[id] : undefined;
  const [active, setActive] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<DetailResult | null>(null);
  useDidShow(() => setActive(true));
  useDidHide(() => setActive(false));

  useEffect(() => {
    if (!path || !active) {
      return;
    }
    let pending = true;
    void loadDetail(id, path).then(
      (data) => {
        if (pending) {
          setResult({ id, attempt, data, error: null });
        }
      },
      () => {
        if (pending) {
          setResult({
            id,
            attempt,
            data: null,
            error: "无法读取当前商品的资料，请重试。",
          });
        }
      },
    );
    return () => {
      pending = false;
    };
  }, [active, attempt, id, path]);

  const matching =
    result?.id === id && result.attempt === attempt ? result : null;
  const profile = useMemo(
    () =>
      matching?.data ? selectArtisanProfile(matching.data, selectedMods) : null,
    [matching, selectedMods],
  );
  return {
    profile,
    loading: Boolean(path && !matching),
    error: matching?.error ?? null,
    retry: () => setAttempt((value) => value + 1),
  };
}
