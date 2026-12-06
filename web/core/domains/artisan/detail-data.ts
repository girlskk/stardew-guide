import type {
  ArtisanBranch,
  ArtisanCase,
  ArtisanItem,
  ArtisanVariant,
  MobileArtisanData,
  MobileArtisanProfile,
} from "./contracts";

type LinkedItem<Id> = Omit<ArtisanItem, "branchIds" | "variantIds"> & {
  readonly branchIds: readonly Id[];
  readonly variantIds: readonly Id[];
};
type LinkedVariant<Id> = Omit<
  ArtisanVariant,
  "id" | "groupId" | "sourceCaseIds"
> & {
  readonly id: Id;
  readonly groupId: Id;
  readonly sourceCaseIds: readonly Id[];
};
type LinkedCase<Id> = Omit<ArtisanCase, "id" | "groupId" | "variantIds"> & {
  readonly id: Id;
  readonly groupId: Id;
  readonly variantIds: readonly Id[];
};
type LinkedBranch<Id> = Omit<ArtisanBranch, "id" | "cases"> & {
  readonly id: Id;
  readonly cases: readonly LinkedCase<Id>[];
};
type DetailProfile<Id> = Omit<
  MobileArtisanProfile,
  "items" | "variants" | "branches"
> & {
  readonly items: readonly LinkedItem<Id>[];
  readonly variants: readonly LinkedVariant<Id>[];
  readonly branches: readonly LinkedBranch<Id>[];
};
type DetailProfiles<Id> = Readonly<
  Record<"vanilla" | "modded", DetailProfile<Id>>
>;

function mapDetailIds<From, To>(
  profile: DetailProfile<From>,
  identity: (value: From) => To,
): DetailProfile<To> {
  return {
    ...profile,
    items: profile.items.map((item) => ({
      ...item,
      branchIds: item.branchIds.map(identity),
      variantIds: item.variantIds.map(identity),
    })),
    variants: profile.variants.map((variant) => ({
      ...variant,
      id: identity(variant.id),
      groupId: identity(variant.groupId),
      sourceCaseIds: variant.sourceCaseIds.map(identity),
    })),
    branches: profile.branches.map((branch) => ({
      ...branch,
      id: identity(branch.id),
      cases: branch.cases.map((row) => ({
        ...row,
        id: identity(row.id),
        groupId: identity(row.groupId),
        variantIds: row.variantIds.map(identity),
      })),
    })),
  };
}

/** 在单件详情内共用生产分支、情况和变体的完整原生组合身份。 */
export function packArtisanDetail(data: MobileArtisanData) {
  const identities: string[] = [];
  const offsets = new Map<string, number>();
  const remember = (id: string) => {
    const index = offsets.get(id);
    if (index !== undefined) {
      return index;
    }
    const next = identities.length;
    identities.push(id);
    offsets.set(id, next);
    return next;
  };
  return {
    identities,
    profiles: {
      vanilla: mapDetailIds(data.profiles.vanilla, remember),
      modded: mapDetailIds(data.profiles.modded, remember),
    },
  };
}

/** 还原选中物品的详情结构，领域查询继续使用原本的身份与引用。 */
export function unpackArtisanDetail(value: unknown): MobileArtisanData {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new TypeError("Invalid artisan detail");
  }
  const { identities, profiles } = value as {
    identities?: readonly unknown[];
    profiles?: DetailProfiles<number>;
  };
  if (
    !Array.isArray(identities) ||
    identities.some((id) => typeof id !== "string" || !id) ||
    new Set(identities).size !== identities.length ||
    !profiles?.vanilla ||
    !profiles.modded
  ) {
    throw new TypeError("Invalid artisan detail references");
  }
  const restore = (index: number): string => {
    const id: unknown = identities[index];
    if (!Number.isInteger(index) || typeof id !== "string") {
      throw new TypeError("Unknown artisan detail reference");
    }
    return id;
  };
  return {
    profiles: {
      vanilla: mapDetailIds(profiles.vanilla, restore),
      modded: mapDetailIds(profiles.modded, restore),
    },
  };
}
