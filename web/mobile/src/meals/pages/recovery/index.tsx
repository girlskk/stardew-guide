import { Button, Text, View } from "@tarojs/components";
import { FilterGroup } from "../../../ui/filter-group";
import { useCallback, useMemo, useState } from "react";
import {
  queryRecovery,
  type RecoveryData,
  type RecoveryOffer,
  type RecoveryQuery,
  type RecoveryRow,
} from "../../../../../core/domains/meals/recovery";
import { formatNumber } from "../../../../../core/shared/format-number.mjs";
import { SearchField } from "../../../features/planning/parameter-fields";
import { ResultToolbar } from "../../../ui/result-toolbar";
import {
  PlanningResults,
  PlanningViewToggle,
  type PlanningRow,
} from "../../../features/planning/results";
import { PlanningSettingsButton } from "../../../features/planning/settings-button";
import {
  PlanningConditionRow,
  PlanningConditionTrigger,
  PlanningConditionPanel,
} from "../../../features/planning/condition-panel";
import { createDeliveredLoader } from "../../../platform/delivered-data";
import { usePlanningData } from "../../../platform/planning-data";
import { useMobilePreferences } from "../../../platform/state";
import { EmptyState, Heading, Notice, Page } from "../../../ui/components";
import { SortCycle } from "../../../ui/list-toolbar";
import toolbar from "../../../ui/list-toolbar.module.scss";
import { SourceBadge } from "../../../ui/source-badge";
import styles from "./recovery.module.scss";

const load = createDeliveredLoader<RecoveryData>(
  "recovery-planning",
  process.env.TARO_ENV === "weapp"
    ? () =>
        import("@mobile-data/recovery-planning.packed.json").then(
          (module) => module.default,
        )
    : undefined,
);

const sorts = [
  { value: "efficiency", label: "性价比" },
  { value: "health", label: "单份回血量" },
  { value: "energy", label: "单份回能量" },
] as const;
const targets = [
  { value: "health", label: "回血" },
  { value: "energy", label: "回能量" },
] as const;
const bases = [
  { value: "purchase", label: "商店购买" },
  { value: "sale", label: "吃掉已有物品" },
] as const;

function Options<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <View className={styles.optionRow} role="group" aria-label={label}>
      {options.map((option) => (
        <Button
          key={option.value}
          aria-pressed={value === option.value}
          className={
            toolbar.season +
            (value === option.value ? " " + toolbar.seasonActive : "")
          }
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </Button>
      ))}
    </View>
  );
}

function quantity(offer: RecoveryOffer) {
  const { minCount, maxCount } = offer;
  if (minCount === null) {
    return "每次购买份数待核实";
  }
  if (maxCount === null || maxCount === minCount) {
    return `每次 ${minCount} 份`;
  }
  return `每次 ${minCount}–${maxCount} 份`;
}

function offerPrice(offer: RecoveryOffer) {
  const prices = [];
  if (offer.amount !== null && (offer.amount !== 0 || !offer.tradeItemId)) {
    prices.push(formatNumber(offer.amount) + " " + offer.currencyLabel);
  }
  if (offer.tradeItemId) {
    prices.push(
      offer.tradeCount === null
        ? offer.tradeItemName + "（数量待核实）"
        : `${offer.tradeCount} × ${offer.tradeItemName}`,
    );
  }
  return prices.length ? prices.join(" ＋ ") : "价格待核实";
}

function supplyLabel(offer: RecoveryOffer) {
  if (offer.supplyKind === "random") {
    return "随机供货";
  }
  if (offer.supplyKind === "conditional" && !offer.condition) {
    return "有条件供货";
  }
  return "";
}

