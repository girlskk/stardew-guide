import { SortCycle } from "../../../ui/list-toolbar";
import { useMemo, useState } from "react";
import { Button, Image, Text } from "@tarojs/components";
import { WaterFrame } from "../../frame";
import type { WaterProfile } from "../../../../../core/domains/fish/water-planning";
import type { MobileFishProfile } from "../../../../../core/domains/fish/contracts";
import { waterConditions } from "../../../../../core/domains/fish/water-planning";
import {
  matchesFishLegendary,
  type FishLegendaryFilter,
} from "../../../../../core/domains/fish/legendary";
import { project } from "../../../../../core/domains/fish/smoking.mjs";
import type { Preferences } from "../../../platform/preferences";
import { useFishCatalogue } from "../../../platform/state";
import {
  PlanningConditionPanel,
  PlanningConditionRow,
  PlanningConditionTrigger,
} from "../../../features/planning/condition-panel";
import {
  SearchField,
  choiceOptions,
  formatGold,
  qualityOptions,
  qualityLabel,
  seasonOptions,
} from "../../../features/planning/parameter-fields";
import {
  hasSourceFilter,
  FilterGroup,
  SourceFilterGroup,
} from "../../../ui/filter-group";
import {
  PlanningResults,
  PlanningViewToggle,
} from "../../../features/planning/results";
import { assetUrl } from "../../../platform/asset-url";
import { Choice, EmptyState, openDetail } from "../../../ui/components";
import { fishLegendaryOptions } from "../../../features/fish/legendary-options";
import { SourceBadge } from "../../../ui/source-badge";
import common from "../../../ui/mobile.module.scss";
import qualityStyles from "../../../ui/quality.module.scss";

const qualityMarks = [null, "silver", "gold", "iridium"] as const;
const defaults = { season: "all", quality: "all", source: "all" };
const panelId = "planning-condition-smoking";
const smokingColumns = [
  { key: "quality", label: "品质" },
  { key: "raw", label: "原鱼直卖" },
  { key: "smoked", label: "熏鱼售价" },
  { key: "net", label: "扣煤净回款" },
  { key: "gain", label: "加工增值" },
] as const;
const fishGold = (value: number) => formatGold(value) + " g/条";

