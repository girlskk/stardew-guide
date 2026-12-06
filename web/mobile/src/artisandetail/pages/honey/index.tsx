import { Button, Text, View } from "@tarojs/components";
import { useRouter } from "@tarojs/taro";
import { useMemo, useState } from "react";
import {
  artisanInputOptions,
  artisanInputQualities,
  artisanMatrix,
  artisanProductionGroups,
  defaultArtisanInput,
} from "../../../../../core/domains/artisan/catalogue";
import type {
  ArtisanConditions,
  ArtisanQuality,
  MobileArtisanProfile,
} from "../../../../../core/domains/artisan/contracts";
import {
  getHoneyDetail,
  isHoneyIdentity,
  type HoneyEntry,
} from "../../../../../core/domains/artisan/honey";
import {
  effectiveProductionEvents,
  matchesProductionEvents,
} from "../../../../../core/domains/processing/events";
import { useArtisanDetailProfile } from "../../data";
import { useMobile, useMobilePreferences } from "../../../platform/state";
import {
  ArtisanEffects,
  ArtisanProductionView,
  qualityEffect,
} from "../../../features/artisan/detail";
import {
  qualityLabel,
  referenceName,
} from "../../../features/artisan/presentation";
import {
  Choice,
  decodeEntityParam,
  EmptyState,
  ItemIcon,
  Notice,
  openDetail,
  Page,
  PinButton,
  SectionTitle,
} from "../../../ui/components";
import { QualityTable } from "../../../ui/quality-table";
import { SourceBadge } from "../../../ui/source-badge";
import { DataNotes } from "../../../ui/data-notes";
import { displayEnglish } from "../../../ui/display-name";
import common from "../../../ui/mobile.module.scss";
import artisanStyles from "../../../ui/artisan.module.scss";

type Selections = Readonly<
  Record<string, Readonly<Partial<Record<ArtisanQuality, string>>>>
>;
const sessions = new Map<
  string,
  { input: string; quality: string; selections: Selections }
>();