function ShopOffers({ offers }: { offers: readonly RecoveryOffer[] }) {
  return (
    <View className={styles.offers}>
      {offers.map((offer) => (
        <View
          key={offer.id}
          className={styles.offer}
          role="group"
          aria-label={offer.shop}
        >
          <Text className={styles.shop}>{offer.shop}</Text>
          <Text>{[offerPrice(offer), quantity(offer)].join(" · ")}</Text>
          {(offer.condition || supplyLabel(offer)) && (
            <Text>
              {[supplyLabel(offer), offer.condition]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          )}
          {offer.stock !== null && offer.stock >= 0 && (
            <Text>库存 {offer.stock} 份</Text>
          )}
        </View>
      ))}
    </View>
  );
}

function recoveryAmount(value: number | null, full: boolean) {
  return full ? "回满" : value === null ? "待核实" : formatNumber(value);
}

function recoveryPrice(row: RecoveryRow, basis: RecoveryQuery["basis"]) {
  if (basis === "sale") {
    return row.salePrice === null
      ? "售价待核实"
      : formatNumber(row.salePrice) + " g／份";
  }
  if (row.unitPurchase === null || !row.offer) {
    return "暂无可比较的金币报价";
  }
  return [
    row.offer.shop,
    formatNumber(row.unitPurchase) + " g／份",
    supplyLabel(row.offer),
    row.offer.condition,
  ]
    .filter(Boolean)
    .join(" · ");
}

function RecoveryResults({ data }: { data: RecoveryData }) {
  const preferences = useMobilePreferences();
  const [sort, setSort] = useState<RecoveryQuery["sort"]>("efficiency");
  const [target, setTarget] = useState<RecoveryQuery["target"]>("health");
  const [basis, setBasis] = useState<RecoveryQuery["basis"]>("purchase");
  const [search, setSearch] = useState("");
  const [preserveBuffs, setPreserveBuffs] = useState(false);
  const [draft, setDraft] = useState<boolean | null>(null);
  const [listMode, setListMode] = useState(false);
  const {
    selectedMods,
    professions,
    artisanEvents,
    rivera,
    bearKnowledge,
    artifactBook,
  } = preferences;
  const rows = useMemo(
    () =>
      queryRecovery(data, {
        selectedMods,
        professions,
        artisanEvents,
        rivera,
        bearKnowledge,
        artifactBook,
        sort,
        basis,
        target,
        search,
        preserveBuffs,
      }),
    [
      data,
      selectedMods,
      professions,
      artisanEvents,
      rivera,
      bearKnowledge,
      artifactBook,
      sort,
      basis,
      target,
      search,
      preserveBuffs,
    ],
  );
  const priceLabel = basis === "purchase" ? "购买单价" : "放弃售价";
  const efficiencyUnit = target === "health" ? "生命／100g" : "能量／100g";
  const tableColumns = [
    { key: "health", label: "单份回血" },
    { key: "energy", label: "单份回能" },
    ...(sort === "efficiency"
      ? [{ key: "efficiency", label: efficiencyUnit }]
      : []),
    { key: "price", label: priceLabel },
    ...(basis === "purchase"
      ? [
          { key: "shop", label: "商店", wide: true },
          { key: "supply", label: "供货方式", wide: true },
        ]
      : []),
    { key: "impact", label: "食用影响", wide: true },
  ];
  const getRows = useCallback(
    (limit: number): PlanningRow[] =>
      rows.slice(0, limit).map((row) => {
        const health = recoveryAmount(row.health, row.fullHealth);
        const energy = recoveryAmount(row.energy, row.fullEnergy);
        const full =
          sort === "health"
            ? row.fullHealth
            : sort === "energy" && row.fullEnergy;
        const efficiency =
          row.efficiency !== null && row.efficiency > 0 && row.efficiency < 0.01
            ? "<0.01"
            : formatNumber(row.efficiency);
        const metric =
          sort === "efficiency"
            ? efficiency + " " + efficiencyUnit
            : sort === "health"
              ? row.fullHealth
                ? "回满生命"
                : health + " 生命／份"
              : row.fullEnergy
                ? "回满能量"
                : energy + " 能量／份";
        const price = recoveryPrice(row, basis);
        const tablePrice =
          basis === "purchase" ? row.unitPurchase : row.salePrice;
        const impact = row.impacts.length
          ? row.impacts.join("、")
          : "保留普通食物和饮品增益";
        return {
          id: row.id,
          title: row.name + "（" + row.qualityLabel + "）",
          ...(full
            ? {
                group: {
                  id: "full-" + sort,
                  title:
                    sort === "health"
                      ? "回满生命（按当前缺口）"
                      : "回满能量（按当前缺口）",
                },
              }
            : {}),
          titleSuffix: (
            <>
              <SourceBadge packId={row.source} />
              <Text className={styles.metric}>{metric}</Text>
            </>
          ),
          tableTitleSuffix: <SourceBadge packId={row.source} />,
          fields: [
            { label: "每份恢复", value: `回血 ${health}　回能 ${energy}` },
            { label: priceLabel, value: price },
          ],
          table: {
            health,
            energy,
            efficiency,
            price:
              tablePrice === null
                ? "待核实"
                : formatNumber(tablePrice) + " g／份",
            shop: row.offer?.shop,
            supply: row.offer ? supplyLabel(row.offer) : null,
            impact,
          },
          details: [
            {
              label: "食用效果",
              value: impact,
            },
            ...(row.offers.length
              ? [
                  {
                    label: "商店报价",
                    value: <ShopOffers offers={row.offers} />,
                  },
                ]
              : []),
          ],
        };
      }),
    [rows, sort, basis, priceLabel, efficiencyUnit],
  );
  const resetKey = JSON.stringify([
    search,
    sort,
    target,
    basis,
    preserveBuffs,
    selectedMods,
    professions,
    artisanEvents,
    rivera,
    bearKnowledge,
    artifactBook,
  ]);
  return (
    <>
      <SearchField label="搜索食物或口味" value={search} onChange={setSearch} />
      {sort === "efficiency" && (
        <Options
          label="恢复目标"
          options={targets}
          value={target}
          onChange={setTarget}
        />
      )}
      <Options
        label="价格依据"
        options={bases}
        value={basis}
        onChange={setBasis}
      />
      <PlanningConditionRow>
        <PlanningConditionTrigger
          id="planning-condition-recovery"
          label="其他筛选"
          summary={preserveBuffs ? "已保留普通食物和饮品增益" : "不限增益"}
          open={draft !== null}
          onClick={() => setDraft(preserveBuffs)}
        />
      </PlanningConditionRow>
      {draft !== null && (
        <PlanningConditionPanel
          compact
          id="planning-condition-recovery-panel"
          title="其他筛选"
          onCancel={() => setDraft(null)}
          onReset={() => setDraft(false)}
          onApply={() => {
            setPreserveBuffs(draft);
            setDraft(null);
          }}
        >
          <FilterGroup
            single
            label="普通食物和饮品增益"
            options={[
              { value: "any", label: "不限" },
              { value: "preserve", label: "保留增益" },
            ]}
            selected={draft ? "preserve" : "any"}
            onChange={(value) => setDraft(value === "preserve")}
          />
        </PlanningConditionPanel>
      )}
      <ResultToolbar
        count={rows.length}
        sortControl={
          <SortCycle
            label="结果排序"
            value={sort}
            options={sorts}
            onChange={setSort}
          />
        }
        viewControl={
          <PlanningViewToggle
            id="recovery-result-view-toggle"
            listMode={listMode}
            onToggle={() => setListMode((value) => !value)}
          />
        }
      />
      <PlanningResults
        key={resetKey}
        rowCount={rows.length}
        getRows={getRows}
        showToolbar={false}
        listMode={listMode}
        listTitle="食物"
        tableColumns={tableColumns}
        empty={
          sort === "efficiency"
            ? "当前条件下没有可计算性价比的补给。可切换排序查看单份恢复量。"
            : "当前条件下没有恢复这项属性的补给。"
        }
      />
    </>
  );
}

export default function RecoveryPage() {
  const { data, error, retry } = usePlanningData(load);
  return (
    <Page detail>
      <Heading title="恢复性价比" action={<PlanningSettingsButton />} />
      {data ? (
        <RecoveryResults data={data} />
      ) : error ? (
        <EmptyState
          title="恢复补给资料未能读取"
          description={error}
          retry={retry}
        />
      ) : (
        <Notice>正在读取恢复补给资料…</Notice>
      )}
    </Page>
  );
}
