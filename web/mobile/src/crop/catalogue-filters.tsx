import type {
  CropQuery,
  MobileCropProfile,
} from "../../../core/domains/crops/contracts";
import { CatalogueFilterPanel } from "../features/catalogue/list-controls";
import { CatalogueSourceGroup } from "../features/catalogue/source-panel";
import { seasons } from "../features/crops/labels";
import { PlanningConditionRow } from "../features/planning/condition-panel";
import { PlanningFilterGroup } from "../features/planning/filter-group";
import { Choice } from "../ui/components";

type Filters = Pick<CropQuery, "season" | "contentPack" | "harvestType">;

export function CropCatalogueFilters({
  id,
  packs,
  query,
  onChange,
}: {
  id: string;
  packs: MobileCropProfile["contentPacks"];
  query: Filters;
  onChange: (patch: Partial<Filters>) => void;
}) {
  return (
    <PlanningConditionRow>
      <Choice
        compact
        label="季节筛选"
        value={query.season}
        options={seasons}
        onChange={(season) => onChange({ season })}
      />
      <CatalogueFilterPanel<Pick<Filters, "contentPack" | "harvestType">>
        id={id}
        value={{
          contentPack: query.contentPack,
          harvestType: query.harvestType,
        }}
        defaults={{ contentPack: "all", harvestType: "all" }}
        onApply={onChange}
      >
        {(draft, update) => (
          <>
            <CatalogueSourceGroup
              packs={packs}
              value={draft.contentPack}
              onChange={(contentPack) => update({ contentPack })}
            />
            <PlanningFilterGroup
              single
              label="收获类型"
              options={
                [
                  { value: "all", label: "全部" },
                  { value: "single", label: "单收" },
                  { value: "repeat", label: "复收" },
                ] as const
              }
              selected={draft.harvestType}
              onChange={(harvestType) => update({ harvestType })}
            />
          </>
        )}
      </CatalogueFilterPanel>
    </PlanningConditionRow>
  );
}
