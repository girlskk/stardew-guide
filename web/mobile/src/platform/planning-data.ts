import { useEffect, useState } from "react";

/** The stable domain loader shares one successful request across its pages. */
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
