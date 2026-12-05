import type { Habitat } from "../../../../core/domains/fish/contracts";

export type CaptureField = "season" | "time" | "weather" | "method";
export interface CaptureFact {
  readonly field: CaptureField;
  readonly label: string;
  readonly value: string;
}
export interface CaptureLocation {
  readonly id: string;
  readonly name: string;
  /** 在此原生区域内保留备选情形和确切的钓点引用。 */
  readonly habitats: readonly Habitat[];
}
export interface CapturePresentation {
  readonly common: readonly CaptureFact[];
  /** 仅原生区域一致时，所有捕获备选情形才共用一张卡片。 */
  readonly locations: readonly CaptureLocation[];
}

const fields: readonly CaptureField[] = ["season", "time", "weather", "method"];
const labels: Readonly<Record<CaptureField, string>> = {
  season: "季节",
  time: "时间",
  weather: "天气",
  method: "捕获方式",
};
const seasonOrder = ["spring", "summer", "fall", "winter"] as const;

/** 按当前来源事实判断相等，共同条件必须有已知值支持。 */
function conditionKey(habitat: Habitat, field: CaptureField): string | null {
  switch (field) {
    case "season":
      return habitat.seasons.length
        ? JSON.stringify(
            seasonOrder.filter((season) => habitat.seasons.includes(season)),
          )
        : null;
    case "time":
      if (habitat.capture.method === "trap") {
        return "trap:overnight";
      }
      return habitat.capture.times.length
        ? JSON.stringify(
            [...habitat.capture.times].sort(([a, b], [c, d]) => a - c || b - d),
          )
        : null;
    case "weather":
      return habitat.capture.weatherId === "unsupported"
        ? null
        : habitat.capture.weatherId;
    case "method":
      return habitat.capture.method;
  }
}

export function captureFacts(habitat: Habitat): readonly CaptureFact[] {
  return fields.map((field) => ({
    field,
    label: labels[field],
    value:
      conditionKey(habitat, field) === null
        ? field === "weather"
          ? "待核实"
          : "未明确"
        : field === "method"
          ? habitat.method ||
            (habitat.capture.method === "trap" ? "蟹笼" : "钓竿")
          : habitat[field] || "未明确",
  }));
}

export function captureLocations(
  habitats: readonly Habitat[],
): readonly CaptureLocation[] {
  const locations = new Map<string, { name: string; habitats: Habitat[] }>();
  for (const habitat of habitats) {
    const id = JSON.stringify([habitat.locationId, habitat.locationAreaId]);
    const location = locations.get(id) ?? {
      name: habitat.location,
      habitats: [],
    };
    location.habitats.push(habitat);
    locations.set(id, location);
  }
  return [...locations].map(([id, location]) => ({ id, ...location }));
}

/** 合并玩家看到的相同事实，同时保留原生捕获规则。 */
export function captureRuleGroups(
  habitats: readonly Habitat[],
): readonly (readonly [Habitat, ...Habitat[]])[] {
  const groups = new Map<string, [Habitat, ...Habitat[]]>();
  for (const habitat of habitats) {
    const key = JSON.stringify([
      habitat.seasons,
      habitat.capture,
      { ...habitat.context, ruleKey: null },
      habitat.siteIds,
      habitat.notes,
    ]);
    const group = groups.get(key);
    if (group) {
      group.push(habitat);
    } else {
      groups.set(key, [habitat]);
    }
  }
  return [...groups.values()];
}

/** 为手机端缩写标签做保守的宽度估算。 */
export function displayUnits(value: string): number {
  let width = 0;
  for (const character of value) {
    width += character.charCodeAt(0) < 128 ? 0.5 : 1;
  }
  return width;
}

/** 仅为手机端阅读投影数据，游戏规则和原始记录完整保留。 */
export function presentCapture(
  habitats: readonly Habitat[],
): CapturePresentation {
  const ordinary = habitats.filter(
    (habitat) => !habitat.context.specialReasons.length,
  );
  const first = ordinary[0];
  const commonFields = first
    ? fields.filter((field) => {
        const key = conditionKey(first, field);
        return (
          key !== null &&
          ordinary.every((habitat) => conditionKey(habitat, field) === key)
        );
      })
    : [];
  return {
    common: first
      ? captureFacts(first).filter((fact) => commonFields.includes(fact.field))
      : [],
    locations: captureLocations(habitats),
  };
}