function HoneyDetail({
  entry,
  profile,
  conditions,
}: {
  entry: HoneyEntry;
  profile: MobileArtisanProfile;
  conditions: ArtisanConditions;
}) {
  const { preferences, togglePin, storageError } = useMobile();
  const english = displayEnglish(entry.en, entry.item.id);
  const saved = sessions.get(entry.id);
  const [input, setInput] = useState(saved?.input ?? "");
  const [quality, setQuality] = useState(saved?.quality ?? "");
  const [selections, setSelections] = useState<Selections>(
    saved?.selections ?? {},
  );
  const references = useMemo(
    () => new Map(profile.references.map((row) => [row.id, row])),
    [profile],
  );
  const items = useMemo(
    () => new Map(profile.items.map((row) => [row.id, row])),
    [profile],
  );
  const variants = useMemo(
    () => new Map(entry.variants.map((row) => [row.id, row])),
    [entry],
  );
  const options = useMemo(() => artisanInputOptions(entry.branches), [entry]);
  const selectedInput = options.some((option) => option.id === input)
    ? input
    : defaultArtisanInput(entry.item.id, entry.branches);
  const qualities = useMemo(
    () => artisanInputQualities(entry.branches, selectedInput),
    [entry, selectedInput],
  );
  const selectableQuality = useMemo(
    () => qualityEffect(entry.branches, selectedInput, qualities, variants),
    [entry, selectedInput, qualities, variants],
  );
  const selectedQuality =
    (selectableQuality
      ? qualities.find((value) => String(value) === quality)
      : undefined) ??
    qualities[0] ??
    null;
  const groups = useMemo(
    () =>
      artisanProductionGroups(entry.branches, selectedInput, selectedQuality),
    [entry, selectedInput, selectedQuality],
  );
  const activeEvents = effectiveProductionEvents(conditions);
  const available = entry.branches.some((branch) =>
    branch.cases.some((row) => matchesProductionEvents(row.when, activeEvents)),
  );
  const knownOutputQualities = useMemo(
    () =>
      new Set(
        entry.branches.flatMap((branch) =>
          branch.cases.flatMap((row) =>
            row.output.quality === null ? [] : [row.output.quality],
          ),
        ),
      ),
    [entry],
  );
  const referenceMatrix = useMemo(
    () =>
      available
        ? null
        : artisanMatrix(
            [],
            variants,
            conditions,
            {},
            entry.variants.filter(
              (row) =>
                row.sourceKind === "reference" &&
                (!knownOutputQualities.size ||
                  knownOutputQualities.has(row.quality)),
            ),
          ),
    [available, variants, conditions, entry, knownOutputQualities],
  );
  const referenceAvailability = (quality: ArtisanQuality) =>
    knownOutputQualities.has(quality)
      ? ("produced" as const)
      : ("not-produced" as const);
  const update = (
    nextInput: string,
    nextQuality: string,
    nextSelections: Selections,
  ) => {
    sessions.set(entry.id, {
      input: nextInput,
      quality: nextQuality,
      selections: nextSelections,
    });
    setInput(nextInput);
    setQuality(nextQuality);
    setSelections(nextSelections);
  };
  const optionLabel = (option: (typeof options)[number]) =>
    option.role === "nearby-flower"
      ? option.itemId === null
        ? "无蜜源（野蜂蜜）"
        : "蜜源：" + referenceName(option.itemId, references, items)
      : referenceName(option.itemId, references, items) +
        (option.preserve === null
          ? ""
          : "（" + referenceName(option.preserve, references, items) + "）");
  return (
    <>
      <View
        role="region"
        aria-label="花蜜核心信息"
        data-honey-detail-id={entry.id}
      >
        <View className={common.detailHero}>
          <ItemIcon
            path={entry.item.icon}
            large
            artisanPackage="artisandetail"
          />
          <View className={common.heroInfo}>
            <Text className={common.title + " " + common.heroTitle}>
              {entry.name}
            </Text>
            {english && <Text className={common.english}>{english}</Text>}
            <View className={common.tags}>
              <SourceBadge packId={entry.contentPack} />
            </View>
          </View>
          <PinButton
            name={entry.name}
            pinned={preferences.pinnedIds.includes(entry.id)}
            onClick={() => togglePin(entry.id)}
          />
        </View>
      </View>
      {storageError && <Notice>{storageError}</Notice>}
      {!available && (
        <Notice>
          当前所选事件未满足已收录的生产条件；仍可查看原料、加工方式与物品参考数值。
        </Notice>
      )}
      {options.length > 1 && (
        <View className={artisanStyles.selector}>
          <Choice
            label="花蜜原料"
            value={selectedInput}
            options={options.map((option) => ({
              value: option.id,
              label: optionLabel(option),
            }))}
            onChange={(value) => update(value, "", selections)}
          />
        </View>
      )}
      {selectableQuality && (
        <View className={artisanStyles.selector}>
          <Choice
            label="投入品质"
            value={String(selectedQuality)}
            options={qualities.map((value) => ({
              value: String(value),
              label: qualityLabel(value),
            }))}
            onChange={(value) => update(selectedInput, value, selections)}
          />
        </View>
      )}
      {referenceMatrix && (
        <>
          <SectionTitle title="物品参考" />
          <Text className={artisanStyles.caption}>
            以下为物品本身的参考值，不代表当前已满足生产条件。
          </Text>
          <QualityTable
            icon={entry.item.icon}
            prices={referenceMatrix.prices}
            restoration={referenceMatrix.restoration}
            edibility={referenceMatrix.edibility}
            {...(knownOutputQualities.size
              ? {
                  productionAvailability: [
                    referenceAvailability(0),
                    referenceAvailability(1),
                    referenceAvailability(2),
                    referenceAvailability(4),
                  ] as const,
                }
              : {})}
            professionIndicators={[
              {
                id: "farming:4",
                label: "工匠",
                active:
                  conditions.professions.farming.level5 === "1" &&
                  conditions.professions.farming.level10 === "4",
              },
            ]}
          />
          <ArtisanEffects matrix={referenceMatrix} />
        </>
      )}
      {groups.map(({ branch, cases }) => (
        <ArtisanProductionView
          honeyLayout
          key={branch.id}
          branch={branch}
          cases={cases}
          variants={variants}
          conditions={conditions}
          references={references}
          items={items}
          item={entry.item}
          selection={selections[branch.id] ?? {}}
          onSelect={(quality, id) =>
            update(selectedInput, String(selectedQuality), {
              ...selections,
              [branch.id]: { ...selections[branch.id], [quality]: id },
            })
          }
        />
      ))}
      {!groups.length && (
        <EmptyState
          title="尚未收录可核实的加工方式"
          description="物品参考不代表已经证明其生产或自然获取方式。"
        />
      )}
      <SectionTitle title="说明" />
      <View className={common.card + " " + common.padded}>
        <Text className={common.body}>
          {entry.item.description || "暂未收录物品说明。"}
        </Text>
      </View>
      <Button
        className={common.linkButton}
        aria-label={`查看${entry.item.name}工匠物品详情`}
        onClick={() => openDetail("artisan", entry.item.id)}
      >
        查看完整工匠物品资料 →
      </Button>
      <DataNotes
        code={entry.item.id}
        notes={entry.preserve === null ? [] : ["蜜源 ID · " + entry.preserve]}
      />
    </>
  );
}

export default function HoneyDetailPage() {
  const router = useRouter();
  const id = decodeEntityParam(router.params.id);
  const itemId = isHoneyIdentity(id)
    ? (JSON.parse(id) as readonly ["honey", string, string | null])[1]
    : "";
  const preferences = useMobilePreferences();
  const { profile, loading, error, retry } = useArtisanDetailProfile(
    itemId,
    preferences.selectedMods,
  );
  const detail = useMemo(
    () => (profile ? getHoneyDetail(profile, id) : undefined),
    [profile, id],
  );
  const conditions = useMemo(
    () => ({
      professions: preferences.professions,
      rivera: preferences.rivera,
      artisanEvents: preferences.artisanEvents,
      selectedMods: preferences.selectedMods,
    }),
    [
      preferences.professions,
      preferences.rivera,
      preferences.artisanEvents,
      preferences.selectedMods,
    ],
  );
  if (error) {
    return (
      <Page detail>
        <EmptyState
          title="花蜜资料加载失败"
          description={error}
          retry={retry}
        />
      </Page>
    );
  }
  if (loading) {
    return (
      <Page detail>
        <EmptyState
          title="正在准备花蜜资料"
          description="正在读取当前花蜜的资料…"
        />
      </Page>
    );
  }
  if (!profile || !detail) {
    return (
      <Page detail>
        <EmptyState
          title="当前资料中没有这种花蜜"
          description="请从花蜜图鉴重新进入，或在“我的”中调整 Mod。"
        />
      </Page>
    );
  }
  return (
    <Page detail>
      <HoneyDetail
        key={detail.id}
        entry={detail}
        profile={profile}
        conditions={conditions}
      />
    </Page>
  );
}
