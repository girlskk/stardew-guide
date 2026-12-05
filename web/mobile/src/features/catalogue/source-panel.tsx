import { hasSourceFilter, SourceFilterGroup } from "../planning/filter-group";
import { CatalogueFilterPanel } from "./list-controls";

type Packs = readonly { readonly id: string; readonly label: string }[];

export function catalogueSourcePacks(
  packs: Packs,
  rows: readonly { readonly contentPack: string }[],
) {
  const owners = new Set(rows.map(({ contentPack }) => contentPack));
  return packs.filter(({ id }) => owners.has(id));
}

export function CatalogueSourceGroup({
  packs,
  label = "来源",
  value,
  onChange,
}: {
  packs: Packs;
  label?: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <SourceFilterGroup
      single
      label={label}
      options={[
        { value: "all", label: "全部来源" },
        ...packs.map((pack) => ({ value: pack.id, label: pack.label })),
      ]}
      selected={value}
      onChange={onChange}
    />
  );
}

export function CatalogueSourcePanel({
  id,
  packs,
  value,
  onApply,
}: {
  id: string;
  packs: Packs;
  value: string;
  onApply: (value: string) => void;
}) {
  if (!hasSourceFilter(packs.map(({ id }) => id))) {
    return null;
  }
  return (
    <CatalogueFilterPanel
      id={id}
      value={{ contentPack: value }}
      defaults={{ contentPack: "all" }}
      onApply={({ contentPack }) => {
        if (contentPack !== value) {
          onApply(contentPack);
        }
      }}
    >
      {(draft, update) => (
        <CatalogueSourceGroup
          packs={packs}
          value={draft.contentPack}
          onChange={(contentPack) => update({ contentPack })}
        />
      )}
    </CatalogueFilterPanel>
  );
}
