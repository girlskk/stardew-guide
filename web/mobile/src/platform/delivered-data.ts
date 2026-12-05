import Taro from "@tarojs/taro";
import datasets from "../../datasets.json";
import { decodePackedJson } from "./packed-json";

export type MobileDataset = keyof typeof datasets;

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readDataset<T>(name: MobileDataset, value: unknown): T {
  const contract = datasets[name];
  if (
    !record(value) ||
    (contract.profiles &&
      (!record(value.profiles) ||
        !record(value.profiles.vanilla) ||
        !record(value.profiles.modded)))
  ) {
    throw new Error(`Incompatible mobile dataset: ${name}`);
  }
  return value as T;
}

/** The builder validates complete domain graphs before delivery. */
export async function readDeliveredData<T>(
  name: MobileDataset,
  readPackage?: () => Promise<unknown>,
): Promise<T> {
  const contract = datasets[name];
  if (process.env.TARO_ENV === "h5") {
    const suffix = contract.h5 === "packed" ? ".packed.json" : ".json";
    const response = await Taro.request<unknown>({
      url: `./static/data/${name}${suffix}`,
      header: { "Cache-Control": "no-cache" },
      dataType: "json",
    });
    if (response.statusCode !== 200) {
      throw new Error(`Mobile dataset request failed: ${name}`);
    }
    return readDataset<T>(
      name,
      contract.h5 === "packed"
        ? decodePackedJson(response.data)
        : response.data,
    );
  }
  if (!readPackage) {
    throw new Error(`Missing package reader: ${name}`);
  }
  const payload = await readPackage();
  return readDataset<T>(
    name,
    contract.weapp === "packed" ? decodePackedJson(payload) : payload,
  );
}

export function createDeliveredLoader<T>(
  name: MobileDataset,
  readPackage?: () => Promise<unknown>,
): () => Promise<T> {
  let request: Promise<T> | undefined;
  return () => {
    request ??= readDeliveredData<T>(name, readPackage).catch(
      (error: unknown) => {
        request = undefined;
        throw error;
      },
    );
    return request;
  };
}
