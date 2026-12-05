import { useMemo, useState, type ReactNode } from "react";
import { Text } from "@tarojs/components";
import {
  matchesFishLegendary,
  type FishLegendaryFilter,
} from "../../../core/domains/fish/legendary";
import {
  visiblePond,
  waterConditions,
  type PondFish,
  type WaterProfile,
} from "../../../core/domains/fish/water-planning";
import { catalogueContentPacks } from "../platform/catalogue-counts";
import type { Preferences } from "../platform/preferences";
import { SearchField } from "../features/planning/parameter-fields";
import {
  hasSourceFilter,
  PlanningFilterGroup,
  SourceFilterGroup,
} from "../features/planning/filter-group";
import {
  PlanningConditionPanel,
  PlanningConditionRow,
  PlanningConditionTrigger,
} from "../features/planning/condition-panel";
import { WaterFrame } from "./frame";
import { Choice } from "../ui/components";
import { fishLegendaryOptions } from "../features/fish/legendary-options";

export interface PondQuery {
  available: readonly PondFish[];
  selected: readonly PondFish[];
  englishNames: ReadonlyMap<string, string>;
  requestedPopulation: number;
  conditions: ReturnType<typeof waterConditions>;
  needle: string;
}
interface FrameProps {
  task: "pond" | "pond-materials";
  title: string;
  subtitle: string;
  searchLabel: string;
  children: (query: PondQuery, filters: ReactNode) => ReactNode;
}

const pondPopulationOptions = [
  { value: "0", label: "各自满塘" },
  ...Array.from({ length: 10 }, (_, i) => ({
    value: String(i + 1),
    label: `${i + 1} 条`,
  })),
];

interface PondConditionValues {
  population: string;
  sources: readonly string[];
}

function PondConditions({
  id,
  options,
  value,
  onApply,
}: {
  id: string;
  options: readonly { value: string; label: string }[];
  value: PondConditionValues;
  onApply: (draft: PondConditionValues) => void;
}) {
  const [draft, setDraft] = useState<PondConditionValues | null>(null);
  const allSources = options.map(({ value }) => value);
  const restricted =
    Number(value.population !== "0") +
    Number(value.sources.length !== options.length);
  return (
    <>
      <PlanningConditionTrigger
        id={id}
        label="其他筛选"
        summary={restricted ? `已筛 ${restricted} 组` : "全部"}
        open={draft !== null}
        onClick={() => setDraft(value)}
      />
      {draft && (
        <PlanningConditionPanel
          compact
          id={id + "-panel"}
          title="其他筛选"
          onCancel={() => setDraft(null)}
          onReset={() => setDraft({ population: "0", sources: allSources })}
          onApply={() => {
            onApply(draft);
            setDraft(null);
          }}
        >
          <PlanningFilterGroup
            single
            label="鱼群数量"
            options={pondPopulationOptions}
            selected={draft.population}
            onChange={(population) => setDraft({ ...draft, population })}
          />
          <SourceFilterGroup
            label="鱼种来源"
            options={options}
            selected={draft.sources}
            onChange={(ids) =>
              setDraft({ ...draft, sources: ids ?? allSources })
            }
          />
        </PlanningConditionPanel>
      )}
    </>
  );
}

export function PondControls({
  primary,
  filters,
  goldenCracker,
}: {
  primary: ReactNode;
  filters: ReactNode;
  goldenCracker: boolean;
}) {
  return (
    <>
      <PlanningConditionRow>
        {primary}
        {filters}
      </PlanningConditionRow>
      <Text>
        金色动物饼干 · {goldenCracker ? "已使用，产量翻倍" : "未使用"}
      </Text>
    </>
  );
}

function PondFilters({
  task,
  data,
  p,
  searchLabel,
  children,
}: Pick<FrameProps, "task" | "searchLabel" | "children"> & {
  data: WaterProfile;
  p: Preferences;
}) {
  const [search, setSearch] = useState("");
  const [population, setPopulation] = useState("0");
  const [legendary, setLegendary] = useState<FishLegendaryFilter>("all");
  const [hiddenSources, setHiddenSources] = useState<readonly string[]>([]);
  const owners = useMemo(
    () => new Set(["V", ...p.selectedMods]),
    [p.selectedMods],
  );
  const fishFacts = useMemo(
    () => new Map(data.fish.map((f) => [f.id, f])),
    [data.fish],
  );
  const englishNames = useMemo(
    () => new Map([...fishFacts].map(([id, f]) => [id, f.en])),
    [fishFacts],
  );
  const available = useMemo(
    () =>
      data.ponds
        .filter((f) => owners.has(f.contentPack))
        .map((f) => visiblePond(f, owners)),
    [data.ponds, owners],
  );
  const sourceOptions = useMemo(() => {
    const present = new Set(available.map((f) => f.contentPack));
    return Array.from(owners)
      .filter((id) => present.has(id))
      .map((id) => ({
        value: id,
        label:
          catalogueContentPacks.find((pack) => pack.id === id)?.label ??
          (id === "V" ? "原版" : id),
      }));
  }, [available, owners]);
  const showSourceFilter = hasSourceFilter(sourceOptions.map((o) => o.value));
  const selected = useMemo(
    () =>
      available.filter((f) => {
        const native = fishFacts.get(f.id);
        return (
          (!showSourceFilter || !hiddenSources.includes(f.contentPack)) &&
          (task === "pond-materials" ||
            (native !== undefined &&
              matchesFishLegendary(native.legendary, legendary)))
        );
      }),
    [available, fishFacts, hiddenSources, legendary, showSourceFilter, task],
  );
  const query = {
    available,
    selected,
    englishNames,
    requestedPopulation: Number(population),
    conditions: waterConditions(p),
    needle: search.trim().toLocaleLowerCase(),
  };
  const activeSources = sourceOptions
    .map((o) => o.value)
    .filter((id) => !showSourceFilter || !hiddenSources.includes(id));
  const filters = (
    <PondConditions
      id={"planning-condition-" + task}
      options={sourceOptions}
      value={{ population, sources: activeSources }}
      onApply={(applied) => {
        setPopulation(applied.population);
        setHiddenSources(
          sourceOptions
            .filter(({ value }) => !applied.sources.includes(value))
            .map(({ value }) => value),
        );
      }}
    />
  );
  const controls =
    task === "pond" ? (
      <PondControls
        primary={
          <Choice
            compact
            label="传说鱼类别"
            value={legendary}
            options={fishLegendaryOptions}
            onChange={setLegendary}
          />
        }
        filters={filters}
        goldenCracker={p.goldenCracker}
      />
    ) : (
      filters
    );
  return (
    <>
      <SearchField label={searchLabel} value={search} onChange={setSearch} />
      {children(query, controls)}
    </>
  );
}

export function PondFrame({ title, subtitle, ...filters }: FrameProps) {
  return (
    <WaterFrame title={title} subtitle={subtitle}>
      {(data, p) => <PondFilters data={data} p={p} {...filters} />}
    </WaterFrame>
  );
}
