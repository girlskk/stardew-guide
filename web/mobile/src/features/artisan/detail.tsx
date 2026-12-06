import { Button, Picker, Text, View } from "@tarojs/components";
import { useId, useMemo, useState } from "react";
import type {
  ArtisanBranch,
  ArtisanCase,
  ArtisanConditions,
  ArtisanItem,
  ArtisanQuality,
  ArtisanReference,
  ArtisanVariant,
  MobileArtisanProfile,
} from "../../../../core/domains/artisan/contracts";
import {
  artisanInputOptions,
  type ArtisanByproductSource,
  artisanInputId,
  artisanInputQualities,
  artisanProductionGroups,
  artisanMatrix,
  artisanQualities,
  defaultArtisanInput,
  selectArtisanPrice,
} from "../../../../core/domains/artisan/catalogue";
import {
  effectiveProductionEvents,
  matchesProductionEvents,
} from "../../../../core/domains/processing/events";
import {
  Choice,
  Fact,
  ItemIcon,
  Notice,
  openDetail,
  PinButton,
  SectionTitle,
} from "../../ui/components";
import { buffAttributeLabel, buffDurationLabel } from "../../ui/buff-labels";
import { QualityTable } from "../../ui/quality-table";
import { DataNotes } from "../../ui/data-notes";
import { displayEnglish } from "../../ui/display-name";
import {
  numberText,
  qualityLabel,
  rangeText,
  referenceName,
  timeText,
} from "./presentation";
import styles from "../../ui/mobile.module.scss";
import artisanStyles from "../../ui/artisan.module.scss";
type Selection = Readonly<Partial<Record<ArtisanQuality, string>>>;
type ChoiceOption = Readonly<{ value: string; label: string }>;
const sessions = new Map<
  string,
  {
    machineId: string;
    input: string;
    quality: string;
    variants: Readonly<Record<string, Selection>>;
  }
>();
function InlineChoice({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly ChoiceOption[];
  onChange: (value: string) => void;
}) {
  if (options.length < 2) {
    return null;
  }
  return (
    <Picker
      className={artisanStyles.inlinePicker}
      mode="selector"
      range={options.map((option) => option.label)}
      value={Math.max(
        0,
        options.findIndex((option) => option.value === value),
      )}
      onChange={(event) => {
        const option = options[Number(event.detail.value)];
        if (option) {
          onChange(option.value);
        }
      }}
    >
      <View className={artisanStyles.inlinePickerButton} aria-label={label}>
        切换 ⌄
      </View>
    </Picker>
  );
}
function MachineLink({ branch }: { branch: ArtisanBranch }) {
  return (
    <Button
      className={styles.linkButton}
      aria-label={`查看${branch.machineName}设备详情`}
      onClick={() => openDetail("device", branch.machineId)}
    >
      {branch.machineName} →
    </Button>
  );
}
function InputName({
  value,
  references,
  items,
}: {
  value: string | null;
  references: ReadonlyMap<string, ArtisanReference>;
  items: ReadonlyMap<string, ArtisanItem>;
}) {
  const kind =
    value === null
      ? null
      : (references.get(value)?.detailKind ??
        (items.has(value) ? "artisan" : null));
  const name = referenceName(value, references, items);
  return kind && value !== null ? (
    <Button
      className={artisanStyles.sourceLink}
      aria-label={"查看原料" + name + "详情"}
      onClick={() =>
        openDetail(
          kind,
          kind === "artisan" || kind === "animal-product"
            ? value
            : value.slice(3),
        )
      }
    >
      {name}
    </Button>
  ) : (
    <Text>{name}</Text>
  );
}
function BatchInput({
  role,
  input,
  references,
  items,
  showQuantity = true,
}: {
  role: ArtisanBranch["inputRole"];
  input: ArtisanCase["input"];
  references: ReadonlyMap<string, ArtisanReference>;
  items: ReadonlyMap<string, ArtisanItem>;
  showQuantity?: boolean;
}) {
  return (
    <View className={artisanStyles.inputAmount}>
      {role === "unknown" ? (
        <Text>原料尚未核实</Text>
      ) : role === "none" ? (
        <Text>无需投入原料</Text>
      ) : (
        <InputName value={input.itemId} references={references} items={items} />
      )}
      {role === "nearby-flower" && <Text>（环境，不消耗）</Text>}
      {showQuantity && (role === "drop-in" || role === "unknown") && (
        <Text className={artisanStyles.quantity}>
          × {input.count === null ? "未核实" : numberText(input.count)}
        </Text>
      )}
    </View>
  );
}
function ResultDescriptions({
  variants,
  item,
}: {
  variants: readonly (ArtisanVariant | null)[];
  item: ArtisanItem;
}) {
  const descriptions = new Map<string, ArtisanVariant>();
  for (const row of variants) {
    if (row?.description && row.description !== item.description) {
      descriptions.set(row.description, row);
    }
  }
  return (
    <>
      {[...descriptions.values()].map((row) => (
        <View
          className={artisanStyles.case}
          key={row.id}
          data-artisan-result-id={row.id}
        >
          <Text className={styles.body}>{row.description}</Text>
        </View>
      ))}
    </>
  );
}

