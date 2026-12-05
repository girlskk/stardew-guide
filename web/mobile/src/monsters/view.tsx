import { useMemo } from "react";
import { selectMonsterCatalogue } from "../../../core/domains/monsters/catalogue";
import { useMobile } from "../platform/state";
import { EmptyState } from "../ui/components";
import { useMonsterData } from "./data";

export function useMonsterCatalogue() {
  const { preferences, storageError, togglePin } = useMobile();
  const { data, loading, error, retry } = useMonsterData();
  const { selectedMods } = preferences;
  const profile = useMemo(
    () => (data ? selectMonsterCatalogue(data, selectedMods) : null),
    [data, selectedMods],
  );
  return {
    profile,
    loading,
    error,
    retry,
    preferences,
    storageError,
    togglePin,
  };
}

export function MonsterLoading({
  error,
  loading,
  retry,
}: {
  error: string | null;
  loading: boolean;
  retry: () => void;
}) {
  return error ? (
    <EmptyState title="怪物资料加载失败" description={error} retry={retry} />
  ) : (
    <EmptyState
      title="正在准备怪物资料"
      description={loading ? "正在读取怪物、地点和掉落…" : "准备读取怪物资料…"}
    />
  );
}
