import { View } from "@tarojs/components";
import Taro, { useDidHide, useDidShow } from "@tarojs/taro";
import { useEffect, useId, useState } from "react";

/** Append already queried results when the end of this list approaches. */
export function ListContinuation({
  remaining,
  onContinue,
}: {
  remaining: number;
  onContinue: () => void;
}) {
  const id = `list-continuation-${useId().replace(/[^\w-]/g, "")}`;
  const [active, setActive] = useState(true);
  useDidShow(() => setActive(true));
  useDidHide(() => setActive(false));

  useEffect(() => {
    if (!active || remaining <= 0) {
      return;
    }
    let observing = true;
    let observer:
      ReturnType<typeof Taro.createIntersectionObserver> | undefined;
    Taro.nextTick(() => {
      if (!observing) {
        return;
      }
      observer = Taro.createIntersectionObserver(
        Taro.getCurrentInstance().page ?? {},
        { thresholds: [0.01] },
      );
      observer
        .relativeToViewport({ bottom: 160 })
        .observe(`#${id}`, ({ intersectionRatio }) => {
          if (!observing || (intersectionRatio ?? 0) < 0.01) {
            return;
          }
          observing = false;
          observer?.disconnect();
          onContinue();
        });
    });
    return () => {
      observing = false;
      observer?.disconnect();
    };
  }, [active, id, remaining, onContinue]);

  return remaining > 0 ? (
    <View id={id} data-list-continuation aria-hidden style={{ height: 1 }} />
  ) : null;
}