function ProductionNotes({
  cases,
  conditions,
}: {
  cases: readonly ArtisanCase[];
  conditions: ArtisanConditions;
}) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const entries = cases.filter(
    (row) =>
      row.status === "unresolved" ||
      Object.keys(row.when).length > 0 ||
      row.conditions.length > 0 ||
      row.formulaText ||
      row.notes.length > 0,
  );
  if (!entries.length) {
    return null;
  }
  const activeEvents = effectiveProductionEvents(conditions);
  return (
    <View className={artisanStyles.productionNotes}>
      <Button
        className={artisanStyles.notesToggle}
        aria-label={expanded ? "收起生产说明" : "展开生产说明"}
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => setExpanded(!expanded)}
      >
        <Text>生产说明</Text>
        <Text aria-hidden>{expanded ? "−" : "+"}</Text>
      </Button>
      {expanded && (
        <View id={id} role="region" aria-label="生产说明">
          {entries.map((row) => (
            <View
              key={row.id}
              className={artisanStyles.case}
              data-artisan-case-notes-id={row.id}
            >
              {(entries.length > 1 || row.status === "unresolved") && (
                <Text className={artisanStyles.caseHeading}>
                  {row.output.quality === null
                    ? "产出尚未核实"
                    : qualityLabel(row.output.quality) + "产出"}
                </Text>
              )}
              {Object.keys(row.when).length > 0 && (
                <Text className={artisanStyles.condition}>
                  {matchesProductionEvents(row.when, activeEvents)
                    ? "所选事件满足本条件"
                    : "所选事件未满足本条件"}
                </Text>
              )}
              {row.conditions.map((condition, index) => (
                <Text
                  className={artisanStyles.condition}
                  key={row.id + ":condition:" + index}
                >
                  {condition}
                </Text>
              ))}
              {row.formulaText && (
                <Fact label="售价公式">{row.formulaText}</Fact>
              )}
              {row.notes.map((note, index) => (
                <Text className={styles.body} key={row.id + ":note:" + index}>
                  {note}
                </Text>
              ))}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}
const effectSignature = (row: ArtisanVariant) =>
  JSON.stringify([row.buffs, row.actions]);

export function ArtisanEffects({
  matrix,
}: {
  matrix: ReturnType<typeof artisanMatrix>;
}) {
  const [quality, setQuality] = useState<ArtisanQuality>();
  const entries = matrix.candidates.flatMap((rows, index) => {
    const first = rows[0];
    if (!first) {
      return [];
    }
    const row =
      matrix.selected[index] ??
      (rows.every((row) => effectSignature(row) === effectSignature(first))
        ? first
        : null);
    return row ? [row] : [];
  });
  if (!entries.some((row) => row.buffs.length || row.actions.length)) {
    return null;
  }
  const active = entries.find((row) => row.quality === quality) ?? entries[0];
  if (!active) {
    return null;
  }
  const hasQualityDifferences = new Set(entries.map(effectSignature)).size > 1;
  return (
    <View className={artisanStyles.effects} role="region" aria-label="食用增益">
      <SectionTitle title="食用增益" />
      <View className={`${styles.card} ${styles.padded}`}>
        {hasQualityDifferences ? (
          <View
            className={artisanStyles.effectQualities}
            role="group"
            aria-label="成品品质增益"
          >
            {entries.map((row) => (
              <Button
                className={[
                  artisanStyles.effectQuality,
                  row.quality === active.quality
                    ? artisanStyles.effectQualityActive
                    : "",
                ].join(" ")}
                key={row.quality}
                aria-pressed={row.quality === active.quality}
                data-active={row.quality === active.quality}
                onClick={() => setQuality(row.quality)}
              >
                {qualityLabel(row.quality).replace("品质", "")}
              </Button>
            ))}
          </View>
        ) : entries.length > 1 ? (
          <Text className={artisanStyles.caption}>品质不影响增益效果</Text>
        ) : null}
        {active.buffs.length === 0 && active.actions.length === 0 && (
          <Text className={styles.body}>该品质无食用增益</Text>
        )}
        {active.buffs.map((buff) => (
          <View key={buff.id}>
            {(buff.label !== active.name || buff.isDebuff) && (
              <Text className={styles.body}>
                {buff.label !== active.name ? buff.label : ""}
                {buff.isDebuff ? "（负面效果）" : ""}
              </Text>
            )}
            {Object.entries(buff.attributes).map(([key, value]) => (
              <Text className={styles.body} key={key}>
                {buffAttributeLabel(key, value)}
              </Text>
            ))}
            <Text className={styles.body}>
              {buffDurationLabel(buff.duration)}
            </Text>
            {(buff.regen.healthPerSecond !== 0 ||
              buff.regen.energyPerSecond !== 0) && (
              <Text className={styles.body}>
                每秒生命 {numberText(buff.regen.healthPerSecond)} · 每秒能量{" "}
                {numberText(buff.regen.energyPerSecond)}
              </Text>
            )}
          </View>
        ))}
        {active.actions.map((action) => (
          <Text key={action.id} className={styles.body}>
            {action.text}
          </Text>
        ))}
      </View>
    </View>
  );
}
function priceIndicators(
  selected: readonly (ArtisanVariant | null)[],
  conditions: ArtisanConditions,
) {
  const fishing = selected.some(
    (row) => row?.prices.fishing !== null && row?.prices.fishing !== undefined,
  );
  const farming = conditions.professions.farming;
  return [
    {
      id: "farming:4",
      label: "工匠",
      active: farming.level5 === "1" && farming.level10 === "4",
    },
    { id: "farming:0", label: "牧场主", active: farming.level5 === "0" },
    ...(fishing
      ? [
          {
            id: "fishing:6",
            label: "渔夫",
            active: conditions.professions.fishing.level5 === "6",
          },
          {
            id: "fishing:8",
            label: "垂钓者",
            active:
              conditions.professions.fishing.level5 === "6" &&
              conditions.professions.fishing.level10 === "8",
          },
        ]
      : []),
  ];
}
export function ArtisanProductionView({
  branch,
  cases,
  variants,
  conditions,
  references,
  items,
  item,
  selection,
  onSelect,
  showProductionInputs = true,
  showCaseBatchInput = showProductionInputs,
  honeyLayout = false,
}: {
  branch: ArtisanBranch;
  cases: readonly ArtisanCase[];
  variants: ReadonlyMap<string, ArtisanVariant>;
  conditions: ArtisanConditions;
  references: ReadonlyMap<string, ArtisanReference>;
  items: ReadonlyMap<string, ArtisanItem>;
  item: ArtisanItem;
  selection: Selection;
  onSelect: (quality: ArtisanQuality, id: string) => void;
  showProductionInputs?: boolean;
  showCaseBatchInput?: boolean;
  honeyLayout?: boolean;
}) {
  const activeEvents = effectiveProductionEvents(conditions);
  const matrix = useMemo(
    () => artisanMatrix(cases, variants, conditions, selection),
    [cases, variants, conditions, selection],
  );
  const effectCases = useMemo(() => {
    const first = cases[0];
    return first
      ? branch.cases.filter(
          (row) =>
            artisanInputId(branch, row) === artisanInputId(branch, first),
        )
      : cases;
  }, [branch, cases]);
  const effectMatrix = useMemo(
    () => artisanMatrix(effectCases, variants, conditions, selection),
    [effectCases, variants, conditions, selection],
  );
  return (
    <View className={artisanStyles.branch} data-artisan-branch-id={branch.id}>
      <View className={styles.card + " " + artisanStyles.productionCard}>
        {showProductionInputs && (
          <Fact label="设备">
            <MachineLink branch={branch} />
          </Fact>
        )}
        {cases.map((row) => (
          <View
            key={row.id}
            className={artisanStyles.productionCase}
            data-artisan-case-id={row.id}
          >
            {(row.status === "unresolved" ||
              Object.keys(row.when).length > 0) && (
              <Text className={artisanStyles.caseHeading}>
                {row.status === "unresolved"
                  ? "适用条件尚未核实"
                  : matchesProductionEvents(row.when, activeEvents)
                    ? "所选事件满足本条件"
                    : "所选事件未满足本条件"}
              </Text>
            )}
            {showCaseBatchInput && (
              <Fact
                label={
                  branch.inputRole === "nearby-flower" ? "蜜源" : "每批投入"
                }
              >
                <BatchInput
                  role={branch.inputRole}
                  input={row.input}
                  references={references}
                  items={items}
                />
              </Fact>
            )}
            {showProductionInputs && row.input.preserve !== null && (
              <Fact label="原料风味">
                <InputName
                  value={row.input.preserve}
                  references={references}
                  items={items}
                />
              </Fact>
            )}
            {honeyLayout && (
              <>
                <Fact label="副产物">
                  {row.byproducts.length ? (
                    row.byproducts.map((side) => (
                      <View key={side.id}>
                        <Text>
                          {side.name} ×{" "}
                          {rangeText(side.minCount, side.maxCount)}
                        </Text>
                        <Text>
                          {side.probability === null
                            ? "（满足条件时可能获得）"
                            : side.probability < 1
                              ? `（${numberText(side.probability * 100)}%）`
                              : ""}
                        </Text>
                        {side.conditionText && (
                          <Text>{side.conditionText}</Text>
                        )}
                      </View>
                    ))
                  ) : (
                    <Text>无</Text>
                  )}
                </Fact>
                <Fact label="每批产量">
                  {rangeText(row.output.minCount, row.output.maxCount, " 个")}
                </Fact>
                <Fact label="成品品质">
                  {row.output.quality === null
                    ? "尚未核实"
                    : qualityLabel(row.output.quality)}
                </Fact>
                <Fact label="处理用时">
                  {timeText({ ...row.time, pausedDuring: [] })}
                </Fact>
                <Fact label="生产季节">
                  {row.time.seasons === null
                    ? "按生产条件"
                    : row.time.seasons.length === 4
                      ? "全年"
                      : row.time.seasons
                          .map(
                            (value) =>
                              ({
                                spring: "春",
                                summer: "夏",
                                fall: "秋",
                                winter: "冬",
                              })[value],
                          )
                          .join("、")}
                </Fact>
              </>
            )}
            {!honeyLayout && (
              <View
                className={artisanStyles.productionSummary}
                role="group"
                aria-label="生产结果"
              >
                <View className={artisanStyles.summaryFact}>
                  <Text className={artisanStyles.summaryLabel}>每批产量</Text>
                  <Text className={artisanStyles.summaryValue}>
                    {rangeText(row.output.minCount, row.output.maxCount, " 个")}
                  </Text>
                </View>
                <View className={artisanStyles.summaryFact}>
                  <Text className={artisanStyles.summaryLabel}>成品品质</Text>
                  <Text className={artisanStyles.summaryValue}>
                    {row.output.quality === null
                      ? "尚未核实"
                      : qualityLabel(row.output.quality)}
                  </Text>
                </View>
                <View className={artisanStyles.summaryFact}>
                  <Text className={artisanStyles.summaryLabel}>处理用时</Text>
                  <Text className={artisanStyles.summaryValue}>
                    {timeText(row.time)}
                  </Text>
                </View>
              </View>
            )}
            {row.extraInputs.map((extra) => (
              <Fact key={extra.id} label="额外投入">
                <Text>
                  {extra.itemIds
                    .map((id) => referenceName(id, references, items))
                    .join("／")}{" "}
                  × {numberText(extra.count)}
                </Text>
                {extra.qualityIds.length > 0 && (
                  <Text>
                    {" "}
                    · {extra.qualityIds.map(qualityLabel).join("、")}
                  </Text>
                )}
                {extra.conditionText && <Text>{extra.conditionText}</Text>}
              </Fact>
            ))}
          </View>
        ))}
      </View>
      {matrix.candidates.map((rows, index) => {
        const quality = artisanQualities[index];
        if (rows.length < 2 || quality === undefined) {
          return null;
        }
        return (
          <View className={artisanStyles.selector} key={quality}>
            <Choice
              label={qualityLabel(quality) + "产出结果"}
              value={matrix.selected[index]?.id ?? ""}
              options={[
                ...(rows.every((row) => row.priceOrigin !== null)
                  ? []
                  : [
                      {
                        value: "",
                        label: "选择" + qualityLabel(quality) + "的真实结果",
                      },
                    ]),
                ...rows.map((row, index) => ({
                  value: row.id,
                  label:
                    (row.priceOrigin
                      ? "原料：" +
                        referenceName(row.priceOrigin, references, items)
                      : "结果 " + (index + 1) + " · " + row.name) +
                    " · " +
                    (selectArtisanPrice(row, conditions) === null
                      ? "售价未核实"
                      : numberText(selectArtisanPrice(row, conditions) ?? 0) +
                        " g"),
                })),
              ]}
              onChange={(id) => onSelect(quality, id)}
            />
          </View>
        );
      })}
      <QualityTable
        icon={item.icon}
        prices={matrix.prices}
        restoration={matrix.restoration}
        edibility={matrix.edibility}
        productionAvailability={matrix.availability}
        professionIndicators={priceIndicators(matrix.selected, conditions)}
      />
      <ArtisanEffects matrix={effectMatrix} />
      {!honeyLayout && (
        <ResultDescriptions variants={matrix.selected} item={item} />
      )}
      <ProductionNotes cases={cases} conditions={conditions} />
    </View>
  );
}

export function qualityEffect(
  branches: readonly ArtisanBranch[],
  inputId: string,
  qualities: readonly (ArtisanQuality | null)[],
  variants: ReadonlyMap<string, ArtisanVariant>,
) {
  if (qualities.length < 2) {
    return false;
  }
  const signatures = qualities.map((quality) => {
    const cases = artisanProductionGroups(branches, inputId, quality).flatMap(
      ({ cases }) =>
        cases.map((row) =>
          JSON.stringify([
            row.when,
            row.status,
            row.input.count,
            row.output,
            row.time,
            row.extraInputs.map(({ itemIds, count, qualityIds }) => [
              itemIds,
              count,
              qualityIds,
            ]),
            row.byproducts,
            row.variantIds
              .map((id) => variants.get(id))
              .filter((value) => value !== undefined)
              .map((value) => [
                value.when,
                value.name,
                value.base,
                value.prices,
                value.restoration,
                value.edibility,
                value.buffs,
                value.actions,
              ]),
          ]),
        ),
    );
    return JSON.stringify([...new Set(cases)].sort());
  });
  return new Set(signatures).size > 1;
}

export function ArtisanDetailView({
  profile,
  item,
  branches,
  byproducts,
  variantList,
  conditions,
  pinned,
  togglePin,
  storageError,
}: {
  profile: MobileArtisanProfile;
  item: ArtisanItem;
  branches: readonly ArtisanBranch[];
  byproducts: readonly ArtisanByproductSource[];
  variantList: readonly ArtisanVariant[];
  conditions: ArtisanConditions;
  pinned: boolean;
  togglePin: (id: string) => void;
  storageError: string | null;
}) {
  const activeEvents = effectiveProductionEvents(conditions);
  const existing = sessions.get(item.id);
  const english = displayEnglish(item.en, item.id);
  const [machineId, setMachineId] = useState(existing?.machineId ?? "");
  const [input, setInput] = useState(existing?.input ?? "");
  const [quality, setQuality] = useState(existing?.quality ?? "");
  const [selections, setSelections] = useState<
    Readonly<Record<string, Selection>>
  >(existing?.variants ?? {});
  const references = useMemo(
    () => new Map(profile.references.map((row) => [row.id, row])),
    [profile],
  );
  const items = useMemo(
    () => new Map(profile.items.map((row) => [row.id, row])),
    [profile],
  );
  const variants = useMemo(
    () => new Map(variantList.map((row) => [row.id, row])),
    [variantList],
  );
  const machines = useMemo(
    () =>
      Array.from(
        new Map(branches.map((branch) => [branch.machineId, branch])).values(),
      ),
    [branches],
  );
  const machine =
    machines.find((branch) => branch.machineId === machineId) ?? machines[0];
  const machineBranches = useMemo(
    () => branches.filter((branch) => branch.machineId === machine?.machineId),
    [branches, machine?.machineId],
  );
  const options = useMemo(
    () =>
      artisanInputOptions(machineBranches).map((value) => {
        const name = referenceName(value.itemId, references, items);
        const preserve =
          value.preserve === null
            ? ""
            : "（" + referenceName(value.preserve, references, items) + "）";
        return {
          ...value,
          value: value.id,
          label:
            value.role === "nearby-flower"
              ? value.itemId === null
                ? "无蜜源（野蜂蜜）"
                : "蜜源：" + name + preserve
              : value.role === "none"
                ? "无需投入原料"
                : value.role === "unknown"
                  ? "原料尚未核实"
                  : name + preserve,
        };
      }),
    [machineBranches, references, items],
  );
  const defaultInput = defaultArtisanInput(item.id, machineBranches);
  const selectedInput =
    options.find((option) => option.id === input) ??
    options.find((option) => option.id === defaultInput);
  const inputId = selectedInput?.id ?? "";
  const qualities = useMemo(
    () => artisanInputQualities(machineBranches, inputId),
    [machineBranches, inputId],
  );
  const selectableQuality = useMemo(
    () => qualityEffect(machineBranches, inputId, qualities, variants),
    [machineBranches, inputId, qualities, variants],
  );
  const qualityOptions = qualities.map((value) => ({
    value: String(value),
    label: qualityLabel(value),
  }));
  const selectedQuality = selectableQuality
    ? (qualities.find((value) => String(value) === quality) ??
      qualities[0] ??
      null)
    : (qualities[0] ?? null);
  const visible = useMemo(
    () => artisanProductionGroups(machineBranches, inputId, selectedQuality),
    [machineBranches, inputId, selectedQuality],
  );
  const update = ({
    nextMachine = machine?.machineId ?? "",
    nextInput = inputId,
    nextQuality = String(selectedQuality),
    nextSelections = selections,
  }: {
    nextMachine?: string;
    nextInput?: string;
    nextQuality?: string;
    nextSelections?: Readonly<Record<string, Selection>>;
  }) => {
    sessions.set(item.id, {
      machineId: nextMachine,
      input: nextInput,
      quality: nextQuality,
      variants: nextSelections,
    });
    setMachineId(nextMachine);
    setInput(nextInput);
    setQuality(nextQuality);
    setSelections(nextSelections);
  };
  const activeCases = visible.flatMap(({ cases }) => cases);
  const productNames = [
    ...new Set(
      activeCases.flatMap((row) =>
        row.variantIds.flatMap((id) => {
          const variant = variants.get(id);
          return variant && matchesProductionEvents(variant.when, activeEvents)
            ? [variant.name]
            : [];
        }),
      ),
    ),
  ];
  const selectedBatch = activeCases[0]?.input;
  const sharedQuantity = activeCases.every(
    (row) => row.input.count === selectedBatch?.count,
  );
  const referenceMatrix = useMemo(
    () =>
      branches.length
        ? null
        : artisanMatrix(
            [],
            variants,
            conditions,
            {},
            variantList.filter((row) => row.sourceKind === "reference"),
          ),
    [branches, variants, conditions, variantList],
  );
  return (
    <View role="region" aria-label="工匠物品详情" data-artisan-id={item.id}>
      <View className={styles.detailHero}>
        <ItemIcon path={item.icon} large artisanPackage="artisandetail" />
        <View className={styles.heroInfo}>
          <Text className={styles.title + " " + styles.heroTitle}>
            {item.name}
          </Text>
          {english && <Text className={styles.english}>{english}</Text>}
          <View className={styles.tags}>
            <Text className={styles.sourceTag + " " + styles.tag}>
              {profile.contentPacks.find((pack) => pack.id === item.contentPack)
                ?.label ?? item.contentPack}
            </Text>
          </View>
        </View>
        <PinButton
          name={item.name}
          pinned={pinned}
          onClick={() => togglePin(item.id)}
        />
      </View>
      {storageError && <Notice>{storageError}</Notice>}
      {machine && selectedInput && selectedBatch && (
        <View
          className={styles.card + " " + styles.padded}
          data-artisan-machine-id={machine.machineId}
          data-artisan-input-id={inputId}
          data-artisan-input-quality={String(selectedQuality)}
        >
          <Fact label="设备">
            <View className={artisanStyles.inlineControl}>
              <InlineChoice
                label="切换加工设备"
                value={machine.machineId}
                options={machines.map((branch) => ({
                  value: branch.machineId,
                  label: branch.machineName,
                }))}
                onChange={(id) => update({ nextMachine: id })}
              />
              <MachineLink branch={machine} />
            </View>
          </Fact>
          <Fact
            label={selectedInput.role === "nearby-flower" ? "蜜源" : "每批投入"}
          >
            <View className={artisanStyles.inlineControl}>
              <InlineChoice
                label="切换投入原料"
                value={inputId}
                options={options}
                onChange={(id) => update({ nextInput: id, nextQuality: "" })}
              />
              <BatchInput
                role={selectedInput.role}
                input={selectedBatch}
                references={references}
                items={items}
                showQuantity={sharedQuantity}
              />
            </View>
          </Fact>
          {productNames.length > 0 && (
            <Fact label="成品风味">
              <Text>{productNames.join("／")}</Text>
            </Fact>
          )}
          {selectedInput.role !== "none" && (
            <Fact label="投入品质">
              <View className={artisanStyles.inlineControl}>
                {selectableQuality && (
                  <InlineChoice
                    label="切换投入品质"
                    value={String(selectedQuality)}
                    options={qualityOptions}
                    onChange={(value) => update({ nextQuality: value })}
                  />
                )}
                <Text>
                  {selectableQuality
                    ? qualityLabel(selectedQuality)
                    : selectedInput.role === "unknown"
                      ? "尚未核实"
                      : "投入品质不影响产物品质"}
                </Text>
              </View>
            </Fact>
          )}
          {selectedInput.preserve !== null && (
            <Fact label="原料风味">
              <InputName
                value={selectedInput.preserve}
                references={references}
                items={items}
              />
            </Fact>
          )}
        </View>
      )}
      {visible.map(({ branch, cases }) => (
        <ArtisanProductionView
          key={branch.id}
          branch={branch}
          cases={cases}
          variants={variants}
          conditions={conditions}
          references={references}
          items={items}
          item={item}
          showProductionInputs={false}
          showCaseBatchInput={!sharedQuantity}
          selection={selections[branch.id] ?? {}}
          onSelect={(quality, id) =>
            update({
              nextSelections: {
                ...selections,
                [branch.id]: { ...selections[branch.id], [quality]: id },
              },
            })
          }
        />
      ))}
      {byproducts.length > 0 && (
        <>
          <SectionTitle title="副产物来源" />
          <View className={styles.card} aria-label="副产物来源">
            {byproducts.map(
              ({ id, branch, inputId, preserve, when, output }) => (
                <View className={artisanStyles.productionCase} key={id}>
                  <Fact label="设备">
                    <MachineLink branch={branch} />
                  </Fact>
                  {inputId && (
                    <Fact
                      label={
                        branch.inputRole === "nearby-flower" ? "蜜源" : "原料"
                      }
                    >
                      <InputName
                        value={inputId}
                        references={references}
                        items={items}
                      />
                      {preserve && (
                        <InputName
                          value={preserve}
                          references={references}
                          items={items}
                        />
                      )}
                    </Fact>
                  )}
                  <Fact label="副产物">
                    {rangeText(output.minCount, output.maxCount, " 个")}
                    {output.probability !== null && output.probability < 1
                      ? " · " + numberText(output.probability * 100) + "%"
                      : ""}
                  </Fact>
                  {output.conditionText && (
                    <Fact label="条件">{output.conditionText}</Fact>
                  )}
                  {!matchesProductionEvents(when, activeEvents) && (
                    <Text className={artisanStyles.condition}>
                      当前事件条件未满足。
                    </Text>
                  )}
                </View>
              ),
            )}
          </View>
        </>
      )}
      {referenceMatrix && (
        <>
          <Notice>
            {byproducts.length
              ? "售价与食用为物品参考数值。"
              : "当前仅有物品参考数值，生产及其它获取途径尚待收录。"}
          </Notice>
          <QualityTable
            icon={item.icon}
            prices={referenceMatrix.prices}
            restoration={referenceMatrix.restoration}
            edibility={referenceMatrix.edibility}
            professionIndicators={priceIndicators(
              referenceMatrix.selected,
              conditions,
            )}
          />
          <ArtisanEffects matrix={referenceMatrix} />
          <ResultDescriptions variants={referenceMatrix.selected} item={item} />
        </>
      )}
      <SectionTitle title="说明" />
      <View className={styles.card + " " + styles.padded}>
        <Text className={styles.body}>
          {item.description || "暂未收录物品说明。"}
        </Text>
      </View>
      <DataNotes code={item.id} />
    </View>
  );
}
