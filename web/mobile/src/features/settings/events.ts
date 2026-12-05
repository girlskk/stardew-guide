import type { ArtisanEvents } from "../../../../core/domains/artisan/contracts";
import type { Preferences } from "../../platform/preferences";
import {
  fishingStoryEvents,
  type FishingStoryId,
} from "../../platform/planning-conditions";

type PreferenceEventField =
  "artifactBook" | "bearKnowledge" | "rivera" | "goldenCracker";

interface EventPresentation {
  readonly id: string;
  readonly label: string;
  readonly summaryLabel: string;
  readonly requiredMod?: "SVE" | "BF" | "RSV";
  readonly description: string;
}

export type SettingsEvent = EventPresentation &
  (
    | { readonly kind: "preference"; readonly field: PreferenceEventField }
    | { readonly kind: "artisan"; readonly field: keyof ArtisanEvents }
    | { readonly kind: "fishing"; readonly field: FishingStoryId }
  );

/** Presentation for the existing global selections, keyed by native conditions. */
export const settingsEvents: readonly SettingsEvent[] = [
  {
    id: JSON.stringify(["book-read", "(O)Book_Artifact"]),
    kind: "preference",
    field: "artifactBook",
    label: "古物鉴定指南",
    summaryLabel: "古物鉴定指南",
    description:
      "已阅读该书籍时开启，对原生古物类型畜产品应用已核实的售价加成。",
  },
  {
    id: JSON.stringify(["seen-event", "5407917", "any-player"]),
    kind: "artisan",
    field: "susan",
    label: "苏珊加工奖励",
    summaryLabel: "苏珊",
    requiredMod: "SVE",
    description:
      "任意玩家完成 SVE 事件 5407917。影响已证啤酒、淡啤酒、蜂蜜酒价格及普通葡萄酒食用效果。仅在启用 SVE 时生效；关闭 SVE 会保留选择，但该奖励不生效。",
  },
  {
    id: JSON.stringify(["seen-event", "5978939", "any-player"]),
    kind: "artisan",
    field: "morganAnimalGoods",
    label: "摩根畜产品奖励（任意玩家）",
    summaryLabel: "摩根（任意玩家）",
    requiredMod: "SVE",
    description:
      "任意玩家完成 SVE 事件 5978939。按原生补丁顺序影响适用畜产品及工匠物品。仅在启用 SVE 时生效；关闭 SVE 会保留选择，但该奖励不生效。",
  },
  {
    id: JSON.stringify(["seen-event", "5978939", "current-player"]),
    kind: "artisan",
    field: "morganAnimalGoodsCurrent",
    label: "摩根畜产品奖励（当前玩家）",
    summaryLabel: "摩根（当前玩家）",
    requiredMod: "SVE",
    description:
      "当前玩家完成 SVE 事件 5978939 时开启，同时满足任意玩家完成条件。关闭任意玩家条件会同时取消本项。仅在启用 SVE 时生效；关闭 SVE 会保留选择，但该奖励不生效。",
  },
  {
    id: JSON.stringify(["seen-event", "1000026", "any-player"]),
    kind: "artisan",
    field: "marnieCheese",
    label: "玛妮奶酪奖励",
    summaryLabel: "玛妮奶酪",
    requiredMod: "SVE",
    description:
      "任意玩家完成 SVE 事件 1000026，影响适用奶酪。仅在启用 SVE 时生效；关闭 SVE 会保留选择，但该奖励不生效。",
  },
  {
    id: JSON.stringify([
      "received-mail",
      "SigMansplainsHoney",
      "current-player",
    ]),
    kind: "artisan",
    field: "sigMansplainsHoney",
    label: "蜂蜜加工邮件（Sig）",
    summaryLabel: "蜂蜜邮件",
    requiredMod: "BF",
    description:
      "当前玩家已收到 SigMansplainsHoney 邮件，满足熊家族（BF）的桃子加工蜂蜜条件。仅在启用 BF 时生效；关闭 BF 会保留选择，但该条件加工不生效。",
  },
  {
    id: JSON.stringify(["seen-event", "2120303", "current-player"]),
    kind: "preference",
    field: "bearKnowledge",
    label: "熊的知识",
    summaryLabel: "熊的知识",
    description: "完成熊的知识事件后开启，鲑鱼莓和黑莓的售价变为原来的 3 倍。",
  },
  {
    id: JSON.stringify(["seen-event", "75160380", "current-player"]),
    kind: "preference",
    field: "rivera",
    label: "里维拉鱼价事件",
    summaryLabel: "里维拉鱼价",
    requiredMod: "RSV",
    description:
      "已完成里维拉事件时开启。仅在启用山脊村（RSV）时对适用鱼类生效；关闭 RSV 会保留事件选择，但鱼价奖励不生效。",
  },
  {
    id: JSON.stringify(["applied-item", "(O)GoldenAnimalCracker"]),
    kind: "preference",
    field: "goldenCracker",
    label: "已使用金色动物饼干",
    summaryLabel: "金色动物饼干",
    description:
      "适用动物和鱼塘的产量翻倍。鱼塘的每日产出概率保持原值，猪不适用。",
  },
  ...fishingStoryEvents.map(({ id, label, short }): SettingsEvent => ({
    id: JSON.stringify(["seen-event", id, "current-player"]),
    kind: "fishing",
    field: id,
    label,
    summaryLabel: short,
    requiredMod: "SVE",
    description:
      "已完成此剧情时开启，会影响 SVE 对应钓点可出现的鱼。仅在启用 SVE 时生效。",
  })),
];

export function isSettingsEventSelected(
  event: SettingsEvent,
  preferences: Preferences,
): boolean {
  if (event.kind === "fishing") {
    return preferences.fishingEvents[event.field];
  }
  if (event.kind === "artisan") {
    return preferences.artisanEvents[event.field];
  }
  return preferences[event.field];
}

/** Map a settings-page action to the current preference fields atomically. */
export function settingsEventChange(
  event: SettingsEvent,
  enabled: boolean,
  preferences: Preferences,
): Partial<Preferences> {
  if (event.kind === "fishing") {
    return {
      fishingEvents: { ...preferences.fishingEvents, [event.field]: enabled },
    };
  }
  if (event.kind === "preference") {
    return { [event.field]: enabled };
  }
  return {
    artisanEvents: {
      ...preferences.artisanEvents,
      [event.field]: enabled,
      ...(event.field === "morganAnimalGoods" && !enabled
        ? { morganAnimalGoodsCurrent: false }
        : {}),
      ...(event.field === "morganAnimalGoodsCurrent" && enabled
        ? { morganAnimalGoods: true }
        : {}),
    },
  };
}
