import { useRef } from "react";
import Taro, {
  useDidHide,
  useDidShow,
  useLoad,
  usePageScroll,
  useUnload,
} from "@tarojs/taro";

/** One navigation-stack list instance; no storage or cross-entry restoration. */
export function useListSession(enter: () => void): void {
  const enterRef = useRef(enter);
  enterRef.current = enter;
  const position = useRef(0);
  const active = useRef(false);
  const shown = useRef(false);
  useLoad(() => enterRef.current());
  usePageScroll(({ scrollTop }) => {
    if (active.current) {
      position.current = scrollTop;
    }
  });
  useDidHide(() => {
    active.current = false;
  });
  useUnload(() => {
    active.current = false;
  });
  useDidShow(() => {
    active.current = true;
    if (!shown.current) {
      shown.current = true;
      return;
    }
    const scrollTop = position.current;
    Taro.nextTick(() => {
      if (active.current) {
        void Taro.pageScrollTo({ scrollTop, duration: 0 });
      }
    });
  });
}
