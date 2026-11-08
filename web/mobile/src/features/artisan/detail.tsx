import { Button, Text, View } from "@tarojs/components";
import { useMemo, useState } from "react";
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
  artisanInputQualities,
  artisanProductionGroups,
  artisanMatrix,
  artisanQualities,
  artisanWhenMatches,
  defaultArtisanInput,
  selectArtisanPrice,
} from "../../../../core/domains/artisan/catalogue";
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
const sessions = new Map<
  string,
  {
    input: string;
    quality: string;
    variants: Readonly<Record<string, Selection>>;
  }
>();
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
function SelectedResults({
  variants,
}: {
  variants: readonly (ArtisanVariant | null)[];
}) {
  return (
    <>
      {variants.flatMap((row) =>
        row
          ? [
              <View
                className={artisanStyles.case}
                key={row.id}
                data-artisan-result-id={row.id}
              >
                <Text className={artisanStyles.caseHeading}>
                  {qualityLabel(row.quality)} · {row.name}
                </Text>
                {row.description && (
                  <Text className={styles.body}>{row.description}</Text>
                )}
              </View>,
            ]
          : [],
      )}
    </>
  );
}
function ResultEffects({
  variants,
}: {
  variants: readonly (ArtisanVariant | null)[];
}) {
  const [expanded, setExpanded] = useState(false);
  const entries = variants.flatMap((row) =>
    row && (row.buffs.length || row.actions.length) ? [row] : [],
  );
  if (!entries.length) return null;
  return (
    <View className={artisanStyles.effects}>
      <Button
        className={styles.linkButton}
        aria-label={expanded ? "收起食用增益与动作" : "展开食用增益与动作"}
        onClick={() => setExpanded(!expanded)}
      >
        {expanded ? "收起食用增益与动作 −" : "展开食用增益与动作 +"}
      </Button>
      {expanded &&
        entries.map((row) => (
          <View key={row.id} className={artisanStyles.case}>
            <Text className={artisanStyles.caseHeading}>
              {qualityLabel(row.quality)} · {row.name}
            </Text>
            {row.buffs.map((buff) => (
              <View key={buff.id}>
                <Text className={styles.body}>
                  {buff.label}
                  {buff.isDebuff ? "（负面效果）" : ""}
                </Text>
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
            {row.actions.map((action) => (
              <Text key={action.id} className={styles.body}>
                {action.text}
              </Text>
            ))}
          </View>
        ))}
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
}) {
  const matrix = useMemo(
    () => artisanMatrix(cases, variants, conditions, selection),
    [cases, variants, conditions, selection],
  );
  return (
    <View className={artisanStyles.branch} data-artisan-branch-id={branch.id}>
      <SectionTitle title={branch.machineName} />
      <View className={styles.card + " " + styles.padded}>
        <Fact label="设备">
          <Button
            className={styles.linkButton}
            aria-label={`查看${branch.machineName}设备详情`}
            onClick={() => openDetail("device", branch.machineId)}
          >
            {branch.machineName} →
          </Button>
        </Fact>
        {cases.map((row) => (
          <View
            key={row.id}
            className={artisanStyles.case}
            data-artisan-case-id={row.id}
          >
            <Text className={artisanStyles.caseHeading}>
              {row.status === "unresolved"
                ? "适用条件尚未核实"
                : Object.keys(row.when).length
                  ? artisanWhenMatches(row.when, conditions)
                    ? "所选事件满足本条件"
                    : "所选事件未满足本条件"
                  : "已记录生产分支"}
            </Text>
            {row.conditions.map((condition, index) => (
              <Text
                className={artisanStyles.condition}
                key={row.id + ":condition:" + index}
              >
                {condition}
              </Text>
            ))}
            <Fact
              label={branch.inputRole === "nearby-flower" ? "蜜源" : "每批投入"}
            >
              {branch.inputRole === "unknown" ? (
                <Text>原料尚未核实</Text>
              ) : branch.inputRole === "none" ? (
                <Text>无需投入原料</Text>
              ) : (
                <InputName
                  value={row.input.itemId}
                  references={references}
                  items={items}
                />
              )}
              {branch.inputRole === "nearby-flower" && (
                <Text>（环境，不消耗）</Text>
              )}
              {(branch.inputRole === "drop-in" ||
                branch.inputRole === "unknown") && (
                <Text>
                  {" "}
                  ×{" "}
                  {row.input.count === null
                    ? "未核实"
                    : numberText(row.input.count)}
                </Text>
              )}
            </Fact>
            {row.input.preserve !== null && (
              <Fact label="原料风味">
                <InputName
                  value={row.input.preserve}
                  references={references}
                  items={items}
                />
              </Fact>
            )}
            <Fact label="每批产量">
              {rangeText(row.output.minCount, row.output.maxCount, " 个")}
            </Fact>
            <Fact label="成品品质">
              {row.output.quality === null
                ? "尚未核实"
                : qualityLabel(row.output.quality)}
            </Fact>
            {row.output.preserve !== null && (
              <Fact label="成品风味">
                <InputName
                  value={row.output.preserve}
                  references={references}
                  items={items}
                />
              </Fact>
            )}
            <Fact label="处理用时">{timeText(row.time)}</Fact>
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
            <Fact label="售价公式">
              {row.formulaText ||
                "当前无已核实的简化公式，数值以原生结果为准。"}
            </Fact>
            {row.notes.map((note, index) => (
              <Text className={styles.body} key={row.id + ":note:" + index}>
                {note}
              </Text>
            ))}
          </View>
        ))}
      </View>
      {matrix.candidates.map((rows, index) => {
        const quality = artisanQualities[index];
        if (rows.length < 2 || quality === undefined) return null;
        return (
          <View className={artisanStyles.selector} key={quality}>
            <Choice
              label={qualityLabel(quality) + "产出结果"}
              value={selection[quality] ?? ""}
              options={[
                {
                  value: "",
                  label: "选择" + qualityLabel(quality) + "的真实结果",
                },
                ...rows.map((row, index) => ({
                  value: row.id,
                  label:
                    "结果 " +
                    (index + 1) +
                    " · " +
                    row.name +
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
      <SelectedResults variants={matrix.selected} />
      <QualityTable
        icon={item.icon}
        prices={matrix.prices}
        restoration={matrix.restoration}
        edibility={matrix.edibility}
        productionAvailability={matrix.availability}
        professionIndicators={priceIndicators(matrix.selected, conditions)}
      />
      <ResultEffects variants={matrix.selected} />
    </View>
  );
}
export function ArtisanDetailView({
  profile,
  item,
  branches,
  variantList,
  conditions,
  pinned,
  togglePin,
  storageError,
}: {
  profile: MobileArtisanProfile;
  item: ArtisanItem;
  branches: readonly ArtisanBranch[];
  variantList: readonly ArtisanVariant[];
  conditions: ArtisanConditions;
  pinned: boolean;
  togglePin: (id: string) => void;
  storageError: string | null;
}) {
  const existing = sessions.get(item.id);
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
  const options = useMemo(
    () =>
      artisanInputOptions(branches).map((value) => {
        const name = referenceName(value.itemId, references, items),
          preserve =
            value.preserve === null
              ? ""
              : "（" + referenceName(value.preserve, references, items) + "）";
        return {
          id: value.id,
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
    [branches, references, items],
  );
  const selectedInput = options.some((option) => option.id === input)
    ? input
    : defaultArtisanInput(item.id, branches);
  const qualities = useMemo(
    () =>
      artisanInputQualities(branches, selectedInput).map((value) =>
        value === null ? "none" : String(value),
      ),
    [branches, selectedInput],
  );
  const selectedQuality = qualities.includes(quality)
    ? quality
    : (qualities[0] ?? "none");
  const visible = useMemo(
    () =>
      artisanProductionGroups(
        branches,
        selectedInput,
        selectedQuality === "none"
          ? null
          : (Number(selectedQuality) as ArtisanQuality),
      ),
    [branches, selectedInput, selectedQuality],
  );
  const update = (
    nextInput: string,
    nextQuality: string,
    nextSelections: Readonly<Record<string, Selection>>,
  ) => {
    sessions.set(item.id, {
      input: nextInput,
      quality: nextQuality,
      variants: nextSelections,
    });
    setInput(nextInput);
    setQuality(nextQuality);
    setSelections(nextSelections);
  };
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
        <ItemIcon path={item.icon} large />
        <View className={styles.heroInfo}>
          <Text className={styles.title + " " + styles.heroTitle}>
            {item.name}
          </Text>
          {item.en && <Text className={styles.english}>{item.en}</Text>}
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
      {options.length > 0 && (
        <View className={artisanStyles.selector}>
          <Choice
            label="原料变体"
            value={selectedInput}
            options={options.map((option) => ({
              value: option.id,
              label: option.label,
            }))}
            onChange={(value) => update(value, "", selections)}
          />
          {qualities.length > 1 && (
            <Choice
              label="投入品质"
              value={selectedQuality}
              options={qualities.map((value) => ({
                value,
                label:
                  value === "none"
                    ? "品质不适用"
                    : qualityLabel(Number(value) as ArtisanQuality),
              }))}
              onChange={(value) => update(selectedInput, value, selections)}
            />
          )}
        </View>
      )}
      <Text className={artisanStyles.caption}>
        职业与事件来自“我的”；相同原料与投入品质的条件分支完整展示。查询原料品质不代表已证实其自然获取方式。
      </Text>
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
          selection={selections[branch.id] ?? {}}
          onSelect={(quality, id) =>
            update(selectedInput, selectedQuality, {
              ...selections,
              [branch.id]: { ...selections[branch.id], [quality]: id },
            })
          }
        />
      ))}
      {referenceMatrix && (
        <>
          <Notice>
            当前仅有物品对象参考，未收录可核实的生产分支；参考数值不证明该品质可自然获得。
          </Notice>
          <SelectedResults variants={referenceMatrix.selected} />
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
          <ResultEffects variants={referenceMatrix.selected} />
        </>
      )}
      <SectionTitle title="说明" />
      <View className={styles.card + " " + styles.padded}>
        <Text className={styles.body}>
          {item.description || "暂未收录物品说明。"}
        </Text>
      </View>
      <SectionTitle title="物品编码" />
      <View className={styles.card + " " + styles.padded}>
        <Text className={styles.code}>{item.id}</Text>
      </View>
    </View>
  );
}
