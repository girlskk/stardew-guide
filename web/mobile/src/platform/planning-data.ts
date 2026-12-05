import { useEffect, useState } from "react";

/** 领域数据加载器在该领域各页面间复用一次成功请求的结果。 */
export function usePlanningData<T>(load: () => Promise<T>) {
  const [state, setState] = useState<{
    data: T | null;
    error: string | null;
    loading: boolean;
  }>({ data: null, error: null, loading: true });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setState({ data: null, error: null, loading: true });
    void load().then(
      (data) => {
        if (active) {
          setState({ data, error: null, loading: false });
        }
      },
      () => {
        if (active) {
          setState({
            data: null,
            error: "无法加载规划资料，请重试。",
            loading: false,
          });
        }
      },
    );
    return () => {
      active = false;
    };
  }, [load, attempt]);
  return { ...state, retry: () => setAttempt((value) => value + 1) };
}
