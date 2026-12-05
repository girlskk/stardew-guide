import { useState } from "react";
import { Text } from "@tarojs/components";
import { PlanningFilterGroup } from "../planning/filter-group";
import { SearchField } from "../planning/parameter-fields";
import styles from "../../ui/mobile.module.scss";

export function SearchableOptions({
  label,
  allLabel,
  options,
  selected,
  onChange,
}: {
  label: string;
  allLabel: string;
  options: readonly { value: string; label: string }[];
  selected: string;
  onChange: (value: string) => void;
}) {
  const [search, setSearch] = useState("");
  const needle = search.trim().toLocaleLowerCase("zh-CN");
  const matches = options.filter((option) =>
    option.label.toLocaleLowerCase("zh-CN").includes(needle),
  );
  const current = options.find((option) => option.value === selected);
  const retained = current && !matches.includes(current) ? [current] : [];
  return (
    <>
      <SearchField
        label={"搜索" + label}
        value={search}
        onChange={setSearch}
        clearLabel={"清空" + label + "搜索"}
      />
      {needle && matches.length === 0 && (
        <Text className={styles.muted}>没有匹配项</Text>
      )}
      <PlanningFilterGroup
        single
        label={label}
        options={[{ value: "all", label: allLabel }, ...retained, ...matches]}
        selected={selected}
        onChange={onChange}
      />
    </>
  );
}