function Smoking({
  data,
  p,
  profile,
}: {
  data: WaterProfile;
  p: Preferences;
  profile: MobileFishProfile;
}) {
  const [listMode, setListMode] = useState(false);
  const [search, setSearch] = useState("");
  const [legendary, setLegendary] = useState<FishLegendaryFilter>("all");
  const [sort, setSort] = useState("gain");
  const [filters, setFilters] = useState(defaults);
  const [draft, setDraft] = useState<typeof defaults | null>(null);
  const sources = useMemo(() => {
    const owners = new Set(data.fish.map((fish) => fish.contentPack));
    return [
      ["all", "全部来源"] as const,
      ...profile.contentPacks
        .filter((pack) => owners.has(pack.id))
        .map((pack) => [pack.id, pack.label] as const),
    ];
  }, [data.fish, profile.contentPacks]);
  const { season, quality } = filters;
  const sourceOption = sources.find(([id]) => id === filters.source);
  const source = hasSourceFilter(sources.map(([id]) => id))
    ? (sourceOption?.[0] ?? "all")
    : "all";
  const restricted = [season, quality, source].filter(
    (value) => value !== "all",
  ).length;
  const rows = useMemo(() => {
    const visible = new Set(["V", ...p.selectedMods]);
    const habitats = new Map(profile.fish.map((f) => [f.id, f]));
    const fishes = data.fish.filter((f) => {
      const h = habitats.get(f.id);
      return (
        visible.has(f.contentPack) &&
        (source === "all" || source === f.contentPack) &&
        matchesFishLegendary(f.legendary, legendary) &&
        (season === "all" || h?.habitatSeasons.some((s) => s === season)) &&
        [f.name, f.en, h?.habitatLocationText]
          .join(" ")
          .toLowerCase()
          .includes(search.trim().toLowerCase())
      );
    });
    const qualityIndex = quality === "4" ? 3 : Number(quality);
    const evaluated = project(
      fishes,
      quality === "all" ? [0, 1, 2, 3] : [qualityIndex],
      waterConditions(p),
    );
    const metric =
      sort === "raw" ? "raw" : sort === "smoked" ? "smoked" : "gain";
    return evaluated
      .sort(
        (a, b) =>
          b[metric] - a[metric] ||
          a.name.localeCompare(b.name, "zh-CN") ||
          a.quality - b.quality,
      )
      .map((row) => {
        const mark = qualityMarks[row.quality];
        const qualityName = qualityLabel(row.quality === 3 ? 4 : row.quality);
        return {
          id: JSON.stringify([row.id, row.quality]),
          title: row.name,
          titleSuffix: (
            <>
              {mark && (
                <Image
                  src={assetUrl(`ui/detail/${mark}.png`) ?? ""}
                  mode="scaleToFill"
                  className={qualityStyles.qualityMark}
                  style={{ position: "static", verticalAlign: "middle" }}
                  aria-label={qualityName + "品质"}
                />
              )}
              <SourceBadge packId={row.contentPack} />
            </>
          ),
          fields: [
            { label: "原鱼直卖", value: fishGold(row.raw) },
            { label: "熏鱼售价", value: fishGold(row.smoked) },
            { label: "加工增值", value: fishGold(row.gain) },
          ],
          table: {
            quality: qualityName,
            raw: fishGold(row.raw),
            smoked: fishGold(row.smoked),
            net: fishGold(row.net),
            gain: fishGold(row.gain),
          },
          actions: habitats.has(row.id) && (
            <Button
              className={common.linkButton}
              aria-label={row.name + "鱼类图鉴"}
              onClick={() => openDetail("fish", row.id)}
            >
              鱼类图鉴
            </Button>
          ),
        };
      });
  }, [search, quality, legendary, season, sort, source, p, data, profile]);
  return (
    <>
      <SearchField value={search} onChange={setSearch} label="搜索鱼名或地点" />
      <PlanningConditionRow>
        <Choice
          compact
          label="传说鱼类别"
          value={legendary}
          onChange={setLegendary}
          options={fishLegendaryOptions}
        />
        <PlanningConditionTrigger
          id={panelId}
          label="其他筛选"
          summary={restricted ? `已筛 ${restricted} 组` : "全部"}
          open={!!draft}
          onClick={() => setDraft({ season, quality, source })}
        />
      </PlanningConditionRow>
      <Text>煤价 {p.assumptions.coalPrice} g/份</Text>
      {draft && (
        <PlanningConditionPanel
          compact
          id={panelId + "-panel"}
          title="其他筛选"
          onCancel={() => setDraft(null)}
          onReset={() => setDraft(defaults)}
          onApply={() => {
            setFilters(draft);
            setDraft(null);
          }}
        >
          <FilterGroup
            single
            label="捕获季节"
            selected={draft.season}
            onChange={(value) => setDraft({ ...draft, season: value })}
            options={choiceOptions(seasonOptions)}
          />
          <FilterGroup
            single
            label="品质"
            selected={draft.quality}
            onChange={(value) => setDraft({ ...draft, quality: value })}
            options={choiceOptions(qualityOptions)}
          />
          <SourceFilterGroup
            single
            label="鱼种来源"
            selected={draft.source}
            onChange={(value) => setDraft({ ...draft, source: value })}
            options={choiceOptions(sources)}
          />
        </PlanningConditionPanel>
      )}
      <PlanningResults
        rows={rows}
        empty="当前条件下没有匹配的鱼。"
        listMode={listMode}
        listTitle="鱼种"
        tableColumns={smokingColumns}
        viewControl={
          <PlanningViewToggle
            id="waters-smoking-view-toggle"
            listMode={listMode}
            onToggle={() => setListMode((v) => !v)}
          />
        }
        sortControl={
          <SortCycle
            label="由高到低"
            value={sort}
            onChange={setSort}
            options={[
              { value: "gain", label: "加工增值降序" },
              { value: "raw", label: "原鱼直卖降序" },
              { value: "smoked", label: "熏鱼售价降序" },
            ]}
          />
        }
      />
    </>
  );
}
export default function SmokingPage() {
  const { profile, error, retry } = useFishCatalogue();
  return (
    <WaterFrame
      title="熏鱼收益"
      subtitle="按同品质每条鱼比较原版熏鱼机成品与直卖，增值已扣一份煤。"
    >
      {(data, p) =>
        profile ? (
          <Smoking data={data} p={p} profile={profile} />
        ) : (
          <EmptyState
            title={error ? "鱼类资料加载失败" : "正在读取鱼类资料"}
            description={error ?? "准备鱼种的季节与钓点条件…"}
            {...(error ? { retry } : {})}
          />
        )
      }
    </WaterFrame>
  );
}
